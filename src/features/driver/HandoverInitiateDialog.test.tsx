import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { HandoverInitiateDialog } from './HandoverInitiateDialog'
import type { Parcel } from '@/lib/api/types'
import * as api from '@/lib/api/handovers'
import { useAuthStore } from '@/store/auth'

vi.mock('@/lib/api/handovers', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/handovers')>('@/lib/api/handovers')
  return {
    ...actual,
    initiateHandover: vi.fn(),
    findReceivingDriver: vi.fn(),
    searchReceivingDrivers: vi.fn(),
    listHandovers: vi.fn(),
    cancelHandover: vi.fn(),
    confirmHandover: vi.fn(),
  }
})

const UUID = '11111111-1111-4111-8111-111111111111'
const TARGET_DRIVER = '22222222-2222-4222-8222-222222222222'

let qc: QueryClient
const login = (id: string) => useAuthStore.setState({ user: { id, fullName: 'Oumar', role: 'driver', email: null, phone: '+221770000202', status: 'active' } })
const parcel: Parcel = {
  id: UUID,
  trackingNumber: 'PC-TEST',
  senderName: 'Aïcha',
  senderPhone: '+221770000000',
  receiverName: 'Dest',
  receiverPhone: '+221780000000',
  status: 'picked_up',
  driverId: 'me',
  price: 5000,
} as Parcel

beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); login('me')
  vi.mocked(api.listHandovers).mockResolvedValue([])
  vi.mocked(api.searchReceivingDrivers).mockResolvedValue([])
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
})
afterEach(() => { cleanup(); qc.clear(); vi.unstubAllGlobals(); useAuthStore.setState({ user: null }) })

function mount() {
  return render(
    <QueryClientProvider client={qc}>
      <HandoverInitiateDialog parcel={parcel} onClose={() => {}} />
    </QueryClientProvider>,
  )
}

it("refuse un numéro de téléphone mal formé et n'appelle pas l'API", async () => {
  const user = userEvent.setup(); mount()
  const input = await screen.findByLabelText(/Téléphone du chauffeur/i)
  await user.type(input, 'abc')
  expect(screen.queryByRole('button', { name: /Rechercher le chauffeur/i })).toBeNull()
  expect(api.findReceivingDriver).not.toHaveBeenCalled()
  expect(api.initiateHandover).not.toHaveBeenCalled()
})

it("recherche un chauffeur par téléphone et affiche PIN + jeton QR", async () => {
  vi.mocked(api.initiateHandover).mockResolvedValue({
    handover: {
      id: '33333333-3333-4333-8333-333333333333',
      parcelId: UUID, fromDriverId: 'me', toDriverId: TARGET_DRIVER,
      initiatedAt: new Date().toISOString(), status: 'pending_pickup',
    },
    pickupPin: '123456', pickupQrToken: 'secret-token-xyz',
  })
  const user = userEvent.setup(); mount()
  const input = await screen.findByLabelText(/Téléphone du chauffeur/i)
  vi.mocked(api.findReceivingDriver).mockResolvedValue({ id: TARGET_DRIVER, fullName: 'Moussa Sy' })
  await user.type(input, '770000001')
  await user.click(screen.getByRole('button', { name: /Rechercher le chauffeur/i }))
  expect(await screen.findByText(/Moussa Sy/)).toBeInTheDocument()
  expect(api.findReceivingDriver).toHaveBeenCalledWith(UUID, '770000001')
  await user.click(screen.getByRole('button', { name: /Lancer le transfert/i }))
  await waitFor(() => expect(api.initiateHandover).toHaveBeenCalledWith(UUID, { toDriverId: TARGET_DRIVER }))
  expect(await screen.findByText('123456')).toBeInTheDocument()
  expect(screen.getByText('secret-token-xyz')).toBeInTheDocument()
})

const sentHandover = () => vi.mocked(api.initiateHandover).mockResolvedValue({
  handover: { id: 'h', parcelId: UUID, fromDriverId: 'me', toDriverId: TARGET_DRIVER, initiatedAt: new Date().toISOString(), status: 'pending_pickup' },
  pickupPin: '123456', pickupQrToken: 'secret',
})
const withContact = (select: () => Promise<unknown>) => vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { contacts: { select } }))

it('un contact est vérifié aussitôt, puis proposé au transfert suivant', async () => {
  withContact(async () => [{ name: ['Awa T'], tel: ['00221 77 000 00 01'] }])
  vi.mocked(api.findReceivingDriver).mockResolvedValue({ id: TARGET_DRIVER, fullName: 'Awa Sarr' }); sentHandover()
  const user = userEvent.setup(); const first = mount()
  await user.click(await screen.findByRole('button', { name: /Choisir dans mes contacts/ }))
  expect(await screen.findByText('Dans vos contacts : Awa T')).toBeInTheDocument()
  expect(api.findReceivingDriver).toHaveBeenCalledWith(UUID, '+221770000001')
  expect(api.initiateHandover).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /Lancer le transfert/ }))
  await screen.findByText('123456')
  first.unmount(); qc.clear()

  mount()
  await user.click(await screen.findByRole('button', { name: /Awa Sarr/ }))
  expect(await screen.findByRole('button', { name: /Lancer le transfert/ })).toBeInTheDocument()
  expect(api.findReceivingDriver).toHaveBeenCalledTimes(2)
  expect(api.initiateHandover).toHaveBeenCalledTimes(1)
})
it('garde un favori pour ce compte seulement et filtre par numéro', async () => {
  vi.mocked(api.findReceivingDriver).mockResolvedValue({ id: TARGET_DRIVER, fullName: 'Awa Sarr' })
  const user = userEvent.setup(); const first = mount()
  await user.type(await screen.findByLabelText(/téléphone du chauffeur/), '770000001')
  await user.click(screen.getByRole('button', { name: /Rechercher le chauffeur/ }))
  await user.click(await screen.findByRole('button', { name: /Ajouter aux favoris/ }))
  expect(screen.getByRole('button', { name: /Retirer des favoris/ })).toBeInTheDocument()
  first.unmount()

  const second = mount()
  expect(await screen.findByRole('button', { name: /Awa Sarr/ })).toBeInTheDocument()
  await user.type(screen.getByLabelText(/téléphone du chauffeur/), '999')
  expect(screen.queryByRole('button', { name: /Awa Sarr/ })).toBeNull()
  second.unmount(); login('autre'); mount()
  await screen.findByLabelText(/téléphone du chauffeur/)
  expect(screen.queryByText('Favoris et récents')).toBeNull()
})
it('fermer les contacts sans choisir ne lance aucune recherche', async () => {
  withContact(async () => [])
  const user = userEvent.setup(); mount()
  await user.click(await screen.findByRole('button', { name: /Choisir dans mes contacts/ }))
  expect(api.findReceivingDriver).not.toHaveBeenCalled()
  expect(screen.queryByRole('alert')).toBeNull()
})
it('sans accès aux contacts, le bouton n’est pas proposé', async () => {
  mount(); await screen.findByLabelText(/téléphone du chauffeur/)
  expect(screen.queryByRole('button', { name: /mes contacts/ })).toBeNull()
})
it('explique que l’on a saisi son propre numéro', async () => {
  const user = userEvent.setup(); mount()
  await user.type(await screen.findByLabelText(/téléphone du chauffeur/), '770000202')
  expect(await screen.findByText(/C’est votre propre numéro/)).toBeInTheDocument()
  expect(api.findReceivingDriver).not.toHaveBeenCalled()
})

const AWA: api.DriverSuggestion = { id: TARGET_DRIVER, fullName: 'Awa Sarr', profilePhoto: null, vehicleType: 'motorcycle', driverStatus: 'available', isVerified: true, phoneEnd: '01' }
it('propose les chauffeurs pendant la saisie, puis garde un favori sans son numéro', async () => {
  vi.mocked(api.searchReceivingDrivers).mockImplementation(async (_, query) => 'q' in query && !'awa sarr'.includes(query.q.toLowerCase()) ? [] : [AWA])
  const user = userEvent.setup(); const first = mount(); sentHandover()
  const input = await screen.findByLabelText(/téléphone du chauffeur/)
  await user.type(input, 'a')
  expect(api.searchReceivingDrivers).not.toHaveBeenCalled()
  await user.type(input, 'wa')
  const row = await screen.findByRole('button', { name: /Awa Sarr/ })
  expect(row).toHaveTextContent('Moto (2 roues) · numéro en …01')
  expect(row).toHaveTextContent('Disponible')
  expect(api.searchReceivingDrivers).toHaveBeenLastCalledWith(UUID, { q: 'awa' })
  await user.click(row)
  expect(api.initiateHandover).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /Ajouter aux favoris/ }))
  await user.click(screen.getByRole('button', { name: /Lancer le transfert/ }))
  await waitFor(() => expect(api.initiateHandover).toHaveBeenCalledWith(UUID, { toDriverId: TARGET_DRIVER }))
  first.unmount(); qc.clear()

  mount()
  await user.click(await screen.findByRole('button', { name: /Awa Sarr/ }))
  expect(await screen.findByRole('button', { name: /Lancer le transfert/ })).toBeInTheDocument()
  expect(api.findReceivingDriver).not.toHaveBeenCalled()
})
it('sans suggestions, le numéro complet reste utilisable', async () => {
  vi.mocked(api.searchReceivingDrivers).mockRejectedValue(new Error('404'))
  vi.mocked(api.findReceivingDriver).mockResolvedValue({ id: TARGET_DRIVER, fullName: 'Awa Sarr' })
  const user = userEvent.setup(); mount()
  await user.type(await screen.findByLabelText(/téléphone du chauffeur/), '770000001')
  expect(await screen.findByText(/Suggestions indisponibles/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Rechercher le chauffeur/ }))
  expect(await screen.findByRole('button', { name: /Lancer le transfert/ })).toBeInTheDocument()
})
