/**
 * Tests du mode redirect de googleIdentity.ts.
 * Les tests du mode popup sont dans googleIdentity.test.ts et ne sont pas modifiés.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => { vi.resetModules() })
afterEach(() => { vi.unstubAllGlobals(); document.head.querySelectorAll('script[src*="accounts.google.com"]').forEach(s => s.remove()) })

it('mode redirect initialise GIS avec ux_mode=redirect et login_uri', async () => {
  const sdk = { initialize: vi.fn(), renderButton: vi.fn() }
  vi.stubGlobal('google', { accounts: { id: sdk } })
  const { renderGoogleButton } = await import('./googleIdentity')
  const host = document.createElement('div'); document.body.append(host)

  await renderGoogleButton(host, 'client-id', vi.fn(), { uxMode: 'redirect', loginUri: 'https://sendprocolis.com/api/v1/auth/google/callback' })

  expect(sdk.initialize).toHaveBeenCalledOnce()
  const cfg = sdk.initialize.mock.calls[0][0] as Record<string, unknown>
  expect(cfg.ux_mode).toBe('redirect')
  expect(cfg.login_uri).toBe('https://sendprocolis.com/api/v1/auth/google/callback')
  expect(cfg.callback).toBeUndefined()
})

it('mode redirect rend quand même le bouton GIS', async () => {
  const sdk = { initialize: vi.fn(), renderButton: vi.fn() }
  vi.stubGlobal('google', { accounts: { id: sdk } })
  const { renderGoogleButton } = await import('./googleIdentity')
  const host = document.createElement('div'); document.body.append(host)

  await renderGoogleButton(host, 'client-id', vi.fn(), { uxMode: 'redirect', loginUri: 'https://example.com/cb' })

  expect(sdk.renderButton).toHaveBeenCalledOnce()
})

it('popup puis redirect → deux initialisations distinctes (clés différentes)', async () => {
  const sdk = { initialize: vi.fn(), renderButton: vi.fn() }
  vi.stubGlobal('google', { accounts: { id: sdk } })
  const { renderGoogleButton } = await import('./googleIdentity')
  const host = document.createElement('div'); document.body.append(host)

  // Première init en popup
  await renderGoogleButton(host, 'client-id', vi.fn())
  expect(sdk.initialize).toHaveBeenCalledOnce()
  const cfg1 = sdk.initialize.mock.calls[0][0] as Record<string, unknown>
  expect(cfg1.ux_mode).toBe('popup')

  // Même clientId, mode redirect → ré-initialisation requise
  await renderGoogleButton(host, 'client-id', vi.fn(), { uxMode: 'redirect', loginUri: 'https://example.com/cb' })
  expect(sdk.initialize).toHaveBeenCalledTimes(2)
  const cfg2 = sdk.initialize.mock.calls[1][0] as Record<string, unknown>
  expect(cfg2.ux_mode).toBe('redirect')
})

it('deux appels redirect identiques → une seule initialisation', async () => {
  const sdk = { initialize: vi.fn(), renderButton: vi.fn() }
  vi.stubGlobal('google', { accounts: { id: sdk } })
  const { renderGoogleButton } = await import('./googleIdentity')
  const host = document.createElement('div'); document.body.append(host)

  await renderGoogleButton(host, 'client-id', vi.fn(), { uxMode: 'redirect', loginUri: 'https://example.com/cb' })
  await renderGoogleButton(host, 'client-id', vi.fn(), { uxMode: 'redirect', loginUri: 'https://example.com/cb' })

  expect(sdk.initialize).toHaveBeenCalledOnce()
})

it('callback non appelé en mode redirect', async () => {
  const sdk = { initialize: vi.fn(), renderButton: vi.fn() }
  vi.stubGlobal('google', { accounts: { id: sdk } })
  const { renderGoogleButton } = await import('./googleIdentity')
  const host = document.createElement('div'); document.body.append(host)
  const onCredential = vi.fn()

  await renderGoogleButton(host, 'client-id', onCredential, { uxMode: 'redirect', loginUri: 'https://example.com/cb' })
  // En mode redirect GIS ne rappelle jamais le callback. Vérifier qu'il n'est
  // pas câblé (aucun callback dans la config d'initialize).
  const cfg = sdk.initialize.mock.calls[0][0] as Record<string, unknown>
  expect(typeof cfg.callback).not.toBe('function')
})
