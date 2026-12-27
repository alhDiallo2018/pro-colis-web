import { describe, expect, it, vi } from 'vitest'
import type { Parcel, Role, User } from '@/lib/api/types'
import { inScope, managesAccounts, nextPointAction, paymentLabel, rights, settlement } from './access'
import { get, list, pointStep, save, scopeKey } from './api'
import { api } from '@/lib/api/client'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }))

const user = (role: Role, garageId?: string) => ({ id: 'u', role, garageId } as User)
const local = user('admin', 'a')
const row = { id: 'p', status: 'pending', departureGarageId: 'a', arrivalGarageId: 'b',
  paymentChannel: 'platform', paymentStatus: 'pending', updatedAt: '2026-01-01T12:00:00.000Z' } as Parcel
const none = { edit: false, assign: false, cancel: false }

describe('Pilotage des colis', () => {
  it('sépare le cache et les droits par garage de départ ou d’arrivée', () => {
    const remote = user('admin', 'c')
    expect(scopeKey(local)).not.toEqual(scopeKey(remote))
    expect(inScope(user('admin'), row)).toBe(false)
    expect(inScope(user('admin', 'b'), row)).toBe(true)
    expect(rights(remote, row)).toEqual(none)
    expect(rights(local, row)).toEqual({ edit: true, assign: true, cancel: true })
  })

  it.each(['support_technique', 'support_commercial'] as const)('limite %s à la consultation', async role => {
    const actor = user(role)
    expect(inScope(actor, row)).toBe(true)
    expect(rights(actor, row)).toEqual(none)
    await expect(save(actor, { kind: 'create', data: {} })).rejects.toThrow('Consultation')
    expect(api.post).not.toHaveBeenCalled()
    expect(managesAccounts(role)).toBe(false)
  })

  it('protège les comptes du personnel et les missions engagées', () => {
    expect(managesAccounts('support', 'admin')).toBe(false)
    expect(managesAccounts('support', 'driver')).toBe(true)
    expect(managesAccounts('super_admin', 'admin')).toBe(true)
    const support = user('support')
    expect(rights(support, { ...row, status: 'confirmed' })).toEqual({ ...none, cancel: true })
    expect(rights(support, { ...row, paymentStatus: 'processing' })).toEqual(none)
    expect(rights(support, { ...row, status: 'delivered' })).toEqual(none)
    expect(rights(support, { ...row, proposedDriverId: 'd' }).assign).toBe(false)
  })

  it('distingue les livraisons à encaisser des déclarations à vérifier', () => {
    expect(paymentLabel(row)).toBe('PayDunya')
    expect(settlement({ ...row, status: 'delivered' })).toBe('À encaisser')
    expect(settlement({ ...row, paymentStatus: 'processing' })).toBe('À vérifier')
    expect(settlement({ ...row, paymentStatus: 'completed' })).toBe('Payé')
    expect(paymentLabel({ ...row, paymentChannel: 'cash', cashCollectionPoint: 'sender_pickup' })).toBe('Espèces au départ')
  })

  it('refuse une réponse hors périmètre et transmet les filtres au serveur', async () => {
    const remote = user('admin', 'c')
    vi.mocked(api.get).mockResolvedValueOnce({ data: { parcels: [row] } })
    await expect(list(remote, { page: 3, q: 'test' })).rejects.toThrow('périmètre')
    expect(api.get).toHaveBeenCalledWith('/garage-admin/parcels', { params: { page: 3, q: 'test', summary: 1 } })
    vi.mocked(api.get).mockResolvedValueOnce({ data: { parcel: row } })
    await expect(get(remote, 'p')).rejects.toThrow('périmètre')
  })

  it('envoie le motif et la version à la procédure d’annulation', async () => {
    vi.mocked(api.put).mockResolvedValueOnce({ data: { parcel: { ...row, status: 'cancelled' } } })
    await save(local, { kind: 'cancel', parcel: row, data: { reason: 'client_change_of_mind' } })
    expect(api.put).toHaveBeenCalledWith('/garage-admin/parcels/p/status', {
      reason: 'client_change_of_mind', status: 'cancelled', updatedAt: row.updatedAt,
    })
  })
})

describe('Garde du colis au guichet', () => {
  const destination = user('admin', 'b')
  const moving = { ...row, managedByPoint: true, status: 'in_transit' } as Parcel
  it('sépare les actions du départ des confirmations à destination', () => {
    expect(nextPointAction(local, row)?.action).toBe('deposit')
    expect(nextPointAction(destination, row)).toBeUndefined()
    expect(nextPointAction(local, { ...moving, status: 'picked_up' })?.action).toBe('dispatch')
    expect(nextPointAction(local, moving)).toBeUndefined()
    expect(nextPointAction(destination, moving)?.action).toBe('receive')
    expect(nextPointAction(user('support'), moving)?.action).toBe('receive')
    expect(nextPointAction(user('support_technique'), moving)).toBeUndefined()
    expect(nextPointAction(user('support_commercial'), moving)).toBeUndefined()
  })
  it('ne récupère ni une affectation ni un colis ordinaire en transit', () => {
    expect(nextPointAction(local, { ...row, driverId: 'd' })).toBeUndefined()
    expect(nextPointAction(destination, { ...moving, managedByPoint: false })).toBeUndefined()
    expect(nextPointAction(local, { ...row, isFreeForBidding: true })).toBeUndefined()
  })
  it('transmet la version et le code uniquement au retrait autorisé', async () => {
    const ready = { ...moving, status: 'arrived' } as Parcel
    await expect(pointStep(local, ready, 'deliver', '1234')).rejects.toThrow('indisponible')
    vi.mocked(api.post).mockResolvedValueOnce({ data: { parcel: { ...ready, status: 'delivered' } } })
    expect((await pointStep(destination, ready, 'deliver', '1234')).status).toBe('delivered')
    expect(api.post).toHaveBeenCalledWith('/staff/parcels/p/point', { action: 'deliver', otp: '1234', updatedAt: row.updatedAt })
  })
})
