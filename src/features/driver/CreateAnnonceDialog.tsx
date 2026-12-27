import { CatalogueDeparture, section, type CatalogueRoute } from '@/features/transport/CatalogueDeparture'
import type { DepartureDriver } from '@/lib/api/advertisements'
import './departure.css'
import { TripEditor } from '@/features/transport/TripEditor'
import { vehicleTypes, type Stop } from '@/features/transport/domain'
import * as vehiclesApi from '@/lib/api/vehicles'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Dialog, Input, Textarea, Toast } from '@/ds'
import { useCreateAdvertisement } from './hooks'
import * as zonesApi from '@/lib/api/zones'
import { ApiError } from '@/lib/api/client'
import { GarageSearchSelect } from '@/components/GarageSearchSelect'
import { VoiceRecorder } from '@/components/VoiceRecorder'
import { DraftRestoreBanner } from '@/components/DraftRestoreBanner'
import { useFormDraft } from '@/lib/useFormDraft'
import { useReferenceData } from '@/lib/useReferenceData'
import { useLimits } from '@/lib/usePublicConfig'
import type { Zone } from '@/lib/api/types'

interface Props {
  owner?: DepartureDriver
  onPublished?: () => void
  open: boolean
  onClose: () => void
}

/** Saisie conservée d'une annonce non publiée. */
interface DraftPayload {
  departureZoneId: string
  arrivalZoneId: string
  departureAt: string
  weight: string
  price: string
  description: string
  audioUrl: string | null
  extraZones: Zone[]
  stops?: Stop[]
  duration?: number
  line?: string
  route?: CatalogueRoute
}

/** Modal for a driver to publish a trip advertisement (annonce de trajet). */
export function CreateAnnonceDialog({ open, onClose, owner, onPublished }: Props) {
  const limits = useLimits()
  const createAd = useCreateAdvertisement()
  // La boîte reste montée pour garder le brouillon. Ses listes ne sont
  // nécessaires qu'à l'ouverture, pas à chaque visite de l'accueil.
  const vehicleQ = useQuery({ queryKey: ['driver', 'vehicle'], queryFn: vehiclesApi.getMine, enabled: open && !owner })
  const vehicle = owner?.vehicle ?? vehicleQ.data
  const category=(vehicle?.type??'').toLowerCase()
  // Les codes "shuttle" sont desormais pilotes par le referentiel admin
  // `vehicle-types?category=shuttle` : un super-admin peut ajouter un nouveau
  // code (ex. `taxi_brousse`) sans redeploiement. En l'absence de reponse, on
  // bascule sur les bus/tata connus pour que l'ecran reste fonctionnel.
  const shuttleTypesQ = useReferenceData('vehicle-types', { filter: 'shuttle', enabled: open })
  const shuttleCodes =
    shuttleTypesQ.data?.map((v) => v.code.toLowerCase()) ??
    ['bus', 'tata', 'horaire', 'minibus', 'autobus']
  const serviceType = owner?.vehicle.serviceType ?? (shuttleCodes.includes(category) ? 'shuttle' : category === 'gp' ? 'gp' : 'trip')
  const title = serviceType === 'gp' ? 'Voyage GP' : serviceType === 'shuttle' ? 'Départ de navette' : 'Annonce de trajet'
  const [route, setRoute] = useState<CatalogueRoute>()
  const [loadingRoute, setLoadingRoute] = useState(false)
  const [stops,setStops]=useState<Stop[]>([]),[duration,setDuration]=useState(60),[line,setLine]=useState('')
  const zonesQ = useQuery({ queryKey: ['zones', 'public'], queryFn: () => zonesApi.listPublic(), staleTime: 5 * 60_000, enabled: open })
  const zones = zonesQ.data ?? []

  const [departureZoneId, setDeparture] = useState('')
  const [arrivalZoneId, setArrival] = useState('')
  const [departureAt, setDepartureAt] = useState('')
  const [weight, setWeight] = useState('')
  const [price, setPrice] = useState('')
  const [description, setDescription] = useState('')
  const [audioUrl, setAudioUrl] = useState<string | null>(null)

  const [extraZones, setExtraZones] = useState<Zone[]>([])
  const zoneList = [...zones, ...extraZones]

  // Brouillon automatique de l'annonce : fermer la modale par mégarde ne doit
  // pas coûter la saisie. La note vocale est déjà téléversée à ce stade, son
  // URL se conserve donc sans surcoût.
  const draft = useFormDraft<DraftPayload>({
    // Un agent peut publier pour plusieurs chauffeurs depuis le même compte.
    slot: owner ? 'annonce-' + owner.id + '-' + owner.vehicle.id : 'annonce',
    values: { departureZoneId, arrivalZoneId, departureAt, weight, price, description, audioUrl, extraZones, stops, duration, line, route },
    hasContent: Boolean(departureZoneId || arrivalZoneId || departureAt || weight || price || description || audioUrl),
    paused: !open,
  })

  if (!open) return null

  const restoreDraft = () => {
    const saved = draft.restore()
    if (!saved) return
    setRoute(saved.route)
    setDeparture(saved.departureZoneId)
    setArrival(saved.arrivalZoneId)
    setDepartureAt(saved.departureAt)
    setWeight(saved.weight)
    setPrice('')
    setDescription(saved.description)
    setAudioUrl(saved.audioUrl)
    setExtraZones(saved.extraZones ?? [])
    setStops(saved.stops??[]);setDuration(saved.duration??60);setLine(saved.line??'')
  }

  // Les zones issues de Places peuvent ne pas avoir de ville. Conserver un
  // libellé lisible sans remplacer leur UUID par celui du garage miroir.
  const cityOf = (id: string) => {
    const zone = zoneList.find((z) => z.id === id)
    return zone?.city?.trim() || zone?.displayName?.trim() || zone?.name?.trim() || undefined
  }
  const selected = serviceType === 'shuttle' ? route : undefined
  const chooseRoute = (next?: CatalogueRoute) => {
    setRoute(next)
    setLine(next?.line.number ?? '')
    const path = next ? section(next) : []
    setDeparture(path[0]?.zoneId ?? '')
    setArrival(path.at(-1)?.zoneId ?? '')
    setStops(path.slice(1, -1))
    setDuration(path.at(-1)?.offsetMinutes ?? 60)
  }
  const ordered=[{zoneId:departureZoneId,offsetMinutes:0},...stops,{zoneId:arrivalZoneId,offsetMinutes:duration}]
  const valid=!loadingRoute && ordered.length <= 40 && !!vehicle && new Date(departureAt).getTime()>Date.now() && Number(weight||vehicle.capacity)>0 && (serviceType!=='shuttle'||!!line.trim()) && new Set(ordered.map(s=>s.zoneId)).size===ordered.length && ordered.every((s,i)=>!!s.zoneId&&Number.isInteger(s.offsetMinutes)&&(!i||s.offsetMinutes>ordered[i-1].offsetMinutes))

  const reset = () => {
    setRoute(undefined)
    setDeparture('')
    setArrival('')
    setDepartureAt('')
    setWeight('')
    setPrice('')
    setDescription('')
    setAudioUrl(null)
    setStops([]);setDuration(60);setLine('')
  }

  const planDeparture = (minutes: number) => {
    const date = new Date()
    if (minutes) date.setMinutes(date.getMinutes() + minutes)
    else {
      date.setDate(date.getDate() + 1)
      date.setHours(8, 0)
    }
    // datetime-local attend l'heure du téléphone, et non celle en UTC.
    setDepartureAt(new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16))
  }

  const reverseRoute = () => {
    setDeparture(arrivalZoneId)
    setArrival(departureZoneId)
    // Les horaires intermédiaires sont mesurés depuis le nouveau départ.
    setStops([...stops].reverse().map(s => ({ zoneId: s.zoneId, offsetMinutes: duration - s.offsetMinutes })))
  }

  const submit = () => {
    createAd.mutate(
      {
        transitLineId: selected?.line.id,
        driverId: owner?.id,
        vehicleId: vehicle?.id,
        itinerary: {serviceType,lineNumber:line.trim()||null,stops:ordered},
        departureZoneId,
        arrivalZoneId,
        departureCity: selected?.stops[selected.first]?.name || cityOf(departureZoneId),
        arrivalCity: selected?.stops[selected.last]?.name || cityOf(arrivalZoneId),
        departureAt: departureAt ? new Date(departureAt).toISOString() : null,
        availableWeight: Number(weight||vehicle?.capacity),
        // Le tarif sera négocié pour le colis réellement proposé.
        proposedPrice: null,
        description: description.trim() || null,
        audioUrl: audioUrl ?? undefined,
      },
      {
        onSuccess: () => {
          reset()
          // L'annonce est publiée : plus rien à reprendre.
          draft.clear()
          onPublished?.()
          onClose()
        },
      },
    )
  }

  const error = createAd.error instanceof ApiError ? createAd.error.message : null

  const addResolvedZone = (z: Zone) =>
    setExtraZones((prev) => [...prev.filter((x) => x.id !== z.id), z])

  return (
    <Dialog
      open
      onClose={onClose}
      icon="route"
      iconTone="primary"
      title={title}
      style={{ maxWidth: 560, textAlign: 'left' }}
      actions={
        <>
          <Button variant="secondary" block onClick={onClose}>
            Annuler
          </Button>
          <Button block icon="campaign" loading={createAd.isPending} disabled={!valid} onClick={submit}>
            {owner ? 'Publier pour ce chauffeur' : 'Publier l’annonce'}
          </Button>
        </>
      }
    >
      <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {draft.pending && (
          <DraftRestoreBanner savedAt={draft.pending.savedAt} onRestore={restoreDraft} onDiscard={draft.discard} />
        )}
        <div className="departure-owner">
          <strong>{owner?.fullName ?? (vehicle ? vehicle.model : 'Véhicule du profil')}</strong>
          <span>{vehicle ? [owner && vehicle.model, vehicleTypes.find(t => t.value === category)?.label ?? vehicle.type,
            vehicle.capacity > 0 && vehicle.capacity + ' kg'].filter(Boolean).join(' · ')
            : vehicleQ.isFetching ? 'Chargement…' : 'Complétez votre véhicule dans le profil pour publier.'}</span>
        </div>
        {serviceType === 'shuttle' && <CatalogueDeparture route={selected} change={chooseRoute} loading={setLoadingRoute} />}
        {!selected && !loadingRoute && <>
        {serviceType === 'shuttle' && <strong>Ligne absente du catalogue</strong>}
        {serviceType==='shuttle'&&<Input label="Numéro de ligne" value={line} maxLength={40} onChange={e=>setLine(e.target.value)}/>}
        <div className="pc-field-pair" style={{ gap: 12 }}>
          <GarageSearchSelect
            label="Départ"
            icon="garage"
            placeholder={zonesQ.isLoading ? 'Chargement…' : 'Rechercher une zone...'}
            zones={zoneList}
            value={departureZoneId}
            onChange={setDeparture}
            onAddNew={addResolvedZone}
          />
          <GarageSearchSelect
            label="Arrivée"
            icon="pin_drop"
            placeholder={zonesQ.isLoading ? 'Chargement…' : 'Rechercher une zone...'}
            zones={zoneList}
            value={arrivalZoneId}
            onChange={setArrival}
            onAddNew={addResolvedZone}
          />
        </div>
        {departureZoneId && arrivalZoneId && <Button size="sm" variant="ghost" icon="swap_horiz" onClick={reverseRoute}>Inverser le trajet</Button>}
        <TripEditor stops={stops} onChange={setStops} zones={zoneList} onAddNew={addResolvedZone}/>
        <Input label="Durée jusqu’à l’arrivée (minutes)" type="number" min={1} value={String(duration)} onChange={e=>setDuration(Number(e.target.value))}/>
        </>}
        <div className="departure-shortcuts" role="group" aria-label="Départ rapide">
          <button type="button" onClick={() => planDeparture(30)}>Dans 30 min</button>
          <button type="button" onClick={() => planDeparture(60)}>Dans 1 h</button>
          <button type="button" onClick={() => planDeparture(0)}>Demain à 8 h</button>
        </div>
        <Input
          label="Date et heure de départ"
          icon="schedule"
          type="datetime-local"
          value={departureAt}
          onChange={(e) => setDepartureAt(e.target.value)}
        />
        <div className="pc-field-pair" style={{ gap: 12 }}>
          <Input label={serviceType === 'gp' ? 'Kilos disponibles' : 'Poids dispo. (kg)'} icon="weight" type="number" inputMode="decimal" mono placeholder={String(vehicle?.capacity??'')} value={weight} onChange={(e) => setWeight(e.target.value)} />
          <p className="transport-note"><strong>Prix à négocier</strong><br/>Publiez votre trajet sans tarif. Le chauffeur et le client fixeront le prix selon le colis.</p>
        </div>
        <Textarea label="Description (optionnel)" placeholder="Ex : véhicule climatisé, départ confirmé." maxLength={limits.annonceDescriptionMaxChars} value={description} onChange={(e) => setDescription(e.target.value)} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 13, color: 'var(--text-body)' }}>Note vocale (optionnel)</div>
          <VoiceRecorder onUploaded={setAudioUrl} existingUrl={audioUrl} />
        </div>
        {departureZoneId && departureZoneId === arrivalZoneId && (
          <Toast tone="warning" message="Le départ et l’arrivée doivent être différents." />
        )}
        {error && <Toast tone="error" message={error} />}
      </div>
    </Dialog>
  )
}
