import { describe, expect, it } from 'vitest'
import { notificationAction, notificationsPathForRole } from './notification-links'
import { driverAssignedSms, parcelCreatedSms, parcelStatusSms, passwordResetEmail } from './notifications/templates'
import type { AppNotification } from './api/notifications'

const notification: AppNotification = {
  id: 'n-1',
  type: 'parcel_in_transit',
  title: 'Colis en transit',
  body: 'Votre colis est en route.',
  isRead: false,
  parcelId: 'parcel/1',
}

describe('liens des notifications', () => {
  it('ouvre la page de notifications propre au rôle', () => {
    expect(notificationsPathForRole('client')).toBe('/client/notifications')
    expect(notificationsPathForRole('shuttle_operator')).toBe('/shuttle/notifications')
    expect(notificationsPathForRole('admin')).toBe('/garage/notifications')
    expect(notificationsPathForRole('support_technique')).toBe('/support-admin/notifications')
  })

  it('propose uniquement le suivi public à un opérateur de navette', () => {
    expect(notificationAction(notification, 'shuttle_operator')).toBeNull()
    const tracked = { ...notification, data: { trackingNumber: 'PC-42' } }
    expect(notificationAction(tracked, 'shuttle_operator')?.to).toBe('/track/PC-42')
  })

  it('envoie un client vers le détail de son colis avec un identifiant encodé', () => {
    expect(notificationAction(notification, 'client')).toEqual({
      label: 'Voir le colis',
      to: '/client/colis/parcel%2F1',
    })
  })

  it('accepte parcelId dans les données des anciennes notifications', () => {
    expect(
      notificationAction(
        { ...notification, parcelId: null, data: { parcelId: 'p-2' } },
        'admin',
      ),
    ).toEqual({
      label: 'Voir le colis',
      to: '/garage/colis/p-2',
    })
  })
})

it('ouvre la boîte support selon le rôle pour une notification de conversation', () => {
  const support = { ...notification, type: 'support_chat', parcelId: null }
  expect(notificationAction(support, 'client')?.to).toBe('/support')
  expect(notificationAction(support, 'support_technique')?.to).toBe('/support-admin/conversations')
  expect(notificationAction(support, 'super_admin')?.to).toBe('/admin/support')
})

it('ouvre le suivi public depuis les SMS et la récupération du PIN depuis le mail', () => {
  for (const sms of [parcelCreatedSms, parcelStatusSms, driverAssignedSms]) {
    expect(sms({ trackingNumber: 'PC/42' })).toContain('/track/PC%2F42')
    expect(sms({})).toMatch(/\/track$/)
  }
  expect(passwordResetEmail({})).toContain('/pin-oublie"')
  expect(passwordResetEmail({ resetLink: '/custom' })).toContain('href="/custom"')
})

it('ouvre la remise pour le chauffeur et le suivi pour le client', () => {
  const event = { ...notification, type: 'handover_initiated', data: { handoverId: 'abc' } }
  expect(notificationAction(event, 'driver')?.to).toBe('/driver/handovers/confirmer?handoverId=abc')
  expect(notificationAction(event, 'client')?.to).toBe('/client/colis/parcel%2F1')
})

it('oriente les notifications professionnelles selon les droits du compte', () => {
  const event = { ...notification, parcelId: null, type: 'business_requested' }
  expect(notificationAction(event, 'super_admin')?.to).toBe('/admin/professionnels')
  expect(notificationAction(event, 'client')).toBeNull()
  expect(notificationAction({ ...event, type: 'business_approved' }, 'client')?.to).toBe('/client/professionnel')
})
