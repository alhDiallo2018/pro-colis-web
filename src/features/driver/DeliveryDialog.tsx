import { useState } from 'react'
import { Button, Dialog, Input, Textarea, Toast } from '@/ds'
import { ApiError } from '@/lib/api/client'
import type { Parcel } from '@/lib/api/types'
import { useDeliverParcel } from './hooks'

/** Driver confirms delivery by entering the recipient's OTP code (proof of receipt). */
export function DeliveryDialog({ parcel, onClose, onDelivered }: { parcel: Parcel | null; onClose: () => void; onDelivered?: (p: Parcel) => void }) {
  const deliver = useDeliverParcel()
  const [otp, setOtp] = useState('')
  const [note, setNote] = useState('')

  if (!parcel) return null

  const valid = otp.trim().length >= 4
  const error = deliver.error instanceof ApiError ? deliver.error.message : null

  const submit = () => {
    deliver.mutate(
      { parcelId: parcel.id, otp: otp.trim(), recipientNote: note.trim() || undefined },
      {
        onSuccess: (result) => {
          setOtp('')
          setNote('')
          onClose()
          onDelivered?.(result)
        },
      },
    )
  }

  return (
    <Dialog
      open
      onClose={onClose}
      icon="task_alt"
      iconTone="primary"
      title="Confirmer la livraison"
      actions={
        <>
          <Button variant="secondary" block onClick={onClose}>
            Annuler
          </Button>
          <Button block icon="check" loading={deliver.isPending} disabled={!valid} onClick={submit}>
            Confirmer la réception
          </Button>
        </>
      }
    >
      <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-muted)' }}>
          Demandez à <strong style={{ color: 'var(--text-strong)' }}>{parcel.receiverName}</strong> son code de livraison à 4 chiffres
          (visible sur son suivi de colis) pour valider l'accusé de réception.
        </p>
        <Input
          label="Code de livraison (OTP)"
          icon="password"
          inputMode="numeric"
          maxLength={6}
          mono
          placeholder="Ex : 4821"
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
        />
        <Textarea
          label="Accusé de réception (optionnel)"
          placeholder="Ex : Remis en main propre au destinataire."
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {error && <Toast tone="error" message={error} />}
      </div>
    </Dialog>
  )
}
