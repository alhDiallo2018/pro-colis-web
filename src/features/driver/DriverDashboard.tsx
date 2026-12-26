import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ParcelDetailDialog } from '@/components/ParcelDetailDialog'
import { HomeBanner, HomeButton, HomeError, HomeLoading, HomePage, HomeRoute, HomeRow } from '@/components/home/HomeBlocks'
import type { ParcelStatus } from '@/ds'
import { Toast } from '@/ds'
import type { Bid, Parcel } from '@/lib/api/types'
import { formatFcfa } from '@/lib/format'
import { arrivalOf, departureOf, driverMissions, driverOffers, missionButton, missionContact, missionTitle, parcelProgress, weekRevenue } from '@/lib/parcelHome'
import { useZoneFilter } from '@/lib/useZoneFilter'
import { useAuthStore } from '@/store/auth'
import { needsCashDeclaration } from './cashDeclaration'
import { CommissionDebtNotice } from './CommissionDebtNotice'
import { CreateAnnonceDialog } from './CreateAnnonceDialog'
import { DeclareCashDialog } from './DeclareCashDialog'
import { DeliveryDialog } from './DeliveryDialog'
import { DRIVER_NEXT_STEP } from './driverSteps'
import { useAdvanceParcel, useDriverBidsSent, useDriverFreeParcels, useDriverParcels, useDriverProposals, useUpdateDriverStatus } from './hooks'
import { ItineraireDialog } from './ItineraireDialog'
import { PayCommissionDialog } from './PayCommissionDialog'

/** Accueil chauffeur : la mission en cours et le bouton de sa prochaine étape. */
export function DriverDashboard() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const mine = useDriverParcels({ limit: 200 })
  const free = useDriverFreeParcels()
  const sent = useDriverBidsSent()
  const proposalsQuery = useDriverProposals()
  const advance = useAdvanceParcel()
  const status = useUpdateDriverStatus()
  const [searchParams] = useSearchParams()
  const [showAnnonce, setShowAnnonce] = useState(searchParams.has('annonce'))
  const [itinerary, setItinerary] = useState<Parcel | null>(null)
  const [detail, setDetail] = useState<Parcel | null>(null)
  const [delivering, setDelivering] = useState<Parcel | null>(null)
  const [cashTarget, setCashTarget] = useState<Parcel | null>(null)
  const [commissionTarget, setCommissionTarget] = useState<Parcel | null>(null)

  const parcels = mine.data?.parcels
  const missions = useMemo(() => driverMissions(parcels ?? [], user?.id), [parcels, user?.id])
  const revenue = useMemo(() => weekRevenue(parcels ?? []), [parcels])
  const freeParcels = free.data?.parcels ?? []
  const zone = useZoneFilter(freeParcels, 'zone')
  const offers = driverOffers(sent.data ?? [])
  const proposals = proposalsQuery.data ?? []
  const proposed = proposals.filter((p) => p.proposal?.canDriverAccept ?? true)
  const counterSent = proposals.filter((p) => p.proposal?.canDriverAccept === false)
  const current = missions[0]
  const goMissions = () => navigate('/driver/missions')

  const nextStep = (p: Parcel) => {
    const next = DRIVER_NEXT_STEP[p.status]
    if (!next) goMissions()
    // La livraison demande le code du destinataire.
    else if (next.step === 'deliver') setDelivering(p)
    else advance.mutate({ parcelId: p.id, step: next.step })
  }
  const publish = (kind: 'main' | 'panel' = 'main') => <HomeButton kind={kind} icon="campaign" onClick={() => setShowAnnonce(true)}>Publier un voyage</HomeButton>

  const withoutMission = () => {
    if (!parcels) {
      return mine.isError
        ? <HomeError title="Missions indisponibles" onRetry={() => { [mine, free, sent, proposalsQuery].filter((q) => q.isError).forEach((q) => { void q.refetch() }) }} />
        : <HomeLoading>Chargement de vos missions…</HomeLoading>
    }
    if (user?.driverStatus && user.driverStatus !== 'available') {
      return (
        <>
          <div className="home-panel home-panel--quiet">
            <h2>{user.driverStatus === 'busy' ? 'Statut : occupé' : 'Vous êtes hors ligne'}</h2>
            <p>Vous ne recevez pas de colis.</p>
            <div className="home-actions"><HomeButton icon="bolt" loading={status.isPending} onClick={() => status.mutate('available')}>Passer en ligne</HomeButton></div>
          </div>
          {status.isError && <Toast tone="error" message="Le statut n’a pas pu être changé. Réessayez." />}
        </>
      )
    }
    return (
      <>
        <div className="home-panel">
          <h2>Pas de mission</h2>
          <p>{poolSentence(free.data ? freeParcels.length : null, zone.hasZone ? zone.items.length : null)}</p>
          <div className="home-actions">
            {free.data && freeParcels.length === 0 ? publish('panel') : <HomeButton kind="panel" onClick={() => navigate('/driver/libre')}>Voir les colis à prendre</HomeButton>}
          </div>
        </div>
        {!(free.data && freeParcels.length === 0) && publish()}
      </>
    )
  }

  const rest = missions.slice(1)
  const group = (list: Parcel[], label: string, icon: string, tone: ParcelStatus, city: (p: Parcel) => string | null) => list.length > 0 && (
    <HomeRow
      icon={icon}
      tone={tone}
      title={list.length === 1 ? missionTitle(list[0]) : `${list.length} ${label}`}
      detail={list.length === 1 ? missionContact(list[0]) : [...new Set(list.map(city).filter(Boolean))].slice(0, 3).join(', ') || 'Voir la liste'}
      onClick={() => (list.length === 1 && list[0].status !== 'negotiating' ? setDetail(list[0]) : goMissions())}
    />
  )
  const pickup = (p: Parcel) => p.status === 'confirmed' || p.status === 'pending'

  return (
    <>
      <HomePage
        label="Accueil chauffeur"
        main={
          <>
            {proposed.length > 0 && (
              <HomeBanner title={proposed.length > 1 ? `${proposed.length} colis proposés` : 'On vous propose un colis'} detail={proposed.length === 1 ? proposalLine(proposed[0]) : undefined} action="Répondre" onClick={goMissions} />
            )}
            {offers.toAnswer.length > 0 && (
              <HomeBanner title={offers.toAnswer.length > 1 ? `${offers.toAnswer.length} offres à revoir` : 'Nouveau prix sur votre offre'} detail={offers.toAnswer.length === 1 ? priceLine('Le client propose ', offers.toAnswer[0]) : undefined} action="Voir" onClick={goMissions} />
            )}
            {current ? (
              <div className="home-panel">
                <h2>{missionTitle(current)}</h2>
                <p>{missionContact(current)}</p>
                <HomeRoute progress={parcelProgress(current.status)} from={departureOf(current) ?? 'Départ'} to={arrivalOf(current) ?? 'Arrivée'} />
                <div className="home-actions">
                  <HomeButton kind="panel" icon={DRIVER_NEXT_STEP[current.status] ? 'check' : undefined} loading={advance.isPending} onClick={() => nextStep(current)}>{missionButton(current)}</HomeButton>
                  <div className="home-actions-row">
                    <HomeButton kind="outline" icon="near_me" onClick={() => setItinerary(current)}>Itinéraire</HomeButton>
                    <HomeButton kind="outline" onClick={() => setDetail(current)}>Détails</HomeButton>
                  </div>
                </div>
              </div>
            ) : withoutMission()}
            {advance.isError && <Toast tone="error" message={advance.error instanceof Error ? advance.error.message : 'L’étape n’a pas pu être enregistrée. Réessayez.'} />}
          </>
        }
        aside={
          <>
            <CommissionDebtNotice />
            <div className="home-list">
              {group(rest.filter((p) => !pickup(p) && p.status !== 'negotiating'), 'colis en cours', 'local_shipping', 'transit', arrivalOf)}
              {group(rest.filter(pickup), 'colis à ramasser', 'package_2', 'confirmed', departureOf)}
              {group(rest.filter((p) => p.status === 'negotiating'), 'colis en négociation', 'handshake', 'negotiating', arrivalOf)}
              {counterSent.length > 0 && <HomeRow icon="handshake" tone="negotiating" title={counterSent.length > 1 ? `${counterSent.length} contre-offres envoyées` : 'Contre-offre envoyée'} detail="En attente du client" onClick={goMissions} />}
              {offers.waiting.length > 0 && <HomeRow icon="sell" tone="negotiating" title={offers.waiting.length > 1 ? `${offers.waiting.length} offres en attente` : '1 offre en attente'} detail={(offers.waiting.length === 1 && priceLine('Votre prix : ', offers.waiting[0])) || 'Le client n’a pas encore répondu'} onClick={goMissions} />}
              <HomeRow icon="account_balance_wallet" tone="delivered" title={revenue > 0 ? formatFcfa(revenue) : 'Mes revenus'} detail={revenue > 0 ? 'Revenus des 7 derniers jours' : 'Gains et paiements'} onClick={() => navigate('/driver/revenus')} />
            </div>
          </>
        }
      />

      <ParcelDetailDialog parcel={detail} onClose={() => setDetail(null)} />
      <ItineraireDialog parcel={itinerary} open={itinerary !== null} onClose={() => setItinerary(null)} />
      <CreateAnnonceDialog open={showAnnonce} onClose={() => setShowAnnonce(false)} />
      <DeliveryDialog
        parcel={delivering}
        onClose={() => setDelivering(null)}
        onDelivered={(p) => {
          setDelivering(null)
          if (needsCashDeclaration(p)) setCashTarget(p)
          else if (p.paymentMethod === 'cash' && p.price && p.price > 0) setCommissionTarget(p)
        }}
      />
      <DeclareCashDialog parcel={cashTarget} onClose={() => setCashTarget(null)} onDeclared={(p) => { setCashTarget(null); setCommissionTarget(p) }} />
      <PayCommissionDialog parcel={commissionTarget} onClose={() => setCommissionTarget(null)} />
    </>
  )
}

function priceLine(prefix: string, bid: Bid): string | undefined {
  const price = Number(bid.lastPrice ?? bid.price)
  return price > 0 ? prefix + formatFcfa(price) : undefined
}

function proposalLine(p: Parcel): string {
  const price = Number(p.proposal?.price ?? p.totalAmount ?? p.price ?? 0)
  return [[departureOf(p), arrivalOf(p)].filter(Boolean).join(' → '), price > 0 && formatFcfa(price)].filter(Boolean).join(', ')
}

/** `null` : nombre inconnu, on n'annonce donc rien. */
function poolSentence(all: number | null, inZone: number | null): string {
  if (all === null) return 'Consultez les colis qui attendent un chauffeur.'
  if (all === 0) return 'Aucun colis à prendre pour l’instant. Publiez un voyage pour que les clients vous contactent.'
  if (inZone === null) return `${all} colis ${all > 1 ? 'attendent' : 'attend'} un chauffeur.`
  if (inZone === 0) return `Rien dans votre zone, mais ${all} colis à prendre ailleurs.`
  return `${inZone} colis ${inZone > 1 ? 'attendent' : 'attend'} un chauffeur dans votre zone.`
}
