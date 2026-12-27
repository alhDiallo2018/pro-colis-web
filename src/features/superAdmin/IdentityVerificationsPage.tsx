import { usePageState } from '@/lib/pageState'
import { useState } from 'react'
import { Button, Card, Dialog, Input, Textarea, Toast } from '@/ds'
import { QueryState } from '@/components/QueryState'
import { DocumentImage, DocumentStatus } from '@/features/shared/DocumentImage'
import { useIdentityVerifications, useReviewDocument } from './hooks'
import { formatDateTime } from '@/lib/format'
import type { Decision, IdentityVerification } from '@/lib/api/identity'

const tabs = { pending: 'En attente', approved: 'Approuvées', rejected: 'Refusées', total: 'Toutes' }
const actions = {
  approve: 'Approuver',
  reject: 'Refuser',
  'request-info': 'Demander un complément',
  delete: 'Supprimer',
}
const line = { display: 'flex', gap: 10, flexWrap: 'wrap' as const, alignItems: 'center' }

export function IdentityVerificationsPage() {
  const [status, setStatus] = usePageState('status', 'pending')
  const [input, setInput] = usePageState('input', '')
  const [search, setSearch] = usePageState('search', '')
  const [page, setPage] = usePageState('page', 1)
  const [detail, setDetail] = useState<IdentityVerification>()
  const [notice, setNotice] = useState('')
  const query = useIdentityVerifications({
    page,
    limit: 20,
    status: status === 'total' ? undefined : status,
    search: search || undefined,
  })
  const data = Array.isArray(query.data?.verifications) && query.data?.summary && query.data?.pagination
    ? query.data : undefined
  const count = data?.pagination.totalPages ?? 0

  return (
    <div className="cm-detail-page">
      <div className="cm-page-head">
        <div className="cm-page-head-body">
          <h1>Documents chauffeurs</h1>
          <p className="cm-page-head-sub">
            {data?.canReview
              ? 'Ouvrez une pièce pour examiner les images et rendre votre décision.'
              : 'Consultation des pièces et des décisions.'}
          </p>
        </div>
        <Button icon="refresh" variant="ghost" aria-label="Actualiser" onClick={() => query.refetch()} />
      </div>
      <form
        style={line}
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(input.trim())
          setPage(1)
        }}
      >
        <div style={{ flex: '1 1 200px' }}>
          <Input
            placeholder="Nom ou téléphone"
            aria-label="Nom ou téléphone"
            maxLength={100}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </div>
        <Button type="submit" icon="search">
          Rechercher
        </Button>
        {search && (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch('')
              setInput('')
              setPage(1)
            }}
          >
            Effacer
          </Button>
        )}
      </form>
      <div style={line}>
        {Object.entries(tabs).map(([key, label]) => (
          <Button
            size="sm"
            key={key}
            variant={status === key ? 'primary' : 'secondary'}
            aria-pressed={status === key}
            onClick={() => {
              setStatus(key)
              setPage(1)
            }}
          >
            {label} {data?.summary[key as keyof typeof tabs]}
          </Button>
        ))}
      </div>
      {notice && <Toast tone="success" message={notice} />}
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError || (!!query.data && !data)}
        error={query.error}
        isEmpty={!data?.verifications.length}
        emptyMessage="Aucune pièce pour cette recherche."
        onRetry={() => query.refetch()}
      >
        <Card padding="lg">
          {data?.verifications.map((row) => (
            <div
              key={row.id}
              style={{
                ...line,
                paddingBlock: 14,
                borderBottom: '1px solid var(--border-subtle)',
                overflowWrap: 'anywhere',
              }}
            >
              <div style={{ flex: '1 1 170px', minWidth: 0 }}>
                <strong>{row.user?.fullName}</strong>
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{row.user?.phone}</div>
              </div>
              <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                {row.label}
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{formatDateTime(row.updatedAt)}</div>
              </div>
              <DocumentStatus row={row} />
              <Button
                size="sm"
                variant="secondary"
                icon="visibility"
                onClick={() => {
                  setDetail(row)
                  setNotice('')
                }}
              >
                Examiner
              </Button>
            </div>
          ))}
        </Card>
      </QueryState>
      {(page > 1 || count > 1) && (
        <div style={line}>
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Précédent
          </Button>
          Page {page} / {Math.max(page, count)}
          <Button variant="secondary" disabled={page >= count} onClick={() => setPage(page + 1)}>
            Suivant
          </Button>
        </div>
      )}
      {detail && (
        <Review
          row={detail}
          canReview={Boolean(data?.canReview)}
          canDelete={Boolean(data?.canDelete)}
          close={(message) => {
            if (message && data?.verifications.length === 1 && page > 1 && status !== 'total') setPage(page - 1)
            setDetail(undefined)
            setNotice(message ?? '')
          }}
        />
      )}
    </div>
  )
}

function Review({
  row,
  canReview,
  canDelete,
  close,
}: {
  row: IdentityVerification
  canReview: boolean
  canDelete: boolean
  close: (message?: string) => void
}) {
  // Conserver la version ouverte, même si la liste se rafraîchit en arrière-plan.
  const [action, setAction] = useState<Decision>()
  const [message, setMessage] = useState('')
  const [front, setFront] = useState(false)
  const [back, setBack] = useState(false)
  const decision = useReviewDocument()
  const busy = decision.isPending
  const ready = front && (row.documentType === 'vehicle_photo' || back)
  const pending = canReview && row.status === 'pending' && !row.needsInfo
  const explain = action === 'request-info' || action === 'reject'
  const min = action === 'request-info' ? 5 : 1
  return (
    <Dialog
      size="xl"
      title={row.label}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <div className="pc-form" style={{ gap: 14, overflowWrap: 'anywhere' }}>
        <div style={line}>
          <strong>{row.user?.fullName}</strong>
          {row.user?.phone}
          <DocumentStatus row={row} />
        </div>
        <div>
          {row.user?.isVerified ? 'Dossier validé' : 'Dossier non validé'} ·{' '}
          {row.isRequired ? 'Pièce obligatoire' : 'Pièce facultative'}
        </div>
        {row.reviewedAt && (
          <div>
            {row.reviewer?.fullName} · {formatDateTime(row.reviewedAt)}
          </div>
        )}
        {row.rejectionReason && <strong>{row.rejectionReason}</strong>}
        <div className="pc-field-pair" style={{ gap: 12 }}>
          <div>
            {row.documentType !== 'vehicle_photo' && <p>Recto</p>}
            {row.documentFrontUrl ? (
              <DocumentImage row={row} side="front" onReady={() => setFront(true)} />
            ) : (
              'Recto manquant'
            )}
          </div>
          {(row.documentType !== 'vehicle_photo' || row.documentBackUrl) && (
            <div>
              <p>Verso</p>
              {row.documentBackUrl ? (
                <DocumentImage row={row} side="back" onReady={() => setBack(true)} />
              ) : (
                'Verso manquant'
              )}
            </div>
          )}
        </div>
        {decision.isError && <Toast tone="error" message={decision.error.message} />}
        {action ? (
          <>
            {explain && (
              <Textarea
                label={action === 'reject' ? 'Motif du refus' : 'Complément demandé (5 caractères minimum)'}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={1000}
              />
            )}
            {action === 'delete' && (
              <p>
                La suppression est définitive. Le chauffeur sera averti et la validation du dossier sera
                recalculée.
              </p>
            )}
            {action === 'approve' && (
              <p>Confirmer que les images correspondent à la pièce et au chauffeur indiqués ?</p>
            )}
            <div style={line}>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setAction(undefined)
                  decision.reset()
                  setMessage('')
                }}
              >
                Annuler
              </Button>
              <Button
                loading={busy}
                disabled={explain && message.trim().length < min}
                variant={action === 'delete' || action === 'reject' ? 'danger' : 'primary'}
                onClick={() =>
                  decision.mutate(
                    { row, action, message },
                    {
                      onSuccess: () =>
                        close(
                          action === 'delete'
                            ? 'Pièce supprimée.'
                            : 'Décision enregistrée. Le chauffeur a été averti.',
                        ),
                    },
                  )
                }
              >
                {action === 'delete' ? 'Supprimer définitivement' : 'Confirmer'}
              </Button>
            </div>
          </>
        ) : (
          <div style={line}>
            <Button size="sm" variant="ghost" onClick={() => close()}>
              Fermer
            </Button>
            {canDelete && (
              <Button size="sm" variant="ghost" tone="danger" onClick={() => setAction('delete')}>
                {actions.delete}
              </Button>
            )}
            {pending && (
              <>
                <Button size="sm" variant="secondary" onClick={() => setAction('request-info')}>
                  {actions['request-info']}
                </Button>
                <Button size="sm" tone="danger" variant="ghost" onClick={() => setAction('reject')}>
                  {actions.reject}
                </Button>
                <Button size="sm" disabled={!row.canApprove || !ready} onClick={() => setAction('approve')}>
                  {actions.approve}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}
