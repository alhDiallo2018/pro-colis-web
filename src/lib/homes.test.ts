import { describe, expect, it } from 'vitest'
import type { PlatformIncident } from './api/incidents'
import type { CommercialLead, SupportTicket } from './api/support-roles'
import type { Bid, Parcel } from './api/types'
import { arrivalEstimate, clientHome, driverMissions, driverOffers, weekRevenue } from './parcelHome'
import { commercialHome, dayFromNow, dialNumber, leadDue, techniqueHome, ticketDue } from './supportHome'

const parcel = (id: string, more: object = {}) => ({ id, status: 'free', senderId: 'me', ...more }) as Parcel
const bid = (id: string, more: object = {}) => ({ id, parcelId: 'a', status: 'pending', price: 0, ...more }) as Bid
const ticket = (id: string, more: object = {}) => ({ id, status: 'open', slaRemainingMinutes: null, ...more }) as SupportTicket
const lead = (id: string, daysToFollowUp: number | null, stage = 'contacted') => ({ id, name: id, stage, daysToFollowUp }) as CommercialLead
const ids = (list: { id: string }[]) => list.map((x) => x.id)

describe('accueil client', () => {
  it('met en avant le colis le plus avancé et écarte les terminés', () => {
    const home = clientHome([parcel('a'), parcel('b', { status: 'in_transit' }), parcel('c', { status: 'delivered' })], [], 'me')
    expect(home.featured?.id).toBe('b')
    expect(ids(home.others)).toEqual(['a'])
  })
  it('ignore les offres sur un colis reçu ou déjà confirmé, et un prix inconnu', () => {
    expect(clientHome([parcel('a', { senderId: 'x' })], [bid('1')], 'me').offerCount).toBe(0)
    expect(clientHome([parcel('a', { status: 'confirmed' })], [bid('1')], 'me').offerCount).toBe(0)
    expect(clientHome([parcel('a')], [bid('1')], 'me')).toMatchObject({ offerCount: 1, lowestOffer: null })
  })
  it('ne compte pas une offre où le client attend le chauffeur', () => {
    expect(clientHome([parcel('a')], [bid('1', { canClientAccept: false })], 'me').offerCount).toBe(0)
  })
  it('n’annonce jamais une arrivée déjà passée', () => {
    const now = new Date(2026, 5, 10, 12)
    const at = (d: Date) => parcel('a', { status: 'in_transit', estimatedDeliveryDate: d.toISOString() })
    expect(arrivalEstimate(at(new Date(2026, 5, 10, 18, 30)), now)).toBe('Arrivée prévue aujourd’hui vers 18 h 30')
    expect(arrivalEstimate(at(new Date(2026, 5, 11)), now)).toBe('Arrivée prévue demain')
    expect(arrivalEstimate(at(new Date(2026, 5, 10, 9)), now)).toBeNull()
  })
})

describe('accueil chauffeur', () => {
  it('trie les missions et exclut celles des autres', () => {
    const mine = { assignedDriverId: 'me' }
    expect(ids(driverMissions([
      parcel('a', { ...mine, status: 'confirmed' }), parcel('b', { ...mine, status: 'out_for_delivery' }),
      parcel('c', { status: 'in_transit' }), parcel('d', { ...mine, status: 'delivered' }),
    ], 'me'))).toEqual(['b', 'a'])
  })
  it('sépare les offres selon la personne qui doit répondre', () => {
    const offers = driverOffers([bid('1', { canDriverAccept: true }), bid('2', { canDriverAccept: false }), bid('3', { status: 'rejected' })])
    expect([ids(offers.toAnswer), ids(offers.waiting)]).toEqual([['1'], ['2']])
  })
  it('additionne les livraisons des sept derniers jours', () => {
    const done = (day: number) => parcel(String(day), { status: 'delivered', price: 1000, deliveryDate: new Date(2026, 5, day, 8).toISOString() })
    expect(weekRevenue([done(4), done(3)], new Date(2026, 5, 10, 12))).toBe(1000)
  })
})

describe('accueils support', () => {
  it('ne propose pas le ticket d’un collègue ni un ticket en attente du client', () => {
    const home = techniqueHome([
      ticket('a', { status: 'in_progress', assigneeId: 'x' }), ticket('b', { status: 'pending' }),
      ticket('c', { status: 'in_progress', assigneeId: 'me' }), ticket('d'),
    ], [], 'me')
    expect(home).toMatchObject({ next: { id: 'c' }, others: 1, waitingClient: 1 })
  })
  it('isole la panne majeure sans solution provisoire', () => {
    const incident = (id: string, severity: string, mitigated = false) => ({ id, severity, mitigated }) as PlatformIncident
    const home = techniqueHome([], [incident('a', 'sev1', true), incident('b', 'sev1'), incident('c', 'sev3')], 'me')
    expect(home.major?.id).toBe('b')
    expect(ids(home.otherIncidents)).toEqual(['a', 'c'])
  })
  it('formule l’échéance d’un ticket', () => {
    expect([-25, 200, null].map((slaRemainingMinutes) => ticketDue(ticket('a', { slaRemainingMinutes })))).toEqual(['En retard de 25 min', 'Encore 3 h', null])
  })
  it('rappelle d’abord les retards, puis aujourd’hui, puis les prospects sans date', () => {
    const home = commercialHome([lead('a', null), lead('b', 0), lead('c', -3), lead('d', -9, 'signed'), lead('e', 4)])
    expect(home).toMatchObject({ next: { id: 'c' }, others: 2, othersDetail: '1 aujourd’hui, 1 sans date', upcomingDays: 4 })
    expect(leadDue(lead('a', -1))).toBe('En retard d’un jour')
  })
  it('prépare le numéro et la date envoyés', () => {
    expect(dialNumber({ ...lead('a', 0), contactPhone: '+221 77 000-00-00' })).toBe('+221770000000')
    expect(dialNumber(lead('a', 0))).toBeNull()
    expect(dayFromNow(3, new Date(2026, 11, 30, 23))).toBe('2027-01-02')
  })
})
