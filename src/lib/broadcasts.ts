import { useMemo, useEffect, useState, useSyncExternalStore } from 'react'
import { useAuthStore } from '@/store/auth'
import { fetchActiveBroadcasts } from '@/lib/api/broadcasts'
import type { Role } from '@/lib/api/types'
import { getTimings } from '@/lib/usePublicConfig'

const STORAGE_KEY = 'procolis-broadcasts'

export interface Broadcast {
  id: string
  title: string
  message: string
  imageUrl?: string
  scroll?: boolean
  targetRoles: Role[]
  type: 'info' | 'warning' | 'success' | 'promo'
  active: boolean
  startsAt: string
  endsAt: string
  createdAt: string
}

export function loadBroadcasts(): Broadcast[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Broadcast[]) : []
  } catch {
    return []
  }
}

export function saveBroadcasts(list: Broadcast[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
}

/** Fermer un message le met en veille, comme dans l'application mobile : il
 *  revient ensuite s'il est toujours actif. Le délai est isolé par compte, pour
 *  ne rien cacher à l'utilisateur suivant d'un appareil partagé. */
type Snoozes = Record<string, number>
const SNOOZE_PREFIX = 'procolis-broadcasts-snoozed-until-'
// Ancien mécanisme : il masquait les messages définitivement.
const LEGACY_DISMISSED_KEY = 'procolis-broadcasts-dismissed'
const NO_SNOOZES: Snoozes = {}
const snoozeCache = new Map<string, { raw: string | null; value: Snoozes }>()
const snoozeListeners = new Set<() => void>()

function readSnoozes(userId: string | undefined): Snoozes {
  if (!userId) return NO_SNOOZES
  const cached = snoozeCache.get(userId)
  try {
    const raw = localStorage.getItem(SNOOZE_PREFIX + userId)
    if (cached && cached.raw === raw) return cached.value
    const parsed: unknown = raw ? JSON.parse(raw) : null
    const value = parsed && typeof parsed === 'object' ? (parsed as Snoozes) : NO_SNOOZES
    snoozeCache.set(userId, { raw, value })
    return value
  } catch {
    return cached?.value ?? NO_SNOOZES
  }
}

function writeSnoozes(userId: string, next: Snoozes): void {
  const now = Date.now()
  const value = Object.fromEntries(Object.entries(next).filter(([, until]) => until > now))
  let raw = snoozeCache.get(userId)?.raw ?? null
  try {
    const encoded = JSON.stringify(value)
    localStorage.setItem(SNOOZE_PREFIX + userId, encoded)
    localStorage.removeItem(LEGACY_DISMISSED_KEY)
    raw = encoded
  } catch {
    // Stockage refusé (navigation privée) : la fermeture vaut pour cette visite.
  }
  snoozeCache.set(userId, { raw, value })
  snoozeListeners.forEach((notify) => notify())
}

function subscribeSnoozes(notify: () => void) {
  snoozeListeners.add(notify)
  // Fermé dans un onglet, le message se ferme aussi dans les autres.
  window.addEventListener('storage', notify)
  return () => {
    snoozeListeners.delete(notify)
    window.removeEventListener('storage', notify)
  }
}

/** Masque le message et renvoie la durée appliquée, en heures. */
export function snoozeBroadcast(id: string): number {
  const configured = getTimings().broadcastSnoozeHours
  const hours = configured > 0 ? configured : 2
  const userId = useAuthStore.getState().user?.id
  if (userId) writeSnoozes(userId, { ...readSnoozes(userId), [id]: Date.now() + hours * 3_600_000 })
  return hours
}

export function restoreBroadcast(id: string): void {
  const userId = useAuthStore.getState().user?.id
  if (userId) writeSnoozes(userId, { ...readSnoozes(userId), [id]: 0 })
}

export function useActiveBroadcasts(): Broadcast[] {
  const role = useAuthStore((s) => s.user?.role)
  const userId = useAuthStore((s) => s.user?.id)
  const accessToken = useAuthStore((s) => s.accessToken)
  const snoozes = useSyncExternalStore(subscribeSnoozes, () => readSnoozes(userId))
  const [now, setNow] = useState(() => Date.now())
  const [serverBroadcasts, setServerBroadcasts] = useState<Broadcast[] | null>(null)

  useEffect(() => {
    if (!accessToken || !role) {
      setServerBroadcasts(null)
      return
    }
    let cancelled = false
    fetchActiveBroadcasts()
      .then((b) => {
        if (!cancelled) setServerBroadcasts(b)
      })
      .catch(() => {
        if (!cancelled) setServerBroadcasts(null)
      })
    return () => { cancelled = true }
  }, [accessToken, role])

  // Le message revient de lui-même, sans changer de page.
  useEffect(() => {
    const next = Math.min(...Object.values(snoozes).filter((until) => until > Date.now()))
    if (!Number.isFinite(next)) return
    // Au-delà de 24 jours, les navigateurs déclencheraient le minuteur aussitôt.
    const timer = setTimeout(() => setNow(Date.now()), Math.min(next - Date.now() + 100, 2 ** 31 - 1))
    return () => clearTimeout(timer)
  }, [snoozes, now])

  return useMemo(() => {
    if (!role) return []
    const today = new Date().toISOString()

    const source = serverBroadcasts ?? loadBroadcasts()

    return source.filter(
      (b) =>
        b.active &&
        b.targetRoles.includes(role) &&
        b.startsAt <= today &&
        b.endsAt >= today &&
        !(snoozes[b.id] > now),
    )
  }, [role, serverBroadcasts, snoozes, now])
}
