import { Switch } from '@/ds'
import { useAuthStore } from '@/store/auth'
import { useUpdateDriverStatus } from './hooks'

/** Driver availability pill in the topbar, wired to the real driverStatus. */
export function AvailabilityToggle() {
  const status = useAuthStore((s) => s.user?.driverStatus)
  const update = useUpdateDriverStatus()
  const available = status === 'available'

  return (
    <div
      className="pc-availability"
      title={available ? 'Disponible' : 'Indisponible'}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 9,
        background: available ? 'var(--green-50)' : 'var(--surface-sunken)',
        borderRadius: 'var(--radius-pill)',
      }}
    >
      <span className="pc-topbar-cta-label" style={{ width: 9, height: 9, borderRadius: '50%', background: available ? 'var(--green-500)' : 'var(--slate-400)' }} />
      {/* Sur téléphone, l'interrupteur suffit : le texte chassait le titre et la cloche de l'en-tête. */}
      <span className="pc-topbar-cta-label" style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 13, color: available ? 'var(--green-700)' : 'var(--text-muted)' }}>
        {available ? 'Disponible' : 'Indisponible'}
      </span>
      <Switch aria-label="Disponibilité pour de nouvelles livraisons" checked={available} disabled={update.isPending} onChange={(c) => update.mutate(c ? 'available' : 'offline')} />
    </div>
  )
}
