import { create } from 'zustand'
import { api, ApiError } from '@/lib/api/client'
import { getTimings } from '@/lib/usePublicConfig'
import { useAuthStore } from '@/store/auth'

// Partage de position du chauffeur, unique pour toute l'application.
//
// Le choix est mémorisé par compte et ne change que sur un geste du chauffeur
// (ou si le départ n'existe plus). Une page rechargée, un signal perdu ou un
// passage en arrière-plan ne font que suspendre l'envoi : aucun navigateur ne
// donne la position d'une page masquée, l'envoi reprend donc au retour.

interface Choice {
  /** Visible près des clients, et suivi des colis transportés. */
  nearby: boolean
  /** Départ suivi précisément. */
  departureId: string | null
  /** Session serveur du départ, réutilisée après un rechargement. */
  liveId: string | null
}
interface SharingState extends Choice {
  userId: string | null
  nearbyMessage: string
  departureMessage: string
}
const NOTHING: Choice = { nearby: false, departureId: null, liveId: null }
const storageKey = (userId: string) => `sendprocolis-location:${userId}`

export const useLocationSharing = create<SharingState>()(() => ({ ...NOTHING, userId: null, nearbyMessage: '', departureMessage: '' }))
const { getState: get, setState: set } = useLocationSharing

function readChoice(userId: string): Choice {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '{}')
    return { nearby: saved.nearby === true, departureId: saved.departureId ?? null, liveId: saved.liveId ?? null }
  } catch {
    return NOTHING
  }
}

function choose(change: Partial<Choice>) {
  set(change)
  const { userId, nearby, departureId, liveId } = get()
  if (!userId) return
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify({ nearby, departureId, liveId }))
  } catch { /* Stockage privé indisponible : le choix vaut pour cette visite. */ }
}

const departurePath = (id: string) => `/advertisements/${id}/live`
const removeDeparture = (id: string, sessionId: string) => api.delete(departurePath(id), { data: { sessionId } })
const removeNearby = () => api.put('/driver/discovery-location', { enabled: false })

export function setNearbySharing(nearby: boolean) {
  choose({ nearby })
  set({ nearbyMessage: '' })
  if (!nearby) {
    removeNearby().catch(() => set({ nearbyMessage: 'Partage arrêté. La dernière position disparaîtra d’elle-même sous dix minutes.' }))
  }
}

export function setDepartureSharing(departureId: string | null) {
  const previous = get()
  if (previous.departureId && previous.liveId) {
    removeDeparture(previous.departureId, previous.liveId).catch(() =>
      set({ departureMessage: 'Suivi arrêté. La dernière position disparaîtra d’elle-même sous une minute.' }))
  }
  choose({ departureId, liveId: null })
  set({ departureMessage: '' })
}

/** Après un arrêt brutal, le serveur garde l'ancienne session une minute. */
const REFUSAL_LIMIT_MS = 180_000
const isRefusal = (error: unknown) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500 && ![401, 408, 429].includes(error.status)

/** Lance l'envoi pour le compte connecté ; renvoie la fonction de suspension. */
export function runLocationSharing(userId: string, sessionId: string): () => void {
  set({ ...readChoice(userId), userId, nearbyMessage: '', departureMessage: '' })

  let halted = false
  let watch: number | undefined
  let blocked = false
  let latest: GeolocationPosition | null = null
  let lastNearby = 0
  let lastDeparture = 0
  let lastParcels = 0
  let parcelIds: string[] = []
  let parcelsReadAt = 0
  let refusedSince = 0
  let nearbyPublished = get().nearby
  let accepted = get().liveId !== null
  let wakeLock: { release: () => Promise<void> } | null = null
  const busy = new Set<string>()

  const alive = () => !halted && useAuthStore.getState().sessionId === sessionId
  const available = () => useAuthStore.getState().user?.driverStatus === 'available'
  const wanted = () => get().nearby || get().departureId !== null
  const tell = (text: string) => set({ nearbyMessage: get().nearby ? text : '', departureMessage: get().departureId ? text : '' })

  /** Une seule requête à la fois par destination. */
  async function once(name: string, action: () => Promise<void>) {
    if (busy.has(name) || !alive()) return
    busy.add(name)
    try { await action() } finally { busy.delete(name) }
  }

  const body = (p: GeolocationPosition) => ({
    latitude: p.coords.latitude,
    longitude: p.coords.longitude,
    capturedAt: new Date(p.timestamp).toISOString(),
  })

  const publishNearby = (p: GeolocationPosition) => once('nearby', async () => {
    const { latitude, longitude } = p.coords
    try {
      await api.put('/driver/discovery-location', { enabled: true, latitude, longitude })
      lastNearby = Date.now()
      nearbyPublished = true
      if (alive()) set({ nearbyMessage: '' })
      // Désactivé pendant l'envoi : l'effacement doit passer en dernier.
      if (alive() && !(get().nearby && available())) await removeNearby()
    } catch {
      if (alive() && get().nearby) set({ nearbyMessage: 'Connexion indisponible. L’envoi reprendra automatiquement.' })
    }
  })

  const publishDeparture = (p: GeolocationPosition) => once('departure', async () => {
    const { departureId, liveId } = get()
    if (!departureId) return
    const fix = { ...body(p), accuracyMeters: p.coords.accuracy }
    try {
      if (liveId) await api.patch(departurePath(departureId), { ...fix, sessionId: liveId })
      else {
        const { data } = await api.post(departurePath(departureId), { ...fix, enabled: true })
        // Arrêté ou déconnecté pendant l'activation : ne rien laisser ouvert.
        if (!alive() || get().departureId !== departureId) {
          if (useAuthStore.getState().sessionId === sessionId) await removeDeparture(departureId, data.sessionId).catch(() => {})
          return
        }
        choose({ liveId: data.sessionId })
      }
      lastDeparture = p.timestamp
      refusedSince = 0
      accepted = true
      if (alive()) set({ departureMessage: '' })
    } catch (error) {
      if (!alive() || get().departureId !== departureId) return
      if (!isRefusal(error)) {
        set({ departureMessage: 'Connexion indisponible. Le suivi reprendra automatiquement.' })
        return
      }
      const { status, message } = error as ApiError
      refusedSince ||= Date.now()
      if (status === 403 || status === 404 || !accepted || Date.now() - refusedSince > REFUSAL_LIMIT_MS) {
        choose({ departureId: null, liveId: null })
        set({ departureMessage: message })
        return
      }
      // Session périmée ou encore tenue par un ancien onglet : on la rouvre.
      if (liveId) {
        await removeDeparture(departureId, liveId).catch(() => {})
        if (alive() && get().departureId === departureId) choose({ liveId: null })
      }
      set({ departureMessage: 'Reprise du suivi en cours…' })
    }
  })

  const publishParcels = (p: GeolocationPosition) => once('parcels', async () => {
    try {
      if (Date.now() - parcelsReadAt > 60_000) {
        const { data } = await api.get('/driver/tracking-parcels')
        parcelIds = data.parcelIds ?? data.data?.parcelIds ?? []
        parcelsReadAt = Date.now()
        updateWakeLock()
      }
      for (const parcelId of parcelIds) {
        if (!alive() || !wanted()) return
        await api.post('/driver/location', { ...body(p), parcelId, accuracy: p.coords.accuracy }).catch((error) => {
          // Livré, annulé ou réaffecté : le serveur fait autorité.
          if (isRefusal(error)) parcelIds = parcelIds.filter((id) => id !== parcelId)
        })
      }
      lastParcels = p.timestamp
    } catch { /* Le prochain passage réessaiera. */ }
  })

  function flush() {
    const p = latest
    if (!p || !alive() || !navigator.onLine) return
    const { locationUploadIntervalSec, locationFreshnessSec } = getTimings()
    const interval = Math.max(1, locationUploadIntervalSec) * 1000
    const freshness = Math.max(5, locationFreshnessSec) * 1000
    if (Date.now() - p.timestamp > Math.min(freshness, 55_000)) return
    if (p.coords.accuracy > 1000) {
      tell('Position trop imprécise sur cet appareil. En attente d’un meilleur signal.')
      return
    }
    if (get().nearby && available() && Date.now() - lastNearby >= Math.max(30_000, freshness)) void publishNearby(p)
    if (get().departureId && p.timestamp - lastDeparture >= interval) void publishDeparture(p)
    if (p.timestamp - lastParcels >= interval) void publishParcels(p)
  }

  const onFix = (p: GeolocationPosition) => { latest = p; blocked = false; flush() }
  const onError = (error: GeolocationPositionError) => {
    if (!alive()) return
    if (error.code === 1) {
      // Refus : ne pas redemander en boucle, seulement au retour sur la page.
      blocked = true
      stopWatch()
      tell('Autorisez la localisation dans les réglages du navigateur. Le partage reprendra ensuite.')
    } else if (!latest || Date.now() - latest.timestamp > 60_000) {
      tell('En attente du signal GPS. Le partage reprendra automatiquement.')
    }
  }
  const options = () => ({ enableHighAccuracy: true, maximumAge: 0, timeout: Math.max(5_000, getTimings().geolocationTimeoutMs + 5_000) })

  function stopWatch() {
    if (watch !== undefined) navigator.geolocation.clearWatch(watch)
    watch = undefined
  }

  /** Garde l'écran allumé pendant un trajet : écran éteint, plus de GPS. */
  function updateWakeLock() {
    const needed = !halted && !document.hidden && wanted() && (get().departureId !== null || parcelIds.length > 0)
    if (!needed) {
      void wakeLock?.release().catch(() => {})
      wakeLock = null
    } else if (!wakeLock && 'wakeLock' in navigator) {
      void once('wake', async () => {
        try {
          const lock = await navigator.wakeLock.request('screen')
          lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null })
          if (halted || !wanted()) await lock.release()
          else wakeLock = lock
        } catch { /* Batterie faible ou navigateur incompatible. */ }
      })
    }
  }

  function sync() {
    if (halted) return
    if (!get().departureId) { lastDeparture = 0; refusedSince = 0; accepted = false }
    // Indisponible : la position proche est retirée, le choix reste mémorisé.
    if (nearbyPublished && !(get().nearby && available())) {
      nearbyPublished = false
      lastNearby = 0
      if (get().nearby) void removeNearby().catch(() => {})
    }
    updateWakeLock()
    if (!wanted()) { stopWatch(); latest = null; return }
    if (!navigator.geolocation) { tell('La localisation n’est pas disponible sur cet appareil.'); return }
    if (watch === undefined && !blocked) watch = navigator.geolocation.watchPosition(onFix, onError, options())
    flush()
  }

  function back() {
    if (document.hidden || !navigator.onLine) { updateWakeLock(); return }
    // Certains navigateurs mobiles arrêtent le suivi d'une page masquée.
    stopWatch()
    blocked = false
    sync()
  }

  // Immobile, un appareil n'émet plus rien : on redemande une mesure.
  const timer = setInterval(() => {
    if (!alive() || !wanted() || blocked || document.hidden || !navigator.geolocation) return
    if (latest && Date.now() - latest.timestamp < 20_000) { flush(); return }
    void once('fix', () => new Promise<void>((done) => navigator.geolocation.getCurrentPosition(
      (p) => { onFix(p); done() }, (e) => { onError(e); done() }, options())))
  }, 10_000)

  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey(userId)) set(readChoice(userId))
  }
  const unsubscribe = [
    useLocationSharing.subscribe((now, before) => {
      if (now.nearby !== before.nearby || now.departureId !== before.departureId) { blocked = false; sync() }
    }),
    useAuthStore.subscribe((now, before) => { if (now.user?.driverStatus !== before.user?.driverStatus && alive()) sync() }),
  ]
  document.addEventListener('visibilitychange', back)
  window.addEventListener('online', back)
  window.addEventListener('storage', onStorage)
  sync()

  return () => {
    halted = true
    stopWatch()
    clearInterval(timer)
    updateWakeLock()
    unsubscribe.forEach((off) => off())
    document.removeEventListener('visibilitychange', back)
    window.removeEventListener('online', back)
    window.removeEventListener('storage', onStorage)
  }
}
