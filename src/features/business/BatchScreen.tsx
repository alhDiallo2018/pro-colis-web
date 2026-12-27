import { BatchEvents } from './BatchEvents'
import { requireLists } from '@/lib/api/response'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Input, Toast } from '@/ds'
import { api } from '@/lib/api/client'
import { useAuthStore } from '@/store/auth'
import './business.css'

interface ParcelRow { id: string; trackingNumber: string; receiverName: string }
interface Batch {
  id: string
  label: string | null
  reference: string | null
  status: 'draft' | 'closed' | 'open' | 'cancelled'
  totalParcels: number
  totalWeightKg: number
  parcels?: ParcelRow[]
}
const states = { draft: 'Brouillon', open: 'Ouvert', closed: 'Clôturé', cancelled: 'Annulé' }
const title = (batch: Batch) => batch.label || batch.reference || 'Lot ' + batch.id.slice(0, 6)

export default function BatchScreen() {
  const qc = useQueryClient()
  const owner = useAuthStore(s => s.user?.id)
  const [label, setLabel] = useState('')
  const [reference, setReference] = useState('')
  const [id, setId] = useState('')
  const queryKey = ['business', owner, 'lots']
  const list = useQuery({ queryKey, queryFn: async () => requireLists((await api.get<{ batches: Batch[] }>('/shipment-batches')).data, 'les lots', 'batches').batches })
  const create = useMutation({
    networkMode: 'always',
    mutationFn: async () => (await api.post<{ batch: Batch }>('/shipment-batches', { label, reference })).data.batch,
    onSuccess: batch => {
      setLabel('')
      setReference('')
      setId(batch.id)
      void qc.invalidateQueries({ queryKey })
    },
  })
  const selected = id || list.data?.[0]?.id
  return <div className="business-page">
    <header><small>Espace professionnel</small><h1>Lots d’envois</h1>
      <p>Réunissez plusieurs colis sous une référence commune. Chaque colis garde son propre suivi.</p>
      <Link to="/client/outils">Importer des colis</Link>
    </header>
    <Card><form className="business-stack" onSubmit={e => { e.preventDefault(); create.mutate() }}>
      <h2>Créer un lot</h2>
      <div className="business-grid">
        <Input label="Nom du lot" placeholder="Ex. Départ de Dakar" value={label} required maxLength={200} onChange={e => setLabel(e.target.value)} />
        <Input label="Référence interne (facultatif)" maxLength={100} value={reference} onChange={e => setReference(e.target.value)} />
      </div>
      {create.error && <Toast tone="error" message={create.error.message} />}
      <div><Button type="submit" icon="add" loading={create.isPending} disabled={!label.trim() || create.isPending}>Créer le lot</Button></div>
    </form></Card>
    {list.isError && <Button onClick={() => list.refetch()}>Recharger les lots</Button>}
    {!!list.data?.length && <select aria-label="Mes lots" className="business-select" value={selected} onChange={e => setId(e.target.value)}>
      {list.data.map(batch => <option key={batch.id} value={batch.id}>{title(batch)} · {states[batch.status]} · {batch.totalParcels} colis</option>)}
    </select>}
    {selected && <BatchDetails id={selected} key={selected} owner={owner} />}
  </div>
}

function BatchDetails({ id, owner }: { id: string; owner?: string }) {
  const qc = useQueryClient()
  const [selected, setSelected] = useState<string[]>([])
  const [closing, setClosing] = useState(false)
  const [search, setSearch] = useState('')
  const path = '/shipment-batches/' + id
  const batch = useQuery({
    queryKey: ['business', owner, 'lots', id],
    queryFn: async () => {
      const { data } = await api.get<{ batch: Batch }>(path)
      if (data.batch?.parcels !== undefined) requireLists(data.batch, 'le lot', 'parcels')
      return data.batch
    },
  })
  const open = batch.data?.status === 'draft' || batch.data?.status === 'open'
  const available = useQuery({
    enabled: open, queryKey: ['business', owner, 'available'],
    queryFn: async () => (await api.get<{ parcels: ParcelRow[] }>('/business-shipper/available-parcels')).data.parcels,
  })
  const change = useMutation({
    networkMode: 'always',
    mutationFn: (action: { type: 'add' | 'close' } | { type: 'remove'; parcel: string }) => {
      if (action.type === 'close') return api.post(path + '/close')
      if (action.type === 'remove') return api.delete(path + '/parcels/' + action.parcel)
      return api.post(path + '/parcels', { parcelIds: selected })
    },
    onSuccess: async () => {
      setSelected([])
      setClosing(false)
      await qc.invalidateQueries({ queryKey: ['business', owner] })
    },
  })
  const row = batch.data
  if (!row) return batch.isError ? <Button onClick={() => batch.refetch()}>Recharger le lot</Button> : <p>Chargement du lot…</p>
  return <Card><div className="business-stack">
    <h2>{title(row)}</h2>
    <BatchEvents id={row.id} parcels={row.parcels} editable={open} />
    <p>{states[row.status]} · {row.totalParcels} colis · {row.totalWeightKg} kg {row.reference && ' · ' + row.reference}</p>
    {change.error && <Toast tone="error" message={change.error.message} />}
    {row.parcels?.map(parcel => <div key={parcel.id} className="business-row business-line">
      <Link to={'/client/colis/' + parcel.id}>{parcel.trackingNumber} · {parcel.receiverName}</Link>
      {open && <Button variant="ghost" size="sm" disabled={change.isPending} onClick={() => change.mutate({ type: 'remove', parcel: parcel.id })}>Retirer</Button>}
    </div>)}
    {open && <>
      <h2>Colis disponibles</h2>
      {available.isError && <Button onClick={() => available.refetch()}>Recharger les colis</Button>}
      {available.data?.length === 0 && <p>Aucun colis sans lot. <Link to="/client/nouveau">Créer un colis</Link></p>}
      {!!available.data?.length && <>
        <Input label="Rechercher par numéro ou destinataire" value={search} onChange={e => setSearch(e.target.value)} />
        <div className="business-list">{available.data.filter(p => (p.trackingNumber + ' ' + p.receiverName).toLowerCase().includes(search.toLowerCase())).map(parcel =>
          <label key={parcel.id} className="business-check">
            <input type="checkbox" checked={selected.includes(parcel.id)} disabled={change.isPending}
              onChange={e => setSelected(e.target.checked ? [...selected, parcel.id] : selected.filter(value => value !== parcel.id))} />
            {parcel.trackingNumber} · {parcel.receiverName}
          </label>)}</div>
        <div><Button disabled={!selected.length || change.isPending} onClick={() => change.mutate({ type: 'add' })}>Ajouter au lot ({selected.length})</Button></div>
      </>}
      {!!row.totalParcels && <div className="business-line">
        {closing ? <>
          <p>Après la clôture, vous ne pourrez plus ajouter ou retirer de colis.</p>
          <div className="business-actions"><Button disabled={change.isPending} onClick={() => change.mutate({ type: 'close' })}>Confirmer la clôture</Button>
            <Button variant="ghost" onClick={() => setClosing(false)}>Annuler</Button></div>
        </> : <Button variant="secondary" disabled={change.isPending} onClick={() => setClosing(true)}>Clôturer le lot</Button>}
      </div>}
    </>}
  </div></Card>
}
