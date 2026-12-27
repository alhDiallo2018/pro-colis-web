import { ActiveDispatch } from '@/features/transport/Dispatch'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { HomeBanner, HomeButton, HomeError, HomeLoading, HomePage, HomeRoute, HomeRow, HomeTitle } from '@/components/home/HomeBlocks'
import type { Parcel } from '@/lib/api/types'
import { formatFcfa, toStatusKey } from '@/lib/format'
import { arrivalEstimate, arrivalOf, clientHome, clientParcelTitle, departureOf, isUnderway, parcelProgress } from '@/lib/parcelHome'
import { useAuthStore } from '@/store/auth'
import { useMyParcels, useReceivedBids } from './hooks'

const STATUS_ICON: Partial<Record<Parcel['status'], string>> = {
  out_for_delivery: 'local_shipping', in_transit: 'local_shipping', picked_up: 'local_shipping',
  arrived: 'location_on', confirmed: 'check_circle', negotiating: 'handshake', proposal_sent: 'handshake', free: 'search',
}

/** Accueil client : le colis en cours, puis un seul grand bouton pour envoyer. */
export function ClientDashboard() {
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id)
  const query = useMyParcels({ limit: 200 })
  const offers = useReceivedBids()
  const parcels = query.data?.parcels
  const home = useMemo(() => clientHome(parcels ?? [], offers.data ?? [], userId), [parcels, offers.data, userId])
  const { featured, others } = home

  const open = (p: Parcel) => navigate(isUnderway(p) ? `/client/suivi?tracking=${encodeURIComponent(p.trackingNumber)}` : `/client/colis/${p.id}`)
  const send = <HomeButton icon="add" onClick={() => navigate('/client/nouveau')}>Envoyer un colis</HomeButton>
  const directPickup = (
    <div className="home-list">
      <HomeRow icon="two_wheeler" tone="confirmed" title="Trouver un Tiak-Tiak"
        detail="Moto, tricycle ou camion à proximité" onClick={() => navigate('/client/nouveau?mode=tiak')} />
      <HomeRow icon="directions_bus" tone="confirmed" title="Remettre au chauffeur"
        detail="Car, taxi-brousse, Tata ou DDD · Choisir un arrêt" onClick={() => navigate('/client/annonces')} />
    </div>
  )
  const track = (
    <div>
      <HomeTitle>Vous attendez un colis ?</HomeTitle>
      <div className="home-list">
        <HomeRow icon="qr_code_scanner" tone="confirmed" title="Suivre avec un numéro" detail="Saisir ou scanner le code reçu" onClick={() => navigate('/client/suivi')} />
        {home.hasHistory && <HomeRow icon="package_2" tone="delivered" title="Mes anciens colis" detail="Livrés et annulés" onClick={() => navigate('/client/colis')} />}
      </div>
    </div>
  )

  if (!parcels) {
    return query.isError
      ? <HomePage label="Accueil" main={<><HomeError title="Colis indisponibles" onRetry={() => { void query.refetch(); void offers.refetch() }} />{send}</>} />
      : <HomePage label="Accueil" main={<HomeLoading>Chargement de vos colis…</HomeLoading>} />
  }

  if (!featured) {
    return (
      <HomePage
        label="Accueil"
        main={
          <div className="home-panel">
            <h2>{home.hasHistory ? 'Un colis à envoyer ?' : 'Envoyez votre premier colis'}</h2>
            <p>Indiquez le trajet, les chauffeurs vous proposent leur prix.</p>
            <div className="home-actions"><HomeButton kind="panel" icon="add" onClick={() => navigate('/client/nouveau')}>Envoyer un colis</HomeButton></div>
          </div>
        }
        aside={<><ActiveDispatch />{directPickup}{track}</>}
      />
    )
  }

  const many = home.offerCount > 1
  const city = home.offerParcel && arrivalOf(home.offerParcel)
  const count = `${home.offerCount} offre${many ? 's' : ''}`
  return (
    <HomePage
      label="Accueil"
      main={
        <>
          <ActiveDispatch />
          {home.offerCount > 0 && (
            <HomeBanner
              title={city ? `${count} pour ${city}` : `${count} reçue${many ? 's' : ''}`}
              detail={home.lowestOffer == null ? undefined : `${many ? 'À partir de ' : ''}${formatFcfa(home.lowestOffer)}`}
              action={many ? 'Choisir' : 'Voir'}
              onClick={() => navigate(home.offerPath)}
            />
          )}
          <div className="home-panel">
            <h2>{clientParcelTitle(featured)}</h2>
            <p>{arrivalEstimate(featured) ?? `Colis ${featured.trackingNumber}`}</p>
            <HomeRoute progress={parcelProgress(featured.status)} from={departureOf(featured) ?? 'Départ'} to={arrivalOf(featured) ?? 'Arrivée'} />
            {isUnderway(featured) && featured.driverName && <p>Votre chauffeur : <strong style={{ color: '#fff' }}>{featured.driverName}</strong></p>}
            <div className="home-actions"><HomeButton kind="panel" onClick={() => open(featured)}>{isUnderway(featured) ? 'Suivre ce colis' : 'Voir ce colis'}</HomeButton></div>
          </div>
          {send}
          {directPickup}
        </>
      }
      aside={others.length === 0 ? track : (
        <div>
          <HomeTitle onSeeAll={() => navigate('/client/colis')}>Autres colis</HomeTitle>
          <div className="home-list">
            {others.slice(0, 3).map((p) => (
              <HomeRow key={p.id} icon={STATUS_ICON[p.status] ?? 'schedule'} tone={toStatusKey(p.status)} title={clientParcelTitle(p)} detail={otherDetail(p)} onClick={() => open(p)} />
            ))}
          </div>
        </div>
      )}
    />
  )
}

/** Le titre dit déjà où va un colis en route ; sinon on rappelle la ville. */
function otherDetail(p: Parcel): string {
  const city = arrivalOf(p)
  return arrivalEstimate(p) ?? (!city || clientParcelTitle(p).includes(city) ? `Colis ${p.trackingNumber}` : `Colis vers ${city}`)
}
