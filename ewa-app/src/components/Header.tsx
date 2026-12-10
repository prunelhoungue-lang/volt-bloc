import { LANGS } from '../lib/types'
import { langName, useI18n } from '../i18n'

export function Header() {
  const { lang, setLang, t } = useI18n()
  return (
    <header className="top">
      <a className="logo" href="#" aria-label="Ewa">
        <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" /><circle cx="16" cy="16" r="9.5" /><circle cx="16" cy="16" r="4" /></svg>
        <span>Ewa</span>
      </a>
      <span className="tagline">{t('app.tagline')}</span>
      <a className="pro-link" href="#espace">{t('pro.link')}</a>
      <nav className="langs" aria-label="Langue / Language">
        {LANGS.map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
            {langName(l)}
          </button>
        ))}
      </nav>
    </header>
  )
}
