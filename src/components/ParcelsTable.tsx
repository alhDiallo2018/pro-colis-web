import { StatusBadge } from '@/ds'
import type { Parcel } from '@/lib/api/types'
import { formatFcfa, toStatusKey } from '@/lib/format'
import { useIsMobile } from '@/lib/useMediaQuery'

interface ParcelsTableProps {
  parcels: Parcel[]
  loading?: boolean
  onRowClick?: (parcel: Parcel) => void
  emptyHint?: string
}

const GRID = '128px 1fr 132px 110px 40px'

const cell: React.CSSProperties = { display: 'flex', alignItems: 'center', minWidth: 0 }

/** Route « départ → arrivée » partagée entre les rendus desktop et mobile. */
function ParcelRoute({ parcel: p, iconSize = 16 }: { parcel: Parcel; iconSize?: number }) {
  return (
    <>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {p.departureZoneName ?? p.departureGarageName ?? p.departureCity ?? '—'}
      </span>
      <span className="material-symbols-rounded" style={{ fontSize: iconSize, color: 'var(--text-faint)', flex: 'none' }}>
        arrow_right_alt
      </span>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {p.arrivalZoneName ?? p.arrivalGarageName ?? p.arrivalCity ?? '—'}
      </span>
    </>
  )
}

/** Compact recent-parcels table (tracking · route · status · price). */
export function ParcelsTable({ parcels, loading, onRowClick, emptyHint }: ParcelsTableProps) {
  const isMobile = useIsMobile()

  if (isMobile) {
    return (
      <div>
        {loading && <div style={{ padding: 16, color: 'var(--text-muted)', fontSize: 13.5 }}>Chargement…</div>}

        {!loading && parcels.length === 0 && (
          <div style={{ padding: 16, color: 'var(--text-muted)', fontSize: 13.5 }}>{emptyHint ?? 'Aucun colis.'}</div>
        )}

        {!loading &&
          parcels.map((p) => (
            <div
              key={p.id}
              onClick={onRowClick ? () => onRowClick(p) : undefined}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: '13px 16px',
                borderBottom: '1px solid var(--slate-100)',
                cursor: onRowClick ? 'pointer' : 'default',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 12.5, color: 'var(--text-strong)' }}>
                  {p.trackingNumber}
                </span>
                <StatusBadge status={toStatusKey(p.status)} size="sm" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, fontSize: 13, color: 'var(--text-body)', fontWeight: 500 }}>
                <ParcelRoute parcel={p} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 12.5 }}>
                <span style={{ color: 'var(--text-muted)' }}>Prix</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--teal-600)' }}>
                  {p.price != null ? formatFcfa(p.price) : '—'}
                </span>
              </div>
            </div>
          ))}
      </div>
    )
  }

  return (
    <div className="pc-table-scroll">
      <div style={{ minWidth: 560 }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: GRID,
          padding: '11px 18px',
          borderBottom: '1px solid var(--border-subtle)',
          fontFamily: 'var(--font-display)',
          fontWeight: 700,
          fontSize: 11,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: 'var(--text-faint)',
        }}
      >
        <span>Suivi</span>
        <span>Trajet</span>
        <span>Statut</span>
        <span>Prix</span>
        <span />
      </div>

      {loading && <div style={{ padding: 18, color: 'var(--text-muted)', fontSize: 13.5 }}>Chargement…</div>}

      {!loading && parcels.length === 0 && (
        <div style={{ padding: 18, color: 'var(--text-muted)', fontSize: 13.5 }}>{emptyHint ?? 'Aucun colis.'}</div>
      )}

      {!loading &&
        parcels.map((p) => (
          <div
            key={p.id}
            onClick={onRowClick ? () => onRowClick(p) : undefined}
            style={{
              display: 'grid',
              gridTemplateColumns: GRID,
              alignItems: 'center',
              padding: '13px 18px',
              borderBottom: '1px solid var(--slate-100)',
              cursor: onRowClick ? 'pointer' : 'default',
            }}
          >
            <span style={{ ...cell, fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 12.5, color: 'var(--text-strong)' }}>
              {p.trackingNumber}
            </span>
            <span style={{ ...cell, gap: 6, fontSize: 13.5, color: 'var(--text-body)', fontWeight: 500 }}>
              <ParcelRoute parcel={p} />
            </span>
            <span style={cell}>
              <StatusBadge status={toStatusKey(p.status)} size="sm" />
            </span>
            <span style={{ ...cell, fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 13.5, color: 'var(--teal-600)' }}>
              {p.price != null ? formatFcfa(p.price) : '—'}
            </span>
            <span style={{ ...cell, justifyContent: 'flex-end' }}>
              <span className="material-symbols-rounded" style={{ fontSize: 20, color: 'var(--text-faint)' }}>
                chevron_right
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
