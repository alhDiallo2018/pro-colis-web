import { describe, expect, it, vi } from 'vitest'
import { api } from './client'
import { initiateHandover, readTransferCode } from './handovers'
import { createBusinessApiKey } from './business-api-keys'

vi.mock('./client', () => ({ api: { post: vi.fn() } }))

describe('remise entre chauffeurs', () => {
  const transfer = { id: 'transfert', parcelId: 'colis' }
  const qrToken = 'a'.repeat(32)
  const code = JSON.stringify({ v: 1, handoverId: transfer.id, parcelId: transfer.parcelId, qrToken })

  it('ne valide que le QR de la remise sélectionnée', () => {
    expect(readTransferCode(code, transfer)).toBe(qrToken)
    expect(readTransferCode(code, { ...transfer, id: 'autre' })).toBeNull()
    expect(readTransferCode(code, { ...transfer, parcelId: 'autre' })).toBeNull()
    expect(readTransferCode('https://example.org', transfer)).toBeNull()
  })

  it('lit les preuves à usage unique sans les conserver sur le transfert', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: {
      handover: { ...transfer, pickupPin: '123456', pickupQrToken: qrToken },
    } })
    const result = await initiateHandover('colis', { toDriverId: 'destinataire' })
    expect(result).toEqual({ pickupPin: '123456', pickupQrToken: qrToken, handover: transfer })
  })
})

it('affiche le secret de signature renvoyé séparément de la clé API', async () => {
  const key = { keyId: 'boutique', secretOnce: 'clé' }
  vi.mocked(api.post).mockResolvedValueOnce({ data: { key, webhookSecretOnce: 'signature' } })
  const result = await createBusinessApiKey({ partnerName: 'Boutique', scopes: ['webhook.receive'] })
  expect(result).toEqual({ ...key, webhookSecretOnce: 'signature' })
})
