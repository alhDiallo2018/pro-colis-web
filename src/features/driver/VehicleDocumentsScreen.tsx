import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Dialog, Toast } from '@/ds'
import { QueryState } from '@/components/QueryState'
import { useDriverVehicle } from './hooks'
import { useMyIdentityStatus } from '@/features/shared/profile/hooks'
import { DocumentImage, DocumentStatus } from '@/features/shared/DocumentImage'
import { uploadDocument, removeDocument, type IdentityVerification, type Side } from '@/lib/api/identity'
import { useAuthStore } from '@/store/auth'

type Slot = { code: string; side: Side; row?: IdentityVerification }
type Change = { slot: Slot; file: File } | { remove: IdentityVerification }
const sides = ['front', 'back'] as const
const rowStyle = { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const }

export function VehicleDocumentsScreen() {
  const query = useMyIdentityStatus()
  // Un ancien cache peut précéder le catalogue des pièces. Ne proposer
  // aucune modification tant que le nouveau dossier n'a pas été reçu.
  const dossier = Array.isArray(query.data?.documents) && Array.isArray(query.data?.documentTypes)
    ? query.data : undefined
  const vehicleQuery = useDriverVehicle()
  const vehicle = vehicleQuery.data
  const client = useQueryClient()
  const sessionId = useAuthStore((state) => state.sessionId)
  const chooser = useRef<HTMLInputElement>(null)
  const target = useRef<Slot | null>(null)
  const [deleting, setDeleting] = useState<IdentityVerification | null>(null)
  const [notice, setNotice] = useState('')
  const change = useMutation({
    mutationFn: (input: Change) => {
      if ('remove' in input) return removeDocument(input.remove)
      const { code, side, row } = input.slot
      return uploadDocument(code, side, input.file, row)
    },
    onSuccess: (response, input) => {
      // Le statut est recalculé côté serveur après chaque face ou retrait.
      const session = useAuthStore.getState()
      if (session.user && session.sessionId === sessionId && typeof response.data.isVerified === 'boolean') {
        session.setUser({ ...session.user, isVerified: response.data.isVerified })
      }
      setNotice('remove' in input ? 'Document supprimé.' : 'Image enregistrée.')
    },
    onSettled: async () => {
      setDeleting(null)
      await client.invalidateQueries({ queryKey: ['me', 'identity'] })
    },
  })
  const choose = (slot: Slot) => {
    target.current = slot
    chooser.current?.click()
  }
  const busy = change.isPending
  const photos = dossier?.documents.filter((row) => row.documentType === 'vehicle_photo') ?? []
  // Les pièces officielles arrivent de la plus récente à la plus ancienne.
  // Conserver les doublons historiques en lecture sans mélanger leurs faces.
  const current = new Map<string, IdentityVerification>()
  const previous: IdentityVerification[] = []
  const codes = new Set(dossier?.documentTypes.map((type) => type.code))
  for (const row of dossier?.documents ?? []) {
    const code = row.documentType
    if (code === 'vehicle_photo') continue
    if (code && codes.has(code) && !current.has(code)) current.set(code, row)
    else previous.push(row)
  }

  function piece(code: string, title: string, required: boolean, row?: IdentityVerification, archived = false) {
    const photo = code === 'vehicle_photo'
    return (
      <Card key={row?.id ?? code} padding="lg">
        <div style={rowStyle}>
          <div style={{ flex: '1 1 160px', overflowWrap: 'anywhere' }}>
            <strong>{title}</strong>
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              {archived ? 'Ancienne pièce' : required ? 'Obligatoire' : 'Facultative'}
            </div>
          </div>
          <DocumentStatus row={row} />
        </div>
        {row?.rejectionReason && (
          <p style={{ color: 'var(--red-600)', overflowWrap: 'anywhere' }}>{row.rejectionReason}</p>
        )}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: photo ? '1fr' : 'repeat(2, minmax(0, 1fr))',
            gap: 12,
            marginTop: 14,
          }}
        >
          {sides.map((side) => {
            const label = photo ? 'Photo' : side === 'front' ? 'Recto' : 'Verso'
            const url = side === 'front' ? row?.documentFrontUrl : row?.documentBackUrl
            if (!url && (archived || photo)) return null
            const action = url ? 'Remplacer' : 'Ajouter'
            const loading =
              busy &&
              change.variables &&
              'slot' in change.variables &&
              change.variables.slot.code === code &&
              change.variables.slot.side === side &&
              change.variables.slot.row?.id === row?.id
            return (
              <div key={side} style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
                <strong style={{ fontSize: 13 }}>{label}</strong>
                {url && row && <DocumentImage key={row.updatedAt} row={row} side={side} />}
                {!archived && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    loading={Boolean(loading)}
                    aria-label={action + ' · ' + title + ' · ' + label}
                    onClick={() => choose({ code, side, row })}
                  >
                    {action}
                  </Button>
                )}
              </div>
            )
          })}
        </div>
        {row && (
          <div style={{ ...rowStyle, marginTop: 8, justifyContent: 'space-between' }}>
            {row.status === 'approved' && !archived && <small>Tout remplacement relance la vérification.</small>}
            <Button
              variant="ghost"
              tone="danger"
              icon="delete"
              size="sm"
              disabled={busy}
              aria-label={'Supprimer · ' + title}
              onClick={() => setDeleting(row)}
            >
              Supprimer
            </Button>
          </div>
        )}
      </Card>
    )
  }

  return (
    <div className="cm-detail-page" style={{ maxWidth: 720 }}>
      <div className="cm-page-head">
        <div className="cm-page-head-body">
          <h1>Mes documents</h1>
          <p className="cm-page-head-sub">
            Envoyez le recto et le verso de chaque pièce. JPEG, PNG ou WebP, 10 Mo maximum par image.
          </p>
        </div>
        <Button
          variant="ghost"
          icon="refresh"
          aria-label="Actualiser"
          disabled={busy}
          onClick={() => query.refetch()}
        />
      </div>
      <input
        type="file"
        ref={chooser}
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          const slot = target.current
          target.current = null
          if (slot && file) {
            setNotice('')
            change.mutate({ slot, file })
          }
        }}
      />
      {change.isError && <Toast tone="error" message={change.error.message} />}
      {notice && <Toast tone="success" message={notice} />}
      <QueryState
        isLoading={query.isLoading}
        isError={query.isError || (!!query.data && !dossier)}
        error={query.error}
        onRetry={() => query.refetch()}
      >
        {dossier && (
          <>
            <Card padding="lg">
              <strong>
                {dossier.isVerified
                  ? 'Dossier validé'
                  : dossier.status === 'rejected'
                    ? 'Pièces à corriger'
                    : 'Dossier en cours'}
              </strong>
              <div>
                {dossier.approvedCount} / {dossier.requiredCount} pièces obligatoires approuvées
              </div>
            </Card>
            {dossier.documentTypes.map((type) =>
              piece(type.code, type.label, type.isRequired, current.get(type.code)),
            )}
            {previous.map((row) => piece(row.documentType ?? '', row.label, false, row, true))}
            <Card padding="lg">
              <div style={rowStyle}>
                <strong>Véhicule</strong>
                {vehicleQuery.isError ? (
                  <Button variant="ghost" size="sm" onClick={() => vehicleQuery.refetch()}>Recharger le véhicule</Button>
                ) : vehicleQuery.isLoading ? 'Chargement…' : vehicle
                  ? [vehicle.model, vehicle.type, vehicle.plateNumber, vehicle.capacity + ' kg']
                      .filter(Boolean)
                      .join(' · ')
                  : 'Aucun véhicule renseigné'}
                <Button
                  size="sm"
                  variant="secondary"
                  icon="add_a_photo"
                  disabled={busy}
                  onClick={() => choose({ code: 'vehicle_photo', side: 'front' })}
                >
                  Ajouter une photo
                </Button>
              </div>
            </Card>
            {photos.map((row, index) => piece('vehicle_photo', 'Photo du véhicule ' + (index + 1), false, row))}
          </>
        )}
      </QueryState>
      {deleting && (
        <Dialog
          title="Supprimer ce document ?"
          onClose={() => {
            if (!busy) setDeleting(null)
          }}
          actions={
            <>
              <Button variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>
                Annuler
              </Button>
              <Button
                variant="danger"
                loading={busy}
                onClick={() => {
                  setNotice('')
                  change.mutate({ remove: deleting })
                }}
              >
                Supprimer
              </Button>
            </>
          }
        >
          <strong>{deleting.label}</strong>
          <p>La suppression est définitive. Une pièce obligatoire devra être renvoyée et validée à nouveau.</p>
        </Dialog>
      )}
    </div>
  )
}
