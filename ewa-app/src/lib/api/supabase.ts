import { createClient } from '@supabase/supabase-js'
import type { EwaApi } from './index'
import {
  ApiError, type ApiErrorCode, type Booking, type I18nText, type OpeningHours, type SalonDetails,
  type ServiceCategory,
} from '../types'
import { addDays, beninIso } from '../time'
import { createSupabasePro } from './supabasePro'

const CODES: ApiErrorCode[] = [
  'slot_taken', 'hold_expired', 'outside_opening_hours', 'too_late', 'salon_unavailable', 'service_unavailable',
  'stylist_unavailable', 'invalid_phone', 'forbidden', 'invalid_input', 'invalid_transition',
]
// Messages renvoyés par Supabase Auth / Postgres
const MESSAGES: [RegExp, ApiErrorCode][] = [
  [/invalid login credentials/i, 'bad_credentials'],
  [/password should be|weak password/i, 'weak_password'],
  [/already registered|already been registered/i, 'email_taken'],
  [/row-level security|permission denied/i, 'forbidden'],
  [/check constraint|invalid input/i, 'invalid_input'],
]

export function fail(error: { message?: string } | null): never {
  const msg = error?.message ?? ''
  const code = CODES.find((c) => msg.includes(c)) ?? MESSAGES.find(([re]) => re.test(msg))?.[1] ?? 'generic'
  throw new ApiError(code, msg)
}

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const toBooking = (r: Row): Booking => ({
  id: r.id,
  reference: r.reference,
  salonId: r.salon_id,
  serviceId: r.service_id,
  stylistId: r.stylist_id,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  priceXof: r.price_xof,
  depositXof: r.deposit_xof,
  status: r.status,
  holdExpiresAt: r.hold_expires_at,
})

export function createSupabaseApi(url: string, key: string): EwaApi {
  const db = createClient(url, key) // la session du gérant reste enregistrée dans le navigateur

  return {
    mode: 'supabase',
    pro: createSupabasePro(db),
    async listSalons() {
      const { data, error } = await db
        .from('salons')
        .select('*, services(price_xof, category, active)')
        .eq('status', 'active')
        .order('name')
      if (error) fail(error)
      return (data ?? []).flatMap((s: Row) => {
        const services = (s.services as Row[]).filter((x) => x.active)
        if (!services.length) return []
        return [{
          id: s.id,
          slug: s.slug,
          name: s.name,
          city: s.city,
          district: s.district ?? '',
          address: s.address ?? '',
          phone: s.phone ?? '',
          description: s.description as I18nText,
          depositPercent: s.deposit_percent,
          coverSeed: s.cover_seed,
          minPriceXof: services.length ? Math.min(...services.map((x) => x.price_xof)) : 0,
          categories: [...new Set(services.map((x) => x.category as ServiceCategory))],
        }]
      })
    },
    async getSalonDetails(slug) {
      const { data: s, error } = await db
        .from('salons')
        .select('*, opening_hours(*), services(*), stylists(*, stylist_services(service_id))')
        .eq('slug', slug)
        .eq('status', 'active')
        .maybeSingle()
      if (error) fail(error)
      if (!s) return null
      const details: SalonDetails = {
        salon: {
          id: s.id, slug: s.slug, name: s.name, city: s.city, district: s.district ?? '',
          address: s.address ?? '', phone: s.phone ?? '', description: s.description,
          depositPercent: s.deposit_percent, coverSeed: s.cover_seed,
        },
        hours: (s.opening_hours as Row[]).map((h): OpeningHours => ({
          weekday: h.weekday, opens: h.opens.slice(0, 5), closes: h.closes.slice(0, 5),
        })),
        services: (s.services as Row[])
          .filter((x) => x.active)
          .sort((a, b) => a.sort - b.sort)
          .map((x) => ({
            id: x.id, salonId: s.id, category: x.category, name: x.name,
            durationMin: x.duration_min, priceXof: x.price_xof,
          })),
        stylists: (s.stylists as Row[])
          .filter((x) => x.active)
          .sort((a, b) => a.sort - b.sort)
          .map((x) => ({
            id: x.id, salonId: s.id, name: x.name, specialty: x.specialty,
            serviceIds: (x.stylist_services as Row[]).map((l) => l.service_id),
          })),
      }
      return details
    },
    async getBusy(salonId, date) {
      const { data, error } = await db.rpc('get_busy_intervals', {
        p_salon_id: salonId,
        p_from: beninIso(date, 0),
        p_to: beninIso(addDays(date, 1), 0),
      })
      if (error) fail(error)
      return (data as Row[]).map((r) => ({ stylistId: r.stylist_id, start: r.starts_at, end: r.ends_at }))
    },
    async createBooking(i) {
      const { data, error } = await db.rpc('create_booking', {
        p_salon_id: i.salonId,
        p_service_id: i.serviceId,
        p_stylist_id: i.stylistId,
        p_starts_at: i.startsAt,
        p_customer_name: i.customerName,
        p_customer_phone: i.customerPhone,
        p_lang: i.lang,
        p_channel: i.channel,
      })
      if (error) fail(error)
      return toBooking(data as Row)
    },
    async payDeposit(booking, method) {
      // Étape 3 : remplacé par l'appel à FedaPay / KKiaPay via une Edge Function.
      const { data, error } = await db.rpc('simulate_payment', {
        p_booking_id: booking.id,
        p_reference: booking.reference,
        p_method: method,
      })
      if (error) fail(error)
      return toBooking(data as Row)
    },
  }
}
