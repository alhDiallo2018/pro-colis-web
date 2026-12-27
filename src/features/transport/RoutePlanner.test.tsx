import { beforeEach, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, MemoryRouter } from 'react-router-dom'
import type { Schedule } from './domain'
import { RoutePlanner } from './RoutePlanner'
import { useAuthStore } from '@/store/auth'
import { api, ApiError } from '@/lib/api/client'
import type { User } from '@/lib/api/types'
vi.mock('@/lib/api/client', async () => {
  const actual = await vi.importActual<typeof import('@/lib/api/client')>('@/lib/api/client')
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } }
})
const template = {
  id: 'template-1',
  name: '45 · Keur Massar → Parcelles',
  data: {
    availableWeight: 100,
    proposedPrice: 1500,
    itinerary: {
      serviceType: 'shuttle',
      lineNumber: '45',
      stops: [
        { zoneId: 'a', name: 'Keur Massar', offsetMinutes: 0 },
        { zoneId: 'b', name: 'Parcelles', offsetMinutes: 60 },
      ],
    },
  },
}
function mount() {
  return render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/driver/annonces']}>
        <Link to="#route-import">Importer des trajets</Link>
        <RoutePlanner />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
beforeEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
  useAuthStore.setState({
    user: { id: 'driver-1', role: 'driver' } as User,
    sessionId: 'session-1',
  })
  vi.mocked(api.get).mockResolvedValue({ data: { templates: [template] } })
})
it('publie 50 départs et reprend exactement la même demande après une réponse perdue, même après réouverture', async () => {
  vi.mocked(api.post)
    .mockRejectedValueOnce(new ApiError('Réponse perdue', 'NETWORK_ERROR', 0))
    .mockResolvedValueOnce({ data: { count: 50 } })
  const view = mount()
  fireEvent.click(await screen.findByRole('button', { name: template.name }))
  fireEvent.change(screen.getByLabelText('Premier départ'), {
    target: { value: '2030-01-01T08:00' },
  })
  fireEvent.change(screen.getByLabelText('Nombre de départs (1–100)'), {
    target: { value: '50' },
  })
  fireEvent.click(screen.getByLabelText('Alterner aller et retour'))
  fireEvent.click(screen.getByRole('button', { name: 'Publier 50 départ(s)' }))
  await screen.findByText('Réponse perdue')
  expect(api.post).toHaveBeenCalledTimes(1)
  const original = vi.mocked(api.post).mock.calls[0][1] as Schedule
  expect(original.departures).toHaveLength(50)
  expect(original.proposedPrice).toBeNull()
  expect(screen.queryByLabelText('Prix (FCFA), vide : à négocier')).not.toBeInTheDocument()
  view.unmount()
  mount()
  fireEvent.click(
    await screen.findByRole('button', {
      name: 'Vérifier / reprendre la publication',
    }),
  )
  await screen.findByText('50 départ(s) publié(s).')
  expect(vi.mocked(api.post).mock.calls[1][1]).toEqual(original)
  expect(localStorage.getItem('procolis-route-schedule:driver-1')).toBeNull()
})
it('ne reprend pas la publication privée d’un autre compte', async () => {
  localStorage.setItem(
    'procolis-route-schedule:other',
    JSON.stringify({ template, payload: { requestId: 'x', departures: [] } }),
  )
  mount()
  await waitFor(() => expect(api.get).toHaveBeenCalled())
  expect(
    screen.queryByRole('button', {
      name: 'Vérifier / reprendre la publication',
    }),
  ).not.toBeInTheDocument()
  expect(api.post).not.toHaveBeenCalled()
})

it('rouvre l’import depuis les annonces sans perdre le trajet en cours', async () => {
  mount()
  fireEvent.click(await screen.findByRole('button', { name: template.name }))
  const summary = screen.getByText('Importer mes trajets (Excel ou CSV)')
  const link = screen.getByRole('link', { name: 'Importer des trajets' })
  fireEvent.click(link)
  await waitFor(() => expect(summary.parentElement).toHaveAttribute('open'))
  fireEvent.click(summary)
  expect(summary.parentElement).not.toHaveAttribute('open')
  fireEvent.click(link)
  await waitFor(() => expect(summary.parentElement).toHaveAttribute('open'))
  expect(screen.getByLabelText('Premier départ')).toBeInTheDocument()
})

it('reprend une ligne de bus en un lot avec le même identifiant de demande', async () => {
  const transit = { ...template, id: 'transit:971ee1da-bc69-4d14-85ea-c23d64976f7e' }
  const payload = { requestId: crypto.randomUUID(), availableWeight: 20, proposedPrice: null,
    departures: [1,2].map(hour => ({ departureAt: new Date(Date.now()+hour*3600000).toISOString(), reverse: hour===2 })) }
  localStorage.setItem('procolis-route-schedule:driver-1', JSON.stringify({template:transit,payload}))
  vi.mocked(api.post).mockResolvedValueOnce({data:{count:2}})
  mount()
  fireEvent.click(await screen.findByRole('button', {name:'Vérifier / reprendre la publication'}))
  await screen.findByText('2 départ(s) publié(s).')
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(api.post).toHaveBeenCalledWith('/driver/route-templates/'+transit.id+'/departures',payload)
})
