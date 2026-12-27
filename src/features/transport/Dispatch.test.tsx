import { quickVehicle } from '@/lib/api/dispatch'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api, ApiError } from '@/lib/api/client'
import { useAuthStore } from '@/store/auth'
import { notificationAction } from '@/lib/notification-links'
import { ActiveDispatch, IncomingDispatches, ParcelDispatch } from './Dispatch'

const state = {
  parcelId: 'p1',
  status: 'searching',
  offers: [],
  price: 1200,
  round: 1,
  remainingMs: 20000,
  pollMs: 10000,
}
const incoming = {
  id: 'o1',
  price: 1200,
  remainingMs: 20000,
  distanceKm: 1.2,
  weight: 1,
  photos: [],
  from: { name: 'Mermoz' },
  to: { name: 'Ouakam' },
}
function Location() {
  return <output>{useLocation().pathname}</output>
}
function show(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        {node}
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
beforeEach(() => useAuthStore.setState({ user: { id: 'u1', role: 'client' } as never }))
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('ouvre la recherche commencée depuis un autre appareil', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { active: state } })
  show(<ActiveDispatch />)
  fireEvent.click(await screen.findByText('Voir la demande'))
  expect(get).toHaveBeenCalledWith('/client/dispatch/active')
  expect(screen.getByText('/client/colis/p1')).toBeInTheDocument()
})

it('propose une moto pour un colis existant et refuse une baisse en cours de recherche', async () => {
  vi.spyOn(api, 'get')
    .mockRejectedValueOnce(new ApiError('Absente', 'NOT_FOUND', 404))
    .mockResolvedValue({ data: { dispatch: state } })
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { dispatch: state } })
  show(<ParcelDispatch id="p1" price={1200} />)
  fireEvent.click(await screen.findByText('Chercher à proximité'))
  fireEvent.click(screen.getByText('Lancer la recherche'))
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/client/parcels/p1/dispatch', {
      price: 1200,
      vehicleType: 'motorcycle',
    }),
  )
  fireEvent.click(await screen.findByText('Augmenter le prix'))
  expect(screen.getByRole('button', { name: 'Confirmer le prix' })).toBeDisabled()
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '1500' } })
  fireEvent.click(screen.getByText('Confirmer le prix'))
  await waitFor(() =>
    expect(post).toHaveBeenLastCalledWith('/client/parcels/p1/dispatch', {
      price: 1500,
      vehicleType: 'motorcycle',
    }),
  )
})

it('conserve les contre-offres après expiration et publie uniquement sur action', async () => {
  const data = {
    ...state,
    status: 'expired',
    offers: [{ id: 'o1', name: 'Awa S.', round: 1, status: 'countered', counterPrice: 2000, distanceKm: 2 }],
  }
  vi.spyOn(api, 'get').mockResolvedValue({ data: { dispatch: data } })
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { dispatch: { ...data, status: 'accepted', driver: { name: 'Awa' } } } })
  show(<ParcelDispatch id="p1" />)
  expect(await screen.findByText('Publier une annonce')).toBeInTheDocument()
  expect(post).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /Accepter/ }))
  await waitFor(() => expect(post).toHaveBeenCalledWith('/client/parcels/p1/dispatch/offers/o1/accept'))
})

it.each(['accept', 'counter', 'decline'])(
  'répond côté chauffeur avec %s et ignore les offres expirées',
  async (action) => {
    useAuthStore.setState({ user: { id: 'd1', role: 'driver', driverStatus: 'available' } as never })
    vi.spyOn(api, 'get').mockResolvedValue({
      data: { pollMs: 5000, offers: [incoming, { ...incoming, id: 'expired', remainingMs: 0 }] },
    })
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue({ data: { parcelId: action === 'accept' ? 'p1' : null } })
    show(<IncomingDispatches />)
    await screen.findByText(/Mermoz/)
    expect(screen.getAllByText(/Ouakam/)).toHaveLength(1)
    if (action === 'counter') {
      fireEvent.click(screen.getByText('Proposer un prix'))
      fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '1800' } })
      fireEvent.click(screen.getByText('Envoyer mon tarif'))
    } else fireEvent.click(screen.getByRole('button', { name: action === 'accept' ? /Accepter/ : /Refuser/ }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/driver/dispatch-offers/o1/respond',
        action === 'decline' ? { action } : { action, price: action === 'accept' ? 1200 : 1800 },
      ),
    )
    if (action === 'accept') expect(await screen.findByText('/driver/missions')).toBeInTheDocument()
  },
)

it('ouvre les demandes uniquement pour le chauffeur', () => {
  const n = { type: 'dispatch_offer' } as Parameters<typeof notificationAction>[0]
  expect(notificationAction(n, 'driver')?.to).toBe('/driver')
  expect(notificationAction(n, 'client')).toBeNull()
})

it('reprend les catégories et limites de poids de la livraison rapide Flutter', () => {
  expect([1, 5, 5.1, 20, 20.1, 100, 101].map((w) => quickVehicle(w)?.type)).toEqual([
    'motorcycle',
    'motorcycle',
    'tricycle',
    'tricycle',
    'truck',
    'truck',
    undefined,
  ])
})
