import { SITE_DEFAULTS, type SiteContent } from './siteContent'
import { useEffect, useRef, useState } from 'react'

const VISIBLE_RATIO = 0.35

// Un refus de lecture automatique laisse le bouton de lecture disponible.
// Les erreurs de décodage et de réseau déclenchent onError sur la vidéo.
function startPlayback(player: HTMLVideoElement) {
  void player.play().catch(() => {})
}

export function HeroPhone({ site = SITE_DEFAULTS }: { site?: SiteContent }) {
  const video = useRef<HTMLVideoElement>(null)
  const manualPlay = useRef<boolean | null>(null)
  const [playing, setPlaying] = useState(false)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    const player = video.current
    if (!player || !window.IntersectionObserver) return

    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    let visible = false

    // Une pause volontaire reste active au retour dans l'onglet ou dans le hero.
    // Sans choix explicite, on respecte les réglages du navigateur avant tout chargement.
    const syncPlayback = () => {
      const enabled = manualPlay.current ?? (!motion?.matches && !connection?.saveData)
      if (visible && !document.hidden && enabled) {
        startPlayback(player)
      } else if (!player.paused) {
        player.pause()
      }
    }

    const observer = new IntersectionObserver(entries => {
      // Un redimensionnement peut livrer plusieurs positions du même écran en un lot.
      visible = entries[entries.length - 1].intersectionRatio >= VISIBLE_RATIO
      syncPlayback()
    }, { threshold: VISIBLE_RATIO })
    observer.observe(player)
    document.addEventListener('visibilitychange', syncPlayback)
    motion?.addEventListener('change', syncPlayback)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', syncPlayback)
      motion?.removeEventListener('change', syncPlayback)
      if (!player.paused) player.pause()
    }
  }, [unavailable])

  function togglePlayback() {
    const player = video.current
    if (!player) return
    manualPlay.current = player.paused
    if (player.paused) startPlayback(player)
    else player.pause()
  }

  return (
    <div className="mkt-demo">
      <div className="mkt-demo-stage">
        <svg aria-hidden="true" className="mkt-demo-route" viewBox="0 0 500 440">
          <path d="M48 90C-4 212 114 119 163 237S471 191 454 333"
            fill="none" stroke="currentColor" strokeOpacity=".7" strokeWidth="2" strokeLinecap="round" strokeDasharray="4 7" />
          <circle cx="48" cy="90" r="16" fill="currentColor" opacity=".16" />
          <circle cx="48" cy="90" r="8" fill="var(--teal-700)" stroke="currentColor" strokeWidth="3" />
          <text x="48" y="62">{site.demoFrom}</text>
          <ellipse cx="454" cy="337" rx="16" ry="6" fill="var(--amber-300)" opacity=".32" />
          <path fill="var(--amber-300)" d="M454 337c-4-5-15-16-15-26a15 15 0 0 1 30 0c0 10-11 21-15 26Z" />
          <circle cx="454" cy="311" r="5" fill="var(--teal-700)" />
          <text x="454" y="368">{site.demoTo}</text>
        </svg>
        <div className="mkt-phone">
          <span className="mkt-phone-key mkt-phone-action" />
          <span className="mkt-phone-key mkt-phone-volume" />
          <span className="mkt-phone-key mkt-phone-power" />
          {unavailable ? (
            <img className="mkt-phone-screen" src={site.demoPoster} alt={`Trajet ${site.demoFrom} – ${site.demoTo} dans ${site.brandName}`} />
          ) : (
            <video
              ref={video}
              id="demo-envoi"
              className="mkt-phone-screen"
              aria-label={site.demoDescription.replace('{marque}', site.brandName)}
              src={site.demoVideo}
              poster={site.demoPoster}
              preload="none"
              muted
              playsInline
              loop
              onPlaying={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => setUnavailable(true)}
            />
          )}
        </div>
      </div>
      {!unavailable && (
        <button
          type="button"
          className="mkt-demo-control"
          aria-controls="demo-envoi"
          onClick={togglePlayback}
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d={playing ? 'M8 7h3v10H8zM13 7h3v10h-3z' : 'M9 6.5L18 12l-9 5.5z'} />
          </svg>
          {playing ? 'Mettre la démo en pause' : 'Lire la démo'}
        </button>
      )}
    </div>
  )
}
