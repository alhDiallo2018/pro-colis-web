import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AuthSession, User } from '@/lib/api/types'
import type { GoogleChallenge } from '@/lib/api/googleAuth'
import { clearAllFormDrafts } from '@/lib/formDraft'
import { clearSyncQueue } from '@/features/pwa/pwaSync'
import { clearOfflineDbForSession } from '@/lib/offlineDb'
import { clearAppBadge } from '@/features/pwa/useAppBadge'

interface AuthState {
  user: User | null
  accessToken: string | null
  refreshToken: string | null
  sessionId: string | null
  /** Becomes true once the persisted state has been rehydrated. */
  hydrated: boolean
  /** Challenge transmis par le flux redirect iOS PWA. Non persisté. */
  pendingGoogleChallenge: GoogleChallenge | null
  setSession: (session: AuthSession) => void
  setTokens: (tokens: { accessToken: string; refreshToken: string }) => void
  setUser: (user: User) => void
  clearSession: () => void
  setPendingGoogleChallenge: (challenge: GoogleChallenge | null) => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      hydrated: false,
      sessionId: null,
      pendingGoogleChallenge: null,
      setSession: ({ user, accessToken, refreshToken }) => set({ user, accessToken, refreshToken, sessionId: crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('') }),
      setTokens: ({ accessToken, refreshToken }) => set({ accessToken, refreshToken }),
      setUser: (user) => set({ user }),
      clearSession: () => {
        // Les brouillons de formulaires sont des données personnelles : on ne
        // les laisse pas derrière soi sur un poste partagé.
        clearAllFormDrafts()
        try { for (let i=localStorage.length-1;i>=0;i--) { const key=localStorage.key(i); if (key?.startsWith('procolis-offline-history:')) localStorage.removeItem(key) } } catch { /* Stockage privé indisponible. */ }
        // Purge aussi la file Background Sync : des POST signés avec l'ancien
        // compte ne doivent pas repartir sous une nouvelle session.
        void clearSyncQueue()
        // Purge la base IDB durable : historique, snapshots de missions,
        // données attachées au compte précédent.
        void clearOfflineDbForSession()
        // Un badge laissé après déconnexion induirait en erreur : il
        // afficherait le compteur d'un autre compte sur le même poste.
        clearAppBadge()
        set({ user: null, accessToken: null, refreshToken: null, sessionId: null, pendingGoogleChallenge: null })
      },
      setPendingGoogleChallenge: (challenge) => set({ pendingGoogleChallenge: challenge }),
    }),
    {
      name: 'sendprocolis-auth',
      // pendingGoogleChallenge est volontairement exclus : il ne survit pas aux rechargements.
      partialize: (s) => ({ user: s.user, accessToken: s.accessToken, refreshToken: s.refreshToken, sessionId: s.sessionId }),
      onRehydrateStorage: () => (state) => {
        if (state) state.hydrated = true
      },
    },
  ),
)

/** Read auth state outside React (e.g. axios interceptors). */
export const authStore = {
  get: () => useAuthStore.getState(),
}

// Zustand ne synchronise pas spontanement les autres onglets. Recharger le
// store evite qu'un ancien onglet reutilise indefiniment un refresh consomme.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === 'sendprocolis-auth' || event.key === null) {
      void useAuthStore.persist.rehydrate()
    }
  })
}
