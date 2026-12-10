import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { I18nText, Lang } from '../lib/types'
import fr from './fr.json'
import en from './en.json'
import yo from './yo.json'
import fon from './fon.json'

type Dict = Record<string, string>
const DICTS: Record<Lang, Dict> = { fr, en, yo, fon }
/** Langue utilisée pour les dates et les jours (le fon n'a pas encore de format : français). */
const LOCALES: Record<Lang, string> = { fr: 'fr-FR', en: 'en-GB', yo: 'yo-NG', fon: 'fr-FR' }
const STORE = 'ewa-lang'

export type T = (key: string, vars?: Record<string, string | number>) => string

interface Ctx {
  lang: Lang
  setLang: (l: Lang) => void
  t: T
  tx: (text: I18nText | undefined) => string
  locale: string
}

const I18n = createContext<Ctx | null>(null)

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORE) as Lang | null
    if (saved && saved in DICTS) return saved
  } catch {
    /* rien */
  }
  return 'fr' // langue par défaut au Bénin
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try {
      localStorage.setItem(STORE, l)
    } catch {
      /* rien */
    }
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const value = useMemo<Ctx>(() => {
    const t: T = (key, vars) => {
      let s = DICTS[lang][key] || fr[key as keyof typeof fr] || key
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
      return s
    }
    const tx = (text: I18nText | undefined) => (text ? text[lang] || text.fr : '')
    return { lang, setLang, t, tx, locale: LOCALES[lang] }
  }, [lang, setLang])
  return <I18n.Provider value={value}>{children}</I18n.Provider>
}

export function useI18n(): Ctx {
  const c = useContext(I18n)
  if (!c) throw new Error('useI18n hors de LangProvider')
  return c
}

export function langName(l: Lang): string {
  return DICTS[l].langName
}
