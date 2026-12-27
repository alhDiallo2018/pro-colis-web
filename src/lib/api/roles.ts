import { api } from './client'
import type { Bid, ListParams, Pagination, Parcel, User, Zone } from './types'

interface ParcelList {
  parcels: Parcel[]
  pagination?: Pagination
}

// --- Driver ---
export async function driverParcels(params: ListParams = {}): Promise<ParcelList> {
  const { data } = await api.get('/driver/parcels', { params })
  return { parcels: data.parcels ?? [], pagination: data.pagination }
}

export async function driverParcel(parcelId: string): Promise<Parcel> {
  const { data } = await api.get(`/driver/parcels/${parcelId}`)
  return data.parcel ?? data.data
}

export async function driverBidsSent(): Promise<Bid[]> {
  const { data } = await api.get('/driver/bids/sent')
  return data.bids ?? data.data ?? []
}

/** Lifecycle steps a driver advances a parcel through. */
export type DriverStep = 'confirm' | 'pickup' | 'transit' | 'arrived' | 'out-for-delivery' | 'deliver'

export async function driverAdvance(parcelId: string, step: DriverStep): Promise<Parcel> {
  const { data } = await api.put(`/driver/parcels/${parcelId}/${step}`)
  return data.parcel ?? data.data
}

export interface DeliverPayload {
  otp: string
  recipientNote?: string
  /** URL d'une photo preuve uploadée au préalable (optionnelle). */
  proofImage?: string
  /** URL d'une signature uploadée au préalable (optionnelle). */
  signature?: string
}

/** Confirm delivery — requires the recipient's OTP code (proof of receipt). */
export async function driverDeliver(parcelId: string, payload: DeliverPayload): Promise<Parcel> {
  const { data } = await api.put(`/driver/parcels/${parcelId}/deliver`, payload)
  return data.parcel ?? data.data
}

// --- Garage admin ---
export async function garageParcels(params: ListParams = {}): Promise<ParcelList & { counts?: { unassigned: number } }> {
  const { data } = await api.get('/garage-admin/parcels', { params })
  return { parcels: data.parcels ?? [], pagination: data.pagination, counts: data.counts }
}

export async function garageDrivers(): Promise<User[]> {
  const { data } = await api.get('/garage-admin/drivers')
  return data.drivers ?? data.data ?? []
}

export async function garageAssignDriver(parcelId: string, driverId: string): Promise<Parcel> {
  const { data } = await api.put(`/garage-admin/parcels/${parcelId}/status`, { status: 'confirmed', driverId })
  return data.parcel ?? data.data
}

/** Annulation métier d'un colis par le garage, avec le motif requis par l'API. */
export async function garageCancelParcel(parcelId: string, reason: string): Promise<Parcel> {
  const { data } = await api.put(`/garage-admin/parcels/${parcelId}/status`, { status: 'cancelled', reason })
  return data.parcel ?? data.data
}

/** Drivers of a given garage (public endpoint) — used by "Mon garage". */
export async function garageColleagues(zoneId: string): Promise<User[]> {
  const { data } = await api.get(`/public/drivers/zone/${zoneId}`)
  return data.drivers ?? data.data ?? []
}

// --- Super admin ---
export async function adminParcels(params: ListParams = {}): Promise<ParcelList> {
  const { data } = await api.get('/super-admin/parcels', { params })
  return { parcels: data.parcels ?? [], pagination: data.pagination }
}

export async function adminDeleteParcel(parcelId: string): Promise<void> {
  await api.delete(`/super-admin/parcels/${parcelId}`)
}

export async function adminZones(): Promise<Zone[]> {
  const { data } = await api.get('/super-admin/zones')
  return data.zones ?? data.data ?? []
}

export async function searchDrivers(): Promise<User[]> {
  const { data } = await api.get('/public/drivers/search')
  return data.drivers ?? data.data ?? []
}

/**
 * Chauffeurs actifs desservant une zone (`zone_drivers` + rattachement garage
 * hérité). C'est la brique « choisir un chauffeur par localité » : la liste est
 * déjà filtrée côté API par la zone de départ du colis.
 */
export async function zoneDrivers(zoneId: string): Promise<User[]> {
  const { data } = await api.get(`/public/drivers/zone/${zoneId}`)
  return data.drivers ?? data.data ?? []
}

/** Fiche publique d'un chauffeur — champs pertinents seulement, exposés par l'API. */
export async function publicDriverDetail(driverId: string): Promise<User> {
  const { data } = await api.get(`/public/drivers/${driverId}`)
  return data.driver ?? data.data
}

interface UserList {
  users: User[]
  pagination?: Pagination
}

export async function adminUsers(params: ListParams = {}): Promise<UserList> {
  const { data } = await api.get('/super-admin/users', { params })
  return { users: data.users ?? data.data ?? [], pagination: data.pagination }
}

export async function adminUpdateUserStatus(userId: string, status: 'active' | 'suspended'): Promise<User> {
  const { data } = await api.patch(`/super-admin/users/${userId}/status`, { status })
  return data.user ?? data.data
}

export interface AdminUserPayload {
  garageId?: string | null
  fullName: string
  phone: string
  email?: string | null
  role: string
  status?: string
  address?: string | null
  city?: string | null
  region?: string | null
  /** Création uniquement — PIN initial du compte. */
  pin?: string
  gender?: string | null
  vehiclePlate?: string | null
  vehicleModel?: string | null
  driverStatus?: string | null
}

export async function adminCreateUser(payload: AdminUserPayload): Promise<User> {
  const { data } = await api.post('/super-admin/users', payload)
  return data.user ?? data.data
}

export async function adminUpdateUser(userId: string, payload: Partial<AdminUserPayload>): Promise<User> {
  const { data } = await api.put(`/super-admin/users/${userId}`, payload)
  return data.user ?? data.data
}

/**
 * Le rôle a son propre endpoint : `PUT /super-admin/users/:id` ignore le champ
 * `role` côté API (liste blanche), un changement passé par le formulaire
 * d'édition serait silencieusement perdu.
 */
export async function adminUpdateUserRole(userId: string, role: string): Promise<User> {
  const { data } = await api.patch(`/super-admin/users/${userId}/role`, { role })
  return data.user ?? data.data
}

export async function adminDeleteUser(userId: string): Promise<void> {
  await api.delete(`/super-admin/users/${userId}`)
}

/** Réinitialise le PIN d'un utilisateur — le backend renvoie le nouveau PIN. */
export async function adminResetUserPin(userId: string): Promise<string | null> {
  const { data } = await api.post(`/super-admin/users/${userId}/reset-pin`)
  return (data.pin as string) ?? (data.newPin as string) ?? null
}

/** Global stats — shape is backend-defined, returned as a loose record. */
export async function adminStats(): Promise<Record<string, unknown>> {
  const { data } = await api.get('/super-admin/stats')
  const { success, message, ...rest } = data
  void success
  void message
  return (rest.stats as Record<string, unknown>) ?? (rest.data as Record<string, unknown>) ?? rest
}

export async function adminGetConfig(): Promise<Record<string, unknown>> {
  const { data } = await api.get('/super-admin/config')
  return (data.config as Record<string, unknown>) ?? (data.data as Record<string, unknown>) ?? {}
}

export async function adminUpdateConfig(config: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data } = await api.put('/super-admin/config', config)
  return (data.config as Record<string, unknown>) ?? (data.data as Record<string, unknown>) ?? config
}
