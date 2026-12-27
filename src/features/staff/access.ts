import type { Parcel, Role, User } from '@/lib/api/types'
import { isParcelEditable } from '@/features/client/parcelEditable'
import { isCashParcel, resolvedCollectionPoint } from '@/features/driver/cashDeclaration'

export const managesPlatform = (role?: Role) => role === 'super_admin' || role === 'support'
export const managesAccounts = (role?: Role, target?: Role) =>
  role === 'super_admin' || (role === 'support' && (!target || target === 'client' || target === 'driver'))

export const garageId = (user: User) => user.garageId ?? user.garage?.id
export const garageName = (user: User) => user.garageName || user.garage?.name || user.zoneName
export const canWrite = (actor: User) => managesPlatform(actor.role) || (actor.role === 'admin' && !!garageId(actor))

// L'API impose le périmètre. Ce second contrôle évite de réafficher une fiche
// mémorisée si l'opérateur ou son garage vient de changer.
export function inScope(actor: User, row: Parcel) {
  if (actor.role !== 'admin') return managesPlatform(actor.role) || ['support_technique', 'support_commercial'].includes(actor.role)
  const id = garageId(actor)
  return !!id && (id === row.departureGarageId || id === row.arrivalGarageId)
}

export function rights(actor: User, row: Parcel) {
  const write = canWrite(actor) && inScope(actor, row)
  const open = write && !['delivered', 'cancelled'].includes(row.status) && row.paymentStatus !== 'processing'
  const edit = open && isParcelEditable(row) && !row.cashCollectedAt && !['paid', 'refunded'].includes(row.paymentStatus ?? '')
  const assign = open && ['pending', 'free'].includes(row.status) &&
    !row.assignedDriverId && !row.driverId && !row.proposedDriverId && !row.selectedBidId && row.negotiatedPrice == null &&
    !row.bids?.some(bid => ['accepted', 'pending', 'countered'].includes(bid.status))
  return { edit, assign, cancel: open }
}

export function routeLabels(p: Parcel) {
  return [
    p.departureZoneName || p.departureGarageName || p.departureCity || 'Départ inconnu',
    p.arrivalZoneName || p.arrivalGarageName || p.arrivalCity || 'Arrivée inconnue',
  ]
}

export function paymentLabel(p: Parcel) {
  if (!isCashParcel(p)) return 'PayDunya'
  return resolvedCollectionPoint(p) === 'sender_pickup' ? 'Espèces au départ' : 'Espèces à la livraison'
}

export function settlement(p: Parcel) {
  if (p.paymentStatus === 'refunded') return 'Remboursé'
  if (['completed', 'paid'].includes(p.paymentStatus ?? '')) return 'Payé'
  if (p.paymentStatus === 'processing' || p.cashCollectedAt) return 'À vérifier'
  if (p.status === 'cancelled') return 'Annulé'
  if (p.paymentStatus === 'failed') return 'Échec'
  return p.status === 'delivered' ? 'À encaisser' : 'En attente'
}

// Le reçu de dépôt distingue une prise en charge au guichet d'un trajet
// ordinaire passant par les mêmes garages. Le serveur revalide chaque étape.
export function nextPointAction(actor: User, row: Parcel) {
  if (!canWrite(actor) || !inScope(actor, row) || !row.departureGarageId || !row.arrivalGarageId ||
    row.assignedDriverId || row.driverId || row.proposedDriverId) return
  const at = (id: string) => actor.role !== 'admin' || garageId(actor) === id
  if (!row.managedByPoint) {
    if (row.status === 'pending' && !row.isFreeForBidding && !row.pickupDate && at(row.departureGarageId) && rights(actor, row).assign) {
      return { action: 'deposit', label: 'Enregistrer le dépôt', detail: 'Le garage prend le colis en charge sans affecter de chauffeur.' }
    }
    return
  }
  if (row.status === 'picked_up' && at(row.departureGarageId)) {
    return { action: 'dispatch', label: 'Confirmer l’expédition', detail: 'Le colis quitte le garage de départ.' }
  }
  if (row.status === 'in_transit' && at(row.arrivalGarageId)) {
    return { action: 'receive', label: 'Réceptionner au point', detail: 'Le colis est arrivé et le destinataire peut le retirer.' }
  }
  if (row.status === 'arrived' && at(row.arrivalGarageId)) {
    return { action: 'deliver', label: 'Valider le retrait', detail: 'Vérifiez le code du destinataire avant de remettre le colis.' }
  }
}
