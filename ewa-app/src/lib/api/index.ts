import type {
  Booking, BookingInput, BookingRow, BookingStatus, BusyInterval, Catalog, ManagedSalon, ManagedService,
  ManagedStylist, NewSalon, OpeningHours, PaymentMethod, PlatformSettings, ProSession, SalonDetails, SalonPatch,
  SalonStatus, SalonSummary,
} from '../types'

/** Espace salon (gérant) et espace administrateur. Toutes les vérifications de droits sont faites côté serveur. */
export interface ProApi {
  getSession(): Promise<ProSession | null>
  signIn(email: string, password: string): Promise<ProSession>
  /** Renvoie 'confirm_email' si Supabase demande de confirmer l'adresse e-mail. */
  signUp(email: string, password: string): Promise<ProSession | 'confirm_email'>
  signOut(): Promise<void>
  /** Gérant : ses salons. Administrateur : tous les salons. */
  mySalons(): Promise<ManagedSalon[]>
  registerSalon(input: NewSalon): Promise<ManagedSalon>
  updateSalon(id: string, patch: SalonPatch): Promise<void>
  getCatalog(salonId: string): Promise<Catalog>
  /** id vide = nouveau service */
  saveService(service: ManagedService): Promise<ManagedService>
  saveStylist(stylist: ManagedStylist): Promise<void>
  saveHours(salonId: string, hours: OpeningHours[]): Promise<void>
  /** from/to : ISO. salonId vide = tous les salons visibles (administrateur). */
  listBookings(q: { salonId?: string; from: string; to: string }): Promise<BookingRow[]>
  setBookingStatus(id: string, status: BookingStatus): Promise<void>
  setSalonAdmin(id: string, patch: { status?: SalonStatus; commissionPercent?: number | null }): Promise<void>
  getSettings(): Promise<PlatformSettings>
  saveSettings(s: PlatformSettings): Promise<void>
}

/** Tout ce dont l'interface a besoin. Deux versions : démo (navigateur) et Supabase (production). */
export interface EwaApi {
  mode: 'demo' | 'supabase'
  listSalons(): Promise<SalonSummary[]>
  getSalonDetails(slug: string): Promise<SalonDetails | null>
  /** Plages déjà occupées (sans aucune donnée client) pour un salon et un jour. */
  getBusy(salonId: string, date: string): Promise<BusyInterval[]>
  /** Crée la réservation et bloque le créneau le temps du paiement. */
  createBooking(input: BookingInput): Promise<Booking>
  /** Étape 1 : paiement simulé. Étape 3 : FedaPay ou KKiaPay. */
  payDeposit(booking: Booking, method: PaymentMethod, payerPhone: string): Promise<Booking>
  pro: ProApi
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

let instance: Promise<EwaApi> | null = null

export function getApi(): Promise<EwaApi> {
  instance ??= url && key
    ? import('./supabase').then((m) => m.createSupabaseApi(url, key))
    : import('./demo').then((m) => m.createDemoApi())
  return instance
}
