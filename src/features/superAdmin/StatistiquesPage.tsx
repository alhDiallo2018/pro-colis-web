import { Button, StatBox, Toast } from '@/ds'
import { Panel } from '@/components/Panel'
import { usePlatformStats } from '../shared/profile/hooks'
import { formatFcfa } from '@/lib/format'

const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric', timeZone: 'Africa/Dakar' })

export function StatistiquesPage() {
  const query = usePlatformStats()
  const stats = query.data
  const months = stats?.monthly ?? []
  // Les deux échelles sont indépendantes. Les valeurs exactes restent lisibles
  // sur mobile et un mois à zéro ne produit aucune barre.
  const maxParcels = Math.max(1, ...months.map(m => m.parcels))
  const maxAmount = Math.max(1, ...months.map(m => m.amount))
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14 }
  return (
    <div className="cm-detail-page">
      <div className="cm-page-head">
        <div className="cm-page-head-body">
          <h1>Statistiques</h1>
          <p className="cm-page-head-sub">Activité de la plateforme, toutes zones confondues</p>
        </div>
        <Button variant="secondary" icon="refresh" loading={query.isFetching} onClick={() => void query.refetch()}>Actualiser</Button>
      </div>
      {query.isError && <Toast tone="error" message={query.error.message} />}
      <div style={grid}>
        <StatBox icon="package_2" tone="primary" value={stats?.totalParcels ?? '—'} label="Total des colis" />
        <StatBox icon="task_alt" tone="green" value={stats?.parcelsByStatus ? stats.parcelsByStatus.delivered ?? 0 : '—'} label="Livrés" />
        <StatBox icon="local_shipping" tone="teal" value={stats?.parcelsInTransit ?? '—'} label="En transit" />
        <StatBox icon="cancel" tone="amber" value={stats?.parcelsByStatus ? stats.parcelsByStatus.cancelled ?? 0 : '—'} label="Annulés" />
      </div>
      <Panel title="Activité des 12 derniers mois">
        {months.length ? <>
          <p style={{ marginTop: 0, color: 'var(--text-muted)', fontSize: 13 }}>
            Colis créés et paiements validés. Le mois en cours est partiel.
          </p>
          <table style={{ width: '100%', fontSize: 13, fontVariantNumeric: 'tabular-nums', textAlign: 'right', borderSpacing: '6px 10px' }}>
            <thead><tr>
              <th scope="col" style={{ textAlign: 'left' }}>Mois</th>
              <th scope="col">Colis</th>
              <th scope="col">Paiements</th>
            </tr></thead>
            <tbody>
              {months.slice().reverse().map(m => <tr key={m.month}>
                <th scope="row" style={{ textAlign: 'left', fontWeight: 600 }}>
                  {monthLabel.format(new Date(m.month + '-01T00:00:00Z'))}
                </th>
                <td style={{ width: '27%' }}>{m.parcels}
                  <Meter value={m.parcels / maxParcels} color="var(--teal-600)" />
                </td>
                <td style={{ width: '42%', overflowWrap: 'anywhere' }}>{formatFcfa(m.amount)}
                  <Meter value={m.amount / maxAmount} color="var(--amber-500)" />
                </td>
              </tr>)}
            </tbody>
          </table>
        </> : <span>{query.isLoading ? 'Chargement…' : 'Historique mensuel indisponible.'}</span>}
      </Panel>
      <div style={grid}>
        <StatBox icon="group" value={stats?.totalClients ?? '—'} label="Clients actifs" />
        <StatBox icon="directions_car" value={stats?.totalDrivers ?? '—'} label="Chauffeurs actifs" />
        <StatBox icon="garage" value={stats?.totalZones ?? '—'} label="Zones" />
        <StatBox icon="payments" tone="green" value={stats ? formatFcfa(stats.totalRevenue) : '—'} label="Paiements validés au total" />
      </div>
    </div>
  )
}

function Meter({ value, color }: { value: number; color: string }) {
  return <div aria-hidden style={{ marginTop: 4, height: 4, background: 'var(--slate-100)', borderRadius: 4 }}>
    <div style={{ width: value * 100 + '%', height: '100%', background: color, borderRadius: 4 }} />
  </div>
}
