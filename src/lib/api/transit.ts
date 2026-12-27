import { requireLists, incompleteResponse } from './response'
import { api } from './client'
import type { TransitOperator, TransitDirection } from '@/ds'

export interface TransitZone {
  id: string
  name: string
  latitude: number
  longitude: number
  status: string
}

export interface TransitStop {
  order: number
  label: string
  zoneId: string
  zone: TransitZone | null
}

export interface TransitLineSummary {
  id: string
  operator: TransitOperator
  number: string
  direction: TransitDirection
  name: string
  origin: string
  destination: string
}

export interface TransitLineDetail extends TransitLineSummary {
  stops: TransitStop[]
}

export interface TransitLiveAdvertisement {
  id: string
  driverId: string
  driverName: string
  departureAt: string | null
  availableWeight: number | null
  proposedPrice: number | null
  live: {
    latitude: number
    longitude: number
    accuracyMeters: number
    capturedAt: string
  } | null
}

export interface TransitLiveResponse {
  line: TransitLineSummary
  advertisements: TransitLiveAdvertisement[]
}

export interface TransitDraftResponse {
  estimated?: boolean
  transitLineId: string
  departureZoneId: string
  arrivalZoneId: string
  departureCity: string
  arrivalCity: string
  itinerary: {
    serviceType: 'shuttle'
    lineNumber: string
    stops: { zoneId: string; name?: string; offsetMinutes: number }[]
  }
}

export async function listTransitLines(operator?: TransitOperator) {
  const params = operator ? { operator } : {}
  const { data } = await api.get<{ lines: TransitLineSummary[] }>('/transit/lines', { params })
  return requireLists(data, 'les lignes', 'lines').lines
}

export async function getTransitLine(lineId: string) {
  const { data } = await api.get<{ line: TransitLineDetail }>(`/transit/lines/${lineId}`)
  return requireLists(data.line, 'les arrêts de la ligne', 'stops')
}

export async function getTransitLineLive(lineId: string) {
  const { data } = await api.get<TransitLiveResponse>(`/transit/lines/${lineId}/live`)
  return requireLists(data, 'les départs', 'advertisements')
}

export async function getTransitDraft(lineId: string) {
  const { data } = await api.get<TransitDraftResponse>(`/transit/lines/${lineId}/draft`)
  const { stops } = requireLists(data.itinerary, 'le trajet', 'stops')
  if (stops.length < 2) throw incompleteResponse('le trajet')
  return data
}

export async function searchTransitStops(q: string) {
  const { data } = await api.get<{ stops: TransitZone[] }>('/transit/stops/search', {
    params: { q },
  })
  return requireLists(data, 'les arrêts', 'stops').stops
}
