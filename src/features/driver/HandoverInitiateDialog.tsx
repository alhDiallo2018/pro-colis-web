import { usePwa } from '@/features/pwa/context'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Dialog, Input, Toast } from '@/ds'
import { QrCode } from '@/components/QrCode'
import { cancelHandover, findReceivingDriver, initiateHandover, listHandovers } from '@/lib/api/handovers'
import type { Parcel } from '@/lib/api/types'

export function HandoverInitiateDialog({ parcel, onClose }: { parcel: Parcel; onClose: () => void }) {
  const qc = useQueryClient()
  const { online } = usePwa()
  const [phone, setPhone] = useState('')
  const [copyFailed, setCopyFailed] = useState(false)
  const queryKey = ['handovers', parcel.id]
  const list = useQuery({ queryKey, queryFn: () => listHandovers(parcel.id), refetchInterval: 12000, refetchOnWindowFocus: 'always', refetchOnMount: 'always', gcTime: 0 })
  const lookup = useMutation({ mutationFn: (number: string) => findReceivingDriver(parcel.id, number) })
  const send = useMutation({
    mutationFn: (toDriverId: string) => initiateHandover(parcel.id, { toDriverId }),
    gcTime: 0, retry: false, networkMode: 'always',
    onSuccess: () => { void qc.invalidateQueries({ queryKey }) },
  })
  const cancel = useMutation({
    mutationFn: (id: string) => cancelHandover(parcel.id, id),
    networkMode: 'always',
    onSuccess: () => {
      send.reset()
      lookup.reset()
      void qc.invalidateQueries({ queryKey })
    },
  })
  const issued = send.data
  const current = list.data?.find(item => item.id === issued?.handover.id)
  const done = current?.status === 'completed' || current?.status === 'cancelled'
  const pending = list.data?.find(item => item.status === 'pending_pickup') ?? (!done && issued?.handover)
  const valid = /^\+?\d{8,15}$/.test(phone.replace(/[\s()-]/g, ''))
  const error = lookup.error || send.error || cancel.error || list.error
  const close = () => {
    send.reset()
    void qc.invalidateQueries({ queryKey: ['driver', 'parcels'] })
    onClose()
  }

  return (
    <Dialog open onClose={close} title={'Transférer le colis ' + parcel.trackingNumber} icon="swap_horiz"
      actions={<Button variant="secondary" onClick={close} disabled={send.isPending}>Fermer</Button>}>
      <div style={{ display: 'grid', gap: 14, textAlign: 'left', overflowWrap: 'anywhere' }}>
        {!online && <p role="status">Connexion requise pour lancer ou annuler un transfert.</p>}
        {list.isLoading && <p role="status">Vérification du colis…</p>}
        {list.isError && <Button onClick={() => list.refetch()}>Réessayer</Button>}
        {done && <p role="status">{current.status === 'completed' ? 'Le nouveau chauffeur a confirmé la remise.' : 'Le transfert a été annulé.'}</p>}
        {online && !pending && !done && list.isSuccess && <>
          <p>Indiquez le numéro du chauffeur qui va prendre le relais. Vérifiez son nom avec lui avant de lui remettre le colis.</p>
          <Input label="Téléphone du chauffeur" type="tel" icon="call" placeholder="+221 77 000 00 00"
            value={phone} maxLength={30} disabled={lookup.isPending || send.isPending}
            onChange={e => { setPhone(e.target.value); lookup.reset(); send.reset() }} />
          {!lookup.data ? <Button icon="search" loading={lookup.isPending} disabled={!valid || lookup.isPending}
            onClick={() => lookup.mutate(phone)}>Rechercher le chauffeur</Button> : <>
            <strong>Chauffeur trouvé · {lookup.data.fullName}</strong>
            <Button icon="send" loading={send.isPending} disabled={send.isPending} onClick={() => {
              if (lookup.data) send.mutate(lookup.data.id)
            }}>Lancer le transfert</Button>
          </>}
        </>}
        {pending && <>
          {issued?.pickupQrToken && issued.pickupPin && pending.id === issued.handover.id ? <>
            <p>Demandez à <strong>{lookup.data?.fullName}</strong> de scanner le QR puis communiquez le code de remise à six chiffres.</p>
            <QrCode size={208} value={JSON.stringify({ v: 1, parcelId: parcel.id, handoverId: issued.handover.id, qrToken: issued.pickupQrToken })} />
            <strong style={{ textAlign: 'center', letterSpacing: 6, fontSize: 30, fontFamily: 'var(--font-mono)' }}>{issued.pickupPin}</strong>
            <details>
              <summary>Caméra indisponible</summary>
              <p>Le chauffeur peut aussi saisir ce code à la place du scan.</p>
              <code>{issued.pickupQrToken}</code>
              <Button variant="ghost" icon="content_copy" onClick={async () => {
                try { await navigator.clipboard.writeText(issued.pickupQrToken) } catch { setCopyFailed(true) }
              }}>Copier le code</Button>
              {copyFailed && <p>Sélectionnez le code pour le copier manuellement.</p>}
            </details>
            <small>Gardez cette fenêtre ouverte. Les deux codes disparaîtront à la fermeture.</small>
          </> : <p>Une remise est en attente. Si vous avez perdu les codes, annulez le transfert puis recommencez.</p>}
          <Button variant="danger" disabled={!online || cancel.isPending} loading={cancel.isPending} onClick={() => cancel.mutate(pending.id)}>Annuler le transfert</Button>
        </>}
        {error && <Toast tone="error" message={error.message} />}
      </div>
    </Dialog>
  )
}
