import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button, Dialog, Icon, Input, Select, Toast } from '@/ds'
import { QrCode } from '@/components/QrCode'
import { useCreateAnnonceOffer } from '@/features/client/hooks'
import { queryClient } from '@/lib/queryClient'
import {
  setPickupWindow,
  issuePickupPin,
  confirmTripPickup,
  type AdvertisementOffer,
  type Advertisement,
} from '@/lib/api/advertisements'
import { activePickup, capacity, choices } from './pickup'
import './pickup.css'

function clock(iso: string) {
  return new Date(iso).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Dakar',
  })
}

export function DirectPickup({
  ad,
  onExisting,
  initialFrom,
  initialTo,
}: {
  ad: Advertisement
  onExisting: () => void
  initialFrom?: string | null
  initialTo?: string | null
}) {
  const stops = ad.itinerary!.stops
  const pickups = choices(ad)
  const here = activePickup(ad)
  const [origin, setOrigin] = useState(initialFrom || '')
  const [destination, setDestination] = useState(initialTo || '')
  const [draft, setDraft] = useState<{ from: string; to: string } | null>(null)
  const [sent, setSent] = useState('')
  const from = pickups.find((s) => s.zoneId === origin) ?? pickups[0]
  const downstream = stops.slice(stops.indexOf(from) + 1)
  const to =
    downstream.find((s) => s.zoneId === destination) ?? downstream.at(-1)
  if (!from || !to)
    return (
      <Toast tone="info" message="La collecte est terminée sur ce départ." />
    )
  const remaining = capacity(ad, from.zoneId, to.zoneId)
  const now = here?.zoneId === from.zoneId
  const title = now ? 'Remettre sur place' : 'Faire signe à ' + from.name
  return (
    <section className="pc-pickup" aria-label="Remise directe au chauffeur">
      <header>
        <span>
          <Icon name="directions_bus" size={19} />{' '}
          {ad.itinerary?.lineNumber
            ? 'Ligne ' + ad.itinerary.lineNumber
            : 'Remise directe'}{' '}
          {ad.transport?.reference && ' · ' + ad.transport.reference}
        </span>
        <strong>
          {here ? 'À l’arrêt à ' + here.name : 'Rendez-vous avec le chauffeur'}
        </strong>
        <small>
          {here
            ? 'Collecte ouverte jusqu’à ' +
              clock(ad.pickupPlan!.window!.openUntil)
            : 'Choisissez deux arrêts dans le sens du voyage.'}
        </small>
      </header>
      <div className="pc-pickup-body">
        <div className="pc-pickup-route">
          <Select
            label="Je remets à"
            value={from.zoneId}
            options={pickups.map((s) => ({ value: s.zoneId, label: s.name! }))}
            onChange={(e) => setOrigin(e.target.value)}
          />
          <Select
            label="Retrait à"
            value={to.zoneId}
            options={downstream.map((s) => ({
              value: s.zoneId,
              label: s.name!,
            }))}
            onChange={(e) => setDestination(e.target.value)}
          />
        </div>
        <div className="pc-pickup-note" aria-live="polite">
          <Icon name="scale" size={17} />
          {remaining == null
            ? 'Capacité à confirmer'
            : remaining === 0
              ? 'Complet sur cette portion'
              : remaining.toLocaleString('fr-FR') +
                ' kg disponibles sur cette portion'}
        </div>
        <Button
          variant="amber"
          icon={now ? 'package_2' : 'waving_hand'}
          block
          disabled={remaining === 0}
          onClick={() => {
            setSent('')
            setDraft({ from: from.zoneId, to: to.zoneId })
          }}
        >
          {title}
        </Button>
        <Button variant="secondary" block onClick={onExisting}>
          Choisir un colis déjà créé
        </Button>
        {sent && <Toast tone="success" message={sent} />}
        <small>
          Attendez l’accord du chauffeur. Donnez-lui le PIN de collecte quand il
          a le colis en main.
        </small>
      </div>
      {draft && (
        <ExpressDialog
          ad={ad}
          {...draft}
          onClose={() => setDraft(null)}
          onSent={(text) => {
            setDraft(null)
            setSent(text)
          }}
        />
      )}
    </section>
  )
}

// Figer les deux zones pendant la saisie. Une actualisation ne doit jamais
// envoyer le colis au prochain arrêt sans accord explicite de l’expéditeur.
function ExpressDialog({
  ad,
  from,
  to,
  onSent,
  onClose,
}: {
  ad: Advertisement
  from: string
  to: string
  onSent: (text: string) => void
  onClose: () => void
}) {
  const offer = useCreateAnnonceOffer(ad.id)
  const [fields, setFields] = useState({
    receiverName: '',
    receiverPhone: '',
    description: '',
    weight: '',
    price: String(ad.proposedPrice || ''),
    payment: 'platform',
  })
  const [requestId, setId] = useState(() => crypto.randomUUID())
  function field(key: keyof typeof fields) {
    return {
      value: fields[key],
      disabled: offer.isPending,
      onChange: (e: { target: { value: string } }) => {
        setFields({ ...fields, [key]: e.target.value })
        setId(crypto.randomUUID())
        offer.reset()
      },
    }
  }
  const limit = capacity(ad, from, to)
  const kg = Number(fields.weight.replace(',', '.'))
  const phone = fields.receiverPhone.replace(/[\s()-]/g, '')
  const price = Number(fields.price)
  const validWeight =
    kg > 0 &&
    kg <= 100000 &&
    /^\d+([.,]\d{1,2})?$/.test(fields.weight) &&
    (limit == null || kg <= limit)
  const available = choices(ad).some((s) => s.zoneId === from)
  const valid =
    available &&
    validWeight &&
    Number.isSafeInteger(price) &&
    price > 0 &&
    fields.receiverName.trim().length >= 2 &&
    /^\+?\d{8,15}$/.test(phone) &&
    fields.description.trim().length >= 3
  const name = (id: string) =>
    ad.itinerary?.stops.find((s) => s.zoneId === id)?.name
  const submit = () => {
    if (!valid || offer.isPending) return
    offer.mutate(
      {
        price,
        requestId,
        newParcel: {
          departureZoneId: from,
          arrivalZoneId: to,
          weight: kg,
          description: fields.description.trim(),
          receiverName: fields.receiverName.trim(),
          receiverPhone: phone,
          paymentChannel: fields.payment === 'cash' ? 'cash' : 'platform',
        },
      },
      {
        onSuccess: (o) =>
          onSent(
            'Demande envoyée · ' +
              (o.parcel?.trackingNumber ?? 'En attente du chauffeur'),
          ),
      },
    )
  }
  return (
    <Dialog
      open
      title={name(from) + ' → ' + name(to)}
      icon="inventory_2"
      onClose={() => {
        if (!offer.isPending) onClose()
      }}
      actions={
        <Button
          block
          loading={offer.isPending}
          disabled={!valid}
          icon="send"
          onClick={submit}
        >
          Proposer au chauffeur
        </Button>
      }
    >
      <div className="pc-pickup-form">
        <Input
          label="Contenu du colis"
          placeholder="Ex. Deux livres"
          maxLength={500}
          {...field('description')}
        />
        <div className="pc-pickup-pair">
          <Input
            label="Poids (kg)"
            inputMode="decimal"
            placeholder="2,5"
            {...field('weight')}
          />
          <Input label="Prix (FCFA)" inputMode="numeric" {...field('price')} />
        </div>
        {fields.weight && !validWeight && (
          <small>
            Poids positif, deux décimales maximum
            {limit != null && ' · ' + limit + ' kg disponibles'}.
          </small>
        )}
        <Input
          label="Destinataire"
          maxLength={100}
          autoComplete="off"
          {...field('receiverName')}
        />
        <Input
          label="Téléphone du destinataire"
          inputMode="tel"
          placeholder="77 000 00 00"
          autoComplete="off"
          {...field('receiverPhone')}
        />
        <Select
          label="Paiement"
          options={[
            { value: 'platform', label: 'PayDunya' },
            { value: 'cash', label: 'Espèces à la livraison' },
          ]}
          {...field('payment')}
        />
        {!available && (
          <Toast
            tone="error"
            message="Cet arrêt est passé. Choisissez un autre départ."
          />
        )}
        {offer.isError && <Toast tone="error" message={offer.error.message} />}
      </div>
    </Dialog>
  )
}

export function DriverPickup({ ad }: { ad: Advertisement }) {
  const stops = ad.itinerary!.stops
  const progress = ad.pickupPlan!.window
  const here = activePickup(ad)
  const last = stops.findIndex((s) => s.zoneId === progress?.zoneId)
  const candidates = stops.slice(
    Math.max(0, last + (progress?.closed ? 1 : 0)),
    -1,
  )
  const [selected, setSelected] = useState('')
  const [showCode, setShowCode] = useState(false)
  const target = candidates.find((s) => s.zoneId === selected) ?? candidates[0]
  const update = useMutation({
    mutationFn: (mode: 'open' | 'close') =>
      setPickupWindow(ad.id, here?.zoneId ?? target.zoneId, mode),
    onSuccess: async () => {
      setShowCode(false)
      setSelected('')
      await queryClient.invalidateQueries({
        queryKey: ['driver', 'advertisements'],
      })
    },
  })
  if (!target) return <p>Dernière collecte terminée.</p>
  return (
    <section className="pc-pickup pc-pickup-driver">
      <header>
        <span>
          <Icon name="pin_drop" size={19} /> Remise directe
        </span>
        <strong>
          {here ? 'Collecte à ' + here.name : 'À quel arrêt êtes-vous ?'}
        </strong>
        <small>
          {here
            ? 'Ouvert jusqu’à ' + clock(progress!.openUntil)
            : 'Véhicule à l’arrêt uniquement. Les arrêts précédents seront fermés.'}
        </small>
      </header>
      <div className="pc-pickup-body">
        {here ? (
          <>
            <Button
              block
              icon="qr_code_2"
              variant="amber"
              onClick={() => setShowCode(!showCode)}
            >
              {showCode ? 'Masquer le QR' : 'Afficher le QR du trajet'}
            </Button>
            {showCode && (
              <div className="pc-pickup-qr">
                <QrCode
                  value={
                    window.location.origin +
                    '/client/annonces/' +
                    ad.id +
                    '?from=' +
                    here.zoneId
                  }
                  size={180}
                />
                <small>
                  Le client scanne pour proposer son colis. Ce QR ne confirme
                  aucune remise.
                </small>
              </div>
            )}
          </>
        ) : (
          <Select
            label="Arrêt actuel"
            value={target.zoneId}
            options={candidates.map((s) => ({
              value: s.zoneId,
              label: s.name!,
            }))}
            onChange={(e) => setSelected(e.target.value)}
          />
        )}
        <Button
          block
          loading={update.isPending}
          variant={here ? 'secondary' : 'primary'}
          onClick={() => update.mutate(here ? 'close' : 'open')}
        >
          {here
            ? 'Fermer la collecte et repartir'
            : 'Ouvrir la collecte pour 10 min'}
        </Button>
        {update.isError && (
          <Toast tone="error" message={update.error.message} />
        )}
      </div>
    </section>
  )
}

// Le PIN n'est demandé que par l'expéditeur au moment de la remise. Le
// conserver uniquement le temps du dialogue, hors du cache de requêtes.
export function SenderProof({ offer }: { offer: AdvertisementOffer }) {
  const proof = useMutation({
    mutationFn: () => issuePickupPin(offer.advertisementId, offer.id),
    gcTime: 0,
  })
  return (
    <>
      <Button
        variant="amber"
        icon="pin"
        loading={proof.isPending}
        onClick={() => proof.mutate()}
      >
        PIN de collecte · {offer.parcel?.trackingNumber}
      </Button>
      {proof.isError && <Toast tone="error" message={proof.error.message} />}
      {proof.data && (
        <Dialog
          open
          title={'Collecte · ' + offer.parcel?.trackingNumber}
          onClose={() => proof.reset()}
        >
          <p>
            Montrez ce PIN au chauffeur uniquement quand vous lui remettez le
            colis.
          </p>
          <strong
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 32,
              letterSpacing: '0.12em',
            }}
          >
            {proof.data.pin}
          </strong>
          <p>
            Valable jusqu’à {clock(proof.data.expiresAt)}. Un nouveau PIN
            remplace le précédent.
          </p>
        </Dialog>
      )}
    </>
  )
}

export function DriverProof({ offer }: { offer: AdvertisementOffer }) {
  const [open, setOpen] = useState(false)
  const [pin, setPin] = useState('')
  const confirm = useMutation({
    mutationFn: () => confirmTripPickup(offer.parcelId!, pin),
    onSuccess: async () => {
      setOpen(false)
      setPin('')
      await Promise.all(
        ['advertisements', 'parcels'].map((key) =>
          queryClient.invalidateQueries({ queryKey: ['driver', key] }),
        ),
      )
    },
  })
  return (
    <>
      <Button size="sm" icon="pin" onClick={() => setOpen(true)}>
        Vérifier le PIN
      </Button>
      {open && (
        <Dialog
          open
          title={'Collecte · ' + offer.parcel?.trackingNumber}
          onClose={() => {
            if (!confirm.isPending) {
              setOpen(false)
              setPin('')
              confirm.reset()
            }
          }}
          actions={
            <Button
              block
              disabled={!/^\d{6}$/.test(pin)}
              loading={confirm.isPending}
              onClick={() => confirm.mutate()}
            >
              Colis reçu en main propre
            </Button>
          }
        >
          <Input
            label="PIN de collecte de l’expéditeur"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          />
          {confirm.isError && (
            <Toast tone="error" message={confirm.error.message} />
          )}
        </Dialog>
      )}
    </>
  )
}
