import { useState, type ReactNode } from 'react'
import { LANGS, type I18nText, type BookingStatus, type SalonStatus } from '../../lib/types'
import { langName, useI18n } from '../../i18n'

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={k === value} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  )
}

/** Un texte dans les 4 langues ; le français est obligatoire. */
export function I18nField({ id, label, value, onChange, multiline }: {
  id: string; label: string; value: I18nText; onChange: (v: I18nText) => void; multiline?: boolean
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const input = (l: (typeof LANGS)[number]) => {
    const props = {
      id: `${id}-${l}`, value: value[l] ?? '',
      onChange: (e: { target: { value: string } }) => onChange({ ...value, [l]: e.target.value }),
    }
    return multiline ? <textarea rows={3} {...props} /> : <input {...props} />
  }
  return (
    <div className="i18n-field">
      <label htmlFor={`${id}-fr`}>{label}</label>
      {input('fr')}
      <button type="button" className="link small" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? t('pro.hideTranslations') : t('pro.showTranslations')}
      </button>
      {open && LANGS.filter((l) => l !== 'fr').map((l) => (
        <div key={l} className="tr">
          <label htmlFor={`${id}-${l}`}>{langName(l)}</label>
          {input(l)}
        </div>
      ))}
    </div>
  )
}

export function StatusBadge({ status }: { status: BookingStatus | SalonStatus }) {
  const { t } = useI18n()
  return <span className={`badge b-${status}`}>{t(`status.${status}`)}</span>
}

export function Kpi({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="kpi">
      <span className="kpi-label">{label}</span>
      <b className="kpi-value">{value}</b>
      {sub && <span className="kpi-sub">{sub}</span>}
    </div>
  )
}

/** Petit message « Enregistré » ou erreur, sous un bouton. */
export function useSaver() {
  const { t } = useI18n()
  const [state, setState] = useState<{ busy: boolean; msg: string; ok: boolean }>({ busy: false, msg: '', ok: true })
  async function run(fn: () => Promise<unknown>) {
    setState({ busy: true, msg: '', ok: true })
    try {
      await fn()
      setState({ busy: false, msg: t('pro.saved'), ok: true })
      return true
    } catch (e) {
      const code = (e as { code?: string }).code ?? 'generic'
      setState({ busy: false, msg: t(`err.${code}`), ok: false })
      return false
    }
  }
  const note = state.msg ? <p className={state.ok ? 'saved' : 'error'} role="status">{state.msg}</p> : null
  return { busy: state.busy, run, note }
}
