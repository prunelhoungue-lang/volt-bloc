import { useState } from 'react'
import type { EwaApi } from '../../lib/api'
import type { ProSession } from '../../lib/types'
import { useI18n } from '../../i18n'

export function Auth({ api, onIn }: { api: EwaApi; onIn: (s: ProSession) => void }) {
  const { t } = useI18n()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)

  async function submit(e?: string, p?: string) {
    setBusy(true)
    setMsg(null)
    try {
      if (mode === 'up' && !e) {
        const r = await api.pro.signUp(email, password)
        if (r === 'confirm_email') setMsg({ text: t('pro.confirmEmail'), ok: true })
        else onIn(r)
      } else {
        onIn(await api.pro.signIn(e ?? email, p ?? password))
      }
    } catch (err) {
      setMsg({ text: t(`err.${(err as { code?: string }).code ?? 'generic'}`), ok: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="band pro-auth">
      <div className="auth-card">
        <h1>{t('pro.title')}</h1>
        <p className="muted">{t('pro.authLead')}</p>
        <div className="seg wide">
          <button type="button" aria-pressed={mode === 'in'} onClick={() => setMode('in')}>{t('pro.signIn')}</button>
          <button type="button" aria-pressed={mode === 'up'} onClick={() => setMode('up')}>{t('pro.signUp')}</button>
        </div>
        <form className="form" noValidate onSubmit={(ev) => { ev.preventDefault(); submit() }}>
          <label htmlFor="pro-email">{t('pro.email')}</label>
          <input id="pro-email" type="email" autoComplete="email" value={email} onChange={(ev) => setEmail(ev.target.value)} />
          <label htmlFor="pro-password">{t('pro.password')}</label>
          <input id="pro-password" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            value={password} onChange={(ev) => setPassword(ev.target.value)} />
          {mode === 'up' && <p className="hint">{t('pro.passwordHint')}</p>}
          {msg && <p className={msg.ok ? 'saved' : 'error'} role="alert">{msg.text}</p>}
          <button className="btn" type="submit" disabled={busy}>{busy ? t('common.loading') : mode === 'in' ? t('pro.signIn') : t('pro.createAccount')}</button>
        </form>
        {api.mode === 'demo' && (
          <div className="demo-accounts">
            <p className="muted small">{t('pro.demoAccounts')}</p>
            <div className="row">
              <button type="button" className="btn ghost" disabled={busy} onClick={() => submit('gerant@ewa.demo', 'demo')}>{t('pro.demoOwner')}</button>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => submit('admin@ewa.demo', 'demo')}>{t('pro.demoAdmin')}</button>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
