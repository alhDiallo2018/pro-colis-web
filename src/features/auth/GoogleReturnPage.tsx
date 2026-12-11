import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/ds'
import { ApiError } from '@/lib/api/client'
import { redeemGoogleReturnCode } from '@/lib/api/googleAuth'
import { useAuthStore } from '@/store/auth'

const GIS_RETURN_KEY = 'gis-return'
const CODE_RE = /^[a-f0-9]{64}$/

const ERROR_MESSAGES: Record<string, string> = {
  csrf: 'La requête Google a échoué (CSRF). Reconnectez-vous.',
  token: 'Identifiant Google invalide. Reconnectez-vous.',
  server: 'Connexion Google impossible. Veuillez réessayer.',
}

function readAndClearDest(): string {
  try {
    const stored = sessionStorage.getItem(GIS_RETURN_KEY)
    sessionStorage.removeItem(GIS_RETURN_KEY)
    if (!stored || typeof stored !== 'string') return '/app'
    // Mêmes règles que loginDestination : pas d'URL externe, pas de page d'auth.
    if (!stored.startsWith('/') || stored.startsWith('//') || stored.includes('\\')
      || [...stored].some(c => c.charCodeAt(0) <= 32)
      || ['/login', '/register', '/pin-oublie', '/google-return'].some(p => stored === p || stored.startsWith(p + '/'))) return '/app'
    return stored
  } catch {
    return '/app'
  }
}

export function GoogleReturnPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const redeemed = useRef(false)
  // Ref plutôt que variable locale : survit au cycle effect → cleanup → effect
  // de React Strict Mode (dev) sur la même instance. Le deuxième passage remet
  // cancelled à false avant la résolution de la promesse du premier passage.
  const cancelled = useRef(false)
  // Params capturés au premier rendu — avant que navigate() ne les retire de l'URL.
  // Hors des deps de useEffect : navigate() les efface et déclencherait le cleanup
  // (cancelled = true) avant la résolution de la promesse.
  const capturedCode = useRef(searchParams.get('code'))
  const capturedError = useRef(searchParams.get('error'))

  useEffect(() => {
    // Remettre cancelled à false à chaque invocation.
    // Strict Mode (dev) : effect → cleanup (cancelled=true) → effect (cancelled=false)
    // → la promesse du premier passage peut se résoudre normalement.
    // Sur un vrai démontage, il n'y a pas de second passage : cancelled reste true.
    cancelled.current = false

    if (redeemed.current) {
      // Second passage Strict Mode : React 18 préserve l'état ; la promesse
      // éventuellement en vol va se compléter maintenant que cancelled est false.
      return () => { cancelled.current = true }
    }
    redeemed.current = true

    const code = capturedCode.current
    const error = capturedError.current

    // Retirer immédiatement le code de l'URL : ne doit pas rester en historique.
    navigate('/google-return', { replace: true })

    if (error) {
      setErrorMsg(ERROR_MESSAGES[error] ?? 'Une erreur est survenue. Reconnectez-vous.')
      return () => { cancelled.current = true }
    }

    if (!code || !CODE_RE.test(code)) {
      setErrorMsg('Code de retour invalide. Reconnectez-vous avec Google.')
      return () => { cancelled.current = true }
    }

    void redeemGoogleReturnCode(code)
      .then(result => {
        if (cancelled.current) return
        if (result.status === 'authenticated') {
          useAuthStore.getState().setSession(result)
          navigate(readAndClearDest(), { replace: true })
        } else {
          useAuthStore.getState().setPendingGoogleChallenge(result)
          navigate('/login', { replace: true })
        }
      })
      .catch(err => {
        if (cancelled.current) return
        setErrorMsg(err instanceof ApiError ? err.message : 'Connexion Google impossible. Veuillez réessayer.')
      })
    return () => { cancelled.current = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate])

  if (errorMsg) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100dvh', gap: 16, padding: 24, textAlign: 'center' }}>
        <span className="material-symbols-rounded" style={{ fontSize: 48, color: 'var(--color-error)' }} aria-hidden="true">error</span>
        <p role="alert" style={{ margin: 0, fontSize: 16 }}>{errorMsg}</p>
        <Button type="button" onClick={() => navigate('/login', { replace: true })}>Retour à la connexion</Button>
      </div>
    )
  }

  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100dvh', gap: 12 }}>
      <span className="material-symbols-rounded" style={{ fontSize: 40, animation: 'spin 1s linear infinite' }} aria-hidden="true">progress_activity</span>
      <p style={{ margin: 0 }}>Finalisation de la connexion…</p>
    </div>
  )
}
