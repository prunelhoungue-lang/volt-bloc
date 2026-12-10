import { useCallback, useEffect, useState } from 'react'
import type { EwaApi } from '../../lib/api'
import type { BookingRow, BookingStatus, ManagedSalon, PlatformSettings, SalonStatus } from '../../lib/types'
import { formatXof } from '../../lib/money'
import { addDays, beninIso, todayInBenin } from '../../lib/time'
import { useI18n } from '../../i18n'
import { fmtDate } from '../Booking'
import { Kpi, StatusBadge, Tabs, useSaver } from './ui'

const PAID: BookingStatus[] = ['confirmed', 'completed', 'no_show']
type Tab = 'overview' | 'salons' | 'settings'

function monthBounds(month: string) {
  const start = `${month}-01`
  const next = addDays(`${month}-28`, 4).slice(0, 7)
  return { start, end: `${next}-01` }
}
function shiftMonth(month: string, n: number) {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}

export function Admin({ api }: { api: EwaApi }) {
  const { t } = useI18n()
  const [tab, setTab] = useState<Tab>('overview')
  const [salons, setSalons] = useState<ManagedSalon[] | null>(null)
  const [settings, setSettings] = useState<PlatformSettings | null>(null)
  const load = useCallback(async () => {
    const [s, st] = await Promise.all([api.pro.mySalons(), api.pro.getSettings()])
    setSalons(s)
    setSettings(st)
  }, [api])
  useEffect(() => { load() }, [load])
  const pending = salons?.filter((s) => s.status === 'pending').length ?? 0

  return (
    <div className="owner">
      <div className="owner-head"><div><h1>{t('admin.title')}</h1><p className="muted">{t('admin.lead')}</p></div></div>
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        ['overview', t('admin.tab.overview')],
        ['salons', pending ? `${t('admin.tab.salons')} (${pending})` : t('admin.tab.salons')],
        ['settings', t('admin.tab.settings')],
      ]} />
      {!salons || !settings ? <p className="empty">{t('common.loading')}</p> : (
        <>
          {tab === 'overview' && <Overview api={api} salons={salons} />}
          {tab === 'salons' && <Salons api={api} salons={salons} settings={settings} reload={load} />}
          {tab === 'settings' && <Settings api={api} settings={settings} reload={load} />}
        </>
      )}
    </div>
  )
}

function Overview({ api, salons }: { api: EwaApi; salons: ManagedSalon[] }) {
  const { t, locale } = useI18n()
  const [month, setMonth] = useState(todayInBenin().slice(0, 7))
  const [rows, setRows] = useState<BookingRow[] | null>(null)
  useEffect(() => {
    let live = true
    setRows(null)
    const { start, end } = monthBounds(month)
    api.pro.listBookings({ from: beninIso(start, 0), to: beninIso(end, 0) })
      .then((r) => live && setRows(r)).catch(() => live && setRows([]))
    return () => { live = false }
  }, [api, month])

  const paid = (rows ?? []).filter((b) => PAID.includes(b.status))
  const sum = (list: BookingRow[], f: (b: BookingRow) => number) => list.reduce((a, b) => a + f(b), 0)
  const perSalon = salons.map((s) => {
    const r = paid.filter((b) => b.salonId === s.id)
    return {
      salon: s, count: r.length, revenue: sum(r, (b) => b.priceXof), deposits: sum(r, (b) => b.depositXof),
      commission: sum(r, (b) => b.commissionXof), noShow: r.filter((b) => b.status === 'no_show').length,
    }
  }).sort((a, b) => b.revenue - a.revenue)
  const max = Math.max(1, ...perSalon.map((p) => p.revenue))
  const totals = { deposits: sum(paid, (b) => b.depositXof), commission: sum(paid, (b) => b.commissionXof) }

  return (
    <section className="pro-section">
      <div className="agenda-bar">
        <button type="button" className="icon-btn" aria-label={t('admin.prevMonth')} onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
        <b className="month">{fmtDate(`${month}-01`, locale, { month: 'long', year: 'numeric' })}</b>
        <button type="button" className="icon-btn" aria-label={t('admin.nextMonth')} onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      </div>
      {rows === null ? <p className="empty">{t('common.loading')}</p> : (
        <>
          <div className="kpis">
            <Kpi label={t('admin.kpi.bookings')} value={paid.length} sub={t('admin.kpi.salonsActive', { n: salons.filter((s) => s.status === 'active').length })} />
            <Kpi label={t('admin.kpi.revenue')} value={formatXof(sum(paid, (b) => b.priceXof))} />
            <Kpi label={t('admin.kpi.commission')} value={formatXof(totals.commission)} sub={t('admin.kpi.deposits', { amount: formatXof(totals.deposits) })} />
            <Kpi label={t('admin.kpi.toPay')} value={formatXof(totals.deposits - totals.commission)} />
          </div>
          <div className="scroll">
            <table className="ptable">
              <thead><tr>
                <th>{t('admin.col.salon')}</th><th className="r">{t('admin.col.bookings')}</th><th className="wide">{t('admin.col.revenue')}</th>
                <th className="r">{t('admin.col.deposits')}</th><th className="r">{t('admin.col.commission')}</th><th className="r">{t('admin.col.toPay')}</th>
              </tr></thead>
              <tbody>
                {perSalon.map((p) => (
                  <tr key={p.salon.id}>
                    <td><b>{p.salon.name}</b><br /><span className="muted small">{p.salon.city}{p.noShow ? ` · ${t('admin.noShows', { n: p.noShow })}` : ''}</span></td>
                    <td className="r num">{p.count}</td>
                    <td className="wide"><div className="bar-row"><span className="bar" style={{ width: `${(p.revenue / max) * 100}%` }} /><span className="num">{formatXof(p.revenue)}</span></div></td>
                    <td className="r num">{formatXof(p.deposits)}</td>
                    <td className="r num">{formatXof(p.commission)}</td>
                    <td className="r num"><b>{formatXof(p.deposits - p.commission)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">{t('admin.overviewNote')}</p>
        </>
      )}
    </section>
  )
}

function Salons({ api, salons, settings, reload }: { api: EwaApi; salons: ManagedSalon[]; settings: PlatformSettings; reload: () => void }) {
  const { t } = useI18n()
  const [filter, setFilter] = useState<SalonStatus | ''>('')
  const [busy, setBusy] = useState<string | null>(null)
  const list = salons.filter((s) => !filter || s.status === filter)
    .sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0))
  async function patch(id: string, p: { status?: SalonStatus; commissionPercent?: number | null }) {
    setBusy(id)
    try { await api.pro.setSalonAdmin(id, p); await reload() } finally { setBusy(null) }
  }
  return (
    <section className="pro-section">
      <div className="agenda-bar">
        <select aria-label={t('pro.state')} value={filter} onChange={(e) => setFilter(e.target.value as SalonStatus | '')}>
          <option value="">{t('admin.allSalons')}</option>
          {(['pending', 'active', 'suspended'] as SalonStatus[]).map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </select>
      </div>
      <div className="scroll">
        <table className="ptable stack">
          <thead><tr><th>{t('admin.col.salon')}</th><th>{t('pro.state')}</th><th>{t('admin.col.commissionRate')}</th><th></th></tr></thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td data-l={t('admin.col.salon')}><b>{s.name}</b><br /><span className="muted small">{[s.district, s.city].filter(Boolean).join(', ')}{s.phone ? ` · ${s.phone}` : ''}</span></td>
                <td data-l={t('pro.state')}><StatusBadge status={s.status} /></td>
                <td data-l={t('admin.col.commissionRate')}>
                  <select aria-label={t('admin.col.commissionRate')} value={s.commissionPercent ?? ''} disabled={busy === s.id}
                    onChange={(e) => patch(s.id, { commissionPercent: e.target.value === '' ? null : Number(e.target.value) })}>
                    <option value="">{t('admin.defaultRate', { n: settings.commissionPercent })}</option>
                    {[0, 5, 8, 10, 12, 15, 20].map((n) => <option key={n} value={n}>{n} %</option>)}
                  </select>
                </td>
                <td>
                  <div className="row">
                    {s.status !== 'active' && <button type="button" className="mini ok" disabled={busy === s.id} onClick={() => patch(s.id, { status: 'active' })}>{s.status === 'pending' ? t('admin.approve') : t('admin.reactivate')}</button>}
                    {s.status === 'active' && <button type="button" className="mini danger" disabled={busy === s.id} onClick={() => patch(s.id, { status: 'suspended' })}>{t('admin.suspend')}</button>}
                    {s.status === 'active' && <a className="mini" href={`#salon-${s.slug}`}>{t('pro.viewPage')}</a>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Settings({ api, settings, reload }: { api: EwaApi; settings: PlatformSettings; reload: () => void }) {
  const { t } = useI18n()
  const saver = useSaver()
  const [f, setF] = useState(settings)
  return (
    <section className="pro-section">
      <form className="form-grid narrow" noValidate onSubmit={async (e) => { e.preventDefault(); if (await saver.run(() => api.pro.saveSettings(f))) reload() }}>
        <div>
          <label htmlFor="set-com">{t('admin.set.commission')}</label>
          <div className="phone"><input id="set-com" type="number" min={0} max={50} step={0.5} value={f.commissionPercent} onChange={(e) => setF({ ...f, commissionPercent: Number(e.target.value) })} /><span>%</span></div>
          <p className="hint">{t('admin.set.commissionHint')}</p>
        </div>
        <div>
          <label htmlFor="set-hold">{t('admin.set.hold')}</label>
          <div className="phone"><input id="set-hold" type="number" min={5} max={60} value={f.holdMinutes} onChange={(e) => setF({ ...f, holdMinutes: Number(e.target.value) })} /><span>min</span></div>
        </div>
        <label className="check"><input type="checkbox" checked={f.simulatedPayments} onChange={(e) => setF({ ...f, simulatedPayments: e.target.checked })} /> {t('admin.set.simulated')}</label>
        <p className="hint">{t('admin.set.simulatedHint')}</p>
        {saver.note}
        <button className="btn" type="submit" disabled={saver.busy || f.commissionPercent < 0 || f.commissionPercent > 50 || f.holdMinutes < 5}>{t('pro.save')}</button>
      </form>
    </section>
  )
}
