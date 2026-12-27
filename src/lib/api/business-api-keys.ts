import { api } from './client'

/**
 * Self-service des clés API pour les expéditeurs professionnels.
 *
 * Seuls les comptes professionnels validés y ont accès : le backend filtre
 * les clés sur `createdById = req.user.id`, donc un expéditeur ne peut voir
 * ni muter les clés d'un autre compte. Le secret en clair n'est renvoyé que
 * lors de la création (`secretOnce`) et après rotation ; on ne le stocke
 * jamais ni on ne le réaffiche.
 */

export type BusinessApiKeyScope = 'parcel.read' | 'parcel.write' | 'webhook.receive'

export const BUSINESS_API_KEY_SCOPES: BusinessApiKeyScope[] = [
  'parcel.read',
  'parcel.write',
  'webhook.receive',
]

export interface BusinessApiKey {
  id: string
  keyId: string
  partnerName: string
  scopes: BusinessApiKeyScope[]
  active: boolean
  webhookUrl?: string | null
  /** Indique uniquement si un secret de webhook est configuré — la valeur n'est jamais réexposée. */
  hasWebhookSecret: boolean
  lastUsedAt?: string | null
  rotatedAt?: string | null
  createdAt: string
}

export interface BusinessApiKeyWithSecret extends BusinessApiKey {
  /** `keyId.secret` — affiché une fois seulement à la création/rotation. */
  secretOnce?: string
  /** Secret du webhook — généré si laissé vide côté client. */
  webhookSecretOnce?: string
}

export interface CreateBusinessApiKeyPayload {
  partnerName: string
  scopes: BusinessApiKeyScope[]
  webhookUrl?: string
  webhookSecret?: string
}

export interface UpdateBusinessApiKeyPayload {
  partnerName?: string
  scopes?: BusinessApiKeyScope[]
  webhookUrl?: string | null
  active?: boolean
}

// Le choix de l'espace change l'URL et la portée des clés. Les routes
// partenaires réservent les mutations au super-administrateur côté serveur.
export type KeySpace = 'business' | 'partners'
const keyPath = (space: KeySpace) =>
  space === 'partners' ? '/super-admin/api-keys' : '/business-shipper/api-keys'

export async function listBusinessApiKeys(space: KeySpace = 'business'): Promise<BusinessApiKey[]> {
  const { data } = await api.get(keyPath(space))
  return (data.data?.keys ?? data.keys ?? []) as BusinessApiKey[]
}

export async function createBusinessApiKey(
  payload: CreateBusinessApiKeyPayload,
  space: KeySpace = 'business',
): Promise<BusinessApiKeyWithSecret> {
  const { data } = await api.post(keyPath(space), payload)
  const response = data.data ?? data
  return { ...response.key, webhookSecretOnce: response.webhookSecretOnce ?? response.key.webhookSecretOnce }
}

export async function rotateBusinessApiKey(keyId: string, space: KeySpace = 'business'): Promise<BusinessApiKeyWithSecret> {
  const { data } = await api.post(`${keyPath(space)}/${encodeURIComponent(keyId)}/rotate`)
  return (data.data?.key ?? data.key) as BusinessApiKeyWithSecret
}

export async function updateBusinessApiKey(
  keyId: string,
  payload: UpdateBusinessApiKeyPayload,
  space: KeySpace = 'business',
): Promise<BusinessApiKeyWithSecret> {
  // L'API des partenaires efface l'URL avec une chaîne vide, celle de
  // l'expéditeur avec null. Ne pas laisser un ancien webhook actif.
  const changes = space === 'partners' && payload.webhookUrl === null
    ? { ...payload, webhookUrl: '' } : payload
  const { data } = await api.patch(`${keyPath(space)}/${encodeURIComponent(keyId)}`, changes)
  const response = data.data ?? data
  return { ...response.key, webhookSecretOnce: response.webhookSecretOnce }
}

export async function deactivateBusinessApiKey(keyId: string, space: KeySpace = 'business'): Promise<BusinessApiKey> {
  const { data } = await api.post(`${keyPath(space)}/${encodeURIComponent(keyId)}/deactivate`)
  return (data.data?.key ?? data.key) as BusinessApiKey
}
