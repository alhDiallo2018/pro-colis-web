import type { ReactNode } from 'react'
import { Icon } from '@/ds'
import type { ParcelStatus } from '@/ds'
import './home.css'

// Briques des accueils simplifiés, communes aux quatre rôles.

export function HomePage({ tone, label, main, aside }: { tone?: 'technique' | 'commercial'; label: string; main: ReactNode; aside?: ReactNode }) {
  return (
    <section className={`home${tone ? ` home--${tone}` : ''}`} aria-label={label}>
      <div className="home-col">{main}</div>
      {aside && <div className="home-col">{aside}</div>}
    </section>
  )
}

export function HomeButton({ children, icon, onClick, href, kind = 'main', loading = false, disabled = false }: {
  children: ReactNode
  icon?: string
  onClick?: () => void
  /** Lien natif, par exemple `tel:`. */
  href?: string
  kind?: 'main' | 'panel' | 'outline'
  loading?: boolean
  disabled?: boolean
}) {
  const className = `home-btn${kind === 'main' ? '' : ` home-btn--${kind}`}`
  const content = (
    <>
      {(loading || icon) && (
        <span aria-hidden="true" className="material-symbols-rounded" style={{ fontSize: 22, animation: loading ? 'pc-spin 0.7s linear infinite' : undefined }}>
          {loading ? 'progress_activity' : icon}
        </span>
      )}
      {children}
      {loading && <style>{'@keyframes pc-spin{to{transform:rotate(360deg)}}'}</style>}
    </>
  )
  if (href) return <a className={className} href={href}>{content}</a>
  return (
    <button type="button" className={className} onClick={onClick} disabled={loading || disabled} aria-busy={loading || undefined}>
      {content}
    </button>
  )
}

/** Une réponse est attendue ; `urgent` pour une panne ou une situation grave. */
export function HomeBanner({ title, detail, action, urgent = false, onClick }: { title: string; detail?: string; action: string; urgent?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`home-banner${urgent ? ' home-banner--urgent' : ''}`} onClick={onClick}>
      <span><strong>{title}</strong>{detail}</span>
      <span className="home-banner-action">{action}<Chevron /></span>
    </button>
  )
}

function Chevron() {
  return <span aria-hidden="true" style={{ display: 'inline-flex' }}><Icon name="chevron_right" size={22} /></span>
}

/** Les couleurs reprennent celles des statuts de colis, clair et sombre compris. */
export function HomeRow({ icon, tone, title, detail, onClick }: { icon: string; tone: ParcelStatus; title: string; detail: string; onClick: () => void }) {
  return (
    <button type="button" className="home-row" onClick={onClick}>
      <span aria-hidden="true" className="home-row-icon" style={{ background: `var(--status-${tone}-bg)`, color: `var(--status-${tone}-fg)` }}>
        <Icon name={icon} size={22} fill />
      </span>
      <span><strong>{title}</strong>{detail}</span>
      <Chevron />
    </button>
  )
}

export function HomeTitle({ children, onSeeAll }: { children: string; onSeeAll?: () => void }) {
  return (
    <div className="home-title">
      <h2>{children}</h2>
      {onSeeAll && <button type="button" className="home-link" onClick={onSeeAll}>Tout voir</button>}
    </div>
  )
}

/** Étape du colis entre le départ et l'arrivée, pas sa position GPS. */
export function HomeRoute({ progress, from, to }: { progress: number; from: string; to: string }) {
  const left = `calc((100% - 44px) * ${progress})`
  return (
    <div>
      <div className="home-route" aria-hidden="true">
        <span className="home-route-done" style={{ width: `calc(${left} + 22px)` }} />
        <i /><i />
        <span className="home-route-truck" style={{ left }}><Icon name={progress === 0 ? 'package_2' : 'local_shipping'} size={24} fill /></span>
      </div>
      <div className="home-cities"><span>{from}</span><span>{to}</span></div>
    </div>
  )
}

export function HomeDue({ children, late }: { children: string; late: boolean }) {
  return <span className={`home-chip${late ? ' home-chip--late' : ''}`}><span aria-hidden="true" style={{ display: 'inline-flex' }}><Icon name="schedule" size={16} /></span>{children}</span>
}

export function HomeLoading({ children }: { children: string }) {
  return <div className="home-panel home-panel--quiet"><p role="status">{children}</p></div>
}

/** Une panne ne doit jamais ressembler à « rien à faire ». */
export function HomeError({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div className="home-panel" role="alert">
      <h2>{title}</h2>
      <p>Vérifiez votre connexion, puis réessayez.</p>
      <div className="home-actions"><HomeButton kind="panel" onClick={onRetry}>Réessayer</HomeButton></div>
    </div>
  )
}
