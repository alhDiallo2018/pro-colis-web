import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/store/auth'
import { dispatchApi } from '@/lib/api/dispatch'
import { NewParcelScreen } from './NewParcelScreen'

const create = vi.hoisted(() => vi.fn())
vi.mock('./hooks', () => ({
  useCreateParcel: () => ({ mutateAsync: create }),
  usePublicDriver: () => ({}),
  useDrivers: () => ({}),
  useZoneDrivers: () => ({}),
  useZones: () => ({
    data: [
      { id: 'd', name: 'Dakar' },
      { id: 't', name: 'Thiès' },
    ],
  }),
}))
vi.mock('@/lib/parcelSubmission', () => ({
  submissionStore: vi.fn(async () => undefined),
  clearSubmissionStore: vi.fn(),
  creationEvent: vi.fn(),
}))
vi.mock('@/lib/usePublicConfig', async (original) => {
  const config = await original<typeof import('@/lib/usePublicConfig')>()
  return { ...config, useLimits: config.getLimits }
})

function Location() {
  const url = useLocation()
  return <output>{url.pathname + url.search}</output>
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  useAuthStore.setState({ user: null })
  vi.restoreAllMocks()
  create.mockReset()
})

it.each(['start', 'already_started', 'disconnected'])(
  'Tiak-Tiak attend la confirmation et conserve le même colis (%s)',
  async (scenario) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
    useAuthStore.setState({
      user: { id: 'sender', fullName: 'Awa Test', phone: '+221770000000', role: 'client' } as never,
    })
    create.mockResolvedValue({ id: 'p1' })
    const read = vi
      .spyOn(dispatchApi, 'read')
      .mockResolvedValue(scenario === 'already_started' ? ({ status: 'searching' } as never) : null)
    const start = vi.spyOn(dispatchApi, 'start').mockResolvedValue({ status: 'searching' } as never)
    if (scenario === 'disconnected') start.mockRejectedValueOnce(new Error('Connexion interrompue'))
    const { container } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/client/nouveau?mode=tiak']}>
          <NewParcelScreen />
          <Location />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    function fill(name: string, value: string) {
      fireEvent.change(container.querySelector('[name="' + name + '"]')!, { target: { value } })
    }
    const next = () => screen.getByRole('button', { name: /Continuer/ })
    fill('receiverName', 'Moussa Test')
    fill('receiverPhone', '+221770000001')
    fireEvent.click(next())
    for (const name of ['Dakar', 'Thiès']) {
      fireEvent.click((await screen.findAllByText('Rechercher une zone...'))[0])
      fireEvent.click(await screen.findByText(name))
    }
    fireEvent.click(next())
    await screen.findByText('Détails du colis')
    fill('description', 'Livres')
    fill('weight', '8')
    fill('price', '1500')
    const previousButton = next()
    fireEvent.click(previousButton)
    const confirm = await screen.findByRole('button', { name: /Trouver un Tiak-Tiak/ })
    // Chromium peut soumettre le formulaire si le clic de navigation
    // requalifie le même bouton en bouton de confirmation.
    expect(confirm).not.toBe(previousButton)
    expect(create).not.toHaveBeenCalled()
    fireEvent.click(confirm)
    const target = '/client/colis/p1' + (scenario === 'disconnected' ? '?recherche=verifier' : '')
    await waitFor(() => expect(screen.getByText(target)).toBeInTheDocument())
    expect(create).toHaveBeenCalledTimes(1)
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        isFreeForBidding: false,
        proposedPrice: 1500,
        vehicleType: 'tricycle',
        requestId: expect.any(String),
      }),
    )
    expect(read).toHaveBeenCalledWith('p1')
    if (scenario === 'already_started') expect(start).not.toHaveBeenCalled()
    else expect(start).toHaveBeenCalledWith('p1', 1500, 'tricycle')
  },
)
