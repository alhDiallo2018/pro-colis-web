import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Dialog, Icon, Input, Select, StatusBadge, Toast } from '@/ds'
import { Panel } from '@/components/Panel'
import { QueryState } from '@/components/QueryState'
import { ParcelDetailDialog } from '@/components/ParcelDetailDialog'
import { useAuthStore } from '@/store/auth'
import { usePagedSearch, usePageState } from '@/lib/pageState'
import { formatDate, formatFcfa, toStatusKey } from '@/lib/format'
import type { Parcel, User } from '@/lib/api/types'
import { isCashParcel, payableAmount } from '../driver/cashDeclaration'
import { canWrite, garageId, garageName, managesPlatform, paymentLabel, nextPointAction, rights, routeLabels, settlement } from './access'
import { garages, get, list, pointStep, scopeKey, type ParcelAction, type Queue } from './api'
import { StaffDeparture } from './StaffDeparture'
import { ParcelEditor } from './ParcelEditor'
import './staff-parcels.css'

const queues: { key: Queue; label: string; icon: string }[] = [
  { key: 'all', label: 'Tous les colis', icon: 'package_2' },
  { key: 'unassigned', label: 'À affecter', icon: 'person_add' },
  { key: 'moving', label: 'En cours', icon: 'local_shipping' },
  { key: 'unpaid', label: 'Livrés à encaisser', icon: 'payments' },
  { key: 'review', label: 'Paiements à vérifier', icon: 'pending_actions' },
]
const statuses = [
  ['', 'Tous'], ['pending', 'En attente'], ['free', 'Libre-service'],
  ['proposal_sent', 'Proposition envoyée'], ['negotiating', 'Négociation'], ['confirmed', 'Confirmé'],
  ['picked_up', 'Ramassé'], ['in_transit', 'En transit'], ['arrived', 'Arrivé'],
  ['out_for_delivery', 'En livraison'], ['delivered', 'Livré'], ['cancelled', 'Annulé'],
].map(([value, label]) => ({ value, label }))

export function StaffParcels({ assignments = false }: { assignments?: boolean }) {
  const actor = useAuthStore(s => s.user)
  if (!actor) return null
  if (actor.role === 'admin' && !garageId(actor)) return (
    <Toast tone="warning" message="Aucun garage affecté. Le super admin doit rattacher votre compte à un garage." />
  )
  return <Workspace key={scopeKey(actor).join('-')} actor={actor} assignments={assignments} />
}

type Editor = { kind: 'create' } | { kind: ParcelAction; parcel: Parcel }

function Workspace({ actor, assignments }: { actor: User; assignments: boolean }) {
  const { parcelId } = useParams()
  const navigate = useNavigate()
  const local = actor.role === 'admin'
  const [garage, setGarage] = usePageState('garage', '')
  const locations = useQuery({
    queryKey: ['staff-garages', ...scopeKey(actor)], queryFn: () => garages(actor), enabled: !local,
  })
  const [status, setStatus] = usePageState('status', '')
  const [channel, setChannel] = usePageState('paymentChannel', '')
  const [queue, setQueue] = usePageState<Queue>('queue', assignments ? 'unassigned' : 'all')
  const { search, term, setSearch, page, setPage } = usePagedSearch()
  const [focused, setFocused] = useState<string>()
  const [editor, setEditor] = useState<Editor>()
  const [departure, setDeparture] = useState(false)
  const [pointOpen, setPointOpen] = useState(false)
  const [otp, setOtp] = useState('')
  const cache = useQueryClient()
  const operation = useMutation({
    mutationFn: ({ parcel, action }: { parcel: Parcel; action: string }) =>
      pointStep(actor, parcel, action, action === 'deliver' ? otp : undefined),
    onSuccess: async parcel => {
      setPointOpen(false)
      setOtp('')
      setNotice('Suivi mis à jour pour ' + parcel.trackingNumber + '.')
      await cache.invalidateQueries({ queryKey: ['staff-parcels'] })
    },
  })
  const [notice, setNotice] = useState('')
  const selected = parcelId || focused
  const filters = { garageId: local ? undefined : garage || undefined, page, limit: 20, q: term || undefined, status: status || undefined,
    paymentChannel: channel || undefined, queue: queue === 'all' ? undefined : queue }
  const rows = useQuery({
    queryKey: ['staff-parcels', ...scopeKey(actor), filters],
    queryFn: () => list(actor, filters),
    refetchOnMount: 'always',
  })
  // La ligne de liste peut être ancienne. Charger les détails, les offres et
  // la version de la fiche avant d'autoriser une opération.
  const detail = useQuery({
    queryKey: ['staff-parcels', ...scopeKey(actor), 'detail', selected],
    queryFn: () => get(actor, selected!), enabled: !!selected, staleTime: 0,
  })
  const close = () => {
    setPointOpen(false)
    setOtp('')
    operation.reset()
    setEditor(undefined)
    setFocused(undefined)
    if (parcelId) navigate('../colis', { replace: true })
  }
  const saved = (row: Parcel) => {
    const kind = editor?.kind
    close()
    if (kind === 'create') {
      setFocused(row.id)
      setSearch(''); setGarage(''); setChannel(''); setStatus(''); setQueue('all'); setPage(1)
    }
    setNotice('Colis ' + row.trackingNumber + (kind === 'cancel' ? ' annulé.' : kind === 'create' ? ' créé.' :
      kind === 'assign' ? ' affecté.' : ' modifié.'))
  }
  const counts = rows.data?.counts
  const { total = 0, totalPages = 1 } = rows.data?.pagination ?? {}
  const row = detail.data
  const allowed = row && rights(actor, row)
  const step = row && nextPointAction(actor, row)
  const readOnly = !canWrite(actor)
  const actions = row && allowed && !readOnly && (
    <div className="staff-actions">
      {allowed.edit && <Button size="sm" icon="edit" variant="secondary" onClick={() => setEditor({ kind: 'edit', parcel: row })}>Modifier</Button>}
      {step && <Button size="sm" icon="storefront" onClick={() => { operation.reset(); setPointOpen(true) }}>{step.label}</Button>}
      {allowed.assign && <Button size="sm" icon="person_add" onClick={() => setEditor({ kind: 'assign', parcel: row })}>Affecter</Button>}
      {allowed.cancel && <Button size="sm" tone="danger" variant="ghost" onClick={() => setEditor({ kind: 'cancel', parcel: row })}>Annuler le colis</Button>}
      {row.paymentStatus === 'processing' && isCashParcel(row) && row.cashCollectedAt && managesPlatform(actor.role) &&
        <Button size="sm" onClick={() => navigate((actor.role === 'super_admin' ? '/admin/finance/payments-cash' : '/support-admin/especes') + '?parcelId=' + encodeURIComponent(row.id))}>Voir la déclaration</Button>}
    </div>
  )

  return (
    <div className="cm-detail-page staff-parcels">
      <div className="cm-page-head">
        <div className="cm-page-head-body">
          <h1>{assignments ? 'Affectations' : local ? 'Colis de la zone' : 'Colis de la plateforme'}</h1>
          <p className="cm-page-head-sub">{local ? (garageName(actor) || 'Mon garage') + ' · Départs et arrivées'
              : locations.data?.find(g => g.id === garage)?.name ?? 'Toutes les zones'}
            {readOnly && ' · Consultation uniquement'}</p>
        </div>
        {!readOnly && !assignments && <div className="staff-create-actions">
          <Button variant="secondary" icon="route" onClick={() => setDeparture(true)}>Nouveau départ</Button>
          <Button icon="add" onClick={() => setEditor({ kind: 'create' })}>Nouveau colis</Button>
        </div>}
      </div>
      {notice && <Toast message={notice} onClose={() => setNotice('')} />}
      {!assignments && <div className="staff-counts" role="group" aria-label="Files de travail">
        {queues.map(({ key, icon, label }) => (
          <button key={key} type="button" aria-pressed={queue === key} onClick={() => { setQueue(key); setPage(1) }}>
            <Icon name={icon} size={20} aria-hidden /><strong>{counts?.[key] ?? '—'}</strong><span>{label}</span>
          </button>
        ))}
      </div>}
      <div className="staff-filters">
        {!local && <Select label="Départ ou arrivée" value={garage} error={locations.error?.message}
          options={[{ value: '', label: 'Tous les garages' },
            ...(locations.data ?? []).map(g => ({ value: g.id, label: g.name + ' · ' + g.city }))]}
          onChange={e => { setGarage(e.target.value); setPage(1) }} />}
        <Input label="Rechercher un colis" icon="search" placeholder="Numéro de suivi, nom ou téléphone"
          value={search} maxLength={160} onChange={e => setSearch(e.target.value)} />
        <Select label="Statut du colis" value={status} options={assignments ? statuses.slice(0, 3) : statuses}
          onChange={e => { setStatus(e.target.value); setPage(1) }} />
        <Select label="Règlement" value={channel} options={[{ value: '', label: 'Tous' },
          { value: 'cash', label: 'Espèces' }, { value: 'platform', label: 'PayDunya' }]}
          onChange={e => { setChannel(e.target.value); setPage(1) }} />
        <Button variant="secondary" icon="refresh" loading={rows.isFetching} onClick={() => void rows.refetch()}>Actualiser</Button>
      </div>
      <Panel title={(queues.find(entry => entry.key === queue)?.label ?? 'Colis') + (rows.data ? ' · ' + total : '')} flush>
        <QueryState isLoading={rows.isLoading} isError={rows.isError} error={rows.error} isEmpty={!rows.data?.parcels.length}
          onRetry={() => rows.refetch()} emptyTitle="Aucun colis" emptyMessage="Aucun résultat pour ces critères dans votre périmètre.">
          <div className="staff-row staff-head" aria-hidden="true">
            <span>Suivi</span><span>Trajet et contacts</span><span>Prise en charge</span><span>Statut</span><span>Règlement</span><span />
          </div>
          {rows.data?.parcels.map(p => {
            const [from, to] = routeLabels(p)
            const amount = payableAmount(p)
            return <button type="button" key={p.id} className="staff-row staff-entry" onClick={() => setFocused(p.id)}>
              <span className="staff-number">{p.trackingNumber}<small>{formatDate(p.createdAt)}</small></span>
              <span className="staff-journey">{from} → {to}<small>{p.senderName} → {p.receiverName}</small></span>
              <span className="staff-driver">{p.managedByPoint ? 'Guichet' : p.driverName || p.driver?.fullName || 'Non affecté'}
                <small>{p.managedByPoint ? (p.status === 'picked_up' ? p.departureGarageName : p.arrivalGarageName) : p.driverPhone || p.driver?.phone}</small></span>
              <span className="staff-status"><StatusBadge status={toStatusKey(p.status)} size="sm" /></span>
              <span className="staff-payment">{amount ? formatFcfa(amount) : 'Prix à définir'}<small>{paymentLabel(p)} · {settlement(p)}</small></span>
              <Icon name="chevron_right" size={18} aria-hidden />
            </button>
          })}
        </QueryState>
        {(totalPages > 1 || page > 1) && <div className="staff-actions staff-pages">
          <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</Button>
          <span>Page {page} sur {Math.max(page, totalPages)}</span>
          <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Suivant</Button>
        </div>}
      </Panel>
      {departure && <StaffDeparture actor={actor} close={() => setDeparture(false)}
        published={name => setNotice('Départ publié pour ' + name + '.')} />}
      {pointOpen && row && step ? <Dialog open title={step.label} icon="storefront"
        onClose={() => { if (!operation.isPending) { setPointOpen(false); setOtp('') } }}
        actions={<>
          <Button variant="secondary" disabled={operation.isPending} onClick={() => { setPointOpen(false); setOtp('') }}>Retour</Button>
          <Button loading={operation.isPending} disabled={step.action === 'deliver' && !/^\d{4}$/.test(otp)}
            onClick={() => operation.mutate({ parcel: row, action: step.action })}>{step.label}</Button>
        </>}>
        <div className="staff-form">
          <strong>{row.trackingNumber} · {row.departureGarageName} → {row.arrivalGarageName}</strong>
          <span>{step.detail}</span>
          <span>{paymentLabel(row)} · {settlement(row)} · {formatFcfa(payableAmount(row) ?? 0)}</span>
          {step.action === 'deliver' && <Input label="Code de retrait" inputMode="numeric" maxLength={4}
            value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} />}
          {operation.isError && <Toast tone="error" message={operation.error.message} />}
        </div>
      </Dialog> : editor ? <ParcelEditor actor={actor} target={editor} close={() => setEditor(undefined)} saved={saved} />
        : selected && (row && !detail.isError && !detail.isFetching
          ? <ParcelDetailDialog key={row.id} parcel={row} onClose={close} staffActions={actions}
              staffSummary={<div className="staff-summary">
                {row.managedByPoint && <strong>Gestion au guichet · {row.departureGarageName} → {row.arrivalGarageName}</strong>}
                <strong>{paymentLabel(row)} · {settlement(row)}</strong>
                <span>{payableAmount(row) ? formatFcfa(payableAmount(row)) : 'Prix à définir'}</span>
                {readOnly && <small>Consultation uniquement</small>}
                {!readOnly && row.paymentStatus === 'processing' && <small>Règlement en cours de vérification. Les modifications sont suspendues.</small>}
              </div>} />
          : <Dialog open title="Fiche du colis" onClose={close} actions={<Button onClick={close}>Fermer</Button>}>
              {detail.isError ? <Toast tone="error" message={detail.error.message} /> : 'Chargement…'}
            </Dialog>)}
    </div>
  )
}
