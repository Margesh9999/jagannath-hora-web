'use client'

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { generateKundali, type Kundali } from '@/lib/vedic'
import type { BirthData } from '@/lib/vedic'
import { LANGS, translate, type Lang } from '@/lib/i18n'

export interface SavedChart {
  id: string
  name: string
  birth: BirthData
  savedAt: string
}

interface AppState {
  birth: BirthData | null
  kundali: Kundali | null
  loading: boolean
  setBirth: (b: BirthData) => void
  clear: () => void
  saved: SavedChart[]
  saveCurrent: (name: string) => void
  loadSaved: (id: string) => void
  deleteSaved: (id: string) => void
}

const defaultAppState: AppState = {
  birth: null,
  kundali: null,
  loading: false,
  setBirth: () => {},
  clear: () => {},
  saved: [],
  saveCurrent: () => {},
  loadSaved: () => {},
  deleteSaved: () => {},
}
const AppCtx = createContext<AppState>(defaultAppState)

const STORAGE_KEY = 'jhweb_birth'
const SAVED_KEY = 'jhweb_saved'

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [birth, setBirthState] = useState<BirthData | null>(null)
  const [kundali, setKundali] = useState<Kundali | null>(null)
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState<SavedChart[]>([])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const b = JSON.parse(raw) as BirthData
        setBirthState(b)
        setKundali(generateKundali(b))
      }
      const rawSaved = localStorage.getItem(SAVED_KEY)
      if (rawSaved) setSaved(JSON.parse(rawSaved) as SavedChart[])
    } catch {
      /* ignore */
    }
  }, [])

  const setBirth = useCallback((b: BirthData) => {
    setLoading(true)
    // defer heavy compute to next tick so the UI can show a loader
    setTimeout(() => {
      try {
        const k = generateKundali(b)
        setBirthState(b)
        setKundali(k)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(b))
      } finally {
        setLoading(false)
      }
    }, 20)
  }, [])

  const clear = useCallback(() => {
    setBirthState(null)
    setKundali(null)
    localStorage.removeItem(STORAGE_KEY)
  }, [])

  const saveCurrent = useCallback((name: string) => {
    setBirthState((curBirth) => {
      if (!curBirth) return curBirth
      const entry: SavedChart = {
        id: `${Date.now()}`,
        name: name || curBirth.place || curBirth.date,
        birth: curBirth,
        savedAt: new Date().toISOString().slice(0, 10),
      }
      setSaved((prev) => {
        const next = [entry, ...prev].slice(0, 50)
        try {
          localStorage.setItem(SAVED_KEY, JSON.stringify(next))
        } catch { /* ignore */ }
        return next
      })
      return curBirth
    })
  }, [])

  const loadSaved = useCallback((id: string) => {
    const found = saved.find((s) => s.id === id)
    if (found) setBirth(found.birth)
  }, [saved])

  const deleteSaved = useCallback((id: string) => {
    setSaved((prev) => {
      const next = prev.filter((s) => s.id !== id)
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(next))
      } catch { /* ignore */ }
      return next
    })
  }, [])

  return (
    <AppCtx.Provider value={{ birth, kundali, loading, setBirth, clear, saved, saveCurrent, loadSaved, deleteSaved }}>
      {children}
    </AppCtx.Provider>
  )
}

export function useApp(): AppState {
  return useContext(AppCtx)
}

export type { Lang } from '@/lib/i18n'

interface LangState {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: string) => string
}

const defaultLangState: LangState = {
  lang: 'en',
  setLang: () => {},
  t: (key: string) => translate('en', key),
}
const LangCtx = createContext<LangState>(defaultLangState)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en')
  const t = (key: string) => translate(lang, key)
  const setLang = (l: Lang) => setLangState(l)
  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>
}

export function useLang(): LangState {
  return useContext(LangCtx)
}

export { LANGS } from '@/lib/i18n'
