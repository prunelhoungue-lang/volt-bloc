import { useEffect, useState } from 'react'
import type { EwaApi } from '../../lib/api'
import type { ProSession } from '../../lib/types'
import { useI18n } from '../../i18n'
import { Auth } from './Auth'
import { Owner } from './Owner'
import { Admin } from './Admin'

/** Espace pro (#espace) : gérants de salon et administrateur Ewa. */
export function ProApp({ api }: { api: EwaApi }) {
  const { t } = useI18n()
  const [session, setSession] = useState<ProSession | null | undefined>(undefined)
  useEffect(() => { api.pro.getSession().then(setSession).catch(() => setSession(null)) }, [api])

  if (session === undefined) return <p className="band empty">{t('common.loading')}</p>
  if (!session) return <Auth api={api} onIn={setSession} />
  return (
    <main className="pro">
      <div className="pro-bar band">
        <span>{session.isAdmin ? t('pro.roleAdmin') : t('pro.roleOwner')} · <b>{session.email}</b></span>
        <button type="button" className="link" onClick={async () => { await api.pro.signOut(); setSession(null) }}>{t('pro.signOut')}</button>
      </div>
      <div className="band pro-body">{session.isAdmin ? <Admin api={api} /> : <Owner api={api} />}</div>
    </main>
  )
}
