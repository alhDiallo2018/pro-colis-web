import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { hasProfessional, type Membership, type Profile } from './profile'
import { MembershipCard, PlanSettings } from './Membership'

const plan: Membership = {
  code: 'business',
  enabled: true,
  priceXof: 2500,
  durationDays: 14,
  revision: 3,
  active: false,
  paid: false,
  expiresAt: null,
}
const profile: Profile = {
  userId: '1',
  companyName: 'Atelier',
  contactEmail: 'test@example.org',
  address: 'Dakar',
  registrationNumber: null,
  status: 'approved',
  submittedAt: '2026-12-27T00:00:00Z',
  reviewNote: null,
}

function show(view: React.ReactNode) {
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(<QueryClientProvider client={cache}>{view}</QueryClientProvider>)
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('réserve les outils pro aux dossiers approuvés disposant de l’accès', () => {
  for (const status of ['approved', 'pending', 'rejected'] as const) {
    for (const active of [true, false]) {
      expect(
        hasProfessional({
          profile: { ...profile, status },
          membership: { ...plan, active },
          requireApproval: true,
        }),
      ).toBe(status === 'approved' && active)
    }
  }
  expect(hasProfessional()).toBe(false)
})

it('montre le tarif avant validation sans bouton de paiement', () => {
  show(<MembershipCard membership={plan} approved={false} />)
  expect(screen.getByText(/14 jours/)).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
})

it('masque un tarif désactivé', () => {
  show(<MembershipCard membership={{ ...plan, enabled: false, active: true }} />)
  expect(screen.queryByText(/PayDunya/)).toBeNull()
})

it('propose le renouvellement chauffeur sans envoyer de prix et affiche un conflit de tarif', async () => {
  const post = vi.spyOn(api, 'post').mockRejectedValue(new Error('Le tarif a changé.'))
  show(
    <MembershipCard
      membership={{ ...plan, code: 'driver', active: true, paid: true, expiresAt: '2027-01-07T12:00:00Z' }}
    />,
  )
  fireEvent.click(screen.getByText('Renouveler avec PayDunya'))
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/payments/paydunya/create', {
      type: 'membership',
      plan: 'driver',
      revision: 3,
    }),
  )
  expect(await screen.findByText('Le tarif a changé.')).toBeTruthy()
})

it('modifie le prix et la durée d’une seule offre et garde le brouillon voisin', async () => {
  const business = { ...plan, subscribers: 1 }
  const driver = { ...business, code: 'driver' }
  const saved = { ...driver, revision: 4, priceXof: 4000, durationDays: 60 }
  const response = (second: typeof driver) => ({ data: { minAmount: 200, plans: [business, second] } })
  vi.spyOn(api, 'get').mockResolvedValueOnce(response(driver)).mockResolvedValue(response(saved))
  const put = vi.spyOn(api, 'put').mockResolvedValue({ data: { plan: saved } })
  show(<PlanSettings />)
  const edit = within(await screen.findByRole('form', { name: 'Chauffeur Plus' }))
  const other = within(screen.getByRole('form', { name: 'Client professionnel' })).getAllByRole(
    'spinbutton',
  )[0] as HTMLInputElement
  fireEvent.change(other, { target: { value: '3500' } })
  const [price, days] = edit.getAllByRole('spinbutton')
  fireEvent.change(price, { target: { value: '4000' } })
  fireEvent.change(days, { target: { value: '60' } })
  fireEvent.click(edit.getByText('Enregistrer'))
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('/admin/membership-plans/driver', {
      enabled: true,
      priceXof: 4000,
      durationDays: 60,
      revision: 3,
    }),
  )
  expect(await edit.findByText('Tarif enregistré.')).toBeTruthy()
  expect(other.value).toBe('3500')
})
