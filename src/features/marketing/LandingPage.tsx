import { usePageState } from '@/lib/pageState'
import { useSiteContent } from './useSiteContent'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/ds'
import { useAuthStore } from '@/store/auth'
import { homeForRole } from '@/routes/paths'
import { HeroPhone } from './HeroPhone'
import { MarketingLayout } from './MarketingLayout'
import { StoreBadges } from './StoreBadges'

const HERO_ACTION_STYLE = {
  fontSize: 'var(--hero-action-size, 16px)',
  padding: '0 var(--hero-action-padding, 22px)',
}

const CARD_TONE: Record<string, { bg: string; fg: string }> = {
  teal:   { bg: 'var(--teal-50)',   fg: 'var(--teal-700)' },
  indigo: { bg: '#E7EEFC',          fg: '#3949AB' },
  green:  { bg: 'var(--green-50)',  fg: 'var(--green-700)' },
  amber:  { bg: 'var(--amber-50)',  fg: 'var(--amber-600)' },
  rose:   { bg: 'var(--red-50)',    fg: 'var(--red-400)' },
}

export function LandingPage() {
  const site = useSiteContent()
  // Les montants sont unitaires. Le total suit toute modification de la simulation.
  const potential = site.simulation.reduce((sum, trip) => sum + trip.price * trip.trips, 0)
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const [tracking, setTracking] = usePageState('tracking', '')
  // Les deux parcours ont chacun leur espace et leur choix de rôle à l'inscription.
  const shipmentPath = user?.role === 'client' ? '/client/nouveau' : '/register'
  const isDriver = user?.role === 'driver'
  const driverPath = isDriver ? '/driver/annonces' : '/register?role=driver'

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault()
    const t = tracking.trim()
    if (t) navigate(`/track/${encodeURIComponent(t.toUpperCase())}`)
  }

  return (
    <MarketingLayout variant="landing" bare>
      {/* ===== HERO ===== */}
      <section className="mkt-landing-hero">
        <div className="mkt-landing-hero-inner">
          <div style={{ minWidth: 0 }}>
            <span className="mkt-landing-hero-badge">
              <span className="material-symbols-rounded" aria-hidden="true">bolt</span>
              {site.heroBadge}
            </span>
            <h1>
              {site.heroTitle}<br />
              <em>{site.heroAccent}</em>
            </h1>
            <p className="mkt-landing-hero-lead">
              {site.heroLead}
            </p>
            <div className="mkt-landing-hero-actions">
              <Button
                variant="amber"
                size="lg"
                icon="add_box"
                onClick={() => navigate(shipmentPath)}
                style={{ ...HERO_ACTION_STYLE, fontWeight: 800 }}
              >
                {site.shipmentAction}
              </Button>
              <Button
                variant="secondary"
                size="lg"
                icon="local_shipping"
                onClick={() => navigate(driverPath)}
                style={HERO_ACTION_STYLE}
              >
                {isDriver ? 'Mes annonces' : site.driverAction}
              </Button>
            </div>
            <form onSubmit={handleTrack} className="mkt-landing-track" aria-label="Suivez votre colis">
              <span className="material-symbols-rounded" aria-hidden="true">qr_code_2</span>
              <input
                aria-label="Numéro de suivi"
                placeholder="Numéro de suivi"
                autoCapitalize="characters"
                spellCheck={false}
                value={tracking}
                onChange={e => setTracking(e.target.value)}
              />
              <button type="submit" disabled={!tracking.trim()}>
                Suivre
                <span className="material-symbols-rounded" aria-hidden="true">arrow_forward</span>
              </button>
            </form>
            <div className="mkt-landing-hero-perks">
              {site.perks.map((p, i) => (
                <span key={i} className="mkt-landing-hero-perk">
                  <span className="material-symbols-rounded" aria-hidden="true">{p.icon}</span>
                  {p.text}
                </span>
              ))}
            </div>
          </div>

          <HeroPhone key={site.demoVideo} site={site} />
        </div>
      </section>

      {/* ===== STATS STRIP — sits on top of hero bottom edge ===== */}
      <div className="mkt-stats-wrap">
        <div className="mkt-stats">
          {site.stats.map((s, i) => (
            <div key={i} className={`mkt-stats-item${'highlight' in s && s.highlight ? ' mkt-stats-item--highlight' : ''}`}>
              <span className="material-symbols-rounded" aria-hidden="true">{s.icon}</span>
              <div className="mkt-stats-value">{s.value}</div>
              <div className="mkt-stats-label">{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* ===== HOW IT WORKS ===== */}
      <section id="how-it-works" tabIndex={-1} className="mkt-slab">
        <div className="mkt-slab-inner">
          <div className="mkt-slab-head">
            <span className="mkt-slab-eyebrow">{site.howBadge}</span>
            <h2>{site.howTitle}</h2>
            <p className="mkt-slab-lead">
              {site.howLead}
            </p>
          </div>
          <div className="mkt-how-grid">
            {site.steps.map((s, i) => {
              const tone = CARD_TONE[s.tone]
              return (
                <article key={i} className="mkt-how-card">
                  <div className="mkt-how-card-icon" style={{ background: tone.bg, color: tone.fg }}>
                    <span className="material-symbols-rounded" aria-hidden="true">{s.icon}</span>
                  </div>
                  <div className="mkt-how-card-num" style={{ background: tone.bg, color: tone.fg }}>
                    {String(i + 1).padStart(2, '0')}
                  </div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* ===== CORRIDORS (Citymapper-style lines) ===== */}
      <section className="mkt-slab mkt-slab--sunken">
        <div className="mkt-slab-inner">
          <div className="mkt-slab-head">
            <span className="mkt-slab-eyebrow">{site.corridorBadge}</span>
            <h2>{site.corridorTitle}</h2>
            <p className="mkt-slab-lead">
              {site.corridorLead}
            </p>
          </div>
          <div className="mkt-corridors">
            {site.corridors.map((c, i) => (
              <button
                key={i}
                type="button"
                className="mkt-corridor"
                onClick={() => navigate(shipmentPath)}
              >
                <span className={`mkt-corridor-line mkt-corridor-line--${i % 4}`} aria-hidden="true" />
                <div className="mkt-corridor-body">
                  <div className="mkt-corridor-route">
                    <span>{c.from}</span>
                    <span className="material-symbols-rounded" aria-hidden="true">arrow_right_alt</span>
                    <span>{c.to}</span>
                  </div>
                  <div className="mkt-corridor-meta">
                    <span><span className="material-symbols-rounded" aria-hidden="true">schedule</span>{c.eta}</span>
                    <span className="mkt-corridor-price">{c.price}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ===== FOR DRIVERS ===== */}
      <section id="for-drivers" tabIndex={-1} className="mkt-slab">
        <div className="mkt-slab-inner">
          <div className="mkt-drivers-grid">
            <div>
              <span className="mkt-slab-eyebrow mkt-slab-eyebrow--amber">{site.driverBadge}</span>
              <h2 style={{ marginTop: 12 }}>{site.driverTitle}</h2>
              <p className="mkt-slab-lead" style={{ marginTop: 10, textAlign: 'left' }}>
                {site.driverLead}
              </p>
              <div className="mkt-drivers-list">
                {site.driverBenefits.map((li, i) => (
                  <div key={i} className="mkt-drivers-list-item">
                    <span className="material-symbols-rounded" aria-hidden="true">{li.icon}</span>
                    <span>{li.text}</span>
                  </div>
                ))}
              </div>
              <Button
                variant="amber"
                size="lg"
                icon="local_shipping"
                onClick={() => navigate(driverPath)}
              >
                {isDriver ? 'Mes annonces' : site.driverAction}
              </Button>
            </div>
            <div className="mkt-drivers-sim">
              <h3>{site.simulationTitle}</h3>
              {site.simulation.map((trip, i) => (
                <div key={i} className="mkt-drivers-sim-row">
                  <span className="material-symbols-rounded" aria-hidden="true">sync_alt</span>
                  <div className="mkt-drivers-sim-body">
                    <div className="mkt-drivers-sim-route">{trip.from} → {trip.to}</div>
                    <div className="mkt-drivers-sim-sub">{trip.trips} colis disponible{trip.trips > 1 ? 's' : ''}</div>
                  </div>
                  <div className="mkt-drivers-sim-price">{trip.price.toLocaleString('fr-FR')} {site.simulationCurrency}</div>
                </div>
              ))}
              <div className="mkt-drivers-sim-total">
                <span>{site.simulationTotal}</span>
                <strong>{potential.toLocaleString('fr-FR')} {site.simulationCurrency}</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ===== PRICING ===== */}
      <section id="pricing" tabIndex={-1} className="mkt-slab mkt-slab--sunken">
        <div className="mkt-slab-inner">
          <div className="mkt-slab-head">
            <span className="mkt-slab-eyebrow">{site.pricingBadge}</span>
            <h2>{site.pricingTitle}</h2>
            <p className="mkt-slab-lead">
              {site.pricingLead}
            </p>
          </div>
          <div className="mkt-how-grid" style={{ maxWidth: 960, margin: '0 auto' }}>
            {site.pricing.map((p, i) => {
              const tone = CARD_TONE[p.tone]
              return (
                <article key={i} className="mkt-how-card">
                  <div className="mkt-how-card-icon" style={{ background: tone.bg, color: tone.fg }}>
                    <span className="material-symbols-rounded" aria-hidden="true">{p.icon}</span>
                  </div>
                  <div className="mkt-how-card-num" style={{ background: tone.bg, color: tone.fg }}>{String(i + 1).padStart(2, '0')}</div>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* ===== CTA BANNER ===== */}
      <section style={{ padding: 'clamp(16px, 4vw, 40px) clamp(16px, 4vw, 40px) clamp(56px, 7vw, 80px)' }}>
        <div className="mkt-cta">
          <h2>{site.ctaTitle}</h2>
          <p>
            {site.ctaLead}
          </p>
          <div className="mkt-cta-actions">
            <Button
              variant="amber"
              size="lg"
              icon="add_box"
              onClick={() => navigate(user ? homeForRole(user.role) : '/register')}
            >
              {user ? 'Accéder à mon espace' : site.registerAction}
            </Button>
            <Button
              variant="secondary"
              size="lg"
              icon="play_circle"
              onClick={() => navigate('/help')}
            >
              {site.helpAction}
            </Button>
          </div>
          <div style={{ marginTop: 20, display: 'flex', justifyContent: 'center' }}>
            <StoreBadges size="md" only="both" className="mkt-store-badges--on-dark" />
          </div>
        </div>
      </section>
    </MarketingLayout>
  )
}
