import { useBranding } from '@/lib/usePublicConfig'
import { Avatar, Icon } from '@/ds'
import { useLogout } from '@/features/auth/useAuth'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useAuthStore } from '@/store/auth'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useModalFocus } from '@/lib/useModalFocus'
import './dashboard.css'
import { SupportFAB } from '@/components/SupportFAB'
import { SupportAvailability } from '@/components/SupportAvailability'
import { SessionLock } from '@/features/pwa/SessionLock'

export interface NavItem {
  label: string
  icon: string
  to: string
  end?: boolean
  /** Clé i18n ; si fournie, prime sur `label`. Format `nav.*`. */
  labelKey?: string
}

export interface NavSection {
  heading?: string
  items: NavItem[]
  /** Clé i18n pour le heading. Si fournie, prime sur `heading`. Format `nav.*`. */
  headingKey?: string
}

export interface DashboardLayoutProps {
  /** Sidebar nav, optionally grouped into labelled sections (super admin). */
  nav: NavSection[]
  /** Sub-label under the user name in the sidebar footer (e.g. "Client · Douala"). */
  roleLabel: string
  /** Topbar right-side actions. */
  actions?: ReactNode
  /** Topbar banner slot (broadcast, announcement…). */
  banner?: ReactNode
  /** When on the index route, greet the user instead of showing the page title. */
  greetOnIndex?: boolean
}

export function DashboardLayout({ nav, roleLabel, actions, banner, greetOnIndex }: DashboardLayoutProps) {
  const { logoUrl, appName } = useBranding()
  const { t } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const logout = useLogout()
  const location = useLocation()
  const isMobile = useMediaQuery('(max-width: 900px)')
  const [open, setOpen] = useState(!isMobile)
  const menuRef = useRef<HTMLElement>(null)
  useModalFocus(isMobile && open, menuRef, () => setOpen(false))

  // Re-sync default open state when crossing the breakpoint…
  useEffect(() => setOpen(!isMobile), [isMobile])
  // …and close the drawer after navigating on mobile.
  useEffect(() => {
    if (isMobile) setOpen(false)
  }, [location.key, isMobile])

  const items = nav.flatMap((s) => s.items)
  // « Mes annonces » et « Importer des trajets » partagent le même chemin.
  // On privilégie la section exacte, puis la page et enfin son menu parent.
  const active = items.find(n => n.to === location.pathname + location.hash)
    ?? items.find(n => n.to === location.pathname)
    ?? items.find(n => !n.end && location.pathname.startsWith(n.to + '/'))
  const onIndex = items[0] && location.pathname === items[0].to
  const firstName = user?.fullName?.split(' ')[0] ?? ''
  const title = greetOnIndex && onIndex ? `Bonjour, ${firstName}` : active?.label ?? roleLabel

  const asideStyle: CSSProperties = {
    width: 244,
    flex: 'none',
    background: 'var(--slate-900)',
    color: '#fff',
    flexDirection: 'column',
    padding: '18px 14px',
    ...(isMobile
      ? {
          display: 'flex',
          position: 'fixed',
          top: 'env(safe-area-inset-top, 0px)',
          left: 'env(safe-area-inset-left, 0px)',
          height: 'calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))',
          zIndex: 45,
          transform: open ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.25s var(--ease-standard, ease)',
          boxShadow: open ? '2px 0 24px rgba(0,0,0,0.35)' : 'none',
        }
      : {
          display: open ? 'flex' : 'none',
          position: 'sticky',
          top: 0,
          height: '100dvh',
        }),
  }

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', background: 'var(--surface-page)', fontFamily: 'var(--font-body)' }}>
      <SessionLock />
      <a className="pc-skip-link" href="#main-content">Aller au contenu</a>
      {/* Mobile drawer backdrop */}
      {isMobile && open && (
        <div
          onClick={() => setOpen(false)}
          aria-hidden
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 44 }}
        />
      )}

      {/* Sidebar */}
      <aside id="dashboard-menu" ref={menuRef} tabIndex={-1} style={asideStyle}
        inert={isMobile && !open}
        aria-hidden={isMobile && !open ? true : undefined}
        role={isMobile && open ? "dialog" : undefined}
        aria-modal={isMobile && open ? true : undefined}
        aria-label="Menu principal"
      >
        {isMobile && <button className="pc-menu-close" onClick={() => setOpen(false)} aria-label="Fermer le menu"><Icon name="close" size={22} /> Fermer</button>}
        <Link
          to="/"
          aria-label={"Retour à l'accueil " + appName}
          style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px 18px', color: 'inherit', textDecoration: 'none' }}
        >
          <span style={{ width: 40, height: 40, borderRadius: 10, background: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
            <img src={logoUrl} alt="" style={{ width: 31, height: 31, objectFit: 'contain' }} />
          </span>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 17 }}>
            {appName === 'SendProColis'
              ? <>SEND<span style={{ color: 'var(--amber-400)' }}>PRO</span>COLIS</>
              : appName}
          </span>
        </Link>

        <nav aria-label="Navigation principale" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflowY: 'auto' }}>
          {nav.map((section, i) => {
            const heading = section.headingKey ? t(section.headingKey) : section.heading
            return (
            <div key={i}>
              {heading && (
                <div
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: 'rgba(255,255,255,0.65)',
                    padding: '14px 12px 6px',
                  }}
                >
                  {heading}
                </div>
              )}
              {section.items.map((n) => (
                <Link
                  key={n.to}
                  to={n.to}
                  aria-current={active === n ? 'page' : undefined}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    minHeight: 46,
                    padding: '0 12px',
                    marginBottom: 3,
                    borderRadius: 'var(--radius-sm)',
                    fontFamily: 'var(--font-display)',
                    fontWeight: 600,
                    fontSize: 14,
                    textDecoration: 'none',
                    color: active === n ? '#fff' : 'rgba(255,255,255,0.66)',
                    background: active === n ? 'var(--teal-600)' : 'transparent',
                  }}
                >
                  <Icon name={n.icon} size={21} fill={active === n} />
                  {n.labelKey ? t(n.labelKey) : n.label}
                </Link>
              ))}
            </div>
            )
          })}
        </nav>

        <div
          style={{
            marginTop: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 8px',
            borderTop: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <Avatar name={user?.fullName ?? ''} src={user?.profilePhoto ?? undefined} size="sm" status="online" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontWeight: 700,
                fontSize: 13.5,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {user?.fullName}
            </div>
            <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.55)' }}>{roleLabel}</div>
          </div>
          <button
            onClick={logout}
            aria-label="Se déconnecter"
            style={{ border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', padding: 10, minWidth: 44, minHeight: 44 }}
          >
            <span className="material-symbols-rounded" style={{ fontSize: 20 }}>
              logout
            </span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <div inert={isMobile && open} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header
          style={{
            height: 'var(--header-h)',
            flex: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: isMobile ? 10 : 16,
            padding: isMobile ? '0 14px' : '0 24px',
            background: 'var(--surface-card)',
            borderBottom: '1px solid var(--border-subtle)',
            position: 'sticky',
            top: 0,
            zIndex: 5,
          }}
        >
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? 'Réduire le menu' : 'Ouvrir le menu'}
            aria-expanded={open}
            aria-controls="dashboard-menu"
            style={{
              flex: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 44,
              height: 44,
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--surface-card)',
              color: 'var(--text-body)',
              cursor: 'pointer',
            }}
          >
            <Icon name={open && !isMobile ? 'menu_open' : 'menu'} size={22} />
          </button>
          <h1
            title={typeof title === 'string' ? title : undefined}
            style={{
              // Last line of defence: the title yields before the topbar can
              // push the page into a horizontal scroll.
              flex: '0 1 auto',
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontFamily: 'var(--font-display)',
              fontWeight: 800,
              fontSize: isMobile ? 17 : 20,
              color: 'var(--text-strong)',
              margin: 0,
            }}
          >
            {title}
          </h1>
          {actions && <div style={{ flex: 'none', marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>{actions}</div>}
        </header>

        {banner}
        <SupportAvailability />

        <main id="main-content" tabIndex={-1} style={{ flex: 1, overflowY: 'auto', padding: isMobile ? 16 : 24 }}>
          <div style={{ maxWidth: 1280, margin: '0 auto', width: '100%' }}>
            <Outlet />
          </div>
        </main>

        <SupportFAB />
      </div>
    </div>
  )
}
