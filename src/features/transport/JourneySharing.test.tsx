import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { JourneySharing } from './JourneySharing'
import { LocationSharingManager } from './LocationSharingManager'
import { useLocationSharing } from './locationSharing'
import { api, ApiError } from '@/lib/api/client'
import { useAuthStore } from '@/store/auth'

vi.mock('@/lib/api/client', async (original) => ({
  ApiError: (await original<typeof import('@/lib/api/client')>()).ApiError,
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), put: vi.fn() },
}))
const LIVE = '/advertisements/departure-1/live'
let callback: PositionCallback
let failure: PositionErrorCallback
let clock = 0
const position = () => act(async () => {
  // Chaque mesure est plus récente que l'intervalle minimal d'envoi.
  clock += 11_000
  vi.setSystemTime(clock)
  callback({ timestamp: clock, coords: { latitude: 14.7, longitude: -17.4, accuracy: 12 } } as GeolocationPosition)
})
const setHidden = (value: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value })
  fireEvent(document, new Event('visibilitychange'))
}
const show = (advertisementId?: string) => render(<><LocationSharingManager /><JourneySharing advertisementId={advertisementId} /></>)
const activate = () => fireEvent.click(screen.getByRole('button', { name: 'Activer mon partage GPS' }))

beforeEach(() => {
  vi.useFakeTimers()
  clock = Date.now()
  vi.clearAllMocks()
  localStorage.clear()
  useLocationSharing.setState({ userId: null, nearby: false, departureId: null, liveId: null, nearbyMessage: '', departureMessage: '' })
  useAuthStore.setState({ sessionId: 'driver-session', user: { id: 'me', role: 'driver', driverStatus: 'available' } as never })
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { watchPosition: vi.fn((ok, ko) => { callback = ok; failure = ko; return 7 }), clearWatch: vi.fn(), getCurrentPosition: vi.fn() },
  })
  Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  vi.mocked(api.get).mockResolvedValue({ data: { parcelIds: [] } })
  vi.mocked(api.post).mockResolvedValue({ data: { sessionId: 'gps-session' } })
  vi.mocked(api.patch).mockResolvedValue({ data: {} })
  vi.mocked(api.delete).mockResolvedValue({ data: {} })
  vi.mocked(api.put).mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup(); vi.useRealTimers() })

it('attend le choix du chauffeur et une vraie mesure', async () => {
  show('departure-1')
  expect(navigator.geolocation.watchPosition).not.toHaveBeenCalled()
  activate()
  expect(api.post).not.toHaveBeenCalled()
  await position()
  expect(api.post).toHaveBeenCalledWith(LIVE, expect.objectContaining({ capturedAt: new Date(clock).toISOString(), enabled: true }))
})
it('reste activé en arrière-plan et reprend la même session au retour', async () => {
  show('departure-1')
  activate()
  await position()
  setHidden(true)
  expect(api.delete).not.toHaveBeenCalled()
  setHidden(false)
  await position()
  expect(api.patch).toHaveBeenCalledWith(LIVE, expect.objectContaining({ sessionId: 'gps-session' }))
})
it('reprend après un rechargement, sans nouveau geste et depuis toute page', async () => {
  show('departure-1')
  activate()
  await position()
  cleanup()
  useLocationSharing.setState({ userId: null, departureId: null, liveId: null })
  render(<LocationSharingManager />)
  await position()
  expect(api.patch).toHaveBeenCalledWith(LIVE, expect.objectContaining({ sessionId: 'gps-session' }))
  expect(api.delete).not.toHaveBeenCalled()
})
it('un arrêt manuel est définitif', async () => {
  show('departure-1')
  activate()
  await position()
  fireEvent.click(screen.getByRole('button', { name: 'Arrêter le partage GPS' }))
  expect(api.delete).toHaveBeenCalledWith(LIVE, { data: { sessionId: 'gps-session' } })
  expect(navigator.geolocation.clearWatch).toHaveBeenCalledWith(7)
  cleanup()
  vi.mocked(navigator.geolocation.watchPosition).mockClear()
  render(<LocationSharingManager />)
  expect(navigator.geolocation.watchPosition).not.toHaveBeenCalled()
})
it('une panne garde le partage actif', async () => {
  show('departure-1')
  activate()
  vi.mocked(api.post).mockRejectedValueOnce(new Error('réseau'))
  await position()
  expect(screen.getByRole('alert')).toHaveTextContent('reprendra automatiquement')
  await position()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  act(() => failure({ code: 1 } as GeolocationPositionError))
  expect(screen.getByRole('alert')).toHaveTextContent('Autorisez la localisation')
  expect(screen.getByRole('button', { name: 'Arrêter le partage GPS' })).toBeInTheDocument()
})
it('une session périmée est rouverte, un départ supprimé est oublié', async () => {
  show('departure-1')
  activate()
  await position()
  vi.mocked(api.patch).mockRejectedValueOnce(new ApiError('Session arrêtée', 'CONFLICT', 409))
  await position()
  await position()
  expect(api.post).toHaveBeenCalledTimes(2)
  vi.mocked(api.patch).mockRejectedValueOnce(new ApiError('Départ introuvable', 'NOT_FOUND', 404))
  await position()
  expect(screen.getByRole('button', { name: 'Activer mon partage GPS' })).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('Départ introuvable')
})
it('une activation refusée par le serveur n’est pas mémorisée', async () => {
  vi.mocked(api.post).mockRejectedValueOnce(new ApiError('Trop tôt', 'CONFLICT', 409))
  show('departure-1')
  activate()
  await position()
  expect(screen.getByRole('alert')).toHaveTextContent('Trop tôt')
  expect(useLocationSharing.getState().departureId).toBeNull()
})
it('partage la position aux clients proches et aux colis transportés', async () => {
  vi.mocked(api.get).mockResolvedValue({ data: { parcelIds: ['p1'] } })
  show()
  activate()
  await position()
  expect(api.put).toHaveBeenCalledWith('/driver/discovery-location', { enabled: true, latitude: 14.7, longitude: -17.4 })
  expect(api.post).toHaveBeenCalledWith('/driver/location', expect.objectContaining({ parcelId: 'p1', accuracy: 12 }))
  // Indisponible : retiré de la recherche, mais le choix reste mémorisé.
  await act(async () => useAuthStore.setState({ user: { id: 'me', role: 'driver', driverStatus: 'offline' } as never }))
  expect(api.put).toHaveBeenLastCalledWith('/driver/discovery-location', { enabled: false })
  expect(useLocationSharing.getState().nearby).toBe(true)
})
it('ne publie pas un point acquis dans une session précédente', async () => {
  show('departure-1')
  activate()
  const old = callback
  act(() => useAuthStore.setState({ sessionId: 'other', user: { id: 'autre', role: 'driver' } as never }))
  callback = old
  await position()
  expect(api.post).not.toHaveBeenCalled()
  expect(useLocationSharing.getState().departureId).toBeNull()
})
