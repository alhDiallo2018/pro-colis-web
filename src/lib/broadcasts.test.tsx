import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BroadcastBanner } from '@/components/BroadcastBanner'
import { fetchActiveBroadcasts } from '@/lib/api/broadcasts'
import { primeTimingsCache } from '@/lib/usePublicConfig'
import { useAuthStore } from '@/store/auth'
vi.mock('@/lib/api/broadcasts', () => ({ fetchActiveBroadcasts: vi.fn() }))

const HOUR = 3_600_000
const user = (id: string) => ({ id, fullName: 'Awa', role: 'client' as const, email: null, phone: '1', status: 'active' as const })
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0) })
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const close = () => fireEvent.click(screen.getByRole('button', { name: 'Masquer ce message' }))

beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); primeTimingsCache(undefined)
  const iso = (h: number) => new Date(Date.now() + h * HOUR).toISOString()
  vi.mocked(fetchActiveBroadcasts).mockResolvedValue([{ id: 'b', title: 'Info', message: 'Garage fermé', targetRoles: ['client'], type: 'info', active: true, startsAt: iso(-1), endsAt: iso(99), createdAt: iso(-1) }])
  useAuthStore.setState({ user: user('awa'), accessToken: 'x' })
})
afterEach(() => { cleanup(); useAuthStore.setState({ user: null, accessToken: null }); vi.useRealTimers(); vi.restoreAllMocks() })

it('la croix masque aussitôt le message, qui revient après 2 heures', async () => {
  render(<BroadcastBanner />); await settle()
  close()
  expect(screen.queryByText('Garage fermé')).toBeNull()
  expect(screen.getByRole('status')).toHaveTextContent('Message masqué pendant 2 heures')
  await wait(2 * HOUR - 1000)
  expect(screen.queryByText('Garage fermé')).toBeNull()
  expect(screen.queryByRole('status')).toBeNull()
  await wait(2000)
  expect(screen.getByText('Garage fermé')).toBeInTheDocument()
})
it('reste masqué après un rechargement, mais pas pour un autre compte', async () => {
  const view = render(<BroadcastBanner />); await settle()
  close(); view.unmount()
  render(<BroadcastBanner />); await settle()
  expect(screen.queryByText('Garage fermé')).toBeNull()
  act(() => useAuthStore.setState({ user: user('moussa') })); await settle()
  expect(screen.getByText('Garage fermé')).toBeInTheDocument()
})
it('« Annuler » fait revenir le message', async () => {
  render(<BroadcastBanner />); await settle()
  close()
  fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
  expect(screen.getByText('Garage fermé')).toBeInTheDocument()
})
it('suit la durée réglée par l’administrateur', async () => {
  primeTimingsCache({ broadcastSnoozeHours: 1 })
  render(<BroadcastBanner />); await settle()
  close()
  expect(screen.getByRole('status')).toHaveTextContent('pendant 1 heure')
  await wait(HOUR + 1000)
  expect(screen.getByText('Garage fermé')).toBeInTheDocument()
})
it('un message fermé avec l’ancienne version redevient visible', async () => {
  localStorage.setItem('procolis-broadcasts-dismissed', '["b"]')
  render(<BroadcastBanner />); await settle()
  expect(screen.getByText('Garage fermé')).toBeInTheDocument()
})
it('fonctionne même si le navigateur refuse l’enregistrement', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('refusé') })
  render(<BroadcastBanner />); await settle()
  close()
  expect(screen.queryByText('Garage fermé')).toBeNull()
})
