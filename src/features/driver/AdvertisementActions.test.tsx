import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { AdvertisementActions } from './AdvertisementActions'
import type { Advertisement } from '@/lib/api/advertisements'
import { Disputes } from '@/features/shared/AccountTools'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})
const ad: Advertisement = {
  id: 'a1',
  driverId: 'd1',
  status: 'open',
  departureAt: '2025-10-18T18:05:20Z',
  offers: [],
}
function show(view = <AdvertisementActions ad={ad} />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}>{view}</QueryClientProvider>)
}
it('modifie seulement les champs édités et conserve tous les arrêts et l’heure originale', async () => {
  const edit = vi.spyOn(api, 'put').mockResolvedValue({ data: {} })
  show()
  fireEvent.click(screen.getByText('Modifier mon annonce'))
  fireEvent.change(screen.getByLabelText(/Description/), { target: { value: 'Départ au terminus' } })
  fireEvent.click(screen.getByText('Enregistrer'))
  await waitFor(() =>
    expect(edit).toHaveBeenCalledWith('/advertisements/a1', { description: 'Départ au terminus' }),
  )
})
it('ne retire une annonce qu’après confirmation', async () => {
  const remove = vi.spyOn(api, 'delete').mockResolvedValue({ data: {} })
  show()
  fireEvent.click(screen.getByText('Modifier mon annonce'))
  fireEvent.click(screen.getByText('Retirer cette annonce'))
  expect(remove).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Confirmer le retrait'))
  await waitFor(() => expect(remove).toHaveBeenCalledWith('/advertisements/a1'))
})
it('protège une annonce acceptée et distingue les passages déjà confirmés', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: { confirmations: [{ offerId: 'o1', type: 'pickup', confirmedAt: '2026-01-01T05:01:00Z' }] },
  })
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
  show(
    <AdvertisementActions
      ad={{
        ...ad,
        offers: [
          {
            id: 'o1',
            clientId: 'c',
            advertisementId: 'a1',
            price: 800,
            status: 'accepted',
            boardingStop: { order: 1 },
            dropOffStop: { order: 3 },
          },
        ],
      }}
    />,
  )
  expect(screen.queryByText('Modifier mon annonce')).toBeNull()
  fireEvent.click(screen.getByText('Ma tournée'))
  expect(await screen.findByText(/Confirmé le/)).toBeTruthy()
  fireEvent.click(screen.getByText('Signaler mon passage'))
  expect(post).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Confirmer le passage'))
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/advertisements/a1/offers/o1/stop-confirmations', { type: 'dropoff' }),
  )
})
it('isole les litiges du colis et ajoute un commentaire au bon dossier', async () => {
  const item = {
    id: 'd1',
    parcelId: 'p1',
    subject: 'Colis abîmé',
    description: 'Choc',
    status: 'open',
    events: [],
  }
  vi.spyOn(api, 'get').mockImplementation(async (url) => ({
    data:
      url === '/me/disputes'
        ? { disputes: [item, { ...item, id: 'd2', parcelId: 'p2', subject: 'Autre colis' }] }
        : { dispute: item },
  }))
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({
      data: {
        dispute: {
          ...item,
          events: [{ id: 'e', message: 'Pièce jointe', occurredAt: '2026-01-01T05:01:00Z' }],
        },
      },
    })
  show(<Disputes parcelId="p1" />)
  fireEvent.click(screen.getByText('Litiges du colis'))
  fireEvent.click(await screen.findByText('Colis abîmé'))
  expect(screen.queryByText('Autre colis')).toBeNull()
  fireEvent.change(await screen.findByLabelText(/Complément/), { target: { value: 'Pièce jointe' } })
  fireEvent.click(screen.getByText('Envoyer mon message'))
  await waitFor(() => expect(post).toHaveBeenCalledWith('/disputes/d1/comments', { message: 'Pièce jointe' }))
  expect(await screen.findByText(/Pièce jointe/)).toBeTruthy()
})
