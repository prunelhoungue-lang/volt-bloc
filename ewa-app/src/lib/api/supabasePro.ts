import type { SupabaseClient } from '@supabase/supabase-js'
import type { ProApi } from './index'
import { fail } from './supabase'
import type { BookingRow, ManagedSalon, ManagedService, ManagedStylist, ProSession } from '../types'

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const toSalon = (s: Row): ManagedSalon => ({
  id: s.id, slug: s.slug, name: s.name, city: s.city, district: s.district ?? '', address: s.address ?? '',
  phone: s.phone ?? '', description: s.description ?? { fr: '' }, depositPercent: s.deposit_percent,
  coverSeed: s.cover_seed, status: s.status,
  commissionPercent: s.commission_percent == null ? null : Number(s.commission_percent),
})

const SETTING_KEYS = { commissionPercent: 'commission_percent', holdMinutes: 'payment_hold_minutes', simulatedPayments: 'simulated_payments' } as const

export function createSupabasePro(db: SupabaseClient): ProApi {
  async function session(): Promise<ProSession | null> {
    const { data } = await db.auth.getSession()
    const user = data.session?.user
    if (!user) return null
    const { data: admin } = await db.rpc('is_admin')
    return { userId: user.id, email: user.email ?? '', isAdmin: admin === true }
  }

  return {
    getSession: session,
    async signIn(email, password) {
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password })
      if (error) fail(error)
      return (await session())!
    },
    async signUp(email, password) {
      const { data, error } = await db.auth.signUp({ email: email.trim(), password })
      if (error) fail(error)
      if (!data.session) return 'confirm_email'
      return (await session())!
    },
    async signOut() {
      await db.auth.signOut()
    },
    async mySalons() {
      const s = await session()
      if (!s) return []
      let q = db.from('salons').select('*').order('created_at')
      if (!s.isAdmin) q = q.eq('owner_id', s.userId)
      const { data, error } = await q
      if (error) fail(error)
      return (data ?? []).map(toSalon)
    },
    async registerSalon(i) {
      const { data, error } = await db.rpc('register_salon', {
        p_name: i.name, p_city: i.city, p_district: i.district, p_address: i.address, p_phone: i.phone,
      })
      if (error) fail(error)
      return toSalon(data as Row)
    },
    async updateSalon(id, p) {
      const patch: Row = {}
      if (p.name !== undefined) patch.name = p.name
      if (p.district !== undefined) patch.district = p.district
      if (p.address !== undefined) patch.address = p.address
      if (p.phone !== undefined) patch.phone = p.phone || null
      if (p.description !== undefined) patch.description = p.description
      if (p.depositPercent !== undefined) patch.deposit_percent = p.depositPercent
      const { error } = await db.from('salons').update(patch).eq('id', id)
      if (error) fail(error)
    },
    async getCatalog(salonId) {
      const [h, sv, st] = await Promise.all([
        db.from('opening_hours').select('*').eq('salon_id', salonId),
        db.from('services').select('*').eq('salon_id', salonId).order('sort'),
        db.from('stylists').select('*, stylist_services(service_id)').eq('salon_id', salonId).order('sort'),
      ])
      for (const r of [h, sv, st]) if (r.error) fail(r.error)
      return {
        hours: (h.data as Row[]).map((x) => ({ weekday: x.weekday, opens: x.opens.slice(0, 5), closes: x.closes.slice(0, 5) })),
        services: (sv.data as Row[]).map((x): ManagedService => ({
          id: x.id, salonId, category: x.category, name: x.name, durationMin: x.duration_min,
          priceXof: x.price_xof, active: x.active,
        })),
        stylists: (st.data as Row[]).map((x): ManagedStylist => ({
          id: x.id, salonId, name: x.name, specialty: x.specialty, active: x.active,
          serviceIds: (x.stylist_services as Row[]).map((l) => l.service_id),
        })),
      }
    },
    async saveService(s) {
      const row: Row = {
        salon_id: s.salonId, category: s.category, name: s.name, duration_min: s.durationMin,
        price_xof: s.priceXof, active: s.active,
      }
      const q = s.id
        ? db.from('services').update(row).eq('id', s.id).select().single()
        : db.from('services').insert(row).select().single()
      const { data, error } = await q
      if (error) fail(error)
      return { ...s, id: (data as Row).id }
    },
    async saveStylist(s) {
      const { error } = await db.rpc('save_stylist', {
        p_id: s.id || null, p_salon_id: s.salonId, p_name: s.name, p_specialty: s.specialty,
        p_active: s.active, p_service_ids: s.serviceIds,
      })
      if (error) fail(error)
    },
    async saveHours(salonId, hours) {
      const { error } = await db.rpc('save_hours', { p_salon_id: salonId, p_hours: hours })
      if (error) fail(error)
    },
    async listBookings({ salonId, from, to }) {
      let q = db.from('bookings')
        .select('*, salons(name), services(name), stylists(name)')
        .gte('starts_at', from).lt('starts_at', to).order('starts_at').limit(2000)
      if (salonId) q = q.eq('salon_id', salonId)
      const { data, error } = await q
      if (error) fail(error)
      return (data as Row[]).map((b): BookingRow => ({
        id: b.id, reference: b.reference, salonId: b.salon_id, salonName: b.salons?.name ?? '',
        serviceName: b.services?.name ?? { fr: '?' }, stylistName: b.stylists?.name ?? '?',
        customerName: b.customer_name, customerPhone: b.customer_phone, channel: b.notify_channel,
        startsAt: b.starts_at, endsAt: b.ends_at, priceXof: b.price_xof, depositXof: b.deposit_xof,
        commissionXof: b.commission_xof,
        status: b.status === 'pending_payment' && Date.parse(b.hold_expires_at) < Date.now() ? 'expired' : b.status,
      }))
    },
    async setBookingStatus(id, status) {
      const { error } = await db.rpc('set_booking_status', { p_booking_id: id, p_status: status })
      if (error) fail(error)
    },
    async setSalonAdmin(id, p) {
      const patch: Row = {}
      if (p.status !== undefined) patch.status = p.status
      if (p.commissionPercent !== undefined) patch.commission_percent = p.commissionPercent
      const { error } = await db.from('salons').update(patch).eq('id', id)
      if (error) fail(error)
    },
    async getSettings() {
      const { data, error } = await db.from('platform_settings').select('*')
      if (error) fail(error)
      const v = (k: string) => (data as Row[]).find((r) => r.key === k)?.value
      return {
        commissionPercent: Number(v(SETTING_KEYS.commissionPercent) ?? 10),
        holdMinutes: Number(v(SETTING_KEYS.holdMinutes) ?? 15),
        simulatedPayments: v(SETTING_KEYS.simulatedPayments) !== false,
      }
    },
    async saveSettings(s) {
      for (const [k, col] of Object.entries(SETTING_KEYS)) {
        const { error } = await db.from('platform_settings').update({ value: s[k as keyof typeof s] }).eq('key', col)
        if (error) fail(error)
      }
    },
  }
}
