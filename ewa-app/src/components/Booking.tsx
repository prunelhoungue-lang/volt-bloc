import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { EwaApi } from '../lib/api'
import { ApiError, type Booking as BookingT, type BusyInterval, type NotifyChannel, type PaymentMethod, type SalonDetails } from '../lib/types'
import { computeSlots, pickStylist, type Slot } from '../lib/slots'
import { depositFor, formatDuration, formatXof } from '../lib/money'
import { formatBeninPhone, normalizeBeninPhone } from '../lib/phone'
import { addDays, fromIso, minutesToHHMM, todayInBenin, weekdayOf } from '../lib/time'
import { useI18n } from '../i18n'

type Step = 'service' | 'stylist' | 'time' | 'details' | 'payment'
const STEPS: Step[] = ['service', 'stylist', 'time', 'details', 'payment']
const DAYS_AHEAD = 14

export function fmtDate(date: string, locale: string, opts: Intl.DateTimeFormatOptions): string {
  const d = new Date(`${date}T12:00:00Z`)
  try {
    return new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }).format(d)
  } catch {
    return new Intl.DateTimeFormat('fr-FR', { ...opts, timeZone: 'UTC' }).format(d)
  }
}

export function Booking({ details, api }: { details: SalonDetails; api: EwaApi }) {
  const { t, tx, lang, locale } = useI18n()
  const { salon, services, stylists, hours } = details
  const today = todayInBenin()

  const [step, setStep] = useState<Step>('service')
  const [serviceId, setServiceId] = useState<string | null>(null)
  const [choice, setChoice] = useState<string | null>(null) // id du coiffeur ou 'any'
  const [date, setDate] = useState(today)
  const [busy, setBusy] = useState<BusyInterval[] | null>(null)
  const [reload, setReload] = useState(0)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [assigned, setAssigned] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [channel, setChannel] = useState<NotifyChannel>('whatsapp')
  const [touched, setTouched] = useState(false)
  const [booking, setBooking] = useState<BookingT | null>(null)
  const [done, setDone] = useState<BookingT | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const rootRef = useRef<HTMLElement | null>(null)
  const firstRender = useRef(true)
  // Sur téléphone, on ramène l'étape en cours à l'écran
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    const r = rootRef.current
    const el = r?.classList.contains('done') ? r : (r?.querySelector('.cur') as HTMLElement | null)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    el?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }, [step, done])

  const service = services.find((s) => s.id === serviceId) ?? null
  const able = stylists.filter((s) => service && s.serviceIds.includes(service.id))
  const stylist = stylists.find((s) => s.id === (assigned ?? choice)) ?? null
  const deposit = service ? depositFor(service.priceXof, salon.depositPercent) : 0

  useEffect(() => {
    if (step !== 'time') return
    let live = true
    setBusy(null)
    api.getBusy(salon.id, date).then((b) => live && setBusy(b)).catch(() => live && setBusy([]))
    return () => { live = false }
  }, [api, salon.id, date, step, reload])

  const slots = useMemo(() => {
    if (!service || !busy || !choice) return []
    const ids = choice === 'any' ? able.map((s) => s.id) : [choice]
    return computeSlots({ date, hours, durationMin: service.durationMin, stylistIds: ids, busy })
  }, [service, busy, choice, date, hours, able])

  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i))
  const isOpen = (d: string) => hours.some((h) => h.weekday === weekdayOf(d))
  const phoneOk = normalizeBeninPhone(phone)
  const nameOk = name.trim().length >= 2

  const go = (s: Step) => { setError(null); setStep(s) }
  const errText = (e: unknown) => t(`err.${e instanceof ApiError ? e.code : 'generic'}`)

  async function confirmDetails() {
    setTouched(true)
    if (!service || !slot || !assigned || !phoneOk || !nameOk) return
    setSending(true)
    setError(null)
    try {
      const b = await api.createBooking({
        salonId: salon.id, serviceId: service.id, stylistId: assigned, startsAt: slot.startsAt,
        customerName: name.trim(), customerPhone: phoneOk, lang, channel,
      })
      setBooking(b)
      go('payment')
    } catch (e) {
      const msg = errText(e)
      if (e instanceof ApiError && ['slot_taken', 'too_late', 'outside_opening_hours'].includes(e.code)) {
        setSlot(null); setAssigned(null); setReload((n) => n + 1); setStep('time')
      }
      setError(msg)
    } finally {
      setSending(false)
    }
  }

  function backToTime(msg: string) {
    setBooking(null); setSlot(null); setAssigned(null); setReload((n) => n + 1); setStep('time'); setError(msg)
  }

  if (done && service && stylist) {
    const when = fromIso(done.startsAt)
    const dateText = fmtDate(when.date, locale, { weekday: 'long', day: 'numeric', month: 'long' })
    const vars = {
      name: name.trim(), salon: salon.name, service: tx(service.name), stylist: stylist.name,
      date: dateText, time: minutesToHHMM(when.minutes), deposit: formatXof(done.depositXof),
      rest: formatXof(done.priceXof - done.depositXof), ref: done.reference,
    }
    return (
      <section className="done" aria-live="polite" ref={(el) => { rootRef.current = el }}>
        <div className="ticket">
          <p className="ok-mark" aria-hidden="true">✓</p>
          <h2>{t('done.title')}</h2>
          <p className="ref"><span>{t('done.ref')}</span><b>{done.reference}</b></p>
          <dl>
            <div><dt>{t('step.service')}</dt><dd>{tx(service.name)}</dd></div>
            <div><dt>{t('step.stylist')}</dt><dd>{stylist.name}</dd></div>
            <div><dt>{t('done.when')}</dt><dd>{dateText}, {vars.time}</dd></div>
            <div><dt>{t('salon.address')}</dt><dd>{salon.address}, {salon.district}, {salon.city}</dd></div>
            <div><dt>{t('done.paid')}</dt><dd className="num">{vars.deposit} ✓</dd></div>
            <div><dt>{t('summary.rest')}</dt><dd className="num">{vars.rest}</dd></div>
          </dl>
        </div>
        <div className="msg">
          <p className="sent">{t('done.sent', { channel: t(`details.${channel}`), phone: formatBeninPhone(phoneOk ?? '') })}</p>
          <p className="msg-label">{t('done.preview')}</p>
          <p className="bubble">{t('done.message', vars)}</p>
          <a className="btn ghost" href="#">{t('done.again')}</a>
        </div>
      </section>
    )
  }

  const value: Record<Step, ReactNode> = {
    service: service && `${tx(service.name)} · ${formatXof(service.priceXof)}`,
    stylist: choice && (choice === 'any' ? t('book.anyStylist') : stylist?.name),
    time: slot && `${fmtDate(date, locale, { weekday: 'short', day: 'numeric', month: 'short' })}, ${minutesToHHMM(slot.minutes)}${choice === 'any' && stylist ? ` · ${stylist.name}` : ''}`,
    details: step === 'payment' && `${name.trim()} · ${formatBeninPhone(phoneOk ?? '')}`,
    payment: null,
  }
  const current = STEPS.indexOf(step)
  const groups: [string, (m: number) => boolean][] = [
    ['book.morning', (m) => m < 720], ['book.afternoon', (m) => m >= 720 && m < 1020], ['book.evening', (m) => m >= 1020],
  ]

  return (
    <div className="booking" ref={(el) => { rootRef.current = el }}>
      <ol className="steps">
        {STEPS.map((s, i) => (
          <li key={s} className={i === current ? 'cur' : i < current ? 'past' : 'next'}>
            <div className="step-head">
              <span className="n">{i + 1}</span>
              <span className="lbl">{t(`step.${s}`)}</span>
              {i < current && <span className="val">{value[s]}</span>}
              {i < current && step !== 'payment' && (
                <button type="button" className="link" onClick={() => go(s)}>{t('book.change')}</button>
              )}
            </div>

            {i === current && s === 'service' && (
              <div className="step-body">
                <h3>{t('book.chooseService')}</h3>
                <ul className="options">
                  {services.map((x) => (
                    <li key={x.id}>
                      <button type="button" className="opt" aria-pressed={x.id === serviceId}
                        onClick={() => { setServiceId(x.id); setChoice(null); setSlot(null); setAssigned(null); go('stylist') }}>
                        <span className="opt-main"><b>{tx(x.name)}</b><small>{t(`cat.${x.category}`)} · {formatDuration(x.durationMin)}</small></span>
                        <span className="num">{formatXof(x.priceXof)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {i === current && s === 'stylist' && (
              <div className="step-body">
                <h3>{t('book.chooseStylist')}</h3>
                <ul className="options people">
                  {able.length > 1 && (
                    <li>
                      <button type="button" className="opt" aria-pressed={choice === 'any'}
                        onClick={() => { setChoice('any'); setSlot(null); setAssigned(null); go('time') }}>
                        <span className="avatar any" aria-hidden="true">✦</span>
                        <span className="opt-main"><b>{t('book.anyStylist')}</b><small>{t('book.anyStylistHint')}</small></span>
                      </button>
                    </li>
                  )}
                  {able.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="opt" aria-pressed={choice === p.id}
                        onClick={() => { setChoice(p.id); setSlot(null); setAssigned(null); go('time') }}>
                        <span className="avatar" aria-hidden="true">{p.name.slice(0, 1)}</span>
                        <span className="opt-main"><b>{p.name}</b><small>{tx(p.specialty)}</small></span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {i === current && s === 'time' && (
              <div className="step-body">
                <h3>{t('book.chooseTime')}</h3>
                {error && <p className="error" role="alert">{error}</p>}
                <div className="days" role="listbox" aria-label={t('step.time')}>
                  {days.map((d, k) => (
                    <button key={d} type="button" role="option" aria-selected={d === date} disabled={!isOpen(d)}
                      className="day" onClick={() => { setDate(d); setSlot(null) }}>
                      <small>{k === 0 ? t('book.today') : k === 1 ? t('book.tomorrow') : fmtDate(d, locale, { weekday: 'short' })}</small>
                      <b>{fmtDate(d, locale, { day: 'numeric' })}</b>
                      <small>{fmtDate(d, locale, { month: 'short' })}</small>
                    </button>
                  ))}
                </div>
                {!isOpen(date) ? (
                  <p className="empty">{t('book.closedDay')}</p>
                ) : busy === null ? (
                  <p className="empty">{t('common.loading')}</p>
                ) : slots.length === 0 ? (
                  <p className="empty">{t('book.noSlots')}</p>
                ) : (
                  groups.map(([label, test]) => {
                    const g = slots.filter((x) => test(x.minutes))
                    if (!g.length) return null
                    return (
                      <div key={label} className="slot-group">
                        <p className="slot-label">{t(label)}</p>
                        <div className="slots">
                          {g.map((x) => (
                            <button key={x.startsAt} type="button" className="slot" aria-pressed={slot?.startsAt === x.startsAt}
                              onClick={() => {
                                setSlot(x)
                                setAssigned(choice === 'any' ? pickStylist(x.freeStylistIds, busy) : choice)
                                go('details')
                              }}>
                              {minutesToHHMM(x.minutes)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            )}

            {i === current && s === 'details' && (
              <form className="step-body form" noValidate onSubmit={(e) => { e.preventDefault(); confirmDetails() }}>
                <label htmlFor="name">{t('details.name')}</label>
                <input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
                {touched && !nameOk && <p className="error">{t('details.nameError')}</p>}
                <label htmlFor="phone">{t('details.phone')}</label>
                <div className="phone">
                  <span>+229</span>
                  <input id="phone" type="tel" inputMode="tel" autoComplete="tel-national" value={phone}
                    onChange={(e) => setPhone(e.target.value)} placeholder="01 97 12 34 56" />
                </div>
                <p className={touched && !phoneOk ? 'error' : 'hint'}>{touched && !phoneOk ? t('details.phoneError') : t('details.phoneHint')}</p>
                <fieldset>
                  <legend>{t('details.channel')}</legend>
                  <div className="seg">
                    {(['whatsapp', 'sms'] as NotifyChannel[]).map((c) => (
                      <button key={c} type="button" aria-pressed={channel === c} onClick={() => setChannel(c)}>{t(`details.${c}`)}</button>
                    ))}
                  </div>
                </fieldset>
                {error && <p className="error" role="alert">{error}</p>}
                <button className="btn" type="submit" disabled={sending}>{sending ? t('common.loading') : t('details.continue')}</button>
              </form>
            )}

            {i === current && s === 'payment' && booking && (
              <Payment api={api} booking={booking} defaultPhone={phone} error={error}
                onPaid={(b) => setDone(b)} onExpired={() => backToTime(t('err.hold_expired'))} onError={(e) => setError(errText(e))} />
            )}
          </li>
        ))}
      </ol>

      <aside className="summary" aria-label={t('summary.title')}>
        <h3>{t('summary.title')}</h3>
        {!service ? (
          <p className="muted">{t('summary.empty')}</p>
        ) : (
          <>
            <p className="sum-service"><b>{tx(service.name)}</b><span>{formatDuration(service.durationMin)}{stylist ? ` · ${t('summary.with', { name: stylist.name })}` : ''}</span></p>
            {slot && <p className="sum-when">{fmtDate(date, locale, { weekday: 'long', day: 'numeric', month: 'long' })}, {minutesToHHMM(slot.minutes)}</p>}
            <table className="sum-money">
              <tbody>
                <tr><th>{t('summary.total')}</th><td>{formatXof(service.priceXof)}</td></tr>
                <tr className="hl"><th>{t('summary.deposit')}</th><td>{formatXof(deposit)}</td></tr>
                <tr><th>{t('summary.rest')}</th><td>{formatXof(service.priceXof - deposit)}</td></tr>
              </tbody>
            </table>
            <p className="muted small">{t('summary.depositWhy')}</p>
          </>
        )}
      </aside>
    </div>
  )
}

function Payment({ api, booking, defaultPhone, error, onPaid, onExpired, onError }: {
  api: EwaApi; booking: BookingT; defaultPhone: string; error: string | null
  onPaid: (b: BookingT) => void; onExpired: () => void; onError: (e: unknown) => void
}) {
  const { t } = useI18n()
  const [method, setMethod] = useState<PaymentMethod>('mtn')
  const [payer, setPayer] = useState(defaultPhone)
  const [paying, setPaying] = useState(false)
  const [left, setLeft] = useState(() => Date.parse(booking.holdExpiresAt) - Date.now())

  useEffect(() => {
    const id = setInterval(() => {
      const ms = Date.parse(booking.holdExpiresAt) - Date.now()
      setLeft(ms)
      if (ms <= 0) { clearInterval(id); onExpired() }
    }, 1000)
    return () => clearInterval(id)
  }, [booking.holdExpiresAt, onExpired])

  const payerOk = method === 'card' || normalizeBeninPhone(payer)
  const mm = Math.max(0, Math.floor(left / 60000))
  const ss = Math.max(0, Math.floor((left % 60000) / 1000))

  async function pay() {
    if (!payerOk) return
    setPaying(true)
    try {
      onPaid(await api.payDeposit(booking, method, normalizeBeninPhone(payer) ?? ''))
    } catch (e) {
      if (e instanceof ApiError && e.code === 'hold_expired') onExpired()
      else onError(e)
      setPaying(false)
    }
  }

  return (
    <div className="step-body pay">
      <p className="hold">{t('pay.hold', { time: `${mm}:${String(ss).padStart(2, '0')}` })}</p>
      <p className="label">{t('pay.method')}</p>
      <div className="methods">
        {(['mtn', 'moov', 'celtiis', 'card'] as PaymentMethod[]).map((m) => (
          <button key={m} type="button" className={`method m-${m}`} aria-pressed={method === m} onClick={() => setMethod(m)} disabled={paying}>
            {t(`pay.${m}`)}
          </button>
        ))}
      </div>
      {method !== 'card' && (
        <>
          <label htmlFor="payer">{t('pay.number')}</label>
          <div className="phone">
            <span>+229</span>
            <input id="payer" type="tel" inputMode="tel" value={payer} onChange={(e) => setPayer(e.target.value)} disabled={paying} />
          </div>
          {!payerOk && <p className="error">{t('details.phoneError')}</p>}
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="btn pay-btn" onClick={pay} disabled={paying || !payerOk}>
        {paying ? t('pay.processing') : t('pay.button', { amount: formatXof(booking.depositXof) })}
      </button>
      {paying && <div className="progress" aria-hidden="true"><span /></div>}
      {api.mode === 'demo' && <p className="muted small">{t('pay.simulated')}</p>}
    </div>
  )
}
