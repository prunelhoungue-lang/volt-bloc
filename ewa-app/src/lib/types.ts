export type Lang = 'fr' | 'en' | 'fon' | 'yo'
export const LANGS: Lang[] = ['fr', 'en', 'fon', 'yo']

/** Texte traduit. Le français est obligatoire : il sert de repli. */
export type I18nText = { fr: string } & Partial<Record<Lang, string>>

export type ServiceCategory =
  | 'tresses' | 'nattes' | 'tissage' | 'coupe' | 'coloration' | 'soins' | 'barbe' | 'enfants'

export interface Salon {
  id: string
  slug: string
  name: string
  city: string
  district: string
  address: string
  phone: string
  description: I18nText
  depositPercent: number
  coverSeed: number
}

/** weekday : 0 = dimanche … 6 = samedi. Heures locales du Bénin (UTC+1). */
export interface OpeningHours {
  weekday: number
  opens: string // "08:00"
  closes: string // "20:00"
}

export interface Service {
  id: string
  salonId: string
  category: ServiceCategory
  name: I18nText
  durationMin: number
  priceXof: number
}

export interface Stylist {
  id: string
  salonId: string
  name: string
  specialty: I18nText
  serviceIds: string[]
}

export interface SalonSummary extends Salon {
  minPriceXof: number
  categories: ServiceCategory[]
}

export interface SalonDetails {
  salon: Salon
  hours: OpeningHours[]
  services: Service[]
  stylists: Stylist[]
}

export interface BusyInterval {
  stylistId: string
  start: string // ISO
  end: string // ISO
}

export type NotifyChannel = 'whatsapp' | 'sms'
export type PaymentMethod = 'mtn' | 'moov' | 'celtiis' | 'card'

export interface BookingInput {
  salonId: string
  serviceId: string
  stylistId: string
  startsAt: string // ISO
  customerName: string
  customerPhone: string // +229XXXXXXXXXX
  lang: Lang
  channel: NotifyChannel
}

export interface Booking {
  id: string
  reference: string
  salonId: string
  serviceId: string
  stylistId: string
  startsAt: string
  endsAt: string
  priceXof: number
  depositXof: number
  status: BookingStatus
  holdExpiresAt: string
}

export type BookingStatus = 'pending_payment' | 'confirmed' | 'cancelled' | 'expired' | 'completed' | 'no_show'
export type SalonStatus = 'pending' | 'active' | 'suspended'

// ---------- Espace salon et administrateur (étape 2) ----------

export interface ProSession {
  userId: string
  email: string
  isAdmin: boolean
}

export interface ManagedSalon extends Salon {
  status: SalonStatus
  commissionPercent: number | null // vide = commission par défaut de la plateforme
}

export type SalonPatch = Partial<Pick<Salon, 'name' | 'district' | 'address' | 'phone' | 'description' | 'depositPercent'>>

export interface NewSalon {
  name: string
  city: string
  district: string
  address: string
  phone: string // +229XXXXXXXXXX ou vide
}

export interface ManagedService extends Service {
  active: boolean
}

export interface ManagedStylist extends Stylist {
  active: boolean
}

export interface Catalog {
  hours: OpeningHours[]
  services: ManagedService[]
  stylists: ManagedStylist[]
}

/** Une réservation vue par le salon ou l'administrateur. */
export interface BookingRow {
  id: string
  reference: string
  salonId: string
  salonName: string
  serviceName: I18nText
  stylistName: string
  customerName: string
  customerPhone: string
  channel: NotifyChannel
  startsAt: string
  endsAt: string
  priceXof: number
  depositXof: number
  commissionXof: number
  status: BookingStatus
}

export interface PlatformSettings {
  commissionPercent: number
  holdMinutes: number
  simulatedPayments: boolean
}

/** Codes d'erreur renvoyés par l'API (mêmes codes côté Supabase). */
export type ApiErrorCode =
  | 'slot_taken' | 'hold_expired' | 'outside_opening_hours' | 'too_late'
  | 'salon_unavailable' | 'service_unavailable' | 'stylist_unavailable' | 'invalid_phone' | 'generic'
  | 'bad_credentials' | 'weak_password' | 'email_taken' | 'forbidden' | 'invalid_input' | 'invalid_transition' | 'in_use'

export class ApiError extends Error {
  constructor(public code: ApiErrorCode, message?: string) {
    super(message ?? code)
  }
}
