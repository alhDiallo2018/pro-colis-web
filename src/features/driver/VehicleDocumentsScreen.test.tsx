import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { api } from '@/lib/api/client'
import { listVerifications, myIdentityStatus } from '@/lib/api/identity'
import { workspace, experience } from '@/features/experience/api'
import { VehicleDocumentsScreen } from './VehicleDocumentsScreen'
import { RouteFailure } from '@/routes/RouteFailure'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const dossier = {
  status: 'pending',
  isVerified: false,
  approvedCount: 0,
  requiredCount: 1,
  documentTypes: [{ code: 'insurance', label: 'Assurance', appliesTo: 'vehicle', isRequired: true }],
  documents: [],
  identity: null,
}

it('accepte une nouvelle tentative après une réponse sans documentTypes sans quitter le dossier', async () => {
  let ready = false
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data:
      url === '/driver/vehicle'
        ? { vehicle: null }
        : ready
          ? dossier
          : { ...dossier, documentTypes: undefined },
  }))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <VehicleDocumentsScreen />
    </QueryClientProvider>,
  )
  expect(await screen.findByText(/données reçues pour vos documents sont incomplètes/)).toBeTruthy()
  expect(screen.queryByLabelText(/Ajouter ·/)).toBeNull()
  ready = true
  fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
  expect(await screen.findByLabelText('Ajouter · Assurance · Recto')).toBeTruthy()
  expect(screen.getByText('Aucun véhicule renseigné')).toBeTruthy()
})

it.each([{ documents: null }, { documents: [null] }, { documentTypes: {} }, { documentTypes: [{}] }])(
  'signale un dossier invalide %o',
  async (invalid) => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { ...dossier, ...invalid } })
    await expect(myIdentityStatus()).rejects.toMatchObject({ code: 'INCOMPLETE_RESPONSE' })
  },
)

it('refuse un dossier de validation tronqué et conserve la lecture seule sans droits explicites', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { verifications: [] } })
  await expect(listVerifications()).rejects.toMatchObject({ code: 'INCOMPLETE_RESPONSE' })
  get.mockResolvedValue({ data: { verifications: [], summary: { total: 0 }, pagination: { totalPages: 0 } } })
  await expect(listVerifications()).resolves.toMatchObject({ canReview: false, canDelete: false })
})

it('distingue les outils sans données des outils dont la réponse est incomplète', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { drafts: [], receipts: [] } })
  await expect(workspace()).rejects.toMatchObject({ code: 'INCOMPLETE_RESPONSE' })
  get.mockResolvedValue({ data: { experience: { receipts: [], complaints: [] } } })
  await expect(experience('p1')).rejects.toMatchObject({ code: 'INCOMPLETE_RESPONSE' })
  get.mockResolvedValue({ data: { drafts: [], alerts: [], receipts: [] } })
  await expect(workspace()).resolves.toMatchObject({ alerts: [] })
})

it('masque les détails techniques et propose une issue en cas d’erreur de route', async () => {
  const router = createMemoryRouter([
    {
      path: '/',
      loader: () => {
        throw Error('détail technique privé')
      },
      element: <main />,
      errorElement: <RouteFailure />,
    },
  ])
  render(<RouterProvider router={router} />)
  expect(await screen.findByText('Impossible d’afficher cette page')).toBeTruthy()
  expect(screen.queryByText(/détail technique privé|Unexpected Application Error/)).toBeNull()
  expect(screen.getByRole('link', { name: /accueil/ }).getAttribute('href')).toBe('/app')
})
