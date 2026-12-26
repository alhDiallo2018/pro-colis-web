import type { ApiParcelStatus, Bid, Parcel } from '@/lib/api/types'

// Règles des accueils client et chauffeur, alignées sur le mobile :
// lib/utils/client_home_summary.dart et driver_home_summary.dart.

const filled = (...values: (string | null | undefined)[]) => values.map((v) => v?.trim()).find(Boolean) ?? null
export const departureOf = (p: Parcel) => filled(p.departureCity, p.departureZoneName)
export const arrivalOf = (p: Parcel) => filled(p.arrivalCity, p.arrivalZoneName)

const isFinished = (p: Parcel) => p.status === 'delivered' || p.status === 'cancelled'
const UNDERWAY: ApiParcelStatus[] = ['confirmed', 'picked_up', 'in_transit', 'arrived', 'out_for_delivery']
export const isUnderway = (p: Parcel) => UNDERWAY.includes(p.status)

/** Avancement sur la ligne départ → arrivée. */
export function parcelProgress(status: ApiParcelStatus): number {
  const steps: Partial<Record<ApiParcelStatus, number>> = { confirmed: 0.15, picked_up: 0.3, in_transit: 0.6, arrived: 0.85, out_for_delivery: 0.92, delivered: 1 }
  return steps[status] ?? 0
}

const byOrder = (order: ApiParcelStatus[]) => (p: Parcel) => {
  const index = order.indexOf(p.status)
  return index < 0 ? order.length : index
}
const created = (p: Parcel) => Date.parse(p.createdAt ?? '') || 0

// ---------------- Client ----------------

const clientRank = byOrder(['out_for_delivery', 'in_transit', 'picked_up', 'arrived', 'confirmed', 'negotiating', 'proposal_sent', 'free', 'pending'])

export interface ClientHome {
  featured: Parcel | null
  others: Parcel[]
  hasHistory: boolean
  offerCount: number
  /** `null` si aucun prix n'est connu : ne jamais afficher 0 FCFA. */
  lowestOffer: number | null
  /** Colis concerné quand toutes les offres portent sur le même. */
  offerParcel: Parcel | null
  /** Où répondre : liste des offres, ou colis pour une proposition directe. */
  offerPath: string
}

export function clientHome(parcels: Parcel[], bids: Bid[], userId: string | undefined): ClientHome {
  const all = [...new Map(parcels.map((p) => [p.id, p])).values()]
  const active = all.filter((p) => !isFinished(p)).sort((a, b) => clientRank(a) - clientRank(b) || created(b) - created(a))

  // Seul l'expéditeur peut répondre à une offre : les colis reçus sont exclus.
  const open = new Map(active.filter((p) => p.senderId === userId && !isUnderway(p)).map((p) => [p.id, p]))
  const toAnswer = bids.filter((b) => open.has(b.parcelId) && isOpenBid(b) && (b.canClientAccept ?? b.lastOfferBy !== 'client'))
  const withBids = new Set(toAnswer.map((b) => b.parcelId))
  const proposals = [...open.values()].filter((p) => !withBids.has(p.id) && isOpenProposal(p) && p.proposal?.canClientAccept)

  const prices = [...toAnswer.map((b) => Number(b.lastPrice ?? b.price)), ...proposals.map((p) => Number(p.proposal?.price ?? 0))]
  const known = prices.filter((price) => price > 0)
  const concerned = [...new Set([...withBids, ...proposals.map((p) => p.id)])]
  const offerParcel = concerned.length === 1 ? open.get(concerned[0]) ?? null : null
  return {
    featured: active[0] ?? null,
    others: active.slice(1).filter((p) => p.id !== offerParcel?.id),
    hasHistory: all.length > 0,
    offerCount: prices.length,
    lowestOffer: known.length ? Math.min(...known) : null,
    offerParcel,
    offerPath: toAnswer.length === 0 && proposals.length > 0 ? `/client/colis/${proposals[0].id}` : '/client/offres',
  }
}

const isOpenProposal = (p: Parcel) => p.proposal?.status === 'pending' || p.proposal?.status === 'countered'
const isOpenBid = (b: Bid) => ['pending', 'countered', 'negotiating'].includes(b.status)

export function clientParcelTitle(p: Parcel): string {
  const city = arrivalOf(p)
  switch (p.status) {
    case 'out_for_delivery': return city ? `En livraison à ${city}` : 'En livraison'
    case 'in_transit': return city ? `En route vers ${city}` : 'En route'
    case 'picked_up': return 'Colis ramassé'
    case 'arrived': return city ? `Arrivé à ${city}` : 'Colis arrivé'
    case 'confirmed': return 'Chauffeur confirmé'
    case 'negotiating': return 'Négociation en cours'
    case 'proposal_sent': return 'Proposition envoyée'
    case 'free': return 'Recherche d’un chauffeur'
    case 'delivered': return 'Colis livré'
    case 'cancelled': return 'Colis annulé'
    default: return 'Colis en attente'
  }
}

/** Arrivée prévue, ou `null` si elle est inconnue ou déjà passée. */
export function arrivalEstimate(p: Parcel, now = new Date()): string | null {
  if (!isUnderway(p) || p.status === 'arrived' || !p.estimatedDeliveryDate) return null
  const target = new Date(p.estimatedDeliveryDate)
  if (Number.isNaN(target.getTime())) return null
  const midnight = (d: Date, add = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).getTime()
  // Une date sans heure arrive à minuit : on n'affiche alors que le jour.
  const hasTime = target.getHours() !== 0 || target.getMinutes() !== 0
  if (hasTime ? target < now : midnight(target) < midnight(now)) return null
  const two = (n: number) => String(n).padStart(2, '0')
  const day = midnight(target) === midnight(now) ? 'aujourd’hui' : midnight(target) === midnight(now, 1) ? 'demain' : `le ${two(target.getDate())}/${two(target.getMonth() + 1)}`
  return `Arrivée prévue ${day}${hasTime ? ` vers ${target.getHours()} h ${two(target.getMinutes())}` : ''}`
}

// ---------------- Chauffeur ----------------

const driverRank = byOrder(['out_for_delivery', 'arrived', 'in_transit', 'picked_up', 'confirmed', 'pending', 'negotiating'])

/** Missions du chauffeur, dans l'ordre où il doit s'en occuper. */
export function driverMissions(parcels: Parcel[], driverId: string | undefined): Parcel[] {
  if (!driverId) return []
  return parcels
    .filter((p) => (p.assignedDriverId === driverId || p.driverId === driverId) && (isUnderway(p) || p.status === 'pending' || p.status === 'negotiating'))
    .sort((a, b) => driverRank(a) - driverRank(b) || created(a) - created(b))
}

export function missionTitle(p: Parcel): string {
  const from = departureOf(p)
  const to = arrivalOf(p)
  switch (p.status) {
    case 'pending': return 'Mission à confirmer'
    case 'confirmed': return from ? `Ramasser à ${from}` : 'Colis à ramasser'
    case 'picked_up': return to ? `Partir vers ${to}` : 'Prêt à partir'
    case 'in_transit': return to ? `En route vers ${to}` : 'En route'
    case 'arrived': return to ? `Arrivé à ${to}` : 'Colis arrivé'
    case 'out_for_delivery': return to ? `Livrer à ${to}` : 'À livrer'
    default: return 'Prix en négociation'
  }
}

/** La personne à rencontrer : l'expéditeur au ramassage, sinon le destinataire. */
export function missionContact(p: Parcel): string {
  const pickup = p.status === 'confirmed' || p.status === 'pending'
  const name = (pickup ? p.senderName : p.receiverName)?.trim()
  const weight = Number(p.weight ?? 0)
  return [name && `${pickup ? 'Chez' : 'Pour'} ${name}`, weight > 0 && `${weight.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kg`].filter(Boolean).join(', ')
}

export function missionButton(p: Parcel): string {
  const to = arrivalOf(p)
  switch (p.status) {
    case 'pending': return 'Confirmer la prise en charge'
    case 'confirmed': return 'J’ai ramassé le colis'
    case 'picked_up': return 'Je prends la route'
    case 'in_transit': return to ? `Je suis arrivé à ${to}` : 'Je suis arrivé'
    case 'arrived': return 'Je pars livrer'
    case 'out_for_delivery': return 'Confirmer la livraison'
    default: return 'Voir la mission'
  }
}

/** Offres encore ouvertes, séparées selon la personne qui doit répondre. */
export function driverOffers(bids: Bid[]) {
  const open = bids.filter(isOpenBid)
  const canAnswer = (b: Bid) => b.canDriverAccept ?? b.lastOfferBy === 'client'
  return { toAnswer: open.filter(canAnswer), waiting: open.filter((b) => !canAnswer(b)) }
}

/** Livraisons des sept derniers jours, aujourd'hui compris. */
export function weekRevenue(parcels: Parcel[], now = new Date()): number {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime()
  return parcels
    .filter((p) => p.status === 'delivered' && Date.parse(p.deliveryDate ?? p.updatedAt ?? '') >= start)
    .reduce((sum, p) => sum + Number(p.negotiatedPrice ?? p.price ?? p.totalAmount ?? 0), 0)
}
