import { createContext, useCallback, useContext, useEffect, useMemo, type SetStateAction } from 'react'
import { createStore, useStore } from 'zustand'

export const createPage = () => createStore<Record<string, unknown>>(() => ({}))
export const PageContext = createContext<ReturnType<typeof createPage> | null>(null)

/** Réserve ce stockage en mémoire aux critères d'affichage, jamais aux secrets,
 * aux actions en attente ou aux formulaires de modification. */
export function usePageState<T>(field: string, initial: T) {
  const current = useContext(PageContext)
  const page = useMemo(() => current ?? createPage(), [current])
  const value = useStore(page, state => Object.hasOwn(state, field) ? state[field] as T : initial)
  const set = useCallback((next: SetStateAction<T>) => {
    page.setState(state => {
      const previous = Object.hasOwn(state, field) ? state[field] as T : initial
      const updated = typeof next === 'function' ? (next as (previous: T) => T)(previous) : next
      return Object.is(previous, updated) ? state : { [field]: updated }
    })
  }, [page, field, initial])
  return [value, set] as const
}

/** Le champ réagit immédiatement. La requête change de terme et revient à
 * la page 1 ensemble, sans requête intermédiaire sur l'ancienne pagination. */
export function usePagedSearch(delayMs = 250) {
  const [search, setSearch] = usePageState('search', '')
  const [term, setTerm] = usePageState('term', '')
  const [page, setPage] = usePageState('page', 1)
  useEffect(() => {
    if (search.trim() === term) return
    const timer = window.setTimeout(() => {
      setTerm(search.trim())
      setPage(1)
    }, delayMs)
    return () => window.clearTimeout(timer)
  }, [search, term, delayMs, setTerm, setPage])
  return { search, setSearch, term, page, setPage }
}
