import { useEffect, useState } from 'react'
import { Button, Dialog, Input, Toast } from '@/ds'
import { formatFcfa } from '@/lib/format'
import { createPaydunyaPayment } from '@/lib/api/paydunya'
import { useDriverFinancialState } from './hooks'

export function PayDebtDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { commissionDebt: debt } = useDriverFinancialState()
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (open) {
      setAmount(debt > 0 ? String(debt) : '')
      setError('')
    }
  }, [open, debt])
  if (!open) return null
  const parsed = Number(amount)
  const valid = Number.isSafeInteger(parsed) && parsed > 0 && parsed <= debt

  // La redirection ne vaut pas paiement. Le serveur rapproche la facture
  // PayDunya et la dette avant de modifier le montant dû.
  async function submit() {
    if (!valid || loading) return
    setLoading(true)
    setError('')
    try {
      const invoice = await createPaydunyaPayment('commission_debt', { amount: parsed })
      window.location.assign(invoice.paymentUrl)
    } catch (e) {
      setError((e as Error)?.message || 'Impossible de démarrer le paiement.')
      setLoading(false)
    }
  }

  return (
    <Dialog open onClose={onClose} icon="payments" title="Régler la dette de commission" actions={
      <>
        <Button variant="secondary" onClick={onClose}>Plus tard</Button>
        <Button icon="payments" loading={loading} disabled={!valid} onClick={submit}>Payer avec PayDunya</Button>
      </>
    }>
      <div style={{ display: 'grid', textAlign: 'left', gap: 12 }}>
        <strong>Dette restante · {formatFcfa(debt)}</strong>
        <Input label="Montant à régler (FCFA)" value={amount} type="number" inputMode="numeric"
          min={1} max={debt} onChange={e => setAmount(e.target.value)} />
        {error && <Toast tone="error" message={error} />}
      </div>
    </Dialog>
  )
}
