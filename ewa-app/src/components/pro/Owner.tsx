import { useCallback, useEffect, useMemo, useState } from 'react'
import type { EwaApi } from '../../lib/api'
import type {
  BookingRow, BookingStatus, Catalog, ManagedSalon, ManagedService, ManagedStylist, OpeningHours, ServiceCategory,
} from '../../lib/types'
import { formatDuration, formatXof } from '../../lib/money'
import { formatBeninPhone, normalizeBeninPhone } from '../../lib/phone'
import { addDays, beninIso, fromIso, minutesToHHMM, todayInBenin, toMinutes } from '../../lib/time'
import { useI18n } from '../../i18n'
import { fmtDate } from '../Booking'
import { I18nField, Kpi, StatusBadge, Tabs, useSaver } from './ui'

const CATEGORIES: ServiceCategory[] = ['tresses', 'nattes', 'tissage', 'coupe', 'coloration', 'soins', 'barbe', 'enfants']
const PAID: BookingStatus[] = ['confirmed', 'completed', 'no_show']
type Tab = 'agenda' | 'services' | 'stylists' | 'hours' | 'salon'

export function Owner({ api }: { api: EwaApi }) {
  const { t } = useI18n()
  const [salons, setSalons] = useState<ManagedSalon[] | null>(null)
  const [salonId, setSalonId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('agenda')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    const list = await api.pro.mySalons()
    setSalons(list)
    setSalonId((cur) => (cur && list.some((s) => s.id === cur) ? cur : list[0]?.id ?? null))
  }, [api])
  useEffect(() => { load() }, [load])

  if (!salons) return <p className="empty">{t('common.loading')}</p>
  if (!salons.length || adding)
    return <RegisterSalon api={api} onDone={async (id) => { setAdding(false); await load(); setSalonId(id); setTab('services') }}
      onCancel={salons.length ? () => setAdding(false) : undefined} />

  const salon = salons.find((s) => s.id === salonId) ?? salons[0]
  return (
    <div className="owner">
      <div className="owner-head">
        <div>
          <h1>{salon.name}</h1>
          <p className="muted">{salon.district ? `${salon.district}, ` : ''}{salon.city} · <StatusBadge status={salon.status} /></p>
        </div>
        <div className="row">
          {salons.length > 1 && (
            <select aria-label={t('pro.chooseSalon')} value={salon.id} onChange={(e) => setSalonId(e.target.value)}>
              {salons.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          {salon.status === 'active' && <a className="btn ghost" href={`#salon-${salon.slug}`}>{t('pro.viewPage')}</a>}
          <button type="button" className="btn ghost" onClick={() => setAdding(true)}>{t('pro.addSalon')}</button>
        </div>
      </div>
      {salon.status === 'pending' && <p className="notice">{t('pro.pendingNotice')}</p>}
      {salon.status === 'suspended' && <p className="notice warn">{t('pro.suspendedNotice')}</p>}
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        ['agenda', t('pro.tab.agenda')], ['services', t('pro.tab.services')], ['stylists', t('pro.tab.stylists')],
        ['hours', t('pro.tab.hours')], ['salon', t('pro.tab.salon')],
      ]} />
      {tab === 'agenda' && <Agenda api={api} salon={salon} key={`a${salon.id}`} />}
      {tab !== 'agenda' && tab !== 'salon' && <CatalogTabs api={api} salonId={salon.id} tab={tab} key={`c${salon.id}`} />}
      {tab === 'salon' && <SalonInfo api={api} salon={salon} onSaved={load} key={`s${salon.id}`} />}
    </div>
  )
}

// ---------- Agenda ----------

function Agenda({ api, salon }: { api: EwaApi; salon: ManagedSalon }) {
  const { t, tx, locale } = useI18n()
  const today = todayInBenin()
  const [date, setDate] = useState(today)
  const [day, setDay] = useState<BookingRow[] | null>(null)
  const [month, setMonth] = useState<BookingRow[] | null>(null)
  const [stylist, setStylist] = useState('')
  const [confirming, setConfirming] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const monthStart = `${date.slice(0, 7)}-01`
  const nextMonth = addDays(`${date.slice(0, 7)}-28`, 4).slice(0, 7) + '-01'

  useEffect(() => {
    let live = true
    setDay(null)
    api.pro.listBookings({ salonId: salon.id, from: beninIso(date, 0), to: beninIso(addDays(date, 1), 0) })
      .then((r) => live && setDay(r)).catch(() => live && setDay([]))
    return () => { live = false }
  }, [api, salon.id, date, reload])
  useEffect(() => {
    let live = true
    api.pro.listBookings({ salonId: salon.id, from: beninIso(monthStart, 0), to: beninIso(nextMonth, 0) })
      .then((r) => live && setMonth(r)).catch(() => live && setMonth([]))
    return () => { live = false }
  }, [api, salon.id, monthStart, nextMonth, reload])

  const visible = (day ?? []).filter((b) => b.status !== 'expired')
    .filter((b) => !stylist || b.stylistName === stylist)
  const stylists = [...new Set((day ?? []).map((b) => b.stylistName))].sort()
  const paidDay = (day ?? []).filter((b) => PAID.includes(b.status))
  const paidMonth = (month ?? []).filter((b) => PAID.includes(b.status))
  const sum = (rows: BookingRow[], f: (b: BookingRow) => number) => rows.reduce((a, b) => a + f(b), 0)

  async function change(id: string, status: BookingStatus) {
    setConfirming(null)
    await api.pro.setBookingStatus(id, status)
    setReload((n) => n + 1)
  }

  return (
    <section className="pro-section">
      <div className="kpis">
        <Kpi label={t('pro.kpi.dayCount')} value={paidDay.length} sub={fmtDate(date, locale, { weekday: 'long', day: 'numeric', month: 'long' })} />
        <Kpi label={t('pro.kpi.dayRevenue')} value={formatXof(sum(paidDay, (b) => b.priceXof))} />
        <Kpi label={t('pro.kpi.monthCount')} value={month ? paidMonth.length : '…'} sub={fmtDate(monthStart, locale, { month: 'long', year: 'numeric' })} />
        <Kpi label={t('pro.kpi.monthDeposits')} value={month ? formatXof(sum(paidMonth, (b) => b.depositXof - b.commissionXof)) : '…'}
          sub={t('pro.kpi.afterCommission', { amount: formatXof(sum(paidMonth, (b) => b.commissionXof)) })} />
      </div>

      <div className="agenda-bar">
        <button type="button" className="icon-btn" aria-label={t('pro.prevDay')} onClick={() => setDate(addDays(date, -1))}>‹</button>
        <input type="date" aria-label={t('step.time')} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button type="button" className="icon-btn" aria-label={t('pro.nextDay')} onClick={() => setDate(addDays(date, 1))}>›</button>
        {date !== today && <button type="button" className="link" onClick={() => setDate(today)}>{t('book.today')}</button>}
        {stylists.length > 1 && (
          <select aria-label={t('step.stylist')} value={stylist} onChange={(e) => setStylist(e.target.value)}>
            <option value="">{t('pro.allStylists')}</option>
            {stylists.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        )}
      </div>

      {day === null ? <p className="empty">{t('common.loading')}</p> : visible.length === 0 ? (
        <p className="empty">{t('pro.noBookings')}</p>
      ) : (
        <ul className="agenda">
          {visible.map((b) => {
            const s = fromIso(b.startsAt).minutes
            const e = fromIso(b.endsAt).minutes
            return (
              <li key={b.id} className={`appt s-${b.status}`}>
                <div className="appt-time"><b>{minutesToHHMM(s)}</b><span>{minutesToHHMM(e)}</span></div>
                <div className="appt-main">
                  <p className="appt-title"><b>{b.customerName}</b> · {tx(b.serviceName)}</p>
                  <p className="muted small">
                    {t('summary.with', { name: b.stylistName })} · <a href={`tel:${b.customerPhone}`}>{formatBeninPhone(b.customerPhone)}</a> · {b.reference}
                  </p>
                  <p className="small">{t('summary.total')} <b className="num">{formatXof(b.priceXof)}</b> · {t('pro.depositPaid')} <b className="num">{formatXof(b.depositXof)}</b> · {t('summary.rest')} <b className="num">{formatXof(b.priceXof - b.depositXof)}</b></p>
                </div>
                <div className="appt-side">
                  <StatusBadge status={b.status} />
                  {b.status === 'confirmed' && (
                    <div className="row">
                      <button type="button" className="mini ok" onClick={() => change(b.id, 'completed')}>{t('pro.markDone')}</button>
                      <button type="button" className="mini" onClick={() => change(b.id, 'no_show')}>{t('pro.markNoShow')}</button>
                      {confirming === b.id ? (
                        <>
                          <button type="button" className="mini danger" onClick={() => change(b.id, 'cancelled')}>{t('pro.confirmCancel')}</button>
                          <button type="button" className="mini" onClick={() => setConfirming(null)}>{t('common.back')}</button>
                        </>
                      ) : <button type="button" className="mini" onClick={() => setConfirming(b.id)}>{t('pro.cancel')}</button>}
                    </div>
                  )}
                  {(b.status === 'completed' || b.status === 'no_show') && (
                    <button type="button" className="link small" onClick={() => change(b.id, 'confirmed')}>{t('pro.undo')}</button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// ---------- Services, coiffeurs, horaires ----------

function CatalogTabs({ api, salonId, tab }: { api: EwaApi; salonId: string; tab: 'services' | 'stylists' | 'hours' }) {
  const { t } = useI18n()
  const [cat, setCat] = useState<Catalog | null>(null)
  const load = useCallback(() => api.pro.getCatalog(salonId).then(setCat), [api, salonId])
  useEffect(() => { load() }, [load])
  if (!cat) return <p className="empty">{t('common.loading')}</p>
  if (tab === 'services') return <Services api={api} salonId={salonId} cat={cat} reload={load} />
  if (tab === 'stylists') return <Stylists api={api} salonId={salonId} cat={cat} reload={load} />
  return <Hours api={api} salonId={salonId} hours={cat.hours} reload={load} />
}

const DURATIONS = [15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 420, 480]

function Services({ api, salonId, cat, reload }: { api: EwaApi; salonId: string; cat: Catalog; reload: () => void }) {
  const { t, tx } = useI18n()
  const [edit, setEdit] = useState<ManagedService | null>(null)
  const blank: ManagedService = { id: '', salonId, category: 'tresses', name: { fr: '' }, durationMin: 60, priceXof: 0, active: true }
  const saver = useSaver()

  return (
    <section className="pro-section">
      <div className="section-head">
        <p className="muted">{t('pro.servicesLead')}</p>
        <button type="button" className="btn" onClick={() => setEdit(blank)}>{t('pro.addService')}</button>
      </div>
      {edit && (
        <form className="panel form-grid" noValidate onSubmit={async (e) => {
          e.preventDefault()
          if (await saver.run(() => api.pro.saveService(edit))) { setEdit(null); reload() }
        }}>
          <I18nField id="sv-name" label={t('pro.serviceName')} value={edit.name} onChange={(name) => setEdit({ ...edit, name })} />
          <div className="fields">
            <div>
              <label htmlFor="sv-cat">{t('pro.category')}</label>
              <select id="sv-cat" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as ServiceCategory })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sv-dur">{t('pro.duration')}</label>
              <select id="sv-dur" value={edit.durationMin} onChange={(e) => setEdit({ ...edit, durationMin: Number(e.target.value) })}>
                {[...new Set([...DURATIONS, edit.durationMin])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{formatDuration(d)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sv-price">{t('pro.price')}</label>
              <div className="phone"><input id="sv-price" type="number" inputMode="numeric" min={0} step={100} value={edit.priceXof}
                onChange={(e) => setEdit({ ...edit, priceXof: Math.max(0, Math.round(Number(e.target.value))) })} /><span>FCFA</span></div>
            </div>
          </div>
          <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> {t('pro.visibleToClients')}</label>
          {saver.note}
          <div className="row">
            <button className="btn" type="submit" disabled={saver.busy || !edit.name.fr.trim()}>{t('pro.save')}</button>
            <button className="btn ghost" type="button" onClick={() => setEdit(null)}>{t('common.back')}</button>
          </div>
        </form>
      )}
      {cat.services.length === 0 ? <p className="empty">{t('pro.noServices')}</p> : (
        <div className="scroll">
          <table className="ptable stack">
            <thead><tr><th>{t('step.service')}</th><th>{t('pro.category')}</th><th>{t('pro.duration')}</th><th className="r">{t('pro.price')}</th><th>{t('pro.state')}</th><th></th></tr></thead>
            <tbody>
              {cat.services.map((s) => (
                <tr key={s.id} className={s.active ? '' : 'off'}>
                  <td data-l={t('step.service')}><b>{tx(s.name)}</b></td>
                  <td data-l={t('pro.category')}>{t(`cat.${s.category}`)}</td>
                  <td data-l={t('pro.duration')} className="num">{formatDuration(s.durationMin)}</td>
                  <td data-l={t('pro.price')} className="r num">{formatXof(s.priceXof)}</td>
                  <td data-l={t('pro.state')}>{s.active ? t('pro.visible') : t('pro.hidden')}</td>
                  <td><button type="button" className="mini" onClick={() => setEdit({ ...s })}>{t('pro.edit')}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Stylists({ api, salonId, cat, reload }: { api: EwaApi; salonId: string; cat: Catalog; reload: () => void }) {
  const { t, tx } = useI18n()
  const [edit, setEdit] = useState<ManagedStylist | null>(null)
  const saver = useSaver()
  const blank: ManagedStylist = { id: '', salonId, name: '', specialty: { fr: '' }, serviceIds: [], active: true }
  const toggle = (id: string) => edit && setEdit({
    ...edit, serviceIds: edit.serviceIds.includes(id) ? edit.serviceIds.filter((x) => x !== id) : [...edit.serviceIds, id],
  })

  return (
    <section className="pro-section">
      <div className="section-head">
        <p className="muted">{t('pro.stylistsLead')}</p>
        <button type="button" className="btn" onClick={() => setEdit(blank)} disabled={!cat.services.length}>{t('pro.addStylist')}</button>
      </div>
      {!cat.services.length && <p className="notice">{t('pro.servicesFirst')}</p>}
      {edit && (
        <form className="panel form-grid" noValidate onSubmit={async (e) => {
          e.preventDefault()
          if (await saver.run(() => api.pro.saveStylist(edit))) { setEdit(null); reload() }
        }}>
          <div>
            <label htmlFor="st-name">{t('pro.stylistName')}</label>
            <input id="st-name" value={edit.name} maxLength={60} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
          </div>
          <I18nField id="st-spec" label={t('pro.specialty')} value={edit.specialty} onChange={(specialty) => setEdit({ ...edit, specialty })} />
          <fieldset>
            <legend>{t('pro.doesServices')}</legend>
            <div className="checks">
              {cat.services.map((s) => (
                <label key={s.id} className="check"><input type="checkbox" checked={edit.serviceIds.includes(s.id)} onChange={() => toggle(s.id)} /> {tx(s.name)}</label>
              ))}
            </div>
          </fieldset>
          <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> {t('pro.stylistActive')}</label>
          {saver.note}
          <div className="row">
            <button className="btn" type="submit" disabled={saver.busy || !edit.name.trim()}>{t('pro.save')}</button>
            <button className="btn ghost" type="button" onClick={() => setEdit(null)}>{t('common.back')}</button>
          </div>
        </form>
      )}
      {cat.stylists.length === 0 ? <p className="empty">{t('pro.noStylists')}</p> : (
        <ul className="people-grid">
          {cat.stylists.map((s) => (
            <li key={s.id} className={s.active ? '' : 'off'}>
              <span className="avatar" aria-hidden="true">{s.name.slice(0, 1)}</span>
              <div>
                <b>{s.name}</b> {!s.active && <span className="muted small">({t('pro.hidden')})</span>}
                <p className="muted small">{tx(s.specialty)}</p>
                <p className="small">{s.serviceIds.map((id) => tx(cat.services.find((x) => x.id === id)?.name)).filter(Boolean).join(' · ') || t('pro.noServiceAssigned')}</p>
              </div>
              <button type="button" className="mini" onClick={() => setEdit({ ...s })}>{t('pro.edit')}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const ORDER = [1, 2, 3, 4, 5, 6, 0]

function Hours({ api, salonId, hours, reload }: { api: EwaApi; salonId: string; hours: OpeningHours[]; reload: () => void }) {
  const { t, locale } = useI18n()
  const saver = useSaver()
  const [rows, setRows] = useState(() => ORDER.map((weekday) => {
    const h = hours.find((x) => x.weekday === weekday)
    return { weekday, open: !!h, opens: h?.opens ?? '08:00', closes: h?.closes ?? '19:00' }
  }))
  const bad = rows.some((r) => r.open && toMinutes(r.closes) <= toMinutes(r.opens))
  const dayName = (wd: number) => fmtDate(addDays('2024-01-07', wd), locale, { weekday: 'long' }) // 7 janv. 2024 = dimanche
  const set = (wd: number, patch: Partial<(typeof rows)[number]>) => setRows(rows.map((r) => (r.weekday === wd ? { ...r, ...patch } : r)))

  return (
    <section className="pro-section">
      <p className="muted">{t('pro.hoursLead')}</p>
      <div className="hours-edit">
        {rows.map((r) => (
          <div key={r.weekday} className={`hrow ${r.open ? '' : 'off'}`}>
            <label className="check day-name"><input type="checkbox" checked={r.open} onChange={(e) => set(r.weekday, { open: e.target.checked })} /> {dayName(r.weekday)}</label>
            {r.open ? (
              <span className="times">
                <input type="time" step={900} aria-label={t('pro.opens')} value={r.opens} onChange={(e) => set(r.weekday, { opens: e.target.value })} />
                <span>–</span>
                <input type="time" step={900} aria-label={t('pro.closes')} value={r.closes} onChange={(e) => set(r.weekday, { closes: e.target.value })} />
              </span>
            ) : <span className="muted">{t('salon.closed')}</span>}
          </div>
        ))}
      </div>
      {bad && <p className="error">{t('pro.hoursError')}</p>}
      {saver.note}
      <button className="btn" type="button" disabled={saver.busy || bad} onClick={async () => {
        if (await saver.run(() => api.pro.saveHours(salonId, rows.filter((r) => r.open).map(({ weekday, opens, closes }) => ({ weekday, opens, closes })))))
          reload()
      }}>{t('pro.save')}</button>
    </section>
  )
}

// ---------- Fiche du salon ----------

function SalonInfo({ api, salon, onSaved }: { api: EwaApi; salon: ManagedSalon; onSaved: () => void }) {
  const { t } = useI18n()
  const saver = useSaver()
  const [f, setF] = useState({
    name: salon.name, district: salon.district, address: salon.address,
    phone: salon.phone ? salon.phone.replace(/^\+229/, '') : '', description: salon.description, depositPercent: salon.depositPercent,
  })
  const phoneOk = !f.phone || normalizeBeninPhone(f.phone)
  return (
    <section className="pro-section">
      <form className="form-grid" noValidate onSubmit={async (e) => {
        e.preventDefault()
        if (!phoneOk) return
        if (await saver.run(() => api.pro.updateSalon(salon.id, { ...f, phone: f.phone ? normalizeBeninPhone(f.phone)! : '' }))) onSaved()
      }}>
        <div className="fields">
          <div><label htmlFor="sa-name">{t('pro.salonName')}</label><input id="sa-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label htmlFor="sa-city">{t('home.city')}</label><input id="sa-city" value={salon.city} disabled /></div>
          <div><label htmlFor="sa-district">{t('pro.district')}</label><input id="sa-district" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} /></div>
        </div>
        <div><label htmlFor="sa-address">{t('salon.address')}</label><input id="sa-address" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
        <div>
          <label htmlFor="sa-phone">{t('salon.phone')}</label>
          <div className="phone"><span>+229</span><input id="sa-phone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
          {!phoneOk && <p className="error">{t('details.phoneError')}</p>}
        </div>
        <I18nField id="sa-desc" label={t('pro.description')} multiline value={f.description} onChange={(description) => setF({ ...f, description })} />
        <div>
          <label htmlFor="sa-dep">{t('pro.depositPercent')}</label>
          <select id="sa-dep" value={f.depositPercent} onChange={(e) => setF({ ...f, depositPercent: Number(e.target.value) })}>
            {[10, 15, 20, 25, 30, 40, 50].map((p) => <option key={p} value={p}>{p} %</option>)}
          </select>
          <p className="hint">{t('pro.depositHint')}</p>
        </div>
        {saver.note}
        <button className="btn" type="submit" disabled={saver.busy || f.name.trim().length < 2}>{t('pro.save')}</button>
      </form>
    </section>
  )
}

function RegisterSalon({ api, onDone, onCancel }: { api: EwaApi; onDone: (id: string) => void; onCancel?: () => void }) {
  const { t } = useI18n()
  const saver = useSaver()
  const [f, setF] = useState({ name: '', city: 'Cotonou', district: '', address: '', phone: '' })
  const cities = useMemo(() => ['Cotonou', 'Abomey-Calavi', 'Porto-Novo', 'Parakou', 'Bohicon', 'Abomey', 'Ouidah', 'Natitingou', 'Djougou', 'Lokossa', 'Sèmè-Podji'], [])
  const phoneOk = !f.phone || normalizeBeninPhone(f.phone)
  return (
    <section className="pro-section register">
      <h1>{t('pro.registerTitle')}</h1>
      <p className="muted">{t('pro.registerLead')}</p>
      <form className="form-grid" noValidate onSubmit={async (e) => {
        e.preventDefault()
        let id = ''
        if (await saver.run(async () => { id = (await api.pro.registerSalon({ ...f, phone: f.phone ? normalizeBeninPhone(f.phone)! : '' })).id })) onDone(id)
      }}>
        <div><label htmlFor="rg-name">{t('pro.salonName')}</label><input id="rg-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="fields">
          <div>
            <label htmlFor="rg-city">{t('home.city')}</label>
            <input id="rg-city" list="rg-cities" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
            <datalist id="rg-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          <div><label htmlFor="rg-district">{t('pro.district')}</label><input id="rg-district" value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} /></div>
        </div>
        <div><label htmlFor="rg-address">{t('salon.address')}</label><input id="rg-address" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></div>
        <div>
          <label htmlFor="rg-phone">{t('salon.phone')}</label>
          <div className="phone"><span>+229</span><input id="rg-phone" type="tel" value={f.phone} placeholder="01 97 12 34 56" onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
          {!phoneOk && <p className="error">{t('details.phoneError')}</p>}
        </div>
        {saver.note}
        <div className="row">
          <button className="btn" type="submit" disabled={saver.busy || f.name.trim().length < 2 || f.city.trim().length < 2 || !phoneOk}>{t('pro.registerButton')}</button>
          {onCancel && <button className="btn ghost" type="button" onClick={onCancel}>{t('common.back')}</button>}
        </div>
      </form>
    </section>
  )
}
