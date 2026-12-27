import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { QueryState } from '@/components/QueryState'
import { Button, Dialog, Input, Select, Textarea, Toast } from '@/ds'
import { requireLists } from '@/lib/api/response'
import { api } from '@/lib/api/client'
import { formatDateTime } from '@/lib/format'
import { useAuthStore } from '@/store/auth'

const types: Record<string, string> = {
  arrival: 'Arrivée',
  departure: 'Départ',
  delay: 'Retard',
  incident: 'Incident',
  delivered: 'Livraison',
  event: 'Autre',
}
interface StopEvent {
  id: string
  type: string
  occurredAt: string
  label?: string
  description?: string
  stopLabel?: string
  parcelId?: string
}
interface Props {
  id: string
  parcels?: { id: string; trackingNumber: string }[]
  editable: boolean
}

export function BatchEvents({ id, parcels = [], editable }: Props) {
  const [open, setOpen] = useState(false)
  const [type, choose] = useState('arrival')
  const [parcelId, select] = useState('')
  const [stopLabel, place] = useState('')
  const [description, describe] = useState('')
  const session = useAuthStore((s) => s.sessionId)
  const path = '/shipment-batches/' + encodeURIComponent(id) + '/stop-events'
  const query = useQuery({
    queryKey: ['business-events', session, id],
    enabled: open,
    staleTime: 0,
    queryFn: async () =>
      requireLists((await api.get<{ events: StopEvent[] }>(path)).data, 'les étapes du lot', 'events').events,
  })
  // Ce journal décrit le passage d'un lot. Il ne remplace ni le code de retrait
  // ni la validation de livraison d'un colis individuel.
  const create = useMutation({
    retry: false,
    mutationFn: () =>
      api.post(path, {
        type,
        label: types[type],
        stopLabel: stopLabel.trim(),
        description: description.trim(),
        parcelId: parcelId || null,
      }),
    onSuccess: async () => {
      place('')
      describe('')
      select('')
      await query.refetch()
    },
  })
  return (
    <>
      <Button variant="secondary" icon="pin_drop" onClick={() => setOpen(true)}>
        Étapes du lot
      </Button>
      {open && (
        <Dialog
          open
          title="Étapes du lot"
          onClose={() => {
            if (!create.isPending) setOpen(false)
          }}
        >
          <QueryState
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            onRetry={() => query.refetch()}
          >
            {editable && (
              <form
                className="business-stack"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!create.isPending && stopLabel.trim()) create.mutate()
                }}
              >
                <Select
                  label="Événement"
                  options={Object.entries(types).map(([value, label]) => ({ value, label }))}
                  value={type}
                  onChange={(e) => choose(e.target.value)}
                />
                <Select
                  label="Colis concerné"
                  options={[
                    { value: '', label: 'Tout le lot' },
                    ...parcels.map((p) => ({ value: p.id, label: p.trackingNumber })),
                  ]}
                  value={parcelId}
                  onChange={(e) => select(e.target.value)}
                />
                <Input
                  label="Arrêt ou lieu"
                  required
                  maxLength={200}
                  value={stopLabel}
                  onChange={(e) => place(e.target.value)}
                />
                <Textarea
                  label="Commentaire"
                  maxLength={2000}
                  value={description}
                  onChange={(e) => describe(e.target.value)}
                />
                <p>Cette note ne modifie pas le statut de livraison des colis.</p>
                <Button
                  type="submit"
                  loading={create.isPending}
                  disabled={!stopLabel.trim() || (!!parcelId && !parcels.some((p) => p.id === parcelId))}
                >
                  Ajouter au journal
                </Button>
                {create.isError && <Toast tone="error" message={create.error.message} />}
              </form>
            )}
            <h3>Historique</h3>
            {query.data?.length ? (
              query.data.map((entry) => (
                <article key={entry.id} style={{ overflowWrap: 'anywhere', marginBottom: 14 }}>
                  <strong>
                    {entry.label || types[entry.type] || 'Étape'} · {entry.stopLabel}
                  </strong>
                  <div>
                    {formatDateTime(entry.occurredAt)} ·{' '}
                    {entry.parcelId
                      ? parcels.find((p) => p.id === entry.parcelId)?.trackingNumber || 'Colis détaché'
                      : 'Tout le lot'}
                  </div>
                  {entry.description && <p>{entry.description}</p>}
                </article>
              ))
            ) : (
              <p>Aucune étape enregistrée.</p>
            )}
          </QueryState>
        </Dialog>
      )}
    </>
  )
}
