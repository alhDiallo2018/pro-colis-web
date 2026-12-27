import { PlanSettings } from './Membership'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Input, Toast } from '@/ds'
import { api } from '@/lib/api/client'
import type { Profile } from './profile'
import './business.css'

type Application = Profile & { owner: { fullName: string; phone: string } }
const path = '/admin/business-profiles'
const queryKey = ['admin', 'business-profiles']
const statuses = { pending: 'À examiner', approved: 'Dossiers validés', rejected: 'Refusés ou suspendus' }

export default function BusinessReviewScreen() {
  const qc = useQueryClient()
  const [filter, setFilter] = useState('pending')
  const list = useQuery({
    queryKey, refetchInterval: 30000,
    queryFn: async () => (await api.get<{ profiles: Application[]; requireApproval: boolean }>(path)).data,
  })
  const settings = useMutation({
    networkMode: 'always',
    mutationFn: (requireApproval: boolean) => api.put(path + '/settings', { requireApproval }),
    onSuccess: () => qc.invalidateQueries({ queryKey }),
  })
  const profiles = list.data?.profiles ?? []
  const visible = profiles.filter(item => item.status === filter)
  return <div className="business-page">
    <header><small>Administration</small><h1>Comptes professionnels</h1></header>
    <PlanSettings />
    {list.isError && <Button onClick={() => list.refetch()}>Recharger les demandes</Button>}
    {list.isLoading && <p>Chargement…</p>}
    {list.data && <>
      <Card>
        <label className="business-check">
          <input type="checkbox" checked={list.data.requireApproval} disabled={settings.isPending}
            onChange={e => settings.mutate(e.target.checked)} />
          <strong>Exiger la validation du super administrateur</strong>
        </label>
        <p>Si vous décochez cette option, les premières demandes seront activées automatiquement. Les dossiers en attente ou déjà refusés restent soumis à examen.</p>
        {settings.error && <Toast tone="error" message={settings.error.message} />}
      </Card>
      <div className="business-actions">{Object.entries(statuses).map(([value, label]) =>
        <Button key={value} variant={value === filter ? 'primary' : 'secondary'} aria-pressed={value === filter} onClick={() => setFilter(value)}>
          {label} ({profiles.filter(p => p.status === value).length})
        </Button>)}</div>
      {!visible.length && <p>Aucun dossier dans cette catégorie.</p>}
      {visible.map(row => <Review key={row.userId + row.submittedAt} row={row} />)}
    </>}
  </div>
}

function Review({ row }: { row: Application }) {
  const qc = useQueryClient()
  const [note, setNote] = useState('')
  const [reject, setReject] = useState(false)
  const review = useMutation({
    networkMode: 'always',
    mutationFn: (status: 'approved' | 'rejected') => api.patch(path + '/' + row.userId, {
      status, submittedAt: row.submittedAt, note: status === 'rejected' ? note : undefined,
    }),
    onSettled: () => qc.invalidateQueries({ queryKey }),
  })
  return <Card><div className="business-stack">
    <div className="business-row"><h2>{row.companyName}</h2><small>Demande du {new Date(row.submittedAt).toLocaleDateString('fr-FR')}</small></div>
    <div><strong>{row.owner.fullName} · {row.owner.phone}</strong><p>{row.contactEmail} · {row.address}</p>
      {row.registrationNumber && <p>Immatriculation · {row.registrationNumber}</p>}</div>
    {row.reviewNote && <p>Motif · {row.reviewNote}</p>}
    {row.status !== 'rejected' && (reject ? <>
      <Input label="Motif transmis au client" value={note} maxLength={400} onChange={e => setNote(e.target.value)} />
      {row.status === 'approved' && <p>La suspension désactive aussi toutes les clés API de ce compte.</p>}
      <div className="business-actions">
        <Button variant="danger" disabled={!note.trim() || review.isPending} onClick={() => review.mutate('rejected')}>Confirmer la décision</Button>
        <Button variant="ghost" onClick={() => setReject(false)}>Annuler</Button>
      </div>
    </> : <div className="business-actions">
      {row.status === 'pending' && <Button disabled={review.isPending} onClick={() => review.mutate('approved')}>Valider le dossier</Button>}
      <Button variant="secondary" disabled={review.isPending} onClick={() => setReject(true)}>
        {row.status === 'approved' ? 'Suspendre l’accès professionnel' : 'Refuser'}
      </Button>
    </div>)}
    {review.error && <Toast tone="error" message={review.error.message} />}
  </div></Card>
}
