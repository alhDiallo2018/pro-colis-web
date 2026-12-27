import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import type { Parcel, User } from '@/lib/api/types'
import { cancellationQuote, save } from './api'
import { ParcelEditor } from './ParcelEditor'

vi.mock('./api', async (load) => ({
  ...await load<typeof import('./api')>(), cancellationQuote: vi.fn(), save: vi.fn(),
}))

const actor = { id: 'a', role: 'support' } as User
const parcel = { id: 'p', trackingNumber: 'PC-123', status: 'confirmed', assignedDriverId: 'driver' } as Parcel
const base = { allowed: true, exempt: true, penalized: false, responsibility: null }
const reasons = [{ value: 'shared', label: 'Accord mutuel' }]

function show() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  render(<QueryClientProvider client={cache}>
    <ParcelEditor actor={actor} target={{ kind: 'cancel', parcel }} close={vi.fn()} saved={vi.fn()} />
  </QueryClientProvider>)
  return screen.getByRole('button', { name: 'Confirmer l’annulation' })
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

it('empêche l’annulation sans motif autorisé quand un chauffeur est engagé', async () => {
  vi.mocked(cancellationQuote).mockResolvedValueOnce({ ...base, reasons: [] })
  const confirm = show()
  expect(await screen.findByText(/Aucun motif disponible/)).toBeInTheDocument()
  expect(confirm).toBeDisabled()
  expect(screen.queryByLabelText('Motif d’annulation')).not.toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()
})

it('affiche les montants du devis avant de transmettre le motif de la décision', async () => {
  vi.mocked(cancellationQuote).mockResolvedValueOnce({ ...base, reasons }).mockResolvedValueOnce({
    ...base, reasons, responsibility: 'shared', exempt: false, penalized: true,
    client: { penalty: 150 }, driver: { penalty: 200 }, fees: 30, refund: 820,
  })
  vi.mocked(save).mockResolvedValueOnce({ ...parcel, status: 'cancelled' })
  const user = userEvent.setup()
  const confirm = show()
  expect(confirm).toBeDisabled()
  await user.selectOptions(await screen.findByLabelText('Motif d’annulation'), 'shared')
  expect(await screen.findByText(/Remboursement prévu.*820/)).toBeInTheDocument()
  expect(screen.getByText(/Pénalité chauffeur.*200/)).toBeInTheDocument()
  expect(screen.getByText(/Pénalité client.*150/)).toBeInTheDocument()
  expect(save).not.toHaveBeenCalled()
  await user.click(confirm)
  await waitFor(() => expect(save).toHaveBeenCalledWith(actor, { kind: 'cancel', parcel, data: { reason: 'shared' } }))
})
