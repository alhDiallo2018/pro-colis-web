import { Link } from 'react-router-dom'
import { useDriverMembership } from '@/features/business/profile'
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Dialog, Input, Textarea, Toast } from '@/ds'
import { QueryState } from '@/components/QueryState'
import { api } from '@/lib/api/client'
import { requireLists } from '@/lib/api/response'
import type { Advertisement, AdvertisementOffer } from '@/lib/api/advertisements'
import { useAuthStore } from '@/store/auth'
import { formatDateTime } from '@/lib/format'

const grid = { display: 'grid', gap: 16, overflowWrap: 'anywhere' } as const
function localTime(value?: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.valueOf())) return ''
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function EditTrip({ ad, close }: { ad: Advertisement; close: () => void }) {
  const cache = useQueryClient()
  // Garder l'instantané à l'ouverture du formulaire. Une actualisation en arrière-plan
  // ne doit pas transformer les champs intacts en modifications.
  const [initial] = useState(() => ({
    description: ad.description ?? '',
    departureAt: localTime(ad.departureAt),
    availableWeight: String(ad.availableWeight ?? ''),
    proposedPrice: String(ad.proposedPrice ?? ''),
  }))
  const [values, set] = useState(initial)
  const [remove, ask] = useState(false)
  const save = useMutation({
    retry: false,
    mutationFn: async () => {
      const path = '/advertisements/' + encodeURIComponent(ad.id)
      if (remove) return api.delete(path)
      const patch: Record<string, string | number | null> = {}
      if (initial.description !== values.description) patch.description = values.description.trim() || null
      if (initial.departureAt !== values.departureAt)
        patch.departureAt = values.departureAt ? new Date(values.departureAt).toISOString() : null
      for (const key of ['availableWeight', 'proposedPrice'] as const) {
        if (values[key] !== initial[key]) patch[key] = values[key] ? Number(values[key]) : null
      }
      return api.put(path, patch)
    },
    onSuccess: async () => {
      await Promise.all(
        [['driver', 'advertisements'], ['annonces'], ['route-templates']].map((queryKey) =>
          cache.invalidateQueries({ queryKey }),
        ),
      )
      close()
    },
  })
  return (
    <Dialog
      open
      title={remove ? 'Retirer cette annonce ?' : 'Modifier mon annonce'}
      onClose={() => {
        if (!save.isPending) close()
      }}
    >
      <form
        style={grid}
        onSubmit={(e) => {
          e.preventDefault()
          if (!save.isPending) save.mutate()
        }}
      >
        {remove ? (
          <p>Les offres en attente seront annulées. Le départ ne sera plus proposé aux clients.</p>
        ) : (
          <>
            <Input
              label="Départ"
              type="datetime-local"
              value={values.departureAt}
              onChange={(e) => set({ ...values, departureAt: e.target.value })}
            />
            <Input
              label="Poids disponible (kg)"
              type="number"
              min="0.01"
              step="0.01"
              value={values.availableWeight}
              onChange={(e) => set({ ...values, availableWeight: e.target.value })}
            />
            <Input
              label="Prix proposé (FCFA)"
              type="number"
              min="0"
              step="1"
              value={values.proposedPrice}
              onChange={(e) => set({ ...values, proposedPrice: e.target.value })}
            />
            <Textarea
              label="Description"
              value={values.description}
              onChange={(e) => set({ ...values, description: e.target.value })}
            />
          </>
        )}
        {save.isError && <Toast tone="error" message={save.error.message} />}
        <Button
          type="submit"
          loading={save.isPending}
          disabled={!remove && JSON.stringify(initial) === JSON.stringify(values)}
        >
          {remove ? 'Confirmer le retrait' : 'Enregistrer'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={save.isPending}
          onClick={() => {
            save.reset()
            ask(!remove)
          }}
        >
          {remove ? 'Revenir' : 'Retirer cette annonce'}
        </Button>
      </form>
    </Dialog>
  )
}

type Stop = { offerId: string; type: 'pickup' | 'dropoff' }
type Confirmation = Stop & { confirmedAt: string }
type Tour = {
  ordered: { offerId: string; trackingNumber: string; receiverName: string }[]
  distanceKm: number
}

function TripProgress({
  id,
  offers,
  close,
}: {
  id: string
  offers: AdvertisementOffer[]
  close: () => void
}) {
  const session = useAuthStore((s) => s.sessionId)
  const path = '/advertisements/' + encodeURIComponent(id)
  const membership = useDriverMembership()
  const [selected, pick] = useState<Stop | null>(null)
  const stops = offers
    .flatMap((offer) =>
      (['pickup', 'dropoff'] as const).flatMap((type) => {
        const stop = type === 'pickup' ? offer.boardingStop : offer.dropOffStop
        return stop
          ? [
              {
                offerId: offer.id,
                type,
                order: stop.order,
                place: stop.label || 'Arrêt ' + stop.order,
                reference: offer.parcel?.trackingNumber || offer.parcel?.receiverName,
              },
            ]
          : []
      }),
    )
    .sort((a, b) => a.order - b.order)
  const query = useQuery({
    queryKey: ['driver', 'stops', session, id],
    enabled: stops.length > 0,
    staleTime: 0,
    queryFn: async () =>
      requireLists(
        (await api.get<{ confirmations: Confirmation[] }>(path + '/stop-confirmations')).data,
        'les arrêts',
        'confirmations',
      ).confirmations,
  })
  const confirm = useMutation({
    retry: false,
    mutationFn: ({ offerId, type }: Stop) =>
      api.post(path + '/offers/' + encodeURIComponent(offerId) + '/stop-confirmations', { type }),
    onSuccess: async () => {
      pick(null)
      await query.refetch()
    },
  })
  const optimize = useMutation({
    retry: false,
    mutationFn: async () =>
      requireLists((await api.post<Tour>(path + '/optimize-route')).data, 'la tournée', 'ordered'),
  })
  return (
    <Dialog
      open
      title="Ma tournée"
      onClose={() => {
        if (!confirm.isPending) close()
      }}
    >
      <div style={grid}>
        {membership.data?.active === false ?
          <Link to="/driver/parametres">Optimiser avec Chauffeur Plus</Link> :
          <Button icon="route" onClick={() => optimize.mutate()} loading={optimize.isPending}>
          Proposer un ordre de livraison
        </Button>}
        {optimize.isError && <Toast tone="error" message={optimize.error.message} />}
        {optimize.data &&
          (optimize.data.ordered.length ? (
            <section>
              <strong>Parcours suggéré · {optimize.data.distanceKm} km</strong>
              <ol>
                {optimize.data.ordered.map((item) => (
                  <li key={item.offerId}>
                    {item.trackingNumber} · {item.receiverName}
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <p>Aucun colis géolocalisé à ordonner.</p>
          ))}
        {stops.length > 0 && (
          <QueryState
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            onRetry={() => query.refetch()}
          >
            <p>Confirmez chaque passage sur place. La remise du colis reste à valider séparément.</p>
            {stops.map((stop) => {
              const matches = (item: Stop) => item.offerId === stop.offerId && item.type === stop.type
              const done = query.data?.find(matches)
              return (
                <div key={stop.offerId + stop.type}>
                  <strong>
                    {stop.place} · {stop.type === 'pickup' ? 'Collecte' : 'Dépôt'}
                  </strong>{' '}
                  {stop.reference}
                  {done ? (
                    <div>Confirmé le {formatDateTime(done.confirmedAt)}</div>
                  ) : (
                    <div>
                      {selected && matches(selected) ? (
                        <>
                          <Button loading={confirm.isPending} onClick={() => confirm.mutate(stop)}>
                            Confirmer le passage
                          </Button>
                          <Button disabled={confirm.isPending} variant="ghost" onClick={() => pick(null)}>
                            Annuler
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="secondary"
                          disabled={confirm.isPending}
                          onClick={() => {
                            confirm.reset()
                            pick(stop)
                          }}
                        >
                          Signaler mon passage
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
            {confirm.isError && <Toast tone="error" message={confirm.error.message} />}
          </QueryState>
        )}
      </div>
    </Dialog>
  )
}

export function AdvertisementActions({ ad }: { ad: Advertisement }) {
  const [open, setOpen] = useState(false)
  const accepted = ad.offers?.filter((offer) => offer.status === 'accepted') ?? []
  const editable = ad.status === 'open' && !accepted.length && !ad.pickupPlan?.window
  if (!editable && !accepted.length) return null
  return (
    <div>
      <Button variant="secondary" size="sm" icon={editable ? 'edit' : 'route'} onClick={() => setOpen(true)}>
        {editable ? 'Modifier mon annonce' : 'Ma tournée'}
      </Button>
      {open &&
        (editable ? (
          <EditTrip ad={ad} close={() => setOpen(false)} />
        ) : (
          <TripProgress id={ad.id} offers={accepted} close={() => setOpen(false)} />
        ))}
    </div>
  )
}
