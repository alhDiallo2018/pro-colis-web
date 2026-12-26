import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { SupportDashboard } from '@/features/shared/SupportDashboard'
import { useAuthStore } from '@/store/auth'
import { dayFromNow } from '@/lib/supportHome'

const state = vi.hoisted(() => ({ tickets: {} as any, leads: {} as any, ticket: (() => undefined) as any, lead: (() => undefined) as any }))
const query = (data?: unknown) => ({ data, isLoading: false, isError: false, refetch: vi.fn() })
vi.mock('@/features/shared/observability/hooks', () => ({ useIncidents: () => query([]) }))
vi.mock('@/features/shared/supportRoles/hooks', () => ({
  useTickets: () => state.tickets, useLeads: () => state.leads,
  useUpdateTicket: () => ({ mutateAsync: state.ticket, isPending: false }),
  useUpdateLead: () => ({ mutateAsync: state.lead, isPending: false }),
  useCreateLead: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSupportTechniqueStats: () => query(), useSupportCommercialStats: () => query({ monthlyRevenue: 5000, monthlyObjective: 0 }),
  useNetworkCoverage: () => query({ gaps: [] }), useSupportSlaOverview: () => query(),
}))
const ticket = { id: 't1', reference: 'TCK-1', subject: 'Paiement bloqué', status: 'open', slaRemainingMinutes: -25, requesterName: 'Awa', requesterRole: 'client' }
const lead = { id: 'l1', name: 'Boutique Keur', stage: 'negotiation', daysToFollowUp: -2, contactName: 'Moussa', contactPhone: '+221 77 000 00 00' }
const show = (role: string) => {
  useAuthStore.setState({ user: { id: 'me', role } as any })
  render(<MemoryRouter><SupportDashboard /></MemoryRouter>)
}
beforeEach(() => { state.tickets = query({ tickets: [ticket] }); state.leads = query({ leads: [lead] }); state.ticket = vi.fn(); state.lead = vi.fn() })

it('signale qu’un collègue a pris le ticket entre-temps', async () => {
  state.ticket.mockResolvedValue({ assigneeId: 'x', assigneeName: 'Fatou' })
  show('support_technique')
  expect(screen.getByText('En retard de 25 min')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Prendre en charge' }))
  expect(state.ticket).toHaveBeenCalledWith({ ticketId: 't1', payload: { status: 'in_progress' } })
  expect(screen.getByRole('status')).toHaveTextContent('TCK-1 est déjà suivi par Fatou.')
})
it('demande confirmation avant de résoudre', async () => {
  state.tickets = query({ tickets: [{ ...ticket, status: 'in_progress', assigneeId: 'me' }] })
  state.ticket.mockResolvedValue({ assigneeId: 'me' })
  show('support_technique')
  await userEvent.click(screen.getByRole('button', { name: 'Marquer résolu' }))
  expect(state.ticket).not.toHaveBeenCalled()
  await userEvent.click(screen.getAllByRole('button', { name: 'Marquer résolu' }).at(-1)!)
  expect(state.ticket).toHaveBeenCalledWith({ ticketId: 't1', payload: { status: 'resolved' } })
})
it('une panne ne ressemble pas à une file vide', () => {
  state.tickets = { ...query(), isError: true }
  show('support_technique')
  expect(screen.getByRole('alert')).toHaveTextContent('Tickets indisponibles')
  expect(screen.queryByText('Aucun ticket à traiter')).not.toBeInTheDocument()
})
it('propose l’appel et enregistre le prochain rappel', async () => {
  show('support_commercial')
  expect(screen.getByRole('heading', { name: 'Rappeler Moussa' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Appeler' })).toHaveAttribute('href', 'tel:+221770000000')
  await userEvent.click(screen.getByRole('button', { name: 'Fixer le prochain rappel' }))
  await userEvent.click(screen.getByRole('button', { name: /Dans 3 jours/ }))
  expect(state.lead).toHaveBeenCalledWith({ leadId: 'l1', payload: { nextFollowUpAt: dayFromNow(3) } })
})
it('demande confirmation avant de marquer un contrat signé, sans jauge à 0 %', async () => {
  show('support_commercial')
  expect(screen.getByText(/Pas encore défini/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Passer à « Signé »/ }))
  expect(state.lead).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
  expect(state.lead).toHaveBeenCalledWith({ leadId: 'l1', payload: { stage: 'signed' } })
})
