-- Ewa : schéma de départ (étape 1)
-- Salons, horaires, services, coiffeurs, réservations.
-- Le public lit les salons actifs ; il ne lit et n'écrit JAMAIS directement les réservations :
-- tout passe par les fonctions get_busy_intervals, create_booking et simulate_payment.

create extension if not exists btree_gist;

create type salon_status as enum ('pending', 'active', 'suspended');
create type booking_status as enum ('pending_payment', 'confirmed', 'cancelled', 'expired', 'completed', 'no_show');
create type notify_channel as enum ('whatsapp', 'sms');

-- Réglages de la plateforme (modifiables depuis l'éditeur de tables Supabase)
create table platform_settings (
  key text primary key,
  value jsonb not null
);
insert into platform_settings (key, value) values
  ('commission_percent', '10'),      -- commission Ewa par défaut, en % du prix
  ('payment_hold_minutes', '15'),    -- durée de blocage du créneau pendant le paiement
  ('simulated_payments', 'true');    -- à passer à false quand le vrai paiement est branché (étape 3)

create table salons (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  owner_id uuid references auth.users (id) on delete set null,
  name text not null,
  city text not null,
  district text,
  address text,
  phone text,
  description jsonb not null default '{}'::jsonb,         -- {"fr": "...", "en": "...", "fon": "...", "yo": "..."}
  deposit_percent int not null default 30 check (deposit_percent between 0 and 100),
  commission_percent numeric(5, 2) check (commission_percent between 0 and 100), -- vide = valeur par défaut
  cover_seed int not null default floor(random() * 100000)::int,
  status salon_status not null default 'pending',
  created_at timestamptz not null default now()
);

create table opening_hours (
  salon_id uuid not null references salons (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = dimanche
  opens time not null,
  closes time not null,
  primary key (salon_id, weekday),
  check (closes > opens)
);

create table services (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons (id) on delete cascade,
  category text not null check (category in ('tresses', 'nattes', 'tissage', 'coupe', 'coloration', 'soins', 'barbe', 'enfants')),
  name jsonb not null,
  duration_min int not null check (duration_min between 5 and 720),
  price_xof int not null check (price_xof >= 0),
  active boolean not null default true,
  sort int not null default 0
);
create index on services (salon_id);

create table stylists (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons (id) on delete cascade,
  name text not null,
  specialty jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort int not null default 0
);
create index on stylists (salon_id);

create table stylist_services (
  stylist_id uuid not null references stylists (id) on delete cascade,
  service_id uuid not null references services (id) on delete cascade,
  primary key (stylist_id, service_id)
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  salon_id uuid not null references salons (id),
  service_id uuid not null references services (id),
  stylist_id uuid not null references stylists (id),
  customer_name text not null check (char_length(customer_name) between 2 and 80),
  customer_phone text not null check (customer_phone ~ '^\+229[0-9]{10}$'),
  customer_lang text not null default 'fr' check (customer_lang in ('fr', 'en', 'fon', 'yo')),
  notify_channel notify_channel not null default 'whatsapp',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  price_xof int not null,
  deposit_xof int not null,
  commission_xof int not null,
  status booking_status not null default 'pending_payment',
  hold_expires_at timestamptz not null,
  payment_provider text,
  payment_method text,
  payment_ref text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Impossible de réserver deux fois le même coiffeur sur des horaires qui se chevauchent
  constraint no_double_booking exclude using gist (
    stylist_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('pending_payment', 'confirmed'))
);
create index on bookings (salon_id, starts_at);

-- ---------- Sécurité : lecture publique des salons actifs uniquement ----------
alter table platform_settings enable row level security;
alter table salons enable row level security;
alter table opening_hours enable row level security;
alter table services enable row level security;
alter table stylists enable row level security;
alter table stylist_services enable row level security;
alter table bookings enable row level security;

create policy "salons actifs visibles" on salons for select using (status = 'active');
create policy "horaires visibles" on opening_hours for select
  using (exists (select 1 from salons s where s.id = salon_id and s.status = 'active'));
create policy "services visibles" on services for select
  using (exists (select 1 from salons s where s.id = salon_id and s.status = 'active'));
create policy "coiffeurs visibles" on stylists for select
  using (exists (select 1 from salons s where s.id = salon_id and s.status = 'active'));
create policy "compétences visibles" on stylist_services for select
  using (exists (select 1 from stylists st join salons s on s.id = st.salon_id
                 where st.id = stylist_id and s.status = 'active'));
-- bookings et platform_settings : aucune politique => aucun accès direct depuis le site.

-- ---------- Fonctions ----------
create function setting_int(p_key text) returns int
language sql stable security definer set search_path = public as $$
  select (value #>> '{}')::int from platform_settings where key = p_key
$$;

-- Créneaux occupés d'un salon (sans aucune donnée client)
create function get_busy_intervals(p_salon_id uuid, p_from timestamptz, p_to timestamptz)
returns table (stylist_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select b.stylist_id, b.starts_at, b.ends_at
  from bookings b
  where b.salon_id = p_salon_id
    and p_to - p_from <= interval '31 days'
    and b.starts_at < p_to and b.ends_at > p_from
    and (b.status = 'confirmed' or (b.status = 'pending_payment' and b.hold_expires_at > now()))
$$;

create function create_booking(
  p_salon_id uuid, p_service_id uuid, p_stylist_id uuid, p_starts_at timestamptz,
  p_customer_name text, p_customer_phone text, p_lang text, p_channel notify_channel
) returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_salon salons;
  v_service services;
  v_local timestamp;
  v_ends timestamptz;
  v_hours opening_hours;
  v_commission_pct numeric;
  v_ref text;
  v_row bookings;
begin
  -- Libère les créneaux dont le paiement n'a pas abouti à temps
  update bookings set status = 'expired'
  where status = 'pending_payment' and hold_expires_at < now() and stylist_id = p_stylist_id;

  select * into v_salon from salons where id = p_salon_id and status = 'active';
  if not found then raise exception 'salon_unavailable'; end if;

  select * into v_service from services where id = p_service_id and salon_id = p_salon_id and active;
  if not found then raise exception 'service_unavailable'; end if;

  perform 1 from stylists st join stylist_services ss on ss.stylist_id = st.id
  where st.id = p_stylist_id and st.salon_id = p_salon_id and st.active and ss.service_id = p_service_id;
  if not found then raise exception 'stylist_unavailable'; end if;

  if p_customer_phone !~ '^\+229[0-9]{10}$' then raise exception 'invalid_phone'; end if;
  if p_starts_at < now() + interval '30 minutes' or p_starts_at > now() + interval '90 days' then
    raise exception 'too_late';
  end if;

  v_ends := p_starts_at + make_interval(mins => v_service.duration_min);
  v_local := p_starts_at at time zone 'Africa/Porto-Novo';
  select * into v_hours from opening_hours
  where salon_id = p_salon_id and weekday = extract(dow from v_local)::int;
  if not found
     or v_local::time < v_hours.opens
     or (v_ends at time zone 'Africa/Porto-Novo') > v_local::date + v_hours.closes then
    raise exception 'outside_opening_hours';
  end if;

  v_commission_pct := coalesce(v_salon.commission_percent, setting_int('commission_percent'));

  loop
    v_ref := 'EWA-' || (
      select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      from generate_series(1, 6));
    exit when not exists (select 1 from bookings where reference = v_ref);
  end loop;

  begin
    insert into bookings (
      reference, salon_id, service_id, stylist_id, customer_name, customer_phone, customer_lang,
      notify_channel, starts_at, ends_at, price_xof, deposit_xof, commission_xof, hold_expires_at
    ) values (
      v_ref, p_salon_id, p_service_id, p_stylist_id, trim(p_customer_name), p_customer_phone,
      coalesce(p_lang, 'fr'), p_channel, p_starts_at, v_ends, v_service.price_xof,
      ceil(v_service.price_xof * v_salon.deposit_percent / 100.0 / 100.0)::int * 100,
      round(v_service.price_xof * v_commission_pct / 100.0)::int,
      now() + make_interval(mins => setting_int('payment_hold_minutes'))
    ) returning * into v_row;
  exception when exclusion_violation then
    raise exception 'slot_taken';
  end;

  return v_row;
end;
$$;

-- Paiement simulé : actif seulement tant que simulated_payments = true
create function simulate_payment(p_booking_id uuid, p_reference text, p_method text)
returns bookings
language plpgsql security definer set search_path = public as $$
declare v_row bookings;
begin
  if (select value from platform_settings where key = 'simulated_payments') is distinct from 'true'::jsonb then
    raise exception 'simulation_disabled';
  end if;
  update bookings
     set status = 'confirmed', paid_at = now(), payment_provider = 'simulation', payment_method = p_method
   where id = p_booking_id and reference = p_reference
     and status = 'pending_payment' and hold_expires_at > now()
  returning * into v_row;
  if not found then raise exception 'hold_expired'; end if;
  return v_row;
end;
$$;

revoke all on function setting_int(text) from public, anon, authenticated;
revoke all on function get_busy_intervals(uuid, timestamptz, timestamptz) from public;
revoke all on function create_booking(uuid, uuid, uuid, timestamptz, text, text, text, notify_channel) from public;
revoke all on function simulate_payment(uuid, text, text) from public;
grant execute on function get_busy_intervals(uuid, timestamptz, timestamptz) to anon, authenticated;
grant execute on function create_booking(uuid, uuid, uuid, timestamptz, text, text, text, notify_channel) to anon, authenticated;
grant execute on function simulate_payment(uuid, text, text) to anon, authenticated;
