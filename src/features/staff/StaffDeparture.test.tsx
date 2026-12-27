import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import type { User } from '@/lib/api/types'
import { StaffDeparture } from './StaffDeparture'

const { publish, getMine } = vi.hoisted(() => ({ publish: vi.fn(), getMine: vi.fn() }))
vi.mock('@/lib/api/vehicles', () => ({ getMine }))
vi.mock('@/lib/api/advertisements', () => ({
  departureDrivers: async () => [{ id: 'driver', fullName: 'Aminata Diop', phone: '770000000',
    vehicle: { id: 'vehicle', model: 'Voyage', type: 'gp', serviceType: 'gp', capacity: 12 } }],
  create: publish,
}))
vi.mock('@/lib/usePublicConfig', () => ({ useLimits: () => ({ annonceDescriptionMaxChars: 500, maxTripStops: 40 }) }))
vi.mock('@/lib/useReferenceData', () => ({ useReferenceData: () => ({}) }))
vi.mock('@/lib/api/zones', () => ({ listPublic: async () => [] }))
vi.mock('@/components/VoiceRecorder', () => ({ VoiceRecorder: () => null }))
vi.mock('@/components/GarageSearchSelect', () => ({
  GarageSearchSelect: ({ label, onChange }: { label: string; onChange: (id: string) => void }) =>
    <button onClick={() => onChange(label)}>{label}</button>,
}))

afterEach(() => { cleanup(); vi.clearAllMocks() })

it('publie le retour GP du chauffeur sélectionné avec sa capacité et un horaire rapide', async () => {
  const user = userEvent.setup()
  const published = vi.fn()
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  render(<QueryClientProvider client={cache}>
    <StaffDeparture actor={{ role: 'support', id: 'staff' } as User} close={vi.fn()} published={published} />
  </QueryClientProvider>)
  await user.click(await screen.findByText('Aminata Diop'))
  for (const label of ['Départ', 'Arrivée', 'Inverser le trajet', 'Dans 30 min', 'Publier pour ce chauffeur']) {
    await user.click(await screen.findByText(label))
  }
  await waitFor(() => expect(published).toHaveBeenCalledWith('Aminata Diop'))
  expect(getMine).not.toHaveBeenCalled()
  expect(publish.mock.calls[0][0]).toMatchObject({
    driverId: 'driver', vehicleId: 'vehicle', departureZoneId: 'Arrivée', arrivalZoneId: 'Départ',
    availableWeight: 12, itinerary: { serviceType: 'gp' },
  })
})
