import { describe, expect, it } from 'vitest'
import { computeSlots, pickStylist } from './slots'
import { depositFor, formatXof } from './money'
import { normalizeBeninPhone } from './phone'
import { beninIso, fromIso, todayInBenin } from './time'

const hours = [{ weekday: 2, opens: '08:00', closes: '12:00' }] // mardi
const date = '2026-12-15' // un mardi
const now = new Date('2026-12-14T12:00:00+01:00')

describe('créneaux', () => {
  it('respecte les horaires et la durée du service', () => {
    const s = computeSlots({ date, hours, durationMin: 90, stylistIds: ['a'], busy: [], now })
    expect(s[0].startsAt).toBe('2026-12-15T08:00:00+01:00')
    expect(s.at(-1)!.minutes).toBe(10 * 60 + 30) // 10:30 + 1h30 = 12:00
  })
  it('exclut les créneaux qui chevauchent un rendez-vous', () => {
    const busy = [{ stylistId: 'a', start: beninIso(date, 540), end: beninIso(date, 600) }] // 9h-10h
    const s = computeSlots({ date, hours, durationMin: 60, stylistIds: ['a'], busy, now }).map((x) => x.minutes)
    expect(s).toEqual([480, 600, 630, 660])
  })
  it('« peu importe » garde le créneau si un autre coiffeur est libre', () => {
    const busy = [{ stylistId: 'a', start: beninIso(date, 480), end: beninIso(date, 720) }]
    const s = computeSlots({ date, hours, durationMin: 60, stylistIds: ['a', 'b'], busy, now })
    expect(s[0].freeStylistIds).toEqual(['b'])
    expect(pickStylist(['a', 'b'], busy)).toBe('b')
  })
  it('jour fermé = aucun créneau', () => {
    expect(computeSlots({ date: '2026-12-16', hours, durationMin: 30, stylistIds: ['a'], busy: [], now })).toEqual([])
  })
  it('pas de créneau dans moins d\'une heure', () => {
    const s = computeSlots({ date, hours, durationMin: 30, stylistIds: ['a'], busy: [], now: new Date('2026-12-15T09:10:00+01:00') })
    expect(s[0].minutes).toBe(10 * 60 + 30)
  })
})

describe('argent et téléphone', () => {
  it('acompte arrondi à la centaine supérieure', () => {
    expect(depositFor(15000, 30)).toBe(4500)
    expect(depositFor(2500, 30)).toBe(800)
    expect(depositFor(700, 25)).toBe(200)
  })
  it('format FCFA', () => {
    expect(formatXof(15000)).toBe('15 000 FCFA')
  })
  it('numéros béninois', () => {
    expect(normalizeBeninPhone('01 97 12 34 56')).toBe('+2290197123456')
    expect(normalizeBeninPhone('+229 01 97 12 34 56')).toBe('+2290197123456')
    expect(normalizeBeninPhone('97 12 34 56')).toBe('+2290197123456')
    expect(normalizeBeninPhone('02 97 12 34 56')).toBeNull()
    expect(normalizeBeninPhone('123')).toBeNull()
  })
  it('fuseau du Bénin', () => {
    expect(todayInBenin(new Date('2026-12-14T23:30:00Z'))).toBe('2026-12-15')
    expect(fromIso('2026-12-15T09:00:00Z')).toEqual({ date: '2026-12-15', minutes: 600 })
  })
})
