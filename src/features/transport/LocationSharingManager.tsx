import { useEffect } from 'react'
import { useAuthStore } from '@/store/auth'
import { runLocationSharing } from './locationSharing'

const LOCK = 'sendprocolis-location'

/** Monté une fois : poursuit le partage choisi par le chauffeur, quelle que
 *  soit la page ouverte. Un seul onglet publie : le dernier affiché. */
export function LocationSharingManager() {
  const userId = useAuthStore((s) => (s.user?.role === 'driver' ? s.user.id : undefined))
  const sessionId = useAuthStore((s) => s.sessionId)
  useEffect(() => {
    if (!userId || !sessionId) return
    if (!navigator.locks) return runLocationSharing(userId, sessionId)
    let ended = false
    let release: (() => void) | null = null
    const take = () => {
      if (ended || release || document.hidden) return
      let stop = () => {}
      navigator.locks
        .request(LOCK, { steal: true }, () => {
          if (ended) return
          stop = runLocationSharing(userId, sessionId)
          return new Promise<void>((done) => { release = done })
        })
        // Rejeté quand un autre onglet prend le relais.
        .catch(() => {})
        .finally(() => { release = null; stop() })
    }
    take()
    document.addEventListener('visibilitychange', take)
    window.addEventListener('focus', take)
    return () => {
      ended = true
      release?.()
      document.removeEventListener('visibilitychange', take)
      window.removeEventListener('focus', take)
    }
  }, [userId, sessionId])
  return null
}
