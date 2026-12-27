import { requireLists } from '@/lib/api/response'
import { api } from '@/lib/api/client'
import type { CancellationOutcome, ListParams, Pagination, Parcel, User } from '@/lib/api/types'
import { canWrite, garageId, inScope, nextPointAction, rights } from './access'

export type Queue = 'all' | 'unassigned' | 'moving' | 'unpaid' | 'review'
export type Garage = { id: string; name: string; city: string; isActive?: boolean }
export type ParcelAction = 'edit' | 'assign' | 'cancel'
export type Change =
  | { kind: 'create'; data: Record<string, unknown> }
  | { kind: ParcelAction; parcel: Parcel; data: Record<string, unknown> }

export const scopeKey = (actor: User) => [actor.id, actor.role, garageId(actor) ?? '']
const base = (actor: User) => actor.role === 'admin' ? '/garage-admin' : '/super-admin'

function checkScope(actor: User, p: Parcel) {
  if (!inScope(actor, p)) throw new Error('Ce colis ne relève pas de votre périmètre.')
  return p
}

export async function list(actor: User, params: ListParams) {
  const { data } = await api.get<{
    parcels: Parcel[]; pagination: Pagination; counts?: Record<Queue, number>
  }>(base(actor) + '/parcels', { params: { ...params, summary: 1 } })
  requireLists(data, 'les colis', 'parcels')
  data.parcels.forEach(p => checkScope(actor, p))
  return data
}

export async function get(actor: User, id: string) {
  const { data } = await api.get(base(actor) + '/parcels/' + encodeURIComponent(id))
  return checkScope(actor, data.parcel)
}

export async function garages(actor: User) {
  const rows: Garage[] = []
  for (let page = 1; ; page++) {
    const { data } = await api.get<{ garages: Garage[]; pagination?: Pagination }>(
      base(actor) + '/garages', { params: { limit: 100, page } })
    rows.push(...data.garages.filter(g => g.isActive !== false))
    if (!data.pagination || page >= data.pagination.totalPages) return rows
  }
}

export async function cancellationQuote(actor: User, parcel: Parcel, reason?: string) {
  if (!rights(actor, parcel).cancel) throw new Error('Annulation indisponible.')
  const path = base(actor) + '/parcels/' + encodeURIComponent(parcel.id) + '/cancel/quote'
  const { data } = await api.get<CancellationOutcome>(path, { params: { reason: reason || undefined } })
  return data
}

export async function save(actor: User, change: Change) {
  if (!canWrite(actor)) throw new Error('Consultation uniquement.')
  const path = base(actor) + '/parcels'
  if (change.kind === 'create') {
    const { data } = await api.post(path + '/create', change.data)
    return checkScope(actor, data.parcel)
  }
  const { parcel, kind } = change
  if (!rights(actor, parcel)[kind]) throw new Error('Cette opération n’est plus disponible.')
  const url = path + '/' + encodeURIComponent(parcel.id)
  // L'annulation passe par le moteur métier pour conserver le suivi et
  // calculer les conséquences financières du motif, même pour un super admin.
  const fields = { ...change.data, updatedAt: parcel.updatedAt }
  const { data } = kind === 'edit' ? await api.put(url, fields)
    : await api.put(url + '/status', { ...fields, status: kind === 'assign' ? 'confirmed' : 'cancelled' })
  return checkScope(actor, data.parcel)
}

export async function pointStep(actor: User, parcel: Parcel, action: string, otp?: string) {
  if (nextPointAction(actor, parcel)?.action !== action) throw new Error('Opération indisponible pour ce point.')
  const { data } = await api.post('/staff/parcels/' + encodeURIComponent(parcel.id) + '/point', {
    action, updatedAt: parcel.updatedAt, otp,
  })
  return checkScope(actor, data.parcel)
}
