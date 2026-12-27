import { requireLists } from './response'
import { api, ApiError } from './client'

export interface Dispatch {
  parcelId: string
  status: 'searching' | 'cancelled' | 'expired' | 'accepted'
  vehicleType: string | null
  price: number
  round: number
  pollMs: number
  remainingMs: number
  driver?: { name: string; etaMinutes: number } | null
  offers: {
    id: string
    name: string
    status: string
    round: number
    distanceKm: number
    seen: boolean
    counterPrice: number | null
  }[]
}
export interface IncomingOffer {
  id: string
  from: { name: string } | null
  to: { name: string } | null
  distanceKm: number
  price: number
  remainingMs: number
  weight: number
  photos: string[]
  isUrgent: boolean
}
type Answer = { action: 'accept' | 'counter'; price: number } | { action: 'decline' }

// Seuils de QuickSize dans Flutter. Le formulaire web conserve le poids
// exact pour vérifier la capacité du véhicule avant de contacter le chauffeur.
export function quickVehicle(kg: number) {
  if (!(kg > 0 && kg <= 100)) return null
  if (kg <= 5) return { type: 'motorcycle', label: 'Moto' }
  if (kg <= 20) return { type: 'tricycle', label: 'Tricycle' }
  return { type: 'truck', label: 'Camion' }
}

const path = (id: string) => '/client/parcels/' + encodeURIComponent(id) + '/dispatch'
export const dispatchApi = {
  async active() {
    const { data } = await api.get<{ active: Pick<Dispatch, 'parcelId' | 'status'> | null }>(
      '/client/dispatch/active',
    )
    return data.active
  },
  async read(id: string, signal?: AbortSignal) {
    try {
      const { data } = await api.get<{ dispatch: Dispatch | null }>(path(id), {
        signal,
        params: { optional: true },
      })
      return data.dispatch === null ? null : requireLists(data.dispatch, 'la recherche de chauffeur', 'offers')
    } catch (error) {
      // Les anciennes API renvoient 404 avant la première recherche.
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  },
  async start(id: string, price: number, vehicleType = 'motorcycle') {
    const { data } = await api.post<{ dispatch: Dispatch }>(path(id), { price, vehicleType })
    return requireLists(data.dispatch, 'la recherche de chauffeur', 'offers')
  },
  async stop(id: string) {
    const { data } = await api.post<{ dispatch: Dispatch }>(path(id) + '/stop')
    return requireLists(data.dispatch, 'la recherche de chauffeur', 'offers')
  },
  async acceptPrice(id: string, offerId: string) {
    const { data } = await api.post<{ dispatch: Dispatch }>(
      path(id) + '/offers/' + encodeURIComponent(offerId) + '/accept',
    )
    return requireLists(data.dispatch, 'la recherche de chauffeur', 'offers')
  },
  async publish(id: string) {
    await api.post(path(id) + '/publish')
  },
  async incoming(signal?: AbortSignal) {
    const { data } = await api.get<{ offers: IncomingOffer[]; pollMs: number }>('/driver/dispatch-offers', {
      signal,
    })
    return requireLists(data, 'les demandes de livraison', 'offers')
  },
  async respond(offer: string, response: Answer) {
    const { data } = await api.post<{ parcelId: string | null }>(
      '/driver/dispatch-offers/' + encodeURIComponent(offer) + '/respond',
      response,
    )
    return data.parcelId
  },
}
