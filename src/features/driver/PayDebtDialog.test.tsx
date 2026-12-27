import { render, screen, fireEvent } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PayDebtDialog } from './PayDebtDialog'
import { RechargeDialog } from './RechargeDialog'
import { createPaydunyaPayment } from '@/lib/api/paydunya'

vi.mock('./hooks', () => ({ useDriverFinancialState: () => ({ commissionDebt: 500 }) }))
vi.mock('@/lib/usePublicConfig', () => ({ usePublicConfig: () => ({ data: { points: { packs: [100], cfaPerPoint: 2 } } }) }))
vi.mock('@/lib/api/paydunya', () => ({ createPaydunyaPayment: vi.fn() }))

describe('Encaissements de la plateforme', () => {
  beforeEach(() => {
    vi.mocked(createPaydunyaPayment).mockReset().mockRejectedValue(new Error('Service indisponible'))
  })

  it('permet un paiement total sans condition sur le solde et affiche les erreurs de création', async () => {
    render(<PayDebtDialog open onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Payer avec PayDunya/ }))
    expect(createPaydunyaPayment).toHaveBeenCalledWith('commission_debt', { amount: 500 })
    expect(await screen.findByText('Service indisponible')).toBeInTheDocument()
  })

  it('accepte les règlements partiels sans dépasser la dette', async () => {
    render(<PayDebtDialog open onClose={vi.fn()} />)
    const amount = screen.getByRole('spinbutton')
    const submit = screen.getByRole('button', { name: /Payer avec PayDunya/ })
    for (const value of ['501', '0', '1.5']) {
      fireEvent.change(amount, { target: { value } })
      expect(submit).toBeDisabled()
    }
    fireEvent.change(amount, { target: { value: '250' } })
    fireEvent.click(submit)
    expect(createPaydunyaPayment).toHaveBeenCalledWith('commission_debt', { amount: 250 })
    await screen.findByText('Service indisponible')
  })

  it('transmet uniquement les points à PayDunya sans choix d’opérateur', async () => {
    render(<RechargeDialog open onClose={vi.fn()} />)
    expect(screen.queryByText(/Wave|Orange Money|Espèces|Portefeuille/i)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Payer avec PayDunya/ }))
    expect(createPaydunyaPayment).toHaveBeenCalledWith('score', { points: 100 })
    await screen.findByText('Service indisponible')
  })
})
