-- Ewa : étape 2, espace salon et espace administrateur
-- Un gérant (compte Supabase Auth) possède un ou plusieurs salons (salons.owner_id).
-- Un administrateur est listé dans platform_admins.

create table platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table platform_admins enable row level security;

create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid())
$$;

create function owns_salon(p_salon_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from salons where id = p_salon_id and owner_id = auth.uid())
$$;

create policy "un admin se voit" on platform_admins for select using (user_id = auth.uid());

-- ---------- Salons ----------
create policy "gérant et admin voient le salon" on salons for select
  using (owner_id = auth.uid() or is_admin());
create policy "gérant et admin modifient le salon" on salons for update
  using (owner_id = auth.uid() or is_admin()) with check (owner_id = auth.uid() or is_admin());

-- Un gérant ne peut changer ni le statut, ni la commission, ni le propriétaire.
-- (auth.uid() vide = éditeur SQL de Supabase ou clé service : pas de restriction)
create function salons_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() then
    new.status := old.status;
    new.commission_percent := old.commission_percent;
    new.owner_id := old.owner_id;
    new.slug := old.slug;
  end if;
  return new;
end;
$$;
create trigger salons_guard before update on salons for each row execute function salons_guard();

-- ---------- Horaires, services, coiffeurs ----------
create policy "gérant et admin voient les horaires" on opening_hours for select using (owns_salon(salon_id) or is_admin());
create policy "gérant gère les horaires" on opening_hours for all
  using (owns_salon(salon_id) or is_admin()) with check (owns_salon(salon_id) or is_admin());

create policy "gérant et admin voient les services" on services for select using (owns_salon(salon_id) or is_admin());
create policy "gérant gère les services" on services for all
  using (owns_salon(salon_id) or is_admin()) with check (owns_salon(salon_id) or is_admin());

create policy "gérant et admin voient les coiffeurs" on stylists for select using (owns_salon(salon_id) or is_admin());
create policy "gérant gère les coiffeurs" on stylists for all
  using (owns_salon(salon_id) or is_admin()) with check (owns_salon(salon_id) or is_admin());

create policy "gérant gère les compétences" on stylist_services for all
  using (exists (select 1 from stylists st where st.id = stylist_id and (owns_salon(st.salon_id) or is_admin())))
  with check (exists (select 1 from stylists st where st.id = stylist_id and (owns_salon(st.salon_id) or is_admin())));

-- ---------- Réservations : lecture par le gérant du salon et l'admin ----------
create policy "gérant et admin voient les réservations" on bookings for select
  using (owns_salon(salon_id) or is_admin());

-- ---------- Réglages : admin uniquement ----------
create policy "admin lit les réglages" on platform_settings for select using (is_admin());
create policy "admin modifie les réglages" on platform_settings for update using (is_admin()) with check (is_admin());

-- ---------- Fonctions ----------

-- Inscription d'un salon par un gérant connecté (statut « en attente » jusqu'à validation)
create function register_salon(p_name text, p_city text, p_district text, p_address text, p_phone text)
returns salons
language plpgsql security definer set search_path = public as $$
declare
  v_base text;
  v_slug text;
  v_n int := 1;
  v_row salons;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if char_length(trim(p_name)) < 2 or char_length(trim(p_city)) < 2 then raise exception 'invalid_input'; end if;
  if p_phone is not null and p_phone <> '' and p_phone !~ '^\+229[0-9]{10}$' then raise exception 'invalid_phone'; end if;
  v_base := trim(both '-' from regexp_replace(
    translate(lower(trim(p_name) || '-' || trim(p_city)), 'àâäáãéèêëíìîïóòôöõúùûüçñÿɔɛ''', 'aaaaaeeeeiiiiooooouuuucnyoe-'),
    '[^a-z0-9]+', '-', 'g'));
  v_slug := v_base;
  while exists (select 1 from salons where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;
  insert into salons (slug, owner_id, name, city, district, address, phone, description, status)
  values (v_slug, auth.uid(), trim(p_name), trim(p_city), nullif(trim(p_district), ''), nullif(trim(p_address), ''),
          nullif(p_phone, ''), '{"fr": ""}'::jsonb, 'pending')
  returning * into v_row;
  -- Horaires par défaut : lundi à samedi, 8 h – 19 h
  insert into opening_hours (salon_id, weekday, opens, closes)
  select v_row.id, d, '08:00', '19:00' from generate_series(1, 6) d;
  return v_row;
end;
$$;

-- Enregistre un coiffeur et la liste des services qu'il fait, en une fois
create function save_stylist(p_id uuid, p_salon_id uuid, p_name text, p_specialty jsonb, p_active boolean, p_service_ids uuid[])
returns stylists
language plpgsql security definer set search_path = public as $$
declare v_row stylists;
begin
  if not (owns_salon(p_salon_id) or is_admin()) then raise exception 'forbidden'; end if;
  if char_length(trim(p_name)) < 1 then raise exception 'invalid_input'; end if;
  if p_id is null then
    insert into stylists (salon_id, name, specialty, active, sort)
    values (p_salon_id, trim(p_name), coalesce(p_specialty, '{}'), coalesce(p_active, true),
            coalesce((select max(sort) + 1 from stylists where salon_id = p_salon_id), 0))
    returning * into v_row;
  else
    update stylists set name = trim(p_name), specialty = coalesce(p_specialty, '{}'), active = coalesce(p_active, true)
    where id = p_id and salon_id = p_salon_id returning * into v_row;
    if not found then raise exception 'forbidden'; end if;
  end if;
  delete from stylist_services where stylist_id = v_row.id;
  insert into stylist_services (stylist_id, service_id)
  select v_row.id, s.id from services s where s.salon_id = p_salon_id and s.id = any (coalesce(p_service_ids, '{}'));
  return v_row;
end;
$$;

-- Remplace tous les horaires d'un salon. p_hours : [{"weekday": 1, "opens": "08:00", "closes": "19:00"}, …]
create function save_hours(p_salon_id uuid, p_hours jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (owns_salon(p_salon_id) or is_admin()) then raise exception 'forbidden'; end if;
  delete from opening_hours where salon_id = p_salon_id;
  insert into opening_hours (salon_id, weekday, opens, closes)
  select p_salon_id, (h ->> 'weekday')::smallint, (h ->> 'opens')::time, (h ->> 'closes')::time
  from jsonb_array_elements(p_hours) h;
end;
$$;

-- Changement d'état d'un rendez-vous par le salon (ou l'admin)
create function set_booking_status(p_booking_id uuid, p_status booking_status)
returns bookings
language plpgsql security definer set search_path = public as $$
declare v_row bookings;
begin
  select * into v_row from bookings where id = p_booking_id for update;
  if not found or not (owns_salon(v_row.salon_id) or is_admin()) then raise exception 'forbidden'; end if;
  if not (
    (v_row.status = 'confirmed' and p_status in ('completed', 'no_show', 'cancelled'))
    or (v_row.status in ('completed', 'no_show') and p_status = 'confirmed') -- annuler une erreur de saisie
    or (v_row.status = 'pending_payment' and p_status = 'cancelled')
  ) then
    raise exception 'invalid_transition';
  end if;
  update bookings set status = p_status where id = p_booking_id returning * into v_row;
  return v_row;
end;
$$;

revoke all on function is_admin() from public;
revoke all on function owns_salon(uuid) from public;
revoke all on function register_salon(text, text, text, text, text) from public, anon;
revoke all on function save_stylist(uuid, uuid, text, jsonb, boolean, uuid[]) from public, anon;
revoke all on function save_hours(uuid, jsonb) from public, anon;
revoke all on function set_booking_status(uuid, booking_status) from public, anon;
grant execute on function is_admin() to anon, authenticated;
grant execute on function owns_salon(uuid) to anon, authenticated;
grant execute on function register_salon(text, text, text, text, text) to authenticated;
grant execute on function save_stylist(uuid, uuid, text, jsonb, boolean, uuid[]) to authenticated;
grant execute on function save_hours(uuid, jsonb) to authenticated;
grant execute on function set_booking_status(uuid, booking_status) to authenticated;
