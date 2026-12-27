import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Button, Input, Icon, Toast } from '@/ds'
import { HomeBanner } from '@/components/home/HomeBlocks'
import { dispatchApi, quickVehicle, type Dispatch, type IncomingOffer } from '@/lib/api/dispatch'
import { formatFcfa, formatWeight } from '@/lib/format'
import { useAuthStore } from '@/store/auth'
import './dispatch.css'

const pollDelay = (ms?: number) => Math.max(1000, Math.min(30000, ms || 5000))
const validPrice = (amount: number) => Number.isInteger(amount) && amount > 0 && amount <= 100000000

// Le serveur envoie un délai relatif. Ne pas comparer l'heure du téléphone
// à celle du serveur et ne jamais valider une offre sur le seul décompte.
function useSeconds(updated: number, remaining = 0) {
  const until = updated + remaining
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    setNow(Date.now())
    if (until <= Date.now()) return
    const timer = window.setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= until) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  return Math.max(0, Math.ceil((until - now) / 1000))
}

export function ActiveDispatch() {
  const navigate = useNavigate()
  const id = useAuthStore((s) => s.user?.id)
  const { data } = useQuery({
    queryKey: ['client', 'active-dispatch', id],
    queryFn: dispatchApi.active,
    retry: false,
    refetchOnWindowFocus: 'always',
    staleTime: 0,
  })
  if (!data) return null
  return (
    <HomeBanner
      title={data.status === 'searching' ? 'Recherche en cours' : 'Recherche terminée'}
      detail="Retrouvez les propositions des chauffeurs."
      action="Voir la demande"
      onClick={() => navigate('/client/colis/' + encodeURIComponent(data.parcelId))}
    />
  )
}

export function ParcelDispatch({
  id,
  price,
  weight,
}: {
  id: string
  price?: number | null
  weight?: number | null
}) {
  const owner = useAuthStore((s) => s.user?.id)
  const client = useQueryClient()
  const key = ['client', 'dispatch', owner, id]
  const [amount, setAmount] = useState('')
  const [editing, setEditing] = useState(false)
  const [published, setPublished] = useState(false)
  const state = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => dispatchApi.read(id, signal),
    retry: false,
    staleTime: 0,
    enabled: !published,
    refetchInterval: (q) => (q.state.data?.status === 'searching' ? pollDelay(q.state.data.pollMs) : false),
  })
  const d = state.data
  const seconds = useSeconds(state.dataUpdatedAt, d?.remainingMs)
  const searching = d?.status === 'searching'
  const counters = d?.offers.filter((o) => o.status === 'countered' && o.counterPrice != null) ?? []
  const current = d?.offers.filter((o) => o.round === d.round && o.status === 'pending') ?? []
  const mutation = useMutation({
    mutationFn: (action: () => Promise<Dispatch | void>) => action(),
    retry: false,
    onMutate: () => client.cancelQueries({ queryKey: key }),
    onSuccess: (result) => {
      setEditing(false)
      if (result) client.setQueryData(key, result)
      else setPublished(true)
    },
    onSettled: () => {
      // Après une course attribuée en même temps ailleurs ou une réponse
      // perdue, relire le colis avant de permettre une autre décision.
      void client.invalidateQueries({ queryKey: ['client', 'active-dispatch'] })
      void client.invalidateQueries({ queryKey: ['client', 'parcels'] })
      void client.invalidateQueries({ queryKey: ['client', 'parcel', id] })
      void client.invalidateQueries({ queryKey: key })
    },
  })
  useEffect(() => {
    if (d?.status === 'accepted' || d?.status === 'cancelled')
      void client.invalidateQueries({ queryKey: ['client', 'parcel', id] })
  }, [d?.status, client, id])
  const busy = mutation.isPending
  const vehicle = quickVehicle(weight ?? 1)
  if (published) return <Toast message="Colis ouvert aux offres." />
  if (state.isPending || (!d && !vehicle)) return null
  if (state.isError && !d)
    return (
      <Button variant="secondary" onClick={() => void state.refetch()}>
        Actualiser la recherche
      </Button>
    )
  const openPrice = () => {
    setAmount(String(d?.price || price || ''))
    setEditing(true)
  }
  return (
    <section className="dispatch-box" aria-label="Recherche de chauffeur">
      <h3>
        <Icon name="two_wheeler" size={21} />
        {d?.status === 'accepted'
          ? 'Chauffeur trouvé'
          : searching
            ? 'Recherche en cours'
            : d?.status === 'expired'
              ? 'Recherche terminée'
              : 'Trouver un Tiak-Tiak'}
      </h3>
      {d?.status === 'accepted' ? (
        <p>
          {d.driver?.name} · {formatFcfa(d.price)}
        </p>
      ) : (
        <>
          {searching && d && (
            <div aria-live="polite">
              <p>
                {formatFcfa(d.price)} · {current.length} en attente · {seconds} s
              </p>
              {current.map((o) => (
                <p key={o.id}>
                  {o.name} · {o.distanceKm.toFixed(1)} km · {o.seen ? 'Vue' : 'Envoyée'}
                </p>
              ))}
            </div>
          )}
          {d?.status === 'expired' && !counters.length && (
            <p>Aucun chauffeur disponible. Vous pouvez relancer la recherche ou publier une annonce.</p>
          )}
          {counters.map((o) => (
            <div className="dispatch-actions" key={o.id}>
              <strong>
                {o.name} · {o.distanceKm.toFixed(1)} km
              </strong>
              <Button
                disabled={busy}
                onClick={() => mutation.mutate(() => dispatchApi.acceptPrice(id, o.id))}
              >
                Accepter {formatFcfa(o.counterPrice)}
              </Button>
            </div>
          ))}
          {editing && (
            <Input
              label="Votre prix en FCFA"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={busy}
              help={
                searching
                  ? 'Le nouveau prix doit être plus élevé.'
                  : 'La recherche part de la zone de retrait.'
              }
            />
          )}
          <div className="dispatch-actions">
            {editing ? (
              <>
                <Button
                  disabled={
                    busy || !validPrice(Number(amount)) || !!(searching && d && Number(amount) <= d.price)
                  }
                  onClick={() =>
                    mutation.mutate(() =>
                      dispatchApi.start(id, Number(amount), d?.vehicleType ?? vehicle?.type),
                    )
                  }
                >
                  {searching ? 'Confirmer le prix' : 'Lancer la recherche'}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
                  Annuler
                </Button>
              </>
            ) : (
              <Button disabled={busy} onClick={openPrice}>
                {searching ? 'Augmenter le prix' : d ? 'Relancer' : 'Chercher à proximité'}
              </Button>
            )}
            {searching && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => mutation.mutate(() => dispatchApi.stop(id))}
              >
                Arrêter
              </Button>
            )}
            {d && !searching && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => mutation.mutate(() => dispatchApi.publish(id))}
              >
                Publier une annonce
              </Button>
            )}
          </div>
        </>
      )}
      {state.isError && <p role="alert">Actualisation impossible. Vérifiez votre connexion.</p>}
      {mutation.error && <Toast tone="error" message={mutation.error.message} />}
    </section>
  )
}

function IncomingCard({ offer, updated }: { offer: IncomingOffer; updated: number }) {
  const seconds = useSeconds(updated, offer.remainingMs)
  const [counter, setCounter] = useState<string | null>(null)
  const client = useQueryClient()
  const navigate = useNavigate()
  const action = useMutation({
    mutationFn: (answer: Parameters<typeof dispatchApi.respond>[1]) => dispatchApi.respond(offer.id, answer),
    retry: false,
    onSuccess: (parcelId) => {
      if (parcelId) {
        void client.invalidateQueries({ queryKey: ['driver', 'parcels'] })
        navigate('/driver/missions')
      }
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['driver', 'dispatch-offers'] })
    },
  })
  if (!seconds || action.isSuccess) return null
  return (
    <section className="dispatch-box" aria-label="Course proposée">
      <h3>
        <Icon name="local_shipping" size={21} />
        {offer.from?.name || 'Départ'} → {offer.to?.name || 'Arrivée'}
      </h3>
      <p>
        {offer.isUrgent && 'Urgent · '}
        {offer.distanceKm.toFixed(1)} km du retrait · {formatWeight(offer.weight)} · {seconds} s
      </p>
      {offer.photos.length > 0 && (
        <div className="dispatch-actions">
          {offer.photos.map((photo) => (
            <img key={photo} src={photo} alt="Photo du colis" width={70} height={70} loading="lazy" />
          ))}
        </div>
      )}
      {counter !== null && (
        <Input
          label="Votre tarif en FCFA"
          type="number"
          inputMode="numeric"
          value={counter}
          onChange={(e) => setCounter(e.target.value)}
          disabled={action.isPending}
        />
      )}
      <div className="dispatch-actions">
        <Button
          disabled={action.isPending}
          onClick={() => action.mutate({ action: 'accept', price: offer.price })}
        >
          Accepter {formatFcfa(offer.price)}
        </Button>
        {counter === null ? (
          <Button variant="secondary" disabled={action.isPending} onClick={() => setCounter('')}>
            Proposer un prix
          </Button>
        ) : (
          <Button
            variant="secondary"
            disabled={action.isPending || !validPrice(Number(counter))}
            onClick={() => action.mutate({ action: 'counter', price: Number(counter) })}
          >
            Envoyer mon tarif
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={action.isPending}
          onClick={() => action.mutate({ action: 'decline' })}
        >
          Refuser
        </Button>
      </div>
      {action.error && <Toast tone="error" message={action.error.message} />}
    </section>
  )
}

export function IncomingDispatches() {
  const user = useAuthStore((s) => s.user)
  const query = useQuery({
    queryKey: ['driver', 'dispatch-offers', user?.id],
    enabled: user?.role === 'driver' && user.driverStatus === 'available',
    queryFn: ({ signal }) => dispatchApi.incoming(signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (q) => pollDelay(q.state.data?.pollMs),
  })
  if (query.isError)
    return (
      <Button variant="secondary" onClick={() => void query.refetch()}>
        Actualiser les courses proches
      </Button>
    )
  return (
    <>
      {query.data?.offers.map((offer) => (
        <IncomingCard key={offer.id} offer={offer} updated={query.dataUpdatedAt} />
      ))}
    </>
  )
}
