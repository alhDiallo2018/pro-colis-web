import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { HeroPhone } from './HeroPhone'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function mountDemo(reducedMotion = false) {
  // jsdom ne calcule ni la visibilité de l'écran ni la lecture des médias.
  // On simule les événements du lecteur sans télécharger le film.
  let report: (entries: { intersectionRatio: number }[]) => void
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof report) { report = callback }
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('matchMedia', () => ({
    matches: reducedMotion, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }))
  render(<HeroPhone />)
  const video = screen.getByLabelText(/Envoi de Dakar à Kaolack/) as HTMLVideoElement
  let paused = true
  Object.defineProperty(video, 'paused', { get: () => paused })
  video.play = vi.fn(async () => {
    paused = false
    fireEvent.playing(video)
  })
  video.pause = vi.fn(() => {
    paused = true
    fireEvent.pause(video)
  })
  const visibility = (...ratios: number[]) => act(() => {
    report(ratios.map(intersectionRatio => ({ intersectionRatio })))
  })
  return { video, visibility }
}

it("suspend la lecture hors écran et conserve la pause demandée par l'utilisateur", async () => {
  const { video, visibility } = mountDemo()
  visibility(0, 1)
  expect(video.paused).toBe(false)
  visibility(0.1)
  expect(video.paused).toBe(true)
  visibility(1)
  await userEvent.click(screen.getByRole('button', { name: 'Mettre la démo en pause' }))
  visibility(0)
  visibility(1)
  expect(video.paused).toBe(true)
})

it('attend une action en mode mouvement réduit et garde une capture en cas d’erreur', async () => {
  const { video, visibility } = mountDemo(true)
  visibility(1)
  expect(video.play).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Lire la démo' }))
  expect(video.paused).toBe(false)

  fireEvent.error(video)
  expect(screen.getByRole('img')).toHaveAttribute('src', video.getAttribute('poster'))
  expect(screen.queryByRole('button')).toBeNull()
})
