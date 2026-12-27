import { Customs } from '@/features/experience/Customs'
import { DeliveryProof } from '@/features/driver/DeliveryProof'
import { ParcelExperience } from '@/features/experience/ParcelExperience'
import { useState } from 'react'
import { Avatar, Button, Dialog, StatusBadge, Stepper, Tag } from '@/ds'
import { ParcelMedia } from './ParcelMedia'
import { DeclareCashDialog } from '@/features/driver/DeclareCashDialog'
import { needsCashDeclaration } from '@/features/driver/cashDeclaration'
import { buildSteps } from '@/features/client/parcelSteps'
import { formatDate, formatFcfa, formatWeight, toStatusKey } from '@/lib/format'
import { refundStatusLabel, responsibilityLabel } from '@/lib/cancellation'
import { useAuthStore } from '@/store/auth'
import type { Parcel } from '@/lib/api/types'

interface ParcelDetailDialogProps {
  parcel: Parcel | null
  onClose: () => void
  staffActions?: React.ReactNode
  staffSummary?: React.ReactNode
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderTop: '1px solid var(--border-subtle)' }}>
      <span style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>{label}</span>
      <span style={{ color: 'var(--text-strong)', fontSize: 'var(--fs-sm)', fontWeight: 600, textAlign: 'right' }}>{value}</span>
    </div>
  )
}

export function ParcelDetailDialog({ parcel, onClose, staffActions, staffSummary }: ParcelDetailDialogProps) {
  const role = useAuthStore((s) => s.user?.role)
  const userId = useAuthStore((s) => s.user?.id)
  // Confidentialité : le chauffeur ne voit jamais les montants payés/remboursés
  // du client, et le client ne voit jamais les soldes privés du chauffeur.
  // Seuls les rôles staff (admin/support) ont la vue complète. On ne se contente
  // pas de la redaction backend : l'affichage est explicitement borné au rôle.
  const canViewClientFinancials = role !== 'driver'
  const canViewDriverFinancials = role !== 'client'
  const [declaring, setDeclaring] = useState(false)
  if (!parcel) return null

  const hasMedia = Boolean(parcel.photoUrls?.length || parcel.videoUrls?.length || parcel.audioUrls?.length)
  const driverName = parcel.driverName ?? parcel.driver?.fullName
  const showCashButton = role === 'driver' && parcel.assignedDriverId === userId && needsCashDeclaration(parcel)

  const dims = [parcel.length, parcel.width, parcel.height].filter((v): v is number => v != null && v > 0)
  const hasDimensions = dims.length > 0
  const dimensionsLabel = hasDimensions ? `${dims.map((v) => `${v} cm`).join(' × ')}` : ''

  if (declaring && showCashButton) {
    return <DeclareCashDialog parcel={parcel} onClose={() => setDeclaring(false)}
      onDeclared={() => { setDeclaring(false); onClose() }} />
  }

  return (
    <Dialog
      open
      onClose={onClose}
      icon="package_2"
      iconTone="primary"
      title={`Colis ${parcel.trackingNumber}`}
      style={{ maxWidth: 560, textAlign: 'left' }}
      actions={
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
          {staffActions}
          {role === 'driver' && userId && (parcel.assignedDriverId ?? parcel.driverId) === userId &&
            parcel.status === 'delivered' && <DeliveryProof key={'deliveryproof-' + parcel.id} id={parcel.id} />}
          {showCashButton && (
            <Button variant="amber" block icon="payments" onClick={() => setDeclaring(true)}>
              Déclarer les espèces reçues
            </Button>
          )}
          <Button variant="secondary" block onClick={onClose}>
            Fermer
          </Button>
        </div>
      }
    >
      <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-body)' }}>
            {parcel.trackingNumber}
          </span>
          <StatusBadge status={toStatusKey(parcel.status)} />
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {parcel.isUrgent && <Tag express />}
          {parcel.type && <Tag icon="category">{parcel.type}</Tag>}
          {parcel.isInsured && <Tag tone="primary" icon="verified_user">Assuré</Tag>}
          {parcel.isFreeForBidding && <Tag tone="primary" icon="sell">Libre service</Tag>}
        </div>

        {userId && ((role === 'client' && parcel.senderId === userId) ||
          (role === 'driver' && (parcel.assignedDriverId ?? parcel.driverId) === userId)) &&
          <Customs key={'customs-' + parcel.id} id={parcel.id} canSign={role === 'client'} />}
        {(role === 'client' && parcel.senderId === userId || role === 'driver' && parcel.assignedDriverId === userId) && <ParcelExperience key={parcel.id} parcelId={parcel.id} />}
        {staffSummary}
        {staffSummary && parcel.createdAt && <Row label="Créé le" value={formatDate(parcel.createdAt)} />}
        <Row label="Départ" value={parcel.departureZoneName ?? parcel.departureGarageName ?? parcel.departureCity ?? '—'} />
        <Row label="Arrivée" value={parcel.arrivalZoneName ?? parcel.arrivalGarageName ?? parcel.arrivalCity ?? '—'} />
        <Row label="Poids" value={parcel.weight != null ? formatWeight(parcel.weight) : '—'} />
        {hasDimensions && <Row label="Dimensions" value={dimensionsLabel} />}
        {parcel.price != null && <Row label="Prix" value={formatFcfa(parcel.price)} />}
        {parcel.proposedPrice != null && parcel.proposedPrice !== parcel.price && (
          <Row label="Prix proposé" value={formatFcfa(parcel.proposedPrice)} />
        )}
        {parcel.negotiatedPrice != null && parcel.negotiatedPrice > 0 && (
          <Row label="Prix négocié" value={formatFcfa(parcel.negotiatedPrice)} />
        )}
        {parcel.estimatedDeliveryDate && (
          <Row label="Livraison estimée" value={formatDate(parcel.estimatedDeliveryDate)} />
        )}
        {parcel.pickupDate && <Row label="Ramassage" value={formatDate(parcel.pickupDate)} />}
        {parcel.deliveryDate && <Row label="Livré le" value={formatDate(parcel.deliveryDate)} />}

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
            Destinataire
          </div>
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-strong)', fontWeight: 600 }}>{parcel.receiverName}</div>
          {parcel.receiverPhone && (
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{parcel.receiverPhone}</div>
          )}
          {parcel.receiverAddress && (
            <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{parcel.receiverAddress}</div>
          )}
        </div>

        {(parcel.senderName || parcel.senderPhone) && (
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
              Expéditeur
            </div>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-strong)', fontWeight: 600 }}>{parcel.senderName}</div>
            {parcel.senderPhone && (
              <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{parcel.senderPhone}</div>
            )}
          </div>
        )}

        {parcel.description && (
          <div style={{ background: 'var(--slate-50)', padding: '10px 14px', borderRadius: 'var(--radius-md)', fontSize: 'var(--fs-sm)', color: 'var(--text-body)', whiteSpace: 'pre-wrap' }}>
            {parcel.description}
          </div>
        )}

        {parcel.notes && (
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
              Informations complémentaires
            </div>
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-body)', whiteSpace: 'pre-wrap' }}>{parcel.notes}</div>
          </div>
        )}

        {hasMedia && (
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>
              Médias
            </div>
            <ParcelMedia parcel={parcel} size={80} />
          </div>
        )}

        {parcel.managedByPoint && (
          <div className="departure-owner">
            <strong>Retrait au guichet</strong>
            <span>{parcel.arrivalGarageName || 'Point de retrait'}{parcel.status === 'arrived' && ' · Disponible avec le code du destinataire'}</span>
          </div>
        )}
        {driverName && (
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', marginBottom: 6 }}>
              Chauffeur assigné
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar name={driverName} src={parcel.driver?.profilePhoto ?? undefined} size="sm" />
              <div>
                <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--text-strong)' }}>{driverName}</div>
                {(parcel.driverPhone ?? parcel.driver?.phone) && (
                  <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    {parcel.driverPhone ?? parcel.driver?.phone}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {parcel.cancellation && (
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>
              Annulation
            </div>
            <Row label="Responsabilité" value={responsibilityLabel(parcel.cancellation.responsibleParty)} />
            {canViewClientFinancials && parcel.cancellation.refund?.initialAmount != null && <Row label="Montant payé" value={formatFcfa(parcel.cancellation.refund.initialAmount)} />}
            {canViewClientFinancials && parcel.cancellation.refund?.fees != null && <Row label="Frais" value={formatFcfa(parcel.cancellation.refund.fees)} />}
            {canViewClientFinancials && parcel.cancellation.refund?.paydunyaFee != null && <Row label="Frais PayDunya" value={formatFcfa(parcel.cancellation.refund.paydunyaFee)} />}
            {(parcel.cancellation.penalty.amount ?? 0) > 0 && (
              <Row label="Pénalité" value={`- ${formatFcfa(parcel.cancellation.penalty.amount)}`} />
            )}
            {canViewClientFinancials && parcel.cancellation.refund?.refundedAmount != null && <Row label="Remboursement" value={formatFcfa(parcel.cancellation.refund.refundedAmount)} />}
            {canViewClientFinancials && parcel.cancellation.refund?.status != null && (
              <Row label="Statut remboursement" value={refundStatusLabel(parcel.cancellation.refund.status)} />
            )}

            {/* Part client : exposée uniquement par l'API quand elle est autorisée. */}
            {canViewClientFinancials && (parcel.cancellation.penalty.clientShare ?? 0) > 0 && (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-faint)', marginBottom: 2 }}>Part client</div>
                <Row label="Pénalité" value={`- ${formatFcfa(parcel.cancellation.penalty.clientShare)}`} />
                {parcel.cancellation.refund?.refundedAmount != null && <Row label="Remboursement" value={formatFcfa(parcel.cancellation.refund.refundedAmount)} />}
              </div>
            )}

            {/* Part chauffeur : wallet, points et dette, uniquement si l'API les expose. */}
            {canViewDriverFinancials && (parcel.cancellation.penalty.driverShare ?? 0) > 0 && (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-faint)', marginBottom: 2 }}>Part chauffeur</div>
                <Row label="Pénalité" value={`- ${formatFcfa(parcel.cancellation.penalty.driverShare)}`} />
                {(parcel.cancellation.wallet.deduction ?? 0) > 0 && <Row label="Prélèvement wallet" value={`- ${formatFcfa(parcel.cancellation.wallet.deduction)}`} />}
                {(parcel.cancellation.points.deduction ?? 0) > 0 && <Row label="Prélèvement points" value={`- ${parcel.cancellation.points.deduction} pts`} />}
                {(parcel.cancellation.debt.created ?? 0) > 0 && <Row label="Dette créée" value={formatFcfa(parcel.cancellation.debt.created)} />}
              </div>
            )}
          </div>
        )}

        {parcel.events && parcel.events.length > 0 && (
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>
              Historique
            </div>
            <Stepper steps={buildSteps(parcel)} />
          </div>
        )}
      </div>
    </Dialog>
  )
}
