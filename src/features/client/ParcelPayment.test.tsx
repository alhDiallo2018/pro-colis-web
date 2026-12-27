import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { setPaymentChannel } from '@/lib/api/parcels'
import type { Parcel } from '@/lib/api/types'
import { needsCashDeclaration } from '../driver/cashDeclaration'
import { ParcelPayment } from './ParcelPayment'

vi.mock('@/store/auth', () => ({ useAuthStore: () => 'sender' }))
vi.mock('@/lib/api/parcels', () => ({ setPaymentChannel: vi.fn() }))
vi.mock('@/lib/api/paydunya', () => ({ createPaydunyaPayment: vi.fn() }))

const delivered = { id: '1', senderId: 'sender', assignedDriverId: 'driver', price: 7500,
  status: 'delivered', paymentChannel: 'platform', paymentStatus: 'pending' } as Parcel

function show(parcel: Parcel) {
  return render(<QueryClientProvider client={new QueryClient()}><ParcelPayment parcel={parcel} /></QueryClientProvider>)
}

describe('Règlement après livraison', () => {
  it('passe de PayDunya aux espèces à la livraison uniquement', async () => {
    const cash = { ...delivered, paymentChannel: 'cash' as const }
    vi.mocked(setPaymentChannel).mockResolvedValue(cash)
    show(delivered)
    expect(screen.getByRole('button', { name: 'PayDunya' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Espèces' }))
    expect(setPaymentChannel).toHaveBeenCalledWith('1', 'cash', 'receiver_delivery')
    await waitFor(() => expect(screen.getByText('Espèces').closest('button')).toBeEnabled())
    expect(needsCashDeclaration(cash)).toBe(true)
    expect(needsCashDeclaration({ ...cash, cashCollectionOpen: false })).toBe(false)
  })

  it('permet de revenir à PayDunya après échec et garde le choix précédent en cas de conflit', async () => {
    vi.mocked(setPaymentChannel).mockRejectedValue(new Error('Déclaration en cours'))
    show({ ...delivered, paymentChannel: 'cash', paymentStatus: 'failed' })
    expect(screen.queryByText(/Payer avec/)).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'PayDunya' }))
    expect(setPaymentChannel).toHaveBeenCalledWith('1', 'platform', 'receiver_delivery')
    expect(await screen.findByText('Déclaration en cours')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Espèces' })).toHaveAttribute('aria-pressed', 'true')
  })

  it.each(['processing', 'completed', 'refunded'])('verrouille un règlement %s', paymentStatus => {
    show({ ...delivered, paymentStatus })
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('réserve le choix à l’expéditeur', () => {
    show({ ...delivered, senderId: 'other' })
    expect(screen.queryByRole('button')).toBeNull()
  })
})
