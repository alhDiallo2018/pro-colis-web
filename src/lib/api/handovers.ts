import { api } from './client'

export type HandoverStatus = 'pending_pickup' | 'completed' | 'cancelled'

export interface ParcelHandover {
  id: string
  parcelId: string
  fromDriverId: string
  toDriverId: string
  fromAdvertisementId?: string | null
  toAdvertisementId?: string | null
  latitude?: number | null
  longitude?: number | null
  initiatedAt: string
  confirmedAt?: string | null
  cancelledAt?: string | null
  status: HandoverStatus
  pickupPinLast4?: string | null
  pickupProofType?: string | null
  cancellationReason?: string | null
}

export interface InitiatedHandover {
  handover: ParcelHandover
  pickupPin: string
  pickupQrToken: string
}

export interface InitiateHandoverPayload {
  toDriverId: string
  latitude?: number
  longitude?: number
  fromAdvertisementId?: string
  toAdvertisementId?: string
}

export async function initiateHandover(
  parcelId: string,
  payload: InitiateHandoverPayload,
): Promise<InitiatedHandover> {
  const { data } = await api.post(`/parcels/${parcelId}/handovers`, payload)
  // La réponse actuelle contient les preuves dans handover. Ne pas les recopier dans l’historique.
  const source = data.data ?? data
  const { pickupPin, pickupQrToken, ...handover } = source.handover
  return {
    handover,
    pickupPin: pickupPin ?? source.pickupPin,
    pickupQrToken: pickupQrToken ?? source.pickupQrToken,
  }
}

export async function listHandovers(parcelId: string): Promise<ParcelHandover[]> {
  const { data } = await api.get(`/parcels/${parcelId}/handovers`)
  return data.handovers ?? data.data?.handovers ?? []
}

export async function confirmHandover(
  parcelId: string,
  handoverId: string,
  payload: { pin: string; qrToken: string },
): Promise<ParcelHandover> {
  const { data } = await api.post(
    `/parcels/${parcelId}/handovers/${handoverId}/confirm`,
    payload,
  )
  return data.handover ?? data.data?.handover
}

export async function cancelHandover(
  parcelId: string,
  handoverId: string,
  payload: { reason?: string } = {},
): Promise<ParcelHandover> {
  const body: { reason?: string } = {}
  const reason = payload.reason?.trim()
  if (reason) body.reason = reason
  const { data } = await api.post(
    `/parcels/${parcelId}/handovers/${handoverId}/cancel`,
    body,
  )
  return data.handover ?? data.data?.handover
}

export const HANDOVERABLE_PARCEL_STATUSES = ['picked_up', 'in_transit', 'arrived'] as const
export type HandoverableParcelStatus = (typeof HANDOVERABLE_PARCEL_STATUSES)[number]
export function canHandoverParcel(status: string | null | undefined): status is HandoverableParcelStatus {
  return !!status && (HANDOVERABLE_PARCEL_STATUSES as readonly string[]).includes(status)
}

export interface IncomingHandover {
  id: string
  parcelId: string
  initiatedAt: string
  fromDriver: { fullName: string }
  parcel: { trackingNumber: string }
}

export async function findReceivingDriver(parcelId: string, phone: string) {
  const { data } = await api.post<{ driver: { id: string; fullName: string } }>('/driver/handovers/lookup', { parcelId, phone })
  return data.driver
}

/** Fiche affichée pendant la saisie. Le serveur n'envoie que la fin du numéro. */
export interface DriverSuggestion {
  id: string
  fullName: string
  profilePhoto: string | null
  vehicleType: string | null
  driverStatus: 'available' | 'busy' | 'offline' | null
  isVerified: boolean
  phoneEnd: string
}

/** Début d'un nom ou d'un numéro (`q`), ou fiches à jour de chauffeurs connus (`ids`). */
export async function searchReceivingDrivers(parcelId: string, query: { q: string } | { ids: string[] }) {
  const { data } = await api.post<{ drivers: DriverSuggestion[] }>('/driver/handovers/search', { parcelId, ...query })
  return data.drivers
}

export async function incomingHandovers() {
  return (await api.get<{ handovers: IncomingHandover[] }>('/driver/handovers/incoming')).data.handovers
}

// Le PIN est transmis séparément. Le QR ne valide jamais à lui seul une remise.
export function readTransferCode(value: string, transfer: Pick<IncomingHandover, 'id' | 'parcelId'>) {
  try {
    const code = JSON.parse(value)
    if (code.v === 1 && code.handoverId === transfer.id && code.parcelId === transfer.parcelId &&
        typeof code.qrToken === 'string' && /^[\w-]{32}$/.test(code.qrToken)) return code.qrToken as string
  } catch { /* Un QR étranger ne doit pas modifier le transfert sélectionné. */ }
  return null
}
