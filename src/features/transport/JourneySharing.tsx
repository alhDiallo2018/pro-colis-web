import { Button } from '@/ds'
import { useAuthStore } from '@/store/auth'
import { setDepartureSharing, setNearbySharing, useLocationSharing } from './locationSharing'

/** Choix du chauffeur ; l'envoi lui-même vit dans `locationSharing.ts`. */
export function JourneySharing({ advertisementId }: { advertisementId?: string }) {
  const sharing = useLocationSharing()
  const available = useAuthStore((s) => s.user?.driverStatus === 'available')
  const active = advertisementId ? sharing.departureId === advertisementId : sharing.nearby
  const otherDeparture = Boolean(advertisementId && sharing.departureId && !active)
  // Le message d'un départ arrêté n'appartient à aucune carte en particulier.
  const message = advertisementId ? (active || !sharing.departureId ? sharing.departureMessage : '') : sharing.nearbyMessage
  const toggle = () => (advertisementId ? setDepartureSharing(active ? null : advertisementId) : setNearbySharing(!active))
  return (
    <div className="transport-panel">
      <strong>{advertisementId ? 'Position réelle de ce départ' : 'Partager ma position'}</strong>
      <p className="transport-note">
        {advertisementId
          ? 'Votre position précise est partagée pour ce véhicule et ce départ.'
          : 'Les clients proches voient votre position approximative. Ceux dont vous transportez le colis suivent sa position réelle.'}{' '}
        Le partage reste activé jusqu’à ce que vous l’arrêtiez, même après avoir fermé l’application. Sur le web, l’envoi
        se met en pause quand l’application est masquée ou l’écran éteint, puis reprend à votre retour.
      </p>
      {active && !advertisementId && !available && (
        <p className="transport-note">Vous êtes indisponible : les clients proches ne vous voient pas pour le moment.</p>
      )}
      <Button variant="secondary" aria-pressed={active} onClick={toggle}>
        {active ? 'Arrêter le partage GPS' : otherDeparture ? 'Suivre plutôt ce départ' : 'Activer mon partage GPS'}
      </Button>
      {message && <p role="alert">{message}</p>}
    </div>
  )
}
