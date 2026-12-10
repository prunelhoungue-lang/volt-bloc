import type { BusyInterval, OpeningHours } from './types'
import { beninIso, toMinutes, weekdayOf } from './time'

export interface Slot {
  minutes: number // minutes depuis minuit, heure du Bénin
  startsAt: string // ISO
  freeStylistIds: string[]
}

export interface SlotQuery {
  date: string
  hours: OpeningHours[]
  durationMin: number
  stylistIds: string[] // coiffeurs possibles (un seul si le client a choisi)
  busy: BusyInterval[]
  now?: Date
  stepMin?: number
  minLeadMin?: number // délai minimum avant un rendez-vous
}

/**
 * Créneaux où au moins un coiffeur est libre pendant toute la durée du service,
 * à l'intérieur des horaires d'ouverture. Même règle que la fonction SQL create_booking.
 */
export function computeSlots(q: SlotQuery): Slot[] {
  const day = q.hours.find((h) => h.weekday === weekdayOf(q.date))
  if (!day || q.stylistIds.length === 0) return []
  const step = q.stepMin ?? 30
  const earliest = (q.now ?? new Date()).getTime() + (q.minLeadMin ?? 60) * 60000
  const open = toMinutes(day.opens)
  const close = toMinutes(day.closes)
  const busyByStylist = new Map<string, [number, number][]>()
  for (const b of q.busy) {
    const list = busyByStylist.get(b.stylistId) ?? []
    list.push([Date.parse(b.start), Date.parse(b.end)])
    busyByStylist.set(b.stylistId, list)
  }
  const slots: Slot[] = []
  for (let m = open; m + q.durationMin <= close; m += step) {
    const startsAt = beninIso(q.date, m)
    const s = Date.parse(startsAt)
    if (s < earliest) continue
    const e = s + q.durationMin * 60000
    const free = q.stylistIds.filter((id) =>
      (busyByStylist.get(id) ?? []).every(([bs, be]) => !(s < be && bs < e)),
    )
    if (free.length) slots.push({ minutes: m, startsAt, freeStylistIds: free })
  }
  return slots
}

/** Pour « peu importe », on donne le créneau au coiffeur le moins chargé ce jour-là. */
export function pickStylist(freeIds: string[], busy: BusyInterval[]): string {
  const load = (id: string) => busy.filter((b) => b.stylistId === id).length
  return [...freeIds].sort((a, b) => load(a) - load(b))[0]
}
