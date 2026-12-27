import { StrictMode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider, type RouteObject } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { MesColisScreen } from '@/features/client/MesColisScreen'
import { SuiviScreen } from '@/features/client/SuiviScreen'
import { TransitLinePicker } from '@/features/transport/TransitLinePicker'
import { listTransitLines } from '@/lib/api/transit'
import { ChauffeursPage } from '@/features/superAdmin/ChauffeursPage'
import { PageStateProvider } from './PageStateProvider'
import { queryClient } from '@/lib/queryClient'
import { useAuthStore } from '@/store/auth'
import { listSent, listReceived, track } from '@/lib/api/parcels'
import { listMessageRecipients } from '@/lib/api/manualMessages'
import type { Parcel } from '@/lib/api/types'

vi.mock('@/lib/api/transit', () => ({ listTransitLines: vi.fn() }))
vi.mock('@/lib/api/parcels', () => ({ listSent: vi.fn(), listReceived: vi.fn(), track: vi.fn() }))
vi.mock('@/lib/api/manualMessages', () => ({ listMessageRecipients: vi.fn() }))
vi.mock('@/components/QrCode', () => ({ QrCode: () => null }))

const parcel: Parcel = {
  id: 'a', trackingNumber: 'PC-TEST-1234', status: 'delivered',
  departureCity: 'Dakar', arrivalCity: 'Thiès',
  senderName: 'Omar', receiverName: 'Awa', senderPhone: '', receiverPhone: '',
}

function open(path: string, element: RouteObject['element']) {
  // Le cache de production et le double montage de StrictMode permettent de
  // détecter les requêtes induites par la navigation ou les effets de montage.
  const router = createMemoryRouter([{
    element: <PageStateProvider><Outlet /></PageStateProvider>,
    children: [{ path, element }, { path: '*', element: <h1>Autre page</h1> }],
  }], { initialEntries: [path] })
  render(<StrictMode><QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider></StrictMode>)
  return async (to: number | string) => {
    await act(async () => {
      if (typeof to === 'number') await router.navigate(to)
      else await router.navigate(to)
    })
  }
}

afterEach(() => {
  cleanup()
  queryClient.clear()
  useAuthStore.setState({ sessionId: null })
  vi.resetAllMocks()
})

it('retrouve les colis reçus et les filtres sans recharger les deux onglets', async () => {
  const user = userEvent.setup()
  vi.mocked(listSent).mockResolvedValue({ parcels: [] })
  vi.mocked(listReceived).mockResolvedValue({ parcels: [parcel] })
  const go = open('/client/colis', <MesColisScreen />)
  await screen.findByText('Aucun colis envoyé')
  expect(listReceived).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /Reçus/ }))
  await user.type(await screen.findByLabelText('Rechercher un colis'), 'Thiès')
  await user.click(screen.getByRole('button', { name: /Livrés/ }))
  await user.selectOptions(screen.getByLabelText('Trier les colis'), 'old')
  await user.click(screen.getByText(parcel.trackingNumber))
  await screen.findByText('Autre page')
  await go(-1)
  expect(screen.getByLabelText('Rechercher un colis')).toHaveValue('Thiès')
  expect(screen.getByLabelText('Trier les colis')).toHaveValue('old')
  expect(screen.getByRole('button', { name: /Livrés/ })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByText(parcel.trackingNumber)).toBeVisible()
  expect(listSent).toHaveBeenCalledTimes(1)
  expect(listReceived).toHaveBeenCalledTimes(1)

  // Après une mutation, seule la liste visible doit être revalidée.
  await go(1)
  await queryClient.invalidateQueries({ queryKey: ['client', 'parcels'] })
  vi.mocked(listReceived).mockResolvedValue({ parcels: [{ ...parcel, trackingNumber: 'PC-NEW1-1234' }] })
  await go(-1)
  await screen.findByText('PC-NEW1-1234')
  expect(listReceived).toHaveBeenCalledTimes(2)
  expect(listSent).toHaveBeenCalledTimes(1)
})

it('reprend la recherche serveur directement en page 2, sans repasser par la liste vide', async () => {
  const user = userEvent.setup()
  vi.mocked(listMessageRecipients).mockImplementation(async ({ page = 1, search }) => ({
    users: [{ id: '1', role: 'driver', fullName: search ? 'Awa ' + page : 'Omar', phone: '770000000' }],
    pagination: { page, total: 23, limit: 20, totalPages: 2 },
  }))
  const go = open('/admin/chauffeurs', <ChauffeursPage />)
  await screen.findByText('Omar')
  await user.type(screen.getByLabelText('Rechercher un chauffeur'), 'Awa')
  await screen.findByText('Awa 1')
  await user.click(screen.getByRole('button', { name: 'Suivant' }))
  await user.click(await screen.findByText('Awa 2'))
  await screen.findByText('Autre page')
  // Même si le cache du filtre par défaut est périmé, le retour ne doit
  // jamais y souscrire, même pendant le délai de recherche.
  await queryClient.invalidateQueries({ predicate: q => q.queryKey[3] === '' })
  await go(-1)
  expect(screen.getByLabelText('Rechercher un chauffeur')).toHaveValue('Awa')
  expect(screen.getByText('Awa 2')).toBeVisible()
  expect(listMessageRecipients).toHaveBeenCalledTimes(3)
})

it('isole deux visites du suivi et oublie la saisie après un changement de session', async () => {
  const user = userEvent.setup()
  vi.mocked(track).mockResolvedValue(parcel)
  const go = open('/track', <SuiviScreen />)
  const field = () => screen.getByPlaceholderText('PC-XXXX-XXXX')
  await user.type(field(), parcel.trackingNumber)
  await user.click(screen.getByRole('button', { name: /Suivre/ }))
  await screen.findByText(parcel.trackingNumber)
  await user.clear(field())
  await user.type(field(), 'brouillon')
  await go('/autre')
  await go('/track')
  expect(field()).toHaveValue('')
  await go(-2)
  expect(field()).toHaveValue('brouillon')
  expect(screen.getByText(parcel.trackingNumber)).toBeVisible()
  expect(track).toHaveBeenCalledTimes(1)
  await go('/autre')
  act(() => useAuthStore.setState({ sessionId: 'autre-session' }))
  await go(-1)
  await waitFor(() => expect(field()).toHaveValue(''))
  expect(screen.queryByText(parcel.trackingNumber)).toBeNull()
  expect(track).toHaveBeenCalledTimes(1)
})

it('conserve les résultats pendant la revalidation d’une liste périmée', async () => {
  const key = ['client', 'parcels', 'sent', { limit: 100 }]
  queryClient.setQueryData(key, { parcels: [parcel] }, { updatedAt: Date.now() - 60_000 })
  let finish!: (value: { parcels: Parcel[] }) => void
  vi.mocked(listSent).mockImplementation(() => new Promise(resolve => { finish = resolve }))
  open('/client/colis', <MesColisScreen />)
  expect(screen.getByText(parcel.trackingNumber)).toBeVisible()
  expect(listSent).toHaveBeenCalledTimes(1)
  expect(listReceived).not.toHaveBeenCalled()
  finish({ parcels: [{ ...parcel, trackingNumber: 'PC-NEUF-1234' }] })
  await screen.findByText('PC-NEUF-1234')
  expect(screen.queryByText(parcel.trackingNumber)).toBeNull()
})

it('restaure la recherche de ligne sans recharger le catalogue de l’opérateur', async () => {
  const user = userEvent.setup()
  vi.mocked(listTransitLines).mockResolvedValue([{
    id: 'l1', operator: 'ddd', number: '45', direction: 'aller',
    name: '45', origin: 'Keur Massar', destination: 'Parcelles',
  }])
  const go = open('/driver/annonces', <TransitLinePicker value={null} onChange={vi.fn()} />)
  expect(listTransitLines).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /Dakar Dem Dikk/ }))
  await screen.findByText('Aller')
  await user.type(screen.getByRole('searchbox'), 'Massar')
  await go('/driver/missions')
  await go(-1)
  expect(screen.getByRole('searchbox')).toHaveValue('Massar')
  expect(screen.getByText('Aller')).toBeVisible()
  expect(listTransitLines).toHaveBeenCalledTimes(1)
})
