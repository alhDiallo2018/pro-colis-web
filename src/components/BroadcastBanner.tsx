import { useActiveBroadcasts, snoozeBroadcast, restoreBroadcast, type Broadcast } from '@/lib/broadcasts'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'

const TYPE_STYLE: Record<Broadcast['type'], { bg: string; fg: string; icon: string; bd: string }> = {
  info: { bg: '#E7EEFC', fg: '#1D4ED8', icon: 'info', bd: '#BFDBFE' },
  warning: { bg: 'var(--amber-50)', fg: 'var(--amber-700)', icon: 'campaign', bd: '#FDE68A' },
  success: { bg: 'var(--green-50)', fg: 'var(--green-700)', icon: 'check_circle', bd: '#BBF7D0' },
  promo: { bg: 'var(--teal-50)', fg: 'var(--teal-700)', icon: 'sell', bd: '#BFE6E2' },
}

// Pause au début et à la fin, le temps de lire les premiers et derniers mots.
const marqueeKeyframes = `
@keyframes bcast-scroll {
  0%, 8%    { transform: translateX(0); }
  92%, 100% { transform: translateX(calc(-1 * var(--bcast-distance))); }
}
`
const PIXELS_PER_SECOND = 45
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function subscribeMotion(notify: () => void) {
  const query = window.matchMedia?.(REDUCED_MOTION)
  query?.addEventListener?.('change', notify)
  return () => query?.removeEventListener?.('change', notify)
}

/** Message toujours lisible en entier : trop long, il défile et un appui le
 *  déplie. Si le téléphone réduit les animations (accessibilité, économie
 *  d'énergie), le défilement est coupé : le texte est alors déplié d'office. */
function BroadcastMessage({ text, fg, scroll }: { text: string; fg: string; scroll?: boolean }) {
  const reduced = useSyncExternalStore(subscribeMotion, () => window.matchMedia?.(REDUCED_MOTION)?.matches ?? false)
  const [expanded, setExpanded] = useState(false)
  const [distance, setDistance] = useState(0)
  const box = useRef<HTMLSpanElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  const open = expanded || reduced

  useLayoutEffect(() => {
    if (open || !box.current || !line.current) return
    const measure = () => setDistance(Math.max(0, (line.current?.offsetWidth ?? 0) - (box.current?.clientWidth ?? 0)))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(box.current)
    observer.observe(line.current)
    return () => observer.disconnect()
  }, [open, text])

  const textStyle: CSSProperties = { fontSize: 13, fontWeight: 600, color: fg }
  if (reduced) {
    return <span style={{ ...textStyle, flex: 1, minWidth: 0, padding: '6px 0', overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{text}</span>
  }

  const moving = scroll && !open && distance > 0
  const canExpand = expanded || distance > 0
  return (
    <button
      type="button"
      onClick={() => setExpanded((v) => !v)}
      disabled={!canExpand}
      aria-expanded={canExpand ? expanded : undefined}
      style={{
        ...textStyle, flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 6, padding: 0,
        background: 'none', border: 'none', fontFamily: 'inherit', textAlign: 'left', cursor: canExpand ? 'pointer' : 'default',
      }}
    >
      {open ? (
        <span style={{ flex: 1, minWidth: 0, padding: '6px 0', overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{text}</span>
      ) : (
        <span ref={box} style={{ flex: 1, minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: moving ? 'clip' : 'ellipsis' }}>
          <span
            ref={line}
            style={{
              display: moving ? 'inline-block' : 'inline',
              animation: moving ? `bcast-scroll ${Math.max(4, distance / PIXELS_PER_SECOND / 0.84)}s linear infinite` : undefined,
              ['--bcast-distance' as string]: `${distance}px`,
            }}
          >
            {text}
          </span>
        </span>
      )}
      {canExpand && (
        <span aria-hidden="true" className="material-symbols-rounded" style={{ fontSize: 20, flex: 'none' }}>
          {expanded ? 'expand_less' : 'expand_more'}
        </span>
      )}
    </button>
  )
}

export function BroadcastBanner() {
  const broadcasts = useActiveBroadcasts()
  const [hidden, setHidden] = useState<{ id: string; hours: number } | null>(null)
  const hide = (id: string) => setHidden({ id, hours: snoozeBroadcast(id) })

  useEffect(() => {
    if (!hidden) return
    const timer = setTimeout(() => setHidden(null), 6000)
    return () => clearTimeout(timer)
  }, [hidden])

  if (broadcasts.length === 0 && !hidden) return null

  return (
    <div style={{ borderBottom: '1px solid var(--border-subtle)' }}>
      <style>{marqueeKeyframes}</style>
      {hidden && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 20px', fontSize: 13, color: 'var(--text-body)', background: 'var(--surface-sunken)' }}>
          <span style={{ flex: 1, minWidth: 0 }}>
            Message masqué pendant {hidden.hours} {hidden.hours > 1 ? 'heures' : 'heure'}
          </span>
          <button
            type="button"
            onClick={() => { restoreBroadcast(hidden.id); setHidden(null) }}
            style={{ flex: 'none', background: 'none', border: 'none', padding: '6px 8px', cursor: 'pointer', font: 'inherit', fontWeight: 700, color: 'var(--text-strong)' }}
          >
            Annuler
          </button>
        </div>
      )}
      {broadcasts.map((b) => {
        const s = TYPE_STYLE[b.type]
        const isPromo = b.type === 'promo'
        const hasImage = !!b.imageUrl

        const rowStyle: CSSProperties = {
          background: isPromo
            ? `linear-gradient(105deg, var(--teal-50) 0%, ${s.bd} 60%, #fff 100%)`
            : s.bg,
          borderBottom: `1px solid ${s.bd}`,
          display: 'flex',
          alignItems: 'center',
          gap: hasImage ? 14 : 10,
          padding: hasImage ? 0 : '9px 20px',
          overflow: 'hidden',
        }

        return (
          <div key={b.id} style={rowStyle}>
            {hasImage ? (
              <>
                <img
                  src={b.imageUrl}
                  alt={b.title || 'pub'}
                  style={{
                    width: 72,
                    height: 56,
                    objectFit: 'cover',
                    flex: 'none',
                    borderRight: `1px solid ${s.bd}`,
                  }}
                />
                <BroadcastMessage text={b.message} fg={s.fg} scroll={b.scroll} />
                <button
                  onClick={() => hide(b.id)}
                  aria-label="Masquer ce message"
                  style={{
                    flex: 'none', background: 'none', border: 'none', cursor: 'pointer',
                    color: s.fg, opacity: 0.5, padding: '0 12px 0 0',
                  }}
                >
                  <span className="material-symbols-rounded" style={{ fontSize: 18 }}>close</span>
                </button>
              </>
            ) : (
              <>
                <span className="material-symbols-rounded" style={{ fontSize: 20, flex: 'none', color: s.fg }}>
                  {s.icon}
                </span>
                <BroadcastMessage text={b.message} fg={s.fg} scroll={b.scroll} />
                <button
                  onClick={() => hide(b.id)}
                  aria-label="Masquer ce message"
                  style={{
                    flex: 'none', background: 'none', border: 'none', cursor: 'pointer',
                    color: s.fg, opacity: 0.5, padding: 2,
                  }}
                >
                  <span className="material-symbols-rounded" style={{ fontSize: 18 }}>close</span>
                </button>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}
