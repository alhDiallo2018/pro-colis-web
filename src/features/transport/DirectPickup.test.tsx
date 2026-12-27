import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Advertisement } from '@/lib/api/advertisements'
import { api } from '@/lib/api/client'
import { activePickup, choices, capacity } from './pickup'
import {
  DirectPickup,
  DriverPickup,
  DriverProof,
  SenderProof,
} from './DirectPickup'

vi.mock('@/lib/api/client', async (original) => ({
  ApiError: (await original<typeof import('@/lib/api/client')>()).ApiError,
  api: { post: vi.fn(), put: vi.fn() },
}))
vi.mock('@/components/QrCode', () => ({
  QrCode: ({ value }: { value: string }) => <span>{value}</span>,
}))
const stops = ['Dakar', 'Diamniadio', 'Thiès', 'Kaolack', 'Tambacounda'].map(
  (name, i) => ({ name, zoneId: 'z' + i, offsetMinutes: i * 60 }),
)
const until = Date.now() + 600000
const ad: Advertisement = {
  id: 'car',
  driverId: 'moussa',
  status: 'open',
  availableWeight: 8,
  proposedPrice: 1500,
  itinerary: { stops, serviceType: 'trip' },
  pickupPlan: {
    window: {
      zoneId: 'z1',
      openUntil: new Date(until).toISOString(),
      closed: false,
    },
    legs: [8, 5, 2, 6].map((remainingKg, i) => ({
      zoneId: 'z' + i,
      remainingKg,
      until: i === 0 ? 0 : until,
    })),
  },
}
let client: QueryClient
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  vi.mocked(api.post).mockResolvedValue({
    data: { offer: { id: 'offer', parcel: { trackingNumber: 'PC-12' } } },
  })
})
afterEach(() => {
  cleanup()
  client.clear()
  vi.clearAllMocks()
})
const component = (trip: Advertisement = ad) => (
  <QueryClientProvider client={client}>
    <DirectPickup ad={trip} onExisting={() => {}} />
  </QueryClientProvider>
)
it('respecte les portions, la fermeture et le terminus', () => {
  expect(choices(ad).map((s) => s.name)).toEqual([
    'Diamniadio',
    'Thiès',
    'Kaolack',
  ])
  expect(activePickup(ad)?.name).toBe('Diamniadio')
  expect(activePickup(ad, until)).toBeUndefined()
  expect(capacity(ad, 'z1', 'z3')).toBe(2)
  expect(capacity(ad, 'z3', 'z4')).toBe(6)
  expect(capacity(ad, 'z3', 'z2')).toBe(0)
})
it('envoie une proposition au prochain arrêt et garde la même clé après une erreur réseau', async () => {
  vi.mocked(api.post).mockRejectedValueOnce(new Error('Connexion interrompue'))
  render(component())
  const change = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  change('Je remets à', 'z2')
  change('Retrait à', 'z3')
  fireEvent.click(screen.getByText('Faire signe à Thiès'))
  change('Contenu du colis', 'Livres')
  change('Poids (kg)', '3')
  change('Destinataire', 'Fatou Diop')
  change('Téléphone du destinataire', '77 000 00 01')
  change('Paiement', 'cash')
  const send = () =>
    screen.getByRole('button', { name: /Proposer au chauffeur/ })
  fireEvent.click(send())
  expect(api.post).not.toHaveBeenCalled()
  change('Poids (kg)', '1,5')
  fireEvent.click(send())
  await screen.findByText('Connexion interrompue')
  fireEvent.click(send())
  await screen.findByText(/PC-12/)
  const calls = vi.mocked(api.post).mock.calls
  expect(calls[0]).toEqual(calls[1])
  expect(calls[0]).toMatchObject([
    '/advertisements/car/offers',
    {
      price: 1500,
      requestId: expect.any(String),
      newParcel: {
        departureZoneId: 'z2',
        arrivalZoneId: 'z3',
        weight: 1.5,
        paymentChannel: 'cash',
        receiverPhone: '770000001',
      },
    },
  ])
})
it('ne déplace pas une demande en cours quand le chauffeur repart', () => {
  const { rerender } = render(component())
  fireEvent.click(screen.getByText('Remettre sur place'))
  const legs = ad.pickupPlan!.legs.map((leg, i) =>
    i === 1 ? { ...leg, until: 0 } : leg,
  )
  rerender(component({ ...ad, pickupPlan: { window: null, legs } }))
  expect(screen.getByText(/Cet arrêt est passé/)).toBeTruthy()
  expect(api.post).not.toHaveBeenCalled()
})
it('le QR ne communique que le voyage et la zone, puis le chauffeur ferme la collecte', async () => {
  render(
    <QueryClientProvider client={client}>
      <DriverPickup ad={ad} />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByText('Afficher le QR du trajet'))
  expect(
    screen.getByText(location.origin + '/client/annonces/car?from=z1'),
  ).toBeTruthy()
  fireEvent.click(screen.getByText('Fermer la collecte et repartir'))
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith('/advertisements/car/pickup-window', {
      zoneId: 'z1',
      action: 'close',
    }),
  )
})
it('le code est demandé par le client et la collecte porte sur le colis accepté', async () => {
  const offer = {
    id: 'offer-1',
    advertisementId: 'car',
    clientId: 'awa',
    price: 1000,
    status: 'accepted',
    parcelId: 'parcel-1',
    parcel: { id: 'parcel-1', trackingNumber: 'PC-12' },
  }
  vi.mocked(api.post).mockResolvedValueOnce({
    data: { pin: '456732', expiresAt: new Date(until).toISOString() },
  })
  vi.mocked(api.put).mockResolvedValue({ data: { success: true } })
  render(
    <QueryClientProvider client={client}>
      <SenderProof offer={offer} />
      <DriverProof offer={offer} />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByText('PIN de collecte · PC-12'))
  await screen.findByText('456732')
  expect(api.post).toHaveBeenCalledWith(
    '/advertisements/car/offers/offer-1/pickup-pin',
    {},
  )
  fireEvent.keyDown(document, { key: 'Escape' })
  fireEvent.click(screen.getByText('Vérifier le PIN'))
  fireEvent.change(screen.getByLabelText('PIN de collecte de l’expéditeur'), {
    target: { value: '456732' },
  })
  fireEvent.click(screen.getByText('Colis reçu en main propre'))
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith('/driver/parcels/parcel-1/pickup', {
      pickupPin: '456732',
    }),
  )
})
