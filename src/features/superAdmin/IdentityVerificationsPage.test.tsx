import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { IdentityVerificationsPage } from './IdentityVerificationsPage'
import * as identity from '@/lib/api/identity'

vi.mock('@/lib/api/identity', () => ({ listVerifications: vi.fn(), reviewDocument: vi.fn() }))
const row: identity.IdentityVerification = {
  id: 'assurance',
  label: 'Assurance',
  status: 'pending',
  documentType: 'insurance',
  documentFrontUrl: null,
  documentBackUrl: null,
  rejectionReason: null,
  createdAt: '2026-12-26T11:01:00.000Z',
  updatedAt: '2026-12-26T11:02:00.000Z',
  reviewedAt: null,
  complete: false,
  needsInfo: false,
  isRequired: true,
  canApprove: false,
  user: { id: 'driver', fullName: 'Awa Test', phone: '770000000', isVerified: false },
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

async function open(canReview: boolean) {
  vi.mocked(identity.listVerifications).mockResolvedValue({
    verifications: [row],
    summary: { pending: 1, rejected: 0, approved: 0, total: 1 },
    pagination: { page: 1, totalPages: 1, total: 1, limit: 20 },
    canReview,
    canDelete: false,
  })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <IdentityVerificationsPage />
    </QueryClientProvider>,
  )
  await user.click(await screen.findByText('Examiner'))
  return user
}

it('respecte la lecture seule retournée pour le support spécialisé', async () => {
  await open(false)
  expect(screen.getByText('Verso manquant')).toBeInTheDocument()
  for (const label of ['Approuver', 'Refuser', 'Demander un complément', 'Supprimer']) {
    expect(screen.queryByText(label)).not.toBeInTheDocument()
  }
})

it('bloque l’approbation incomplète et exige un motif de complément', async () => {
  const user = await open(true)
  expect(screen.getByText('Approuver').closest('button')).toBeDisabled()
  await user.click(screen.getByText('Demander un complément'))
  expect(screen.getByText('Confirmer').closest('button')).toBeDisabled()
  await user.type(screen.getByLabelText(/Complément demandé/), 'Renvoyez le verso')
  await user.click(screen.getByText('Confirmer'))
  await waitFor(() =>
    expect(identity.reviewDocument).toHaveBeenCalledWith(
      expect.objectContaining({ row, action: 'request-info', message: 'Renvoyez le verso' }),
      expect.anything(),
    ),
  )
})
