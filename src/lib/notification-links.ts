import type { AppNotification } from '@/lib/api/notifications'
import type { Role } from '@/lib/api/types'

export interface NotificationAction {
  label: string
  to: string
}

/** Route de la page notifications propre à chaque espace utilisateur. */
export function notificationsPathForRole(role: Role | undefined): string {
  if (role === 'client') return '/client/notifications'
  if (role === 'driver') return '/driver/notifications'
  if (role === 'shuttle_operator') return '/shuttle/notifications'
  if (role === 'admin') return '/garage/notifications'
  if (role === 'super_admin') return '/admin/notifications'
  return '/support-admin/notifications'
}

function dataString(notification: AppNotification, key: string): string | undefined {
  const value = notification.data?.[key]
  return typeof value === 'string' && value ? value : undefined
}

/**
 * Résout l'action métier d'une notification sans envoyer un rôle vers une
 * route à laquelle il n'a pas accès. Les données historiques peuvent porter
 * parcelId dans la colonne dédiée ou dans le JSON `data`.
 */
export function notificationAction(
  notification: AppNotification,
  role: Role | undefined,
): NotificationAction | null {
  // Une course est réservée aux chauffeurs sollicités. Éviter le lien
  // générique des offres commerciales quand le rôle a changé.
  if (notification.type === 'dispatch_offer') {
    return role === 'driver' ? { label: 'Voir la course', to: '/driver' } : null
  }
  if (role === 'driver' && notification.type === 'commission_debt') {
    return { label: 'Régler mes commissions', to: '/driver/dettes' }
  }
  if (role === 'driver' && notification.type === 'parcel_payment_changed' && notification.data?.delivered) {
    return { label: 'Voir la livraison', to: '/driver/historique' }
  }
  if (role === 'driver' && notification.type.startsWith('identity_')) {
    return { label: 'Voir mes documents', to: '/driver/documents' }
  }
  if (role === 'driver' && notification.type === 'handover_initiated') {
    const id = dataString(notification, 'handoverId')
    return { label: 'Recevoir le colis', to: '/driver/handovers/confirmer' + (id ? '?handoverId=' + encodeURIComponent(id) : '') }
  }
  if (notification.type === 'membership_paid' && (role === 'client' || role === 'driver')) {
    return { label: 'Voir mon abonnement', to: role === 'driver' ? '/driver/parametres' : '/client/professionnel' }
  }
  if (role === 'super_admin' && notification.type === 'business_requested') {
    return { label: 'Examiner les demandes', to: '/admin/professionnels' }
  }
  if (role === 'client' && ['business_approved', 'business_rejected'].includes(notification.type)) {
    return { label: 'Voir mon compte professionnel', to: '/client/professionnel' }
  }
  if (notification.type === 'support_chat') {
    const to = role === 'super_admin' ? '/admin/support'
      : role?.startsWith('support') ? '/support-admin/conversations' : '/support';
    return { label: 'Ouvrir la conversation support', to }
  }
  const advertisementId = dataString(notification, 'advertisementId')
  if (advertisementId && role === 'client') return { label: 'Voir le départ', to: `/client/annonces/${encodeURIComponent(advertisementId)}` }
  const parcelId = notification.parcelId ?? dataString(notification, 'parcelId')
  const trackingNumber = dataString(notification, 'trackingNumber')

  // L'opérateur n'a pas accès aux fiches du support. Le suivi public reste
  // disponible si la notification fournit un numéro de suivi.
  if (parcelId && role !== 'shuttle_operator') {
    if (role === 'client') {
      return { label: 'Voir le colis', to: `/client/colis/${encodeURIComponent(parcelId)}` }
    }
    if (role === 'driver') return { label: 'Voir mes missions', to: '/driver/missions' }
    if (role === 'admin') {
      return { label: 'Voir le colis', to: `/garage/colis/${encodeURIComponent(parcelId)}` }
    }
    if (role === 'super_admin') return { label: 'Voir les colis', to: '/admin/colis' }
    return { label: 'Voir les colis', to: '/support-admin/colis' }
  }

  if (trackingNumber) {
    return {
      label: 'Suivre le colis',
      to: `/track/${encodeURIComponent(trackingNumber)}`,
    }
  }

  if (notification.type.includes('bid') || notification.type.includes('offer')) {
    if (role === 'client') return { label: 'Voir les offres', to: '/client/offres' }
    if (role === 'driver') return { label: 'Voir mes missions', to: '/driver/missions' }
  }

  if (notification.type.includes('withdrawal')) {
    if (role === 'driver') return { label: 'Voir mes retraits', to: '/driver/points' }
    if (role === 'super_admin') {
      return { label: 'Voir les retraits', to: '/admin/finance/withdrawals' }
    }
  }

  return null
}
