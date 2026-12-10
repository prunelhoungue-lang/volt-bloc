import data from '../demo-data.json'
import type { EwaApi, ProApi } from './index'
import {
  ApiError, type Booking, type BookingRow, type BookingStatus, type BusyInterval, type ManagedSalon,
  type ManagedService, type ManagedStylist, type OpeningHours, type PlatformSettings, type ProSession,
  type SalonDetails, type ServiceCategory,
} from '../types'
import { depositFor } from '../money'
import { normalizeBeninPhone } from '../phone'
import { addDays, beninIso, fromIso, toMinutes, weekdayOf } from '../time'

/**
 * Mode démo : tout se passe dans le navigateur (localStorage).
 * Comptes de démonstration : gerant@ewa.demo (Atelier Tresses d'Or) et admin@ewa.demo, mot de passe « demo ».
 */

const STORE = 'ewa-demo-store-v2'
const SESSION = 'ewa-demo-session-v1'
export const DEMO_OWNER = 'gerant@ewa.demo'
export const DEMO_ADMIN = 'admin@ewa.demo'
export const DEMO_PASSWORD = 'demo'

interface DemoSalon {
  salon: ManagedSalon
  ownerEmail: string | null
  hours: OpeningHours[]
  services: ManagedService[]
  stylists: ManagedStylist[]
}

/** Réservation enregistrée (faite depuis le site pendant la démo). */
interface StoredBooking extends Booking {
  customerName: string
  customerPhone: string
  channel: 'whatsapp' | 'sms'
  commissionXof: number
}

interface Store {
  salons: DemoSalon[]
  bookings: StoredBooking[]
  statusOverrides: Record<string, BookingStatus> // pour les faux rendez-vous
  settings: PlatformSettings
  accounts: Record<string, string> // e-mail → mot de passe (démo seulement)
}

function initialStore(): Store {
  return {
    salons: data.salons.map((r) => {
      const { hours, services, stylists, ...salon } = r
      return {
        salon: { ...salon, status: 'active', commissionPercent: null } as ManagedSalon,
        ownerEmail: r.id === 'salon-tresses-dor' ? DEMO_OWNER : null,
        hours: hours as OpeningHours[],
        services: services.map((s) => ({ ...s, salonId: r.id, category: s.category as ServiceCategory, active: true })),
        stylists: stylists.map((s) => ({ ...s, salonId: r.id, active: true })),
      }
    }),
    bookings: [],
    statusOverrides: {},
    settings: { commissionPercent: 10, holdMinutes: 15, simulatedPayments: true },
    accounts: { [DEMO_OWNER]: DEMO_PASSWORD, [DEMO_ADMIN]: DEMO_PASSWORD },
  }
}

let cache: Store | null = null
function store(): Store {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(STORE)
    cache = raw ? (JSON.parse(raw) as Store) : initialStore()
  } catch {
    cache = initialStore()
  }
  return cache
}
function persist() {
  try {
    localStorage.setItem(STORE, JSON.stringify(store()))
  } catch {
    /* stockage indisponible : la démo continue sans mémoire */
  }
}
export function resetDemo() {
  cache = initialStore()
  persist()
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const uid = () => crypto.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`

function commissionPct(s: ManagedSalon) {
  return s.commissionPercent ?? store().settings.commissionPercent
}

function isLive(b: StoredBooking, now = Date.now()) {
  return b.status === 'confirmed' || b.status === 'completed' ||
    (b.status === 'pending_payment' && Date.parse(b.holdExpiresAt) > now)
}

// ---------- Faux rendez-vous, toujours les mêmes pour un coiffeur et un jour ----------

const FIRST_NAMES = ['Aïcha', 'Rachida', 'Sêna', 'Murielle', 'Carine', 'Edwige', 'Nafissatou', 'Grâce', 'Prudence',
  'Rodrigue', 'Hermann', 'Ange', 'Josiane', 'Fifonsi', 'Yasmine', 'Brice', 'Laeticia', 'Kader']

function fakeBookings(d: DemoSalon, st: ManagedStylist, date: string): BookingRow[] {
  const day = d.hours.find((h) => h.weekday === weekdayOf(date))
  const services = d.services.filter((s) => s.active && st.serviceIds.includes(s.id))
  // Seuls les salons d'exemple ont un faux historique ; un salon créé pendant la démo démarre vide
  if (!d.salon.id.startsWith('salon-') || !day || !services.length || !st.active) return []
  let seed = [...(st.id + date)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7) || 1
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const open = toMinutes(day.opens)
  const close = toMinutes(day.closes)
  const out: BookingRow[] = []
  let cursor = open + Math.floor(rnd() * 4) * 30
  const count = 1 + Math.floor(rnd() * 3)
  for (let i = 0; i < count; i++) {
    const sv = services[Math.floor(rnd() * services.length)]
    if (cursor + sv.durationMin > close) break
    const id = `fake-${st.id}-${date}-${i}`
    const startsAt = beninIso(date, cursor)
    const endsAt = beninIso(date, cursor + sv.durationMin)
    const past = Date.parse(endsAt) < Date.now()
    const n = Math.floor(rnd() * FIRST_NAMES.length)
    out.push({
      id,
      reference: `EWA-${id.split('').reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381).toString(36).toUpperCase().slice(0, 6).padEnd(6, 'X')}`,
      salonId: d.salon.id,
      salonName: d.salon.name,
      serviceName: sv.name,
      stylistName: st.name,
      customerName: FIRST_NAMES[n],
      customerPhone: `+229019${String(1000000 + Math.floor(rnd() * 8999999)).slice(0, 7)}`,
      channel: rnd() < 0.75 ? 'whatsapp' : 'sms',
      startsAt,
      endsAt,
      priceXof: sv.priceXof,
      depositXof: depositFor(sv.priceXof, d.salon.depositPercent),
      commissionXof: Math.round((sv.priceXof * commissionPct(d.salon)) / 100),
      status: store().statusOverrides[id] ?? (past ? 'completed' : 'confirmed'),
    })
    cursor += sv.durationMin + (1 + Math.floor(rnd() * 4)) * 30
  }
  return out
}

function storedToRow(d: DemoSalon, b: StoredBooking): BookingRow {
  const sv = d.services.find((s) => s.id === b.serviceId)
  const st = d.stylists.find((s) => s.id === b.stylistId)
  const expired = b.status === 'pending_payment' && Date.parse(b.holdExpiresAt) < Date.now()
  return {
    id: b.id, reference: b.reference, salonId: d.salon.id, salonName: d.salon.name,
    serviceName: sv?.name ?? { fr: '?' }, stylistName: st?.name ?? '?', customerName: b.customerName,
    customerPhone: b.customerPhone, channel: b.channel, startsAt: b.startsAt, endsAt: b.endsAt,
    priceXof: b.priceXof, depositXof: b.depositXof, commissionXof: b.commissionXof,
    status: expired ? 'expired' : b.status,
  }
}

function rowsFor(d: DemoSalon, date: string): BookingRow[] {
  const fake = d.stylists.flatMap((st) => fakeBookings(d, st, date))
  const real = store().bookings
    .filter((b) => b.salonId === d.salon.id && fromIso(b.startsAt).date === date)
    .map((b) => storedToRow(d, b))
  return [...fake, ...real]
}

// ---------- Session de démonstration ----------

function currentEmail(): string | null {
  try {
    return localStorage.getItem(SESSION)
  } catch {
    return null
  }
}
function sessionFor(email: string): ProSession {
  return { userId: email, email, isAdmin: email === DEMO_ADMIN }
}
function requireSession(): ProSession {
  const e = currentEmail()
  if (!e) throw new ApiError('forbidden')
  return sessionFor(e)
}
function requireSalon(id: string): DemoSalon {
  const s = requireSession()
  const d = store().salons.find((x) => x.salon.id === id)
  if (!d || (!s.isAdmin && d.ownerEmail !== s.email)) throw new ApiError('forbidden')
  return d
}

function createPro(): ProApi {
  return {
    async getSession() {
      const e = currentEmail()
      return e && store().accounts[e] ? sessionFor(e) : null
    },
    async signIn(email, password) {
      await wait(300)
      const e = email.trim().toLowerCase()
      if (store().accounts[e] !== password) throw new ApiError('bad_credentials')
      localStorage.setItem(SESSION, e)
      return sessionFor(e)
    },
    async signUp(email, password) {
      await wait(300)
      const e = email.trim().toLowerCase()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new ApiError('invalid_input')
      if (password.length < 6) throw new ApiError('weak_password')
      if (store().accounts[e]) throw new ApiError('email_taken')
      store().accounts[e] = password
      persist()
      localStorage.setItem(SESSION, e)
      return sessionFor(e)
    },
    async signOut() {
      localStorage.removeItem(SESSION)
    },
    async mySalons() {
      const s = requireSession()
      return store().salons.filter((d) => s.isAdmin || d.ownerEmail === s.email).map((d) => ({ ...d.salon }))
    },
    async registerSalon(input) {
      await wait(300)
      const s = requireSession()
      if (input.name.trim().length < 2 || input.city.trim().length < 2) throw new ApiError('invalid_input')
      if (input.phone && !normalizeBeninPhone(input.phone)) throw new ApiError('invalid_phone')
      const base = `${input.name}-${input.city}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      let slug = base
      for (let n = 2; store().salons.some((d) => d.salon.slug === slug); n++) slug = `${base}-${n}`
      const salon: ManagedSalon = {
        id: uid(), slug, name: input.name.trim(), city: input.city.trim(), district: input.district.trim(),
        address: input.address.trim(), phone: input.phone ? normalizeBeninPhone(input.phone)! : '',
        description: { fr: '' }, depositPercent: 30, coverSeed: Math.floor(Math.random() * 1000),
        status: 'pending', commissionPercent: null,
      }
      store().salons.push({
        salon, ownerEmail: s.email, services: [], stylists: [],
        hours: [1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens: '08:00', closes: '19:00' })),
      })
      persist()
      return { ...salon }
    },
    async updateSalon(id, patch) {
      await wait(200)
      const d = requireSalon(id)
      if (patch.phone && !normalizeBeninPhone(patch.phone)) throw new ApiError('invalid_phone')
      d.salon = { ...d.salon, ...patch, phone: patch.phone ? normalizeBeninPhone(patch.phone)! : d.salon.phone }
      persist()
    },
    async getCatalog(salonId) {
      const d = requireSalon(salonId)
      return structuredClone({ hours: d.hours, services: d.services, stylists: d.stylists })
    },
    async saveService(sv) {
      await wait(200)
      const d = requireSalon(sv.salonId)
      if (!sv.name.fr.trim() || sv.durationMin < 5 || sv.priceXof < 0) throw new ApiError('invalid_input')
      const saved = { ...sv, id: sv.id || uid() }
      const i = d.services.findIndex((x) => x.id === saved.id)
      if (i >= 0) d.services[i] = saved
      else d.services.push(saved)
      persist()
      return saved
    },
    async saveStylist(st) {
      await wait(200)
      const d = requireSalon(st.salonId)
      if (!st.name.trim()) throw new ApiError('invalid_input')
      const saved = { ...st, id: st.id || uid(), serviceIds: st.serviceIds.filter((id) => d.services.some((s) => s.id === id)) }
      const i = d.stylists.findIndex((x) => x.id === saved.id)
      if (i >= 0) d.stylists[i] = saved
      else d.stylists.push(saved)
      persist()
    },
    async saveHours(salonId, hours) {
      await wait(200)
      const d = requireSalon(salonId)
      if (hours.some((h) => toMinutes(h.closes) <= toMinutes(h.opens))) throw new ApiError('invalid_input')
      d.hours = hours.map((h) => ({ ...h }))
      persist()
    },
    async listBookings({ salonId, from, to }) {
      await wait(150)
      const s = requireSession()
      const salons = store().salons.filter((d) =>
        (s.isAdmin || d.ownerEmail === s.email) && (!salonId || d.salon.id === salonId))
      const first = fromIso(from).date
      const last = fromIso(new Date(Date.parse(to) - 1).toISOString()).date
      const rows: BookingRow[] = []
      for (let date = first, n = 0; date <= last && n < 62; date = addDays(date, 1), n++)
        for (const d of salons) rows.push(...rowsFor(d, date))
      return rows.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    },
    async setBookingStatus(id, status) {
      await wait(150)
      requireSession()
      const b = store().bookings.find((x) => x.id === id)
      if (b) {
        requireSalon(b.salonId)
        b.status = status
      } else if (id.startsWith('fake-')) {
        store().statusOverrides[id] = status
      } else throw new ApiError('forbidden')
      persist()
    },
    async setSalonAdmin(id, patch) {
      await wait(200)
      if (!requireSession().isAdmin) throw new ApiError('forbidden')
      const d = store().salons.find((x) => x.salon.id === id)
      if (!d) throw new ApiError('forbidden')
      d.salon = { ...d.salon, ...patch }
      persist()
    },
    async getSettings() {
      if (!requireSession().isAdmin) throw new ApiError('forbidden')
      return { ...store().settings }
    },
    async saveSettings(next) {
      await wait(200)
      if (!requireSession().isAdmin) throw new ApiError('forbidden')
      store().settings = { ...next }
      persist()
    },
  }
}

// ---------- Côté client ----------

function publicDetails(d: DemoSalon): SalonDetails {
  return {
    salon: d.salon,
    hours: d.hours,
    services: d.services.filter((s) => s.active),
    stylists: d.stylists.filter((s) => s.active),
  }
}

function reference() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  return 'EWA-' + Array.from({ length: 6 }, () => abc[Math.floor(Math.random() * abc.length)]).join('')
}

export function createDemoApi(): EwaApi {
  const active = () => store().salons.filter((d) => d.salon.status === 'active')
  const busyFor = (salonId: string, date: string): BusyInterval[] => {
    const d = store().salons.find((s) => s.salon.id === salonId)
    if (!d) return []
    const fake = d.stylists.flatMap((st) => fakeBookings(d, st, date)
      .filter((b) => b.status === 'confirmed' || b.status === 'completed')
      .map((b) => ({ stylistId: st.id, start: b.startsAt, end: b.endsAt })))
    const real = store().bookings
      .filter((b) => b.salonId === salonId && isLive(b) && fromIso(b.startsAt).date === date)
      .map((b) => ({ stylistId: b.stylistId, start: b.startsAt, end: b.endsAt }))
    return [...fake, ...real]
  }

  return {
    mode: 'demo',
    pro: createPro(),
    async listSalons() {
      return active()
        .filter((d) => d.services.some((s) => s.active))
        .map((d) => {
          const services = d.services.filter((s) => s.active)
          return {
            ...d.salon,
            minPriceXof: Math.min(...services.map((s) => s.priceXof)),
            categories: [...new Set(services.map((s) => s.category))],
          }
        })
    },
    async getSalonDetails(slug) {
      const d = active().find((x) => x.salon.slug === slug)
      return d ? publicDetails(d) : null
    },
    async getBusy(salonId, date) {
      await wait(150)
      return busyFor(salonId, date)
    },
    async createBooking(input) {
      await wait(400)
      const d = active().find((s) => s.salon.id === input.salonId)
      if (!d) throw new ApiError('salon_unavailable')
      const service = d.services.find((s) => s.id === input.serviceId && s.active)
      if (!service) throw new ApiError('service_unavailable')
      const stylist = d.stylists.find((s) => s.id === input.stylistId && s.active)
      if (!stylist || !stylist.serviceIds.includes(service.id)) throw new ApiError('stylist_unavailable')
      const phone = normalizeBeninPhone(input.customerPhone)
      if (!phone) throw new ApiError('invalid_phone')
      const s = Date.parse(input.startsAt)
      if (s < Date.now() + 30 * 60000) throw new ApiError('too_late')
      const e = s + service.durationMin * 60000
      const { date, minutes } = fromIso(input.startsAt)
      const day = d.hours.find((h) => h.weekday === weekdayOf(date))
      if (!day || minutes < toMinutes(day.opens) || minutes + service.durationMin > toMinutes(day.closes))
        throw new ApiError('outside_opening_hours')
      const clash = busyFor(d.salon.id, date).some(
        (b) => b.stylistId === stylist.id && s < Date.parse(b.end) && Date.parse(b.start) < e,
      )
      if (clash) throw new ApiError('slot_taken')
      const booking: StoredBooking = {
        id: uid(),
        reference: reference(),
        salonId: d.salon.id,
        serviceId: service.id,
        stylistId: stylist.id,
        startsAt: input.startsAt,
        endsAt: new Date(e).toISOString(),
        priceXof: service.priceXof,
        depositXof: depositFor(service.priceXof, d.salon.depositPercent),
        commissionXof: Math.round((service.priceXof * commissionPct(d.salon)) / 100),
        status: 'pending_payment',
        holdExpiresAt: new Date(Date.now() + store().settings.holdMinutes * 60000).toISOString(),
        customerName: input.customerName,
        customerPhone: phone,
        channel: input.channel,
      }
      store().bookings.push(booking)
      store().bookings = store().bookings.slice(-300)
      persist()
      return booking
    },
    async payDeposit(booking) {
      await wait(2200) // le temps de « valider sur le téléphone »
      const b = store().bookings.find((x) => x.id === booking.id)
      if (!b || b.status !== 'pending_payment' || Date.parse(b.holdExpiresAt) < Date.now()) throw new ApiError('hold_expired')
      b.status = 'confirmed'
      persist()
      return { ...b }
    },
  }
}

