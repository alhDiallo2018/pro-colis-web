import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { createPage, PageContext } from '@/lib/pageState'
import { useAuthStore } from '@/store/auth'

const MAX_PAGES = 30

/** Une visite possède ses propres filtres, même si deux visites ont la même URL.
 * Les réponses réseau restent exclusivement dans le cache de React Query. */
export function PageStateProvider({ children }: { children: ReactNode }) {
  const { key, pathname } = useLocation()
  const sessionId = useAuthStore(s => s.sessionId)
  const [history] = useState(() => ({
    sessionId,
    pages: new Map<string, ReturnType<typeof createPage>>(),
  }))
  const id = key + ':' + pathname
  const page = useMemo(() => {
    // La nouvelle session ne doit pas lire les anciennes valeurs, même avant
    // la purge qui intervient une fois la navigation confirmée par React.
    if (history.sessionId !== sessionId) return createPage()
    return history.pages.get(id) ?? createPage()
  }, [history, sessionId, id])

  // Seules les visites affichées comptent. Un rendu suspendu ou abandonné
  // ne doit pas évincer les filtres de la page précédente.
  useLayoutEffect(() => {
    const { pages } = history
    if (history.sessionId !== sessionId) {
      pages.clear()
      history.sessionId = sessionId
    }
    pages.delete(id)
    pages.set(id, page)
    if (pages.size > MAX_PAGES) pages.delete(pages.keys().next().value!)
  }, [history, sessionId, id, page])

  return <PageContext.Provider value={page}>{children}</PageContext.Provider>
}
