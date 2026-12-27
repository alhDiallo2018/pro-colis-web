// @vitest-environment node
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

// Exécuter le vrai worker dans un contexte isolé vérifie la frontière réseau /
// cache sans réimplémenter sa stratégie dans le test.
function worker() {
  const listeners: Record<string, (event: any) => void> = {}
  const cache = { addAll: vi.fn().mockResolvedValue(undefined), put: vi.fn().mockResolvedValue(undefined), match: vi.fn() }
  const caches = { open: vi.fn().mockResolvedValue(cache), keys: vi.fn().mockResolvedValue(['procolis-v1', 'other-app']), delete: vi.fn().mockResolvedValue(true) }
  const fetch = vi.fn()
  const self = { location: { origin: 'https://procolis.test' }, addEventListener: (name: string, callback: (event: any) => void) => { listeners[name] = callback }, clients: { matchAll: vi.fn().mockResolvedValue([]), openWindow: vi.fn(), claim: vi.fn().mockResolvedValue(undefined) }, skipWaiting: vi.fn().mockResolvedValue(undefined) }
  runInNewContext(readFileSync(new URL('../../../pwa/sw.js', import.meta.url), 'utf8'), { self, caches, fetch, URL, Response, console })
  function request(path: string, mode = 'cors', method = 'GET') {
    const event = { request: { url: new URL(path, self.location.origin).href, mode, method }, respondWith: vi.fn(), waitUntil: vi.fn() }
    listeners.fetch(event)
    return event
  }
  return { listeners, cache, caches, fetch, self, request }
}

describe('service worker SendProColis', () => {
  it('ne prend jamais en charge les API, uploads, paiements POST ou domaines externes', () => {
    const { request, caches } = worker()
    for (const url of ['/api/v1/driver/handovers/incoming', '/api/v1/business-shipper/api-keys', '/api/v1/auth/me', '/uploads/identity.png', '/collect/faro', 'https://payment.test/test']) {
      expect(request(url, 'navigate').respondWith).not.toHaveBeenCalled()
    }
    expect(request('/payment-status.php', 'navigate', 'POST').respondWith).not.toHaveBeenCalled()
    expect(request('/assets/app-123.js?token=secret').respondWith).not.toHaveBeenCalled()
    expect(caches.open).not.toHaveBeenCalled()
  })

  it.each([
    [{ type: 'handover_initiated', url: '/driver/handovers/confirmer?handoverId=abc' }, '/driver/handovers/confirmer?handoverId=abc'],
    [{ type: 'handover_initiated', url: '/client/colis/abc' }, '/client/colis/abc'],
    [{ type: 'dispatch_offer', url: '/dashboard' }, '/driver'],
    [{ type: 'dispatch_countered', parcelId: 'p1' }, '/client/colis/p1'],
    [{ type: 'dispatch_accepted', url: '/driver/missions', parcelId: 'p1' }, '/driver/missions'],
    [{ type: 'business_approved' }, '/client/professionnel'],
    [{ type: 'business_rejected', url: '//autre.test/dossier' }, '/client/professionnel'],
    [{ type: 'business_requested', url: '//[' }, '/admin/professionnels'],
  ] as const)('ouvre la bonne destination depuis une notification %j', async (data, target) => {
    const { listeners, self } = worker()
    const event = { notification: { data, close: vi.fn() }, waitUntil: vi.fn() }
    listeners.notificationclick(event)
    await event.waitUntil.mock.calls[0][0]
    expect(self.clients.openWindow).toHaveBeenCalledWith(target)
  })

  it('sert un secours hors connexion même après un accès direct à un écran privé', async () => {
    const { request, fetch, cache } = worker()
    fetch.mockRejectedValue(new Error('offline'))
    const fallback = new Response('Connexion indisponible')
    cache.match.mockResolvedValue(fallback)
    expect(await request('/client/colis/123', 'navigate').respondWith.mock.calls[0][0]).toBe(fallback)
    expect(cache.match).toHaveBeenCalledWith('/index.html')
    expect(cache.put).not.toHaveBeenCalled()
  })

  it('ne conserve jamais le HTML de navigation et ne masque pas les erreurs 404', async () => {
    const { request, fetch, cache } = worker()
    const response = new Response('Not found', { status: 404 })
    fetch.mockResolvedValue(response)
    expect(await request('/unknown', 'navigate').respondWith.mock.calls[0][0]).toBe(response)
    expect(cache.put).not.toHaveBeenCalled()
  })

  it('ne met pas un fallback HTML en cache à la place d’un bundle', async () => {
    const { request, fetch, cache } = worker()
    fetch.mockResolvedValue(new Response('<html/>', { headers: { 'content-type': 'text/html' } }))
    await request('/assets/app-123.js').respondWith.mock.calls[0][0]
    expect(cache.put).not.toHaveBeenCalled()
  })

  it('sert un bundle depuis son cache et continue si le quota de stockage est atteint', async () => {
    const { request, fetch, cache } = worker()
    const response = new Response('code', { headers: { 'content-type': 'application/javascript' } })
    cache.match.mockResolvedValueOnce(response)
    expect(await request('/assets/app-123.js').respondWith.mock.calls[0][0]).toBe(response)
    expect(fetch).not.toHaveBeenCalled()
    fetch.mockResolvedValue(response)
    cache.put.mockRejectedValue(new Error('quota'))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(await request('/assets/app-456.js').respondWith.mock.calls[0][0]).toBe(response)
    warn.mockRestore()
  })

  it('conserve la version précédente si le nouveau précache échoue', async () => {
    const { listeners, cache, self } = worker()
    cache.addAll.mockRejectedValueOnce(new Error('installation interrompue'))
    const event = { waitUntil: vi.fn() }
    listeners.install(event)
    await expect(event.waitUntil.mock.calls[0][0]).rejects.toThrow('interrompue')
    expect(self.skipWaiting).not.toHaveBeenCalled()
  })

  it('active la mise à jour silencieusement après le précache et ne purge que ses caches', async () => {
    const { listeners, caches, self } = worker()
    const event = { waitUntil: vi.fn() }
    listeners.install(event)
    await event.waitUntil.mock.calls[0][0]
    expect(self.skipWaiting).toHaveBeenCalledOnce()
    event.waitUntil.mockClear()
    listeners.activate(event)
    await event.waitUntil.mock.calls[0][0]
    expect(caches.delete).toHaveBeenCalledExactlyOnceWith('procolis-v1')
    expect(self.clients.claim).toHaveBeenCalledOnce()
  })
})
