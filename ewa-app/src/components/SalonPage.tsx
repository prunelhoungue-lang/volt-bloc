import type { EwaApi } from '../lib/api'
import type { SalonDetails } from '../lib/types'
import { formatBeninPhone } from '../lib/phone'
import { todayInBenin, weekdayOf } from '../lib/time'
import { useI18n } from '../i18n'
import { Adire } from './Adire'
import { Booking, fmtDate } from './Booking'

// 2024-01-01 était un lundi : sert à écrire le nom des jours dans chaque langue
const MONDAY = '2024-01-01'
const ORDER = [1, 2, 3, 4, 5, 6, 0]

export function SalonPage({ details, api }: { details: SalonDetails; api: EwaApi }) {
  const { t, tx, locale } = useI18n()
  const { salon, hours } = details
  const today = weekdayOf(todayInBenin())
  const dayName = (wd: number) => {
    const offset = (wd + 6) % 7
    const d = new Date(`${MONDAY}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() + offset)
    return fmtDate(d.toISOString().slice(0, 10), locale, { weekday: 'long' })
  }

  return (
    <main className="salon">
      <section className="salon-head">
        <Adire seed={salon.coverSeed} cols={16} rows={4} className="salon-cloth" />
        <div className="salon-head-in">
          <a className="back" href="#">← {t('salon.back')}</a>
          <h1>{salon.name}</h1>
          <p className="where">{salon.district}, {salon.city}</p>
          <p className="lead">{tx(salon.description)}</p>
        </div>
      </section>

      <div className="band salon-body">
        <Booking details={details} api={api} key={salon.id} />

        <section className="info">
          <div>
            <h2>{t('salon.hours')}</h2>
            <table className="hours">
              <tbody>
                {ORDER.map((wd) => {
                  const h = hours.find((x) => x.weekday === wd)
                  return (
                    <tr key={wd} className={wd === today ? 'today' : ''}>
                      <th>{dayName(wd)}</th>
                      <td>{h ? `${h.opens} – ${h.closes}` : t('salon.closed')}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div>
            <h2>{t('salon.address')}</h2>
            <p>{salon.address}<br />{salon.district}, {salon.city}</p>
            <h2>{t('salon.phone')}</h2>
            <p><a href={`tel:${salon.phone}`}>{formatBeninPhone(salon.phone)}</a></p>
          </div>
        </section>
      </div>
    </main>
  )
}
