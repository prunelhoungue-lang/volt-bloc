import { useMemo, useState } from 'react'
import type { SalonSummary } from '../lib/types'
import { formatXof } from '../lib/money'
import { useI18n } from '../i18n'
import { Adire } from './Adire'

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Home({ salons, demo }: { salons: SalonSummary[]; demo: boolean }) {
  const { t, tx } = useI18n()
  const [city, setCity] = useState('')
  const [q, setQ] = useState('')
  const cities = useMemo(() => [...new Set(salons.map((s) => s.city))].sort(), [salons])
  const list = salons.filter((s) => {
    if (city && s.city !== city) return false
    if (!q.trim()) return true
    const hay = norm([s.name, s.city, s.district, tx(s.description), ...s.categories.map((c) => t(`cat.${c}`))].join(' '))
    return norm(q).split(/\s+/).every((w) => hay.includes(w))
  })

  return (
    <main>
      <section className="hero">
        <Adire seed={3} cols={16} rows={6} className="hero-cloth" />
        <div className="hero-photo" style={{ backgroundImage: `url(${import.meta.env.BASE_URL}hero.jpg)` }} />
        <div className="hero-in">
          <p className="kicker">{t('home.kicker')}</p>
          <h1>{t('home.title')}</h1>
          <p className="lead">{t('home.lead')}</p>
          <form className="finder" onSubmit={(e) => e.preventDefault()} role="search">
            <label>
              <span>{t('home.city')}</span>
              <select id="city" value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">{t('home.allCities')}</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="grow">
              <span>{t('home.search')}</span>
              <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('home.search')} />
            </label>
          </form>
        </div>
      </section>

      <section className="band how" aria-label={t('how.title')}>
        <ol>
          {[1, 2, 3].map((n) => <li key={n}><b>{n}</b>{t(`how.${n}`)}</li>)}
        </ol>
      </section>

      <section className="band salons">
        <div className="list-head">
          <h2>{t('home.count', { n: list.length })}</h2>
          {demo && <p className="note">{t('home.demoNote')}</p>}
        </div>
        {list.length === 0 ? (
          <p className="empty">{t('home.empty')}</p>
        ) : (
          <ul className="cards">
            {list.map((s) => (
              <li key={s.id}>
                <a className="card" href={`#salon-${s.slug}`}>
                  <div className="cover"><Adire seed={s.coverSeed} cols={8} rows={3} /></div>
                  <div className="card-body">
                    <h3>{s.name}</h3>
                    <p className="where">{s.district}, {s.city}</p>
                    <p className="desc">{tx(s.description)}</p>
                    <ul className="chips">{s.categories.map((c) => <li key={c}>{t(`cat.${c}`)}</li>)}</ul>
                    <div className="card-foot">
                      <span className="price">{t('home.from', { price: formatXof(s.minPriceXof) })}</span>
                      <span className="go">{t('home.book')}</span>
                    </div>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
