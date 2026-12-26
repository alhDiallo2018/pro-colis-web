import type { Role } from '@/lib/api/types'
import { homeForRole } from './paths'

/** PIN et Google doivent conserver la même URL, y compris les paramètres et
 * l'ancre d'une page protégée, sans autoriser un retour vers un site externe. */
export function extractReturnPath(state: unknown, fallback = '/app'): string {
  if (!state || typeof state !== 'object' || !('from' in state)) return fallback
  const from = state.from
  if (!from || typeof from !== 'object' || !('pathname' in from)) return fallback
  const { pathname } = from
  if (typeof pathname !== 'string' || !pathname.startsWith('/') || pathname.startsWith('//')) return fallback
  const search = 'search' in from && typeof from.search === 'string' ? from.search : ''
  const hash = 'hash' in from && typeof from.hash === 'string' ? from.hash : ''
  const destination = pathname + search + hash
  // Les separateurs alternatifs et caracteres de controle peuvent transformer
  // un chemin local en URL externe. Les pages d'auth ne sont pas des retours.
  if (destination.includes('\\') || [...destination].some(character => character.charCodeAt(0) <= 32)
    || (search && !search.startsWith('?')) || (hash && !hash.startsWith('#'))
    || /^\/(login|register|pin-oublie|google-return)(?:[/?#]|$)/i.test(pathname)) return fallback
  // Les gardes de la page cible reverifient les droits du compte reconnecte.
  return destination
}

export function loginDestination(state: unknown, role: Role): string {
  return extractReturnPath(state, homeForRole(role))
}
