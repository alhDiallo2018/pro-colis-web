import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BroadcastBanner } from './BroadcastBanner'
import { useActiveBroadcasts } from '@/lib/broadcasts'
vi.mock('@/lib/broadcasts', () => ({ useActiveBroadcasts: vi.fn(), snoozeBroadcast: vi.fn(), restoreBroadcast: vi.fn() }))

const message = 'Le garage de Thiès ferme vendredi à midi, vos colis seront remis samedi matin.'
const show = (scroll = true) =>
  vi.mocked(useActiveBroadcasts).mockReturnValue([{ id: 'b', title: 'Info', message, scroll, targetRoles: ['client'], type: 'info', active: true, startsAt: '', endsAt: '', createdAt: '' }])
const motion = (matches: boolean) =>
  vi.stubGlobal('matchMedia', () => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() }))

beforeEach(() => {
  // jsdom ne calcule aucune largeur : texte de 700 px dans un bandeau de 200 px.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(700)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('fait défiler un message trop long jusqu’à sa fin', () => {
  motion(false); show(); render(<BroadcastBanner />)
  const text = screen.getByText(message)
  expect(text.style.animation).toContain('bcast-scroll')
  expect(text.style.getPropertyValue('--bcast-distance')).toBe('500px')
})
it('affiche tout le message quand le téléphone réduit les animations', () => {
  motion(true); show(); render(<BroadcastBanner />)
  const text = screen.getByText(message)
  expect(text.style.animation).toBe('')
  expect(text.style.whiteSpace).toBe('pre-line')
})
it.each([true, false])('un appui déplie puis replie le message (défilant : %s)', async (scroll) => {
  motion(false); show(scroll); render(<BroadcastBanner />)
  const user = userEvent.setup()
  const button = screen.getByRole('button', { name: message })
  expect(button).toHaveAttribute('aria-expanded', 'false')
  await user.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByText(message).style.whiteSpace).toBe('pre-line')
  await user.click(button)
  expect(button).toHaveAttribute('aria-expanded', 'false')
})
