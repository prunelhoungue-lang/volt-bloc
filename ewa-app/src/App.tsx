import { useEffect, useState } from 'react'
import { getApi, type EwaApi } from './lib/api'
import type { SalonDetails, SalonSummary } from './lib/types'
import { useI18n } from './i18n'
import { Header } from './components/Header'
import { Home } from './components/Home'
import { SalonPage } from './components/SalonPage'
import { ProApp } from './components/pro/ProApp'

/** Navigation par l'ancre de l'adresse : #salon-<slug>, #espace (salons et admin), sinon l'accueil. */
function useRoute() {
  const read = () => {
    if (location.hash === '#espace') return '#espace'
    const m = location.hash.match(/^#salon-([a-z0-9-]+)$/)
    return m ? m[1] : null
  }
  const [slug, setSlug] = useState(read)
  useEffect(() => {
    const on = () => { setSlug(read()); window.scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return slug
}

export function App() {
  const { t, lang } = useI18n()
  const slug = useRoute()
  const [api, setApi] = useState<EwaApi | null>(null)
  const [salons, setSalons] = useState<SalonSummary[] | null>(null)
  const [details, setDetails] = useState<SalonDetails | null | undefined>(undefined)
  const [failed, setFailed] = useState(false)

  // La liste est rechargée en revenant à l'accueil (un salon a pu être modifié dans l'espace pro)
  useEffect(() => {
    getApi().then(async (a) => { setApi(a); if (!slug) setSalons(await a.listSalons()) }).catch(() => setFailed(true))
  }, [slug])

  useEffect(() => {
    if (!api || !slug || slug === '#espace') return
    setDetails(undefined)
    api.getSalonDetails(slug).then(setDetails).catch(() => setDetails(null))
  }, [api, slug])

  let body
  if (failed) body = <p className="band empty">{t('err.generic')}</p>
  else if (api && slug === '#espace') body = <ProApp api={api} />
  else if (!api || (!slug && !salons)) body = <p className="band empty">{t('common.loading')}</p>
  else if (!slug) body = <Home salons={salons ?? []} demo={api.mode === 'demo'} />
  else if (details === undefined) body = <p className="band empty">{t('common.loading')}</p>
  else if (details === null) body = <p className="band empty">{t('salon.notFound')} <a href="#">{t('salon.back')}</a></p>
  else body = <SalonPage details={details} api={api} />

  const pending = t('lang.pending')
  return (
    <>
      <Header />
      {pending && pending !== 'lang.pending' && lang !== 'fr' && lang !== 'en' && <p className="lang-note">{pending}</p>}
      {body}
      <footer className="band foot">
        <p><b>Ewa</b> · {t('footer.about')}</p>
        <p><a href="#espace">{t('footer.salons')}</a></p>
      </footer>
    </>
  )
}
