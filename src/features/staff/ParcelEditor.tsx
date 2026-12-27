import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Dialog, Input, Select, Textarea, Toast } from '@/ds'
import type { CashCollectionPoint, Parcel, PaymentChannel, User } from '@/lib/api/types'
import { listMessageRecipients } from '@/lib/api/manualMessages'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { responsibilityLabel } from '@/lib/cancellation'
import { formatFcfa } from '@/lib/format'
import { PaymentChoice } from '@/features/client/ParcelPayment'
import { garageId, garageName } from './access'
import { cancellationQuote, garages, save, scopeKey, type Change, type ParcelAction } from './api'

type Target = { kind: 'create'; parcel?: undefined } | { kind: ParcelAction; parcel: Parcel }
const labels = {
  create: 'Créer le colis', edit: 'Enregistrer les modifications', assign: 'Affecter le chauffeur', cancel: 'Confirmer l’annulation',
}

// La recherche des destinataires applique déjà le périmètre du garage côté
// serveur. Une saisie libre ne vaut jamais sélection d'un compte.
function AccountPicker({ actor, role, id, onPick }: {
  actor: User; role: 'client' | 'driver'; id: string; onPick: (id: string) => void
}) {
  const [text, setText] = useState('')
  const term = useDebouncedValue(text.trim(), 250)
  const people = useQuery({
    queryKey: ['staff-directory', ...scopeKey(actor), role, term],
    queryFn: () => listMessageRecipients({ role, search: term, limit: 50 }),
  })
  const drivers = role === 'driver'
  const accounts = (people.data?.users ?? []).filter(u => u.role === role && u.status === 'active')
  return (
    <div className="staff-pair">
      <Input label={drivers ? 'Rechercher un chauffeur' : 'Rechercher un client'} icon="search" value={text}
        placeholder="Nom ou téléphone" onChange={e => { setText(e.target.value); onPick('') }} />
      <Select label={drivers ? 'Chauffeur' : 'Expéditeur'} value={id}
        placeholder={people.isLoading ? 'Chargement…' : accounts.length ? 'Choisir le compte' : 'Aucun compte actif'}
        disabled={text.trim() !== term || !accounts.length}
        error={people.error?.message}
        options={accounts.map(u => ({ value: u.id, label: u.fullName + ' · ' + u.phone }))}
        onChange={e => onPick(e.target.value)} />
    </div>
  )
}

export function ParcelEditor({ actor, target, close, saved }: {
  actor: User; target: Target; close: () => void; saved: (row: Parcel) => void
}) {
  const { kind, parcel } = target
  const create = kind === 'create'
  const cache = useQueryClient()
  const [accountId, setAccountId] = useState('')
  const [departure, setDeparture] = useState(actor.role === 'admin' ? garageId(actor) ?? '' : '')
  const [arrival, setArrival] = useState('')
  const [channel, setChannel] = useState<PaymentChannel>('cash')
  const [point, setPoint] = useState<CashCollectionPoint>('receiver_delivery')
  const [reason, setReason] = useState('')
  const [price, setPrice] = useState('')
  const [fields, setFields] = useState({
    receiverName: parcel?.receiverName ?? '', receiverPhone: parcel?.receiverPhone ?? '',
    receiverAddress: parcel?.receiverAddress ?? '', description: parcel?.description ?? '',
    weight: String(parcel?.weight ?? ''), notes: parcel?.notes ?? '',
  })
  const bind = (name: keyof typeof fields) => ({
    value: fields[name], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setFields(current => ({ ...current, [name]: event.target.value })),
  })
  const locations = useQuery({ queryKey: ['staff-garages', ...scopeKey(actor)], queryFn: () => garages(actor), enabled: create })
  const options = (locations.data ?? []).map(g => ({ value: g.id, label: g.name + ' · ' + g.city }))
  // Le serveur décide des motifs et des conséquences financières. Tant que
  // l’aperçu du motif choisi n’est pas prêt, bloquer la confirmation.
  const preview = useQuery({
    queryKey: ['staff-parcels', ...scopeKey(actor), 'quote', parcel?.id, parcel?.updatedAt],
    queryFn: () => cancellationQuote(actor, parcel!),
    enabled: kind === 'cancel', retry: false, staleTime: 0,
  })
  const reasons = preview.data?.reasons ?? []
  const freeText = !reasons.length && preview.data?.responsibility === 'exempt'
  const estimate = useQuery({
    queryKey: ['staff-parcels', ...scopeKey(actor), 'quote', parcel?.id, parcel?.updatedAt, reason],
    queryFn: () => cancellationQuote(actor, parcel!, reason),
    enabled: kind === 'cancel' && !!reason && !freeText, retry: false, staleTime: 0,
  })
  const cost = freeText ? preview.data : estimate.data
  const canCancel = !!reason.trim() && !!cost?.allowed && !preview.isFetching && !estimate.isFetching &&
    !preview.isError && !estimate.isError && (freeText || reasons.some(r => r.value === reason) && !!cost.responsibility)
  // Une reprise réseau de la même création doit retrouver le même colis.
  const [requestId] = useState(() => {
    if (!create) return undefined
    if (crypto.randomUUID) return crypto.randomUUID()
    // Sur un réseau local en HTTP, randomUUID peut être indisponible.
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 15) | 64
    bytes[8] = (bytes[8] & 63) | 128
    const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
  })
  const mutation = useMutation({
    mutationFn: (change: Change) => save(actor, change),
    onSuccess: (row) => {
      for (const key of ['staff-parcels', 'garage', 'admin', 'me']) {
        void cache.invalidateQueries({ queryKey: [key] })
      }
      saved(row)
    },
    onError: () => { void cache.invalidateQueries({ queryKey: ['staff-parcels'] }) },
  })
  const valid = kind === 'assign' ? !!accountId : kind === 'cancel' ? canCancel
    : !!fields.receiverName.trim() && !!fields.receiverPhone.trim() && Number(fields.weight) > 0 &&
      !!fields.description.trim() && (!create || !!accountId && !!departure && !!arrival && Number(price) > 0 && Number.isSafeInteger(Number(price)))

  function submit() {
    if (!valid || mutation.isPending) return
    const info = { ...fields, receiverName: fields.receiverName.trim(), receiverPhone: fields.receiverPhone.trim(),
      description: fields.description.trim(), weight: Number(fields.weight) }
    if (kind === 'create') {
      mutation.mutate({ kind, data: {
        ...info, senderId: accountId, requestId, price: Number(price), paymentChannel: channel,
        ...(channel === 'cash' ? { cashCollectionPoint: point } : {}),
        departureGarageId: departure, arrivalGarageId: arrival,
      } })
    } else {
      mutation.mutate({ kind, parcel, data: kind === 'assign' ? { driverId: accountId }
        : kind === 'cancel' ? { reason: reason.trim() } : info })
    }
  }

  return (
    <Dialog open size="lg" icon={kind === 'cancel' ? 'cancel' : 'package_2'}
      title={create ? 'Nouveau colis' : parcel.trackingNumber}
      onClose={mutation.isPending ? undefined : close}
      actions={<div className="staff-actions">
        <Button variant="secondary" disabled={mutation.isPending} onClick={close}>Retour</Button>
        <Button variant={kind === 'cancel' ? 'danger' : 'primary'} disabled={!valid} loading={mutation.isPending}
          onClick={submit}>{labels[kind]}</Button>
      </div>}>
      <div className="staff-form">
        {create && <>
          <AccountPicker actor={actor} role="client" id={accountId} onPick={setAccountId} />
          <div className="staff-pair">
            {actor.role === 'admin'
              ? <Input label="Garage de départ" value={garageName(actor) || locations.data?.find(g => g.id === departure)?.name || 'Mon garage'} readOnly />
              : <Select label="Garage de départ" placeholder="Choisir le départ" value={departure} options={options}
                  onChange={e => setDeparture(e.target.value)} />}
            <Select label="Garage d’arrivée" placeholder="Choisir l’arrivée" value={arrival} options={options}
              onChange={e => setArrival(e.target.value)} />
          </div>
          {locations.isError && <Toast tone="error" message={locations.error.message} />}
        </>}
        {(create || kind === 'edit') && <>
          <div className="staff-pair">
            <Input label="Destinataire" {...bind('receiverName')} />
            <Input label="Téléphone du destinataire" type="tel" {...bind('receiverPhone')} />
          </div>
          <Input label="Adresse de livraison (facultatif)" {...bind('receiverAddress')} />
          <Input label="Description du colis" {...bind('description')} />
          <div className="staff-pair">
            <Input label="Poids (kg)" type="number" min="0.01" step="0.01" {...bind('weight')} />
            {create && <Input label="Prix (FCFA)" type="number" min={1} value={price} onChange={e => setPrice(e.target.value)} />}
          </div>
          {create && <PaymentChoice channel={channel} point={point} onChange={(c, p) => { setChannel(c); setPoint(p) }} />}
          <Textarea label="Instructions (facultatif)" rows={2} {...bind('notes')} />
        </>}
        {kind === 'assign' && <AccountPicker actor={actor} role="driver" id={accountId} onPick={setAccountId} />}
        {kind === 'cancel' && <>
          <p>Le colis restera dans l’historique. Vérifiez les conséquences avant de confirmer.</p>
          {preview.isError ? <Toast tone="error" message={preview.error.message} />
            : preview.isLoading ? 'Chargement des motifs…'
            : reasons.length ? <Select label="Motif d’annulation" value={reason} options={reasons}
                placeholder="Choisir un motif" onChange={e => setReason(e.target.value)} />
            : freeText ? <Input label="Motif d’annulation" value={reason} onChange={e => setReason(e.target.value)} />
            : <Toast tone="warning" message="Aucun motif disponible pour ce colis. Le super admin doit configurer les motifs d’annulation." />}
          {estimate.isError && <Toast tone="error" message={estimate.error.message} />}
          {estimate.isFetching && <span role="status">Calcul des montants…</span>}
          {canCancel && cost && <div role="status" className="staff-form">
            <strong>{responsibilityLabel(cost.responsibility)}</strong>
            <span>Pénalité client · {formatFcfa(cost.client?.penalty ?? 0)}</span>
            <span>Pénalité chauffeur · {formatFcfa(cost.driver?.penalty ?? 0)}</span>
            <span>Frais · {formatFcfa(cost.fees ?? 0)}</span>
            <span>Remboursement prévu · {formatFcfa(cost.refund ?? 0)}</span>
          </div>}
        </>}
        {mutation.isError && <Toast tone="error" message={mutation.error.message} />}
      </div>
    </Dialog>
  )
}
