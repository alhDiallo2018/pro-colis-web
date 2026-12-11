import { StrictMode } from 'react'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { GoogleReturnPage } from './GoogleReturnPage'
import * as googleApi from '@/lib/api/googleAuth'
import { useAuthStore } from '@/store/auth'
import { ApiError } from '@/lib/api/client'
import type { User } from '@/lib/api/types'

vi.mock('@/lib/api/googleAuth', () => ({
  redeemGoogleReturnCode: vi.fn(),
  googleConfiguration: vi.fn(),
  startGoogle: vi.fn(),
  linkGoogle: vi.fn(),
  sendGoogleOtp: vi.fn(),
  registerGoogle: vi.fn(),
}))

const VALID_CODE = 'a'.repeat(64)
const session: googleApi.GoogleSession = {
  status: 'authenticated',
  user: { id: 'u1', role: 'client' } as User,
  accessToken: 'access',
  refreshToken: 'refresh',
}
const challenge = (): googleApi.GoogleChallenge => ({
  status: 'profile_required',
  challengeToken: 'b'.repeat(64),
  email: 'test@example.com',
  fullName: 'Test',
  expiresAt: new Date(Date.now() + 600000).toISOString(),
})

function mount(search = '') {
  const router = createMemoryRouter(
    [
      { path: '/google-return', element: <GoogleReturnPage /> },
      { path: '/login', element: <div>Login page</div> },
      { path: '/client', element: <div>Client page</div> },
      { path: '/client/colis', element: <div>Mes colis</div> },
      { path: '/app', element: <div>App redirect</div> },
    ],
    { initialEntries: [`/google-return${search}`] },
  )
  const result = render(<RouterProvider router={router} />)
  return { router, ...result }
}

beforeEach(() => {
  vi.resetAllMocks()
  useAuthStore.getState().clearSession()
  sessionStorage.clear()
})
afterEach(() => { cleanup(); sessionStorage.clear() })

// ============================================================
// Erreurs retournées par le callback Google
// ============================================================

it('?error=csrf → affiche message CSRF et bouton retour', async () => {
  mount('?error=csrf')
  expect(await screen.findByRole('alert')).toHaveTextContent(/CSRF/)
  expect(screen.getByRole('button', { name: /retour/i })).toBeInTheDocument()
  expect(googleApi.redeemGoogleReturnCode).not.toHaveBeenCalled()
})

it('?error=server → affiche message erreur serveur', async () => {
  mount('?error=server')
  expect(await screen.findByRole('alert')).toHaveTextContent(/impossible/)
})

it('?error=token → affiche message identifiant invalide', async () => {
  mount('?error=token')
  expect(await screen.findByRole('alert')).toHaveTextContent(/invalide/)
})

it('code absent → affiche message code invalide', async () => {
  mount()
  expect(await screen.findByRole('alert')).toHaveTextContent(/invalide/)
  expect(googleApi.redeemGoogleReturnCode).not.toHaveBeenCalled()
})

it('code malformé (non 64-hex) → affiche message code invalide', async () => {
  mount(`?code=${'z'.repeat(64)}`)
  expect(await screen.findByRole('alert')).toHaveTextContent(/invalide/)
})

// ============================================================
// Code valide — utilisateur connu → session
// ============================================================

it('code valide → utilisateur connu → session ouverte, navigation vers destination', async () => {
  sessionStorage.setItem('gis-return', '/client/colis')
  vi.mocked(googleApi.redeemGoogleReturnCode).mockResolvedValue(session)
  mount(`?code=${VALID_CODE}`)
  await screen.findByText('Mes colis')
  expect(googleApi.redeemGoogleReturnCode).toHaveBeenCalledWith(VALID_CODE)
  expect(useAuthStore.getState().accessToken).toBe('access')
  expect(sessionStorage.getItem('gis-return')).toBeNull()
})

it('code valide → utilisateur connu → destination par défaut /app si sessionStorage vide', async () => {
  vi.mocked(googleApi.redeemGoogleReturnCode).mockResolvedValue(session)
  mount(`?code=${VALID_CODE}`)
  await screen.findByText('App redirect')
  expect(useAuthStore.getState().accessToken).toBe('access')
})

// ============================================================
// Code valide — challenge profile_required
// ============================================================

it('code valide → profile_required → pendingGoogleChallenge stocké, navigation /login', async () => {
  const ch = challenge()
  vi.mocked(googleApi.redeemGoogleReturnCode).mockResolvedValue(ch)
  mount(`?code=${VALID_CODE}`)
  await screen.findByText('Login page')
  expect(useAuthStore.getState().pendingGoogleChallenge).toEqual(ch)
  expect(useAuthStore.getState().accessToken).toBeNull()
})

it('code valide → link_required → pendingGoogleChallenge stocké avec status link_required', async () => {
  const ch = { ...challenge(), status: 'link_required' as const }
  vi.mocked(googleApi.redeemGoogleReturnCode).mockResolvedValue(ch)
  mount(`?code=${VALID_CODE}`)
  await screen.findByText('Login page')
  expect(useAuthStore.getState().pendingGoogleChallenge?.status).toBe('link_required')
})

// ============================================================
// Code expiré / consommé → 401
// ============================================================

it('code expiré ou consommé → 401 → affiche message erreur', async () => {
  vi.mocked(googleApi.redeemGoogleReturnCode).mockRejectedValue(
    new ApiError('Code expiré ou déjà utilisé.', 'GOOGLE_RETURN_EXPIRED', 401),
  )
  mount(`?code=${VALID_CODE}`)
  expect(await screen.findByRole('alert')).toHaveTextContent(/expiré/)
})

// ============================================================
// Erreur réseau
// ============================================================

it('erreur réseau → affiche message erreur générique', async () => {
  vi.mocked(googleApi.redeemGoogleReturnCode).mockRejectedValue(new Error('Network Error'))
  mount(`?code=${VALID_CODE}`)
  expect(await screen.findByRole('alert')).toHaveTextContent(/impossible/)
})

// ============================================================
// Protection double montage (Strict Mode / useEffect)
// ============================================================

it('React Strict Mode : setup → cleanup → setup → navigation complète sans double appel', async () => {
  vi.mocked(googleApi.redeemGoogleReturnCode).mockResolvedValue(session)
  const router = createMemoryRouter(
    [
      { path: '/google-return', element: <GoogleReturnPage /> },
      { path: '/app', element: <div>App redirect</div> },
    ],
    { initialEntries: [`/google-return?code=${VALID_CODE}`] },
  )
  // StrictMode reproduit sur la même instance le cycle effect → cleanup → effect.
  // Avant la correction, cancelled restait true après le cleanup et bloquait la
  // navigation. Après correction, le second passage remet cancelled à false.
  render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>
  )
  await screen.findByText('App redirect')
  expect(googleApi.redeemGoogleReturnCode).toHaveBeenCalledTimes(1)
})

it('double montage React → redeem appelé une seule fois', async () => {
  vi.mocked(googleApi.redeemGoogleReturnCode).mockResolvedValue(session)
  // Simule deux montages successifs du composant sur la même URL
  const router = createMemoryRouter(
    [
      { path: '/google-return', element: <GoogleReturnPage /> },
      { path: '/app', element: <div>App redirect</div> },
    ],
    { initialEntries: [`/google-return?code=${VALID_CODE}`] },
  )
  const { unmount } = render(<RouterProvider router={router} />)
  unmount()
  render(<RouterProvider router={router} />)
  await waitFor(() => expect(googleApi.redeemGoogleReturnCode).toHaveBeenCalledTimes(1))
})

// ============================================================
// Nettoyage du pendingGoogleChallenge après consommation
// ============================================================

it('après navigation challenge → store nettoyé si logout ultérieur', async () => {
  const ch = challenge()
  vi.mocked(googleApi.redeemGoogleReturnCode).mockResolvedValue(ch)
  mount(`?code=${VALID_CODE}`)
  await screen.findByText('Login page')
  // Simuler une déconnexion
  act(() => { useAuthStore.getState().clearSession() })
  expect(useAuthStore.getState().pendingGoogleChallenge).toBeNull()
})

// ============================================================
// Bouton retour depuis la page d'erreur
// ============================================================

it('bouton "Retour à la connexion" depuis page erreur → navigue vers /login', async () => {
  const user = userEvent.setup()
  mount('?error=server')
  await screen.findByRole('alert')
  await user.click(screen.getByRole('button', { name: /retour/i }))
  expect(await screen.findByText('Login page')).toBeInTheDocument()
})

// ============================================================
// Nettoyage des paramètres URL
// ============================================================

it('paramètres retirés de lURL après lecture', async () => {
  vi.mocked(googleApi.redeemGoogleReturnCode).mockResolvedValue(session)
  const { router } = mount(`?code=${VALID_CODE}`)
  await screen.findByText('App redirect')
  // Le routeur a navigué vers /app après authentification.
  expect(router.state.location.pathname).toBe('/app')
})
