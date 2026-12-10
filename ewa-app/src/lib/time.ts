// Le Bénin est en UTC+1 toute l'année (pas d'heure d'été).
export const BENIN_OFFSET_MIN = 60
export const TIME_ZONE = 'Africa/Porto-Novo'

/** "YYYY-MM-DD" du jour au Bénin. */
export function todayInBenin(now: Date = new Date()): string {
  return new Date(now.getTime() + BENIN_OFFSET_MIN * 60000).toISOString().slice(0, 10)
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function minutesToHHMM(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

/** Date + minutes locales → ISO avec le décalage du Bénin. */
export function beninIso(date: string, minutes: number): string {
  return `${date}T${minutesToHHMM(minutes)}:00+01:00`
}

/** ISO → { date, minutes } à l'heure du Bénin. */
export function fromIso(iso: string): { date: string; minutes: number } {
  const local = new Date(new Date(iso).getTime() + BENIN_OFFSET_MIN * 60000)
  return { date: local.toISOString().slice(0, 10), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() }
}
