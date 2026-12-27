import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Card, Select, Toast } from '@/ds'
import { setPaymentChannel } from '@/lib/api/parcels'
import { createPaydunyaPayment } from '@/lib/api/paydunya'
import type { CashCollectionPoint, Parcel, PaymentChannel } from '@/lib/api/types'
import { formatFcfa } from '@/lib/format'
import { useAuthStore } from '@/store/auth'
import { hasBeenPickedUp, isCashParcel, payableAmount, resolvedCollectionPoint } from '../driver/cashDeclaration'

interface ChoiceProps {
  channel: PaymentChannel
  point: CashCollectionPoint
  onChange: (channel: PaymentChannel, point: CashCollectionPoint) => void
  pickedUp?: boolean
  disabled?: boolean
  accepted?: PaymentChannel[]
}

export function PaymentChoice({ channel, point, onChange, pickedUp, disabled, accepted }: ChoiceProps) {
  return (
    <fieldset disabled={disabled} style={{ minWidth: 0, border: 0, padding: 0, margin: 0 }}>
      <legend style={{ fontWeight: 700, marginBottom: 8 }}>Mode de paiement</legend>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {(['platform', 'cash'] as const).map((value) => (
          <Button key={value} type="button" style={{ flex: 1 }}
            disabled={disabled || (!!accepted?.length && !accepted.includes(value))}
            aria-pressed={channel === value} variant={channel === value ? 'primary' : 'secondary'}
            onClick={() => {
              if (value !== channel) onChange(value, pickedUp ? 'receiver_delivery' : point)
            }}>
            {value === 'platform' ? 'PayDunya' : 'Espèces'}
          </Button>
        ))}
      </div>
      {channel === 'cash' && !pickedUp && (
        <Select label="Qui remet les espèces au chauffeur ?" value={point}
          onChange={e => onChange('cash', e.target.value as CashCollectionPoint)}
          options={[
            { value: 'receiver_delivery', label: 'Le destinataire à la livraison' },
            { value: 'sender_pickup', label: 'L’expéditeur au ramassage' },
          ]} />
      )}
    </fieldset>
  )
}

export function ParcelPayment({ parcel }: { parcel: Parcel }) {
  const userId = useAuthStore(s => s.user?.id)
  const cache = useQueryClient()
  const [busy, setBusy] = useState<'change' | 'pay' | null>(null)
  const [error, setError] = useState('')
  if (!userId || parcel.senderId !== userId || ['cancelled', 'returned'].includes(parcel.status)) return null
  const channel = isCashParcel(parcel) ? 'cash' : 'platform'
  const point = resolvedCollectionPoint(parcel)
  const amount = payableAmount(parcel)
  const status = parcel.paymentStatus
  const closed = status === 'refunded' ? 'Paiement remboursé'
    : status === 'completed' || status === 'paid' ? 'Paiement confirmé'
    : status === 'processing' || parcel.cashCollectedAt ? 'Paiement en cours de vérification. Ne payez pas à nouveau.' : null

  // Ce changement reste disponible après livraison. Toujours relire le colis
  // en cas de conflit avec une déclaration ou une confirmation PayDunya.
  async function change(next: PaymentChannel, collection: CashCollectionPoint) {
    if (busy || closed) return
    setBusy('change')
    setError('')
    try {
      const saved = await setPaymentChannel(parcel.id, next, collection)
      cache.setQueryData(['client', 'parcel', parcel.id], saved)
      void cache.invalidateQueries({ queryKey: ['client', 'parcels'] })
    } catch (e) {
      setError((e as Error)?.message || 'Impossible de modifier le paiement.')
    } finally {
      await cache.invalidateQueries({ queryKey: ['client', 'parcel', parcel.id], exact: true })
      setBusy(null)
    }
  }

  async function pay() {
    if (busy || closed || channel !== 'platform') return
    setBusy('pay')
    setError('')
    try {
      const invoice = await createPaydunyaPayment('parcel', { parcelId: parcel.id })
      window.location.assign(invoice.paymentUrl)
    } catch (e) {
      setError((e as Error)?.message || 'PayDunya est indisponible.')
      await cache.invalidateQueries({ queryKey: ['client', 'parcel', parcel.id], exact: true })
      setBusy(null)
    }
  }

  return (
    <Card>
      <h2 style={{ margin: '0 0 12px', fontSize: 'var(--fs-h3)' }}>
        Paiement{amount > 0 && ' · ' + formatFcfa(amount)}
      </h2>
      {closed ? <p role="status">{channel === 'platform' ? 'PayDunya' : 'Espèces'} · {closed}</p> : (
        <>
          <PaymentChoice channel={channel} point={point} onChange={change} pickedUp={hasBeenPickedUp(parcel)}
            accepted={parcel.acceptedPaymentChannels} disabled={!!busy} />
          {busy === 'change' ? <p role="status">Enregistrement…</p> : channel === 'cash' ? (
            <p>{point === 'sender_pickup' ? 'L’expéditeur paie le chauffeur au ramassage.' : 'Le destinataire paie le chauffeur à la livraison.'} Le chauffeur déclare ensuite les espèces reçues.</p>
          ) : amount > 0 && (parcel.assignedDriverId || parcel.driverId || parcel.driver?.id) ? (
            <Button block icon="payments" loading={busy === 'pay'} onClick={pay}>Payer avec PayDunya</Button>
          ) : <p>Le paiement sera disponible dès que le chauffeur et le prix seront confirmés.</p>}
          {error && <Toast tone="error" message={error} />}
        </>
      )}
    </Card>
  )
}
