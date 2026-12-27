import { useEffect, useState } from 'react'
import { Button, Dialog, Input, Select, Toast } from '@/ds'
import { createPaydunyaPayment } from '@/lib/api/paydunya'
import { usePublicConfig } from '@/lib/usePublicConfig'
import { formatFcfa } from '@/lib/format'

export function RechargeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const config = usePublicConfig()
  const packs = config.data?.points.packs ?? []
  const rate = Number(config.data?.points.cfaPerPoint)
  const [pack, setPack] = useState('')
  const [custom, setCustom] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (open) {
      setPack('')
      setCustom('')
      setError('')
    }
  }, [open])
  if (!open) return null

  // L’API recalcule le prix à partir du nombre de points et du tarif public.
  const choice = pack || String(packs[0] ?? 'custom')
  const points = Number(choice === 'custom' ? custom : choice)
  const valid = Number.isSafeInteger(points) && points > 0 && rate > 0
  async function submit() {
    if (!valid || loading) return
    setLoading(true)
    setError('')
    try {
      const invoice = await createPaydunyaPayment('score', { points })
      window.location.assign(invoice.paymentUrl)
    } catch (e) {
      setError((e as Error)?.message || 'Impossible de démarrer le paiement.')
      setLoading(false)
    }
  }
  return (
    <Dialog open onClose={onClose} icon="toll" title="Recharger des points" actions={
      <>
        <Button variant="secondary" onClick={onClose}>Annuler</Button>
        <Button icon="payments" disabled={!valid} loading={loading} onClick={submit}>Payer avec PayDunya</Button>
      </>
    }>
      <div style={{ display: 'grid', gap: 14, textAlign: 'left' }}>
        {packs.length > 0 && (
          <Select label="Forfait" value={choice} onChange={e => setPack(e.target.value)}
            options={[...packs.map(p => ({ value: String(p), label: p + ' points · ' + formatFcfa(p * rate) })),
              { value: 'custom', label: 'Nombre de points personnalisé' }]} />
        )}
        {choice === 'custom' && <Input label="Nombre de points" type="number" min={1} inputMode="numeric"
          value={custom} onChange={e => setCustom(e.target.value)} />}
        {valid && <strong>Total à payer · {formatFcfa(Math.round(points * rate))}</strong>}
        {config.isError && <Toast tone="error" message="Tarif des points indisponible." />}
        {error && <Toast tone="error" message={error} />}
      </div>
    </Dialog>
  )
}
