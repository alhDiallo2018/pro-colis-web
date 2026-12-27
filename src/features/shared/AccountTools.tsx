import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Dialog, Input, Select, Textarea, Toast } from '@/ds'
import { api } from '@/lib/api/client'
import { requireLists, incompleteResponse } from '@/lib/api/response'
import { useAuthStore } from '@/store/auth'
import { QueryState } from '@/components/QueryState'
import { formatFcfa, formatDateTime } from '@/lib/format'

const reasons = [
  { value: 'damage', label: 'Colis endommagé' },
  { value: 'lost', label: 'Perte' },
  { value: 'delay', label: 'Retard' },
  { value: 'payment', label: 'Paiement' },
  { value: 'other', label: 'Autre motif' },
]
const labels: Record<string, string> = {
  open: 'Ouvert',
  in_review: 'En cours',
  resolved: 'Résolu',
  rejected: 'Refusé',
}
interface Dispute {
  id: string
  parcelId: string
  subject: string
  description: string
  resolutionNote?: string
  status: string
  events: { id: string; message?: string; actorName?: string; occurredAt: string }[]
}

function checkDispute(item: Dispute) {
  if (!item?.id) throw incompleteResponse('le litige')
  return requireLists(item, 'le litige', 'events')
}

function DisputeThread({ id }: { id: string }) {
  const session = useAuthStore((s) => s.sessionId)
  const cache = useQueryClient()
  const key = ['disputes', session, 'thread', id]
  const [message, setMessage] = useState('')
  const query = useQuery({
    queryKey: key,
    queryFn: async () => checkDispute((await api.get('/disputes/' + encodeURIComponent(id))).data.dispute),
  })
  const send = useMutation({
    mutationFn: async () =>
      checkDispute(
        (await api.post('/disputes/' + encodeURIComponent(id) + '/comments', { message: message.trim() }))
          .data.dispute,
      ),
    onSuccess: (dispute) => {
      cache.setQueryData(key, dispute)
      setMessage('')
    },
    retry: false,
  })
  const row = query.data
  return (
    <QueryState
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      onRetry={() => query.refetch()}
    >
      {row && (
        <article style={{ overflowWrap: 'anywhere' }}>
          <p>{row.description}</p>
          {row.events
            .filter((e) => e.message)
            .map((e) => (
              <p key={e.id}>
                <strong>{e.actorName}</strong> · {formatDateTime(e.occurredAt)}
                <br />
                {e.message}
              </p>
            ))}
          {row.resolutionNote && <p>{row.resolutionNote}</p>}
          {['open', 'in_review'].includes(row.status) && (
            <>
              <Textarea
                label="Complément"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={send.isPending}
              />
              <Button loading={send.isPending} disabled={!message.trim()} onClick={() => send.mutate()}>
                Envoyer mon message
              </Button>
            </>
          )}
          {send.isError && <Toast tone="error" message={send.error.message} />}
        </article>
      )}
    </QueryState>
  )
}

// Le litige formel est attaché au colis et conserve son propre historique.
// Une réclamation de support ne doit pas être créée une seconde fois ici.
export function Disputes({ parcelId }: { parcelId?: string }) {
  const session = useAuthStore((s) => s.sessionId)
  const cache = useQueryClient()
  const [open, setOpen] = useState(false)
  const [selected, select] = useState('')
  const [category, pick] = useState('damage')
  const [description, describe] = useState('')
  const key = ['disputes', session, 'mine']
  const query = useQuery({
    queryKey: key,
    enabled: open,
    staleTime: 0,
    queryFn: async () =>
      requireLists((await api.get<{ disputes: Dispute[] }>('/me/disputes')).data, 'les litiges', 'disputes')
        .disputes,
  })
  const create = useMutation({
    mutationFn: async () => {
      if (!parcelId) throw Error('Sélectionnez un colis.')
      return checkDispute(
        (
          await api.post('/parcels/' + encodeURIComponent(parcelId) + '/disputes', {
            category,
            description: description.trim(),
          })
        ).data.dispute,
      )
    },
    onSuccess: (row) => {
      cache.setQueryData<Dispute[]>(key, (rows) => [row, ...(rows ?? []).filter((r) => r.id !== row.id)])
      describe('')
      select(row.id)
    },
    retry: false,
  })
  const rows = (query.data ?? []).filter((row) => !parcelId || row.parcelId === parcelId)
  const current = rows.find((row) => row.id === selected)
  return (
    <>
      <Button icon="gavel" variant="secondary" onClick={() => setOpen(true)}>
        {parcelId ? 'Litiges du colis' : 'Mes litiges'}
      </Button>
      {open && (
        <Dialog
          open
          title={current?.subject || (parcelId ? 'Litiges du colis' : 'Mes litiges')}
          onClose={() => {
            if (!create.isPending) setOpen(false)
          }}
        >
          <div className="pc-form" style={{ display: 'grid', gap: 14, overflowWrap: 'anywhere' }}>
            {current ? (
              <>
                <Button variant="ghost" onClick={() => select('')}>
                  Tous les litiges
                </Button>
                <DisputeThread key={current.id} id={current.id} />
              </>
            ) : (
              <QueryState
                isLoading={query.isLoading}
                isError={query.isError}
                error={query.error}
                onRetry={() => query.refetch()}
              >
                {!rows.length && <p>Aucun litige enregistré.</p>}
                {rows.map((row) => (
                  <button
                    className="pc-dispute-row"
                    key={row.id}
                    onClick={() => select(row.id)}
                    type="button"
                  >
                    <strong>{row.subject}</strong>
                    <span>{labels[row.status] ?? row.status}</span>
                  </button>
                ))}
                {parcelId && (
                  <>
                    <h3>Ouvrir un litige</h3>
                    <Select
                      label="Motif"
                      options={reasons}
                      value={category}
                      onChange={(e) => pick(e.target.value)}
                    />
                    <Textarea
                      label="Description (20 caractères minimum)"
                      value={description}
                      onChange={(e) => describe(e.target.value)}
                    />
                    {create.isError && <Toast tone="error" message={create.error.message} />}
                    <Button
                      disabled={description.trim().length < 20}
                      loading={create.isPending}
                      onClick={() => create.mutate()}
                    >
                      Ouvrir le litige
                    </Button>
                  </>
                )}
              </QueryState>
            )}
          </div>
        </Dialog>
      )}
    </>
  )
}

function Referrals() {
  const [open, setOpen] = useState(false)
  const [code, change] = useState('')
  const session = useAuthStore((s) => s.sessionId)
  const query = useQuery({
    queryKey: ['referral', session],
    enabled: open,
    queryFn: async () => {
      const [a, b] = await Promise.all([api.get('/me/referral-code'), api.get('/me/referral-rewards')])
      if (typeof a.data?.referralCode !== 'string' || !Number.isFinite(b.data?.bonusEarned))
        throw incompleteResponse('le parrainage')
      return {
        code: a.data.referralCode as string,
        total: Number(b.data.totalInvites),
        confirmed: Number(b.data.confirmedInvites),
        bonus: Number(b.data.bonusEarned),
      }
    },
  })
  const claim = useMutation({
    mutationFn: () => api.post('/me/referral/claim', { code: code.trim() }),
    retry: false,
    onSuccess: () => {
      change('')
      void query.refetch()
    },
  })
  return (
    <>
      <Button icon="group_add" variant="secondary" onClick={() => setOpen(true)}>
        Parrainage
      </Button>
      {open && (
        <Dialog open title="Parrainage" onClose={() => setOpen(false)}>
          <QueryState
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            onRetry={() => query.refetch()}
          >
            {query.data && (
              <div className="pc-form" style={{ gap: 12 }}>
                <p>Mon code de parrainage</p>
                <strong style={{ fontSize: 22, letterSpacing: 1, userSelect: 'all' }}>
                  {query.data.code}
                </strong>
                <p>
                  {query.data.confirmed} invitation(s) confirmée(s) sur {query.data.total} ·{' '}
                  {formatFcfa(query.data.bonus)} gagnés
                </p>
                {claim.isSuccess ? (
                  <Toast tone="success" message="Parrainage enregistré." />
                ) : (
                  <>
                    <Input
                      label="Code de mon parrain"
                      value={code}
                      onChange={(e) => change(e.target.value)}
                    />
                    <Button
                      disabled={!code.trim() || code.trim() === query.data.code}
                      loading={claim.isPending}
                      onClick={() => claim.mutate()}
                    >
                      Valider le code
                    </Button>
                  </>
                )}
                {claim.isError && <Toast tone="error" message={claim.error.message} />}
              </div>
            )}
          </QueryState>
        </Dialog>
      )}
    </>
  )
}

export function AccountTools() {
  const [confirm, setConfirm] = useState(false)
  const session = useAuthStore((s) => s.sessionId)
  const logout = useMutation({
    mutationFn: () => api.post('/auth/logout-all'),
    retry: false,
    onSuccess: () => {
      if (useAuthStore.getState().sessionId === session) useAuthStore.getState().clearSession()
    },
  })
  return (
    <Card>
      <h3>Mon compte</h3>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
        <Disputes />
        <Referrals />
        <Button variant="ghost" tone="danger" onClick={() => setConfirm(true)}>
          Déconnecter tous les appareils
        </Button>
      </div>
      {confirm && (
        <Dialog
          open
          title="Fermer toutes les sessions ?"
          onClose={() => setConfirm(false)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Annuler
              </Button>
              <Button loading={logout.isPending} tone="danger" onClick={() => logout.mutate()}>
                Tout déconnecter
              </Button>
            </>
          }
        >
          <p>Vous devrez vous reconnecter sur chaque appareil, y compris celui-ci.</p>
          {logout.isError && <Toast tone="error" message={logout.error.message} />}
        </Dialog>
      )}
    </Card>
  )
}
