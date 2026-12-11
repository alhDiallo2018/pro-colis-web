/**
 * Tests du flux redirect iOS PWA dans GoogleAuth.
 * Les tests du flux popup existants sont dans GoogleAuth.test.tsx et ne sont pas modifiés.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GoogleAuth } from './GoogleAuth'
import * as google from '@/lib/api/googleAuth'
import { renderGoogleButton } from './googleIdentity'
import { useAuthStore } from '@/store/auth'
import type { User } from '@/lib/api/types'

vi.mock('@/lib/api/googleAuth', () => ({ googleConfiguration: vi.fn(), startGoogle: vi.fn(), linkGoogle: vi.fn(), sendGoogleOtp: vi.fn(), sendGoogleEmailOtp: vi.fn(), registerGoogle: vi.fn() }))
vi.mock('./googleIdentity', () => ({ renderGoogleButton: vi.fn() }))
vi.mock('@/features/pwa/context', () => ({ isAppleMobile: vi.fn(), isStandalone: vi.fn() }))

import { isAppleMobile, isStandalone } from '@/features/pwa/context'

const session: google.GoogleSession = { status: 'authenticated', user: { id: 'u1', role: 'client' } as User, accessToken: 'access', refreshToken: 'refresh' }
const challenge = (): google.GoogleChallenge => ({ status: 'profile_required', challengeToken: 'a'.repeat(64), email: 'ios@example.com', fullName: 'iOS User', expiresAt: new Date(Date.now() + 600000).toISOString() })
const clients: QueryClient[] = []

function open(props: Partial<Parameters<typeof GoogleAuth>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  clients.push(client)
  const onSuccess = vi.fn(), onFlowChange = vi.fn()
  const result = render(
    <QueryClientProvider client={client}>
      <GoogleAuth onSuccess={onSuccess} onFlowChange={onFlowChange} {...props} />
    </QueryClientProvider>
  )
  return { ...result, onSuccess, onFlowChange }
}

beforeEach(() => {
  vi.resetAllMocks()
  useAuthStore.getState().clearSession()
  sessionStorage.clear()
  vi.mocked(google.googleConfiguration).mockResolvedValue({ enabled: true, serverClientId: 'server.apps.googleusercontent.com', webClientId: 'web.apps.googleusercontent.com' })
  vi.mocked(renderGoogleButton).mockImplementation(async (host, _id, _cb) => {
    const button = document.createElement('button'); button.textContent = 'Google'
    host.appendChild(button)
    return () => host.replaceChildren()
  })
  vi.mocked(isAppleMobile).mockReturnValue(false)
  vi.mocked(isStandalone).mockReturnValue(false)
})
afterEach(() => { cleanup(); clients.splice(0).forEach(c => c.clear()); sessionStorage.clear() })

// ============================================================
// Détection du mode UX
// ============================================================

it('iOS standalone → renderGoogleButton appelé avec uxMode=redirect et loginUri', async () => {
  vi.mocked(isAppleMobile).mockReturnValue(true)
  vi.mocked(isStandalone).mockReturnValue(true)
  open()
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  const [, , , opts] = vi.mocked(renderGoogleButton).mock.calls[0]
  expect(opts).toEqual({ uxMode: 'redirect', loginUri: 'https://sendprocolis.com/api/v1/auth/google/callback' })
})

it('iOS Safari classique (non standalone) → popup, sans options redirect', async () => {
  vi.mocked(isAppleMobile).mockReturnValue(true)
  vi.mocked(isStandalone).mockReturnValue(false)
  open()
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  const [, , , opts] = vi.mocked(renderGoogleButton).mock.calls[0]
  expect(opts).toBeUndefined()
})

it('Android (non Apple) → popup', async () => {
  vi.mocked(isAppleMobile).mockReturnValue(false)
  vi.mocked(isStandalone).mockReturnValue(false)
  open()
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  const [, , , opts] = vi.mocked(renderGoogleButton).mock.calls[0]
  expect(opts).toBeUndefined()
})

it('Desktop → popup', async () => {
  vi.mocked(isAppleMobile).mockReturnValue(false)
  vi.mocked(isStandalone).mockReturnValue(false)
  open()
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  const [, , , opts] = vi.mocked(renderGoogleButton).mock.calls[0]
  expect(opts).toBeUndefined()
})

// ============================================================
// sessionStorage — destination
// ============================================================

it('iOS standalone → destination valide sauvegardée dans sessionStorage', async () => {
  vi.mocked(isAppleMobile).mockReturnValue(true)
  vi.mocked(isStandalone).mockReturnValue(true)
  open({ returnPath: '/client/colis' })
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  expect(sessionStorage.getItem('gis-return')).toBe('/client/colis')
})

it('iOS standalone → destination invalide (URL externe) → /app stocké', async () => {
  vi.mocked(isAppleMobile).mockReturnValue(true)
  vi.mocked(isStandalone).mockReturnValue(true)
  open({ returnPath: '//evil.com/hack' })
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  expect(sessionStorage.getItem('gis-return')).toBe('/app')
})

it('iOS standalone → page auth (/login) → /app stocké', async () => {
  vi.mocked(isAppleMobile).mockReturnValue(true)
  vi.mocked(isStandalone).mockReturnValue(true)
  open({ returnPath: '/login' })
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  expect(sessionStorage.getItem('gis-return')).toBe('/app')
})

it('desktop → rien sauvegardé dans sessionStorage', async () => {
  open({ returnPath: '/client/colis' })
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  expect(sessionStorage.getItem('gis-return')).toBeNull()
})

// ============================================================
// pendingGoogleChallenge — reprise après redirect
// ============================================================

it('pendingGoogleChallenge profile_required → formulaire profil affiché immédiatement', async () => {
  useAuthStore.getState().setPendingGoogleChallenge(challenge())
  open()
  // Le formulaire de challenge est visible sans interaction
  expect(await screen.findByText('COMPTE GOOGLE VÉRIFIÉ')).toBeInTheDocument()
  expect(screen.getByText('ios@example.com')).toBeInTheDocument()
  // Le bouton Google n'est pas rendu
  expect(renderGoogleButton).not.toHaveBeenCalled()
})

it('pendingGoogleChallenge link_required → vue link affichée', async () => {
  useAuthStore.getState().setPendingGoogleChallenge({ ...challenge(), status: 'link_required' })
  open()
  expect(await screen.findByText('Retrouver mon compte')).toBeInTheDocument()
})

it('pendingGoogleChallenge → store nettoyé après consommation', async () => {
  useAuthStore.getState().setPendingGoogleChallenge(challenge())
  open()
  await screen.findByText('COMPTE GOOGLE VÉRIFIÉ')
  expect(useAuthStore.getState().pendingGoogleChallenge).toBeNull()
})

it('pendingGoogleChallenge → onFlowChange(true) appelé', async () => {
  useAuthStore.getState().setPendingGoogleChallenge(challenge())
  const { onFlowChange } = open()
  await screen.findByText('COMPTE GOOGLE VÉRIFIÉ')
  await waitFor(() => expect(onFlowChange).toHaveBeenCalledWith(true))
})

it('reset() depuis challenge redirect → store nettoyé, retour au bouton Google', async () => {
  useAuthStore.getState().setPendingGoogleChallenge(challenge())
  open()
  await screen.findByText('COMPTE GOOGLE VÉRIFIÉ')
  act(() => {
    screen.getByRole('button', { name: /autre méthode/i }).click()
  })
  await waitFor(() => expect(screen.queryByText('COMPTE GOOGLE VÉRIFIÉ')).not.toBeInTheDocument())
})

// ============================================================
// Non-régression flux popup
// ============================================================

it('flux popup : startGoogle → session → onSuccess', async () => {
  let receive!: (credential: string) => void
  vi.mocked(renderGoogleButton).mockImplementation(async (host, _id, cb) => {
    receive = cb
    const btn = document.createElement('button'); btn.textContent = 'Google'; host.appendChild(btn)
    return () => host.replaceChildren()
  })
  vi.mocked(google.startGoogle).mockResolvedValue(session)
  const { onSuccess } = open()
  await waitFor(() => expect(renderGoogleButton).toHaveBeenCalled())
  await act(async () => { receive('id-token') })
  expect(google.startGoogle).toHaveBeenCalledWith('id-token')
  expect(useAuthStore.getState().accessToken).toBe('access')
  expect(onSuccess).toHaveBeenCalledWith(session)
})
