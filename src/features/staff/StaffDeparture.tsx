import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Dialog, Icon, Input, Toast } from '@/ds'
import { CreateAnnonceDialog } from '@/features/driver/CreateAnnonceDialog'
import { vehicleTypes } from '@/features/transport/domain'
import { departureDrivers, type DepartureDriver } from '@/lib/api/advertisements'
import type { User } from '@/lib/api/types'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { scopeKey } from './api'

export function StaffDeparture({ actor, close, published }: {
  actor: User; close: () => void; published: (name: string) => void
}) {
  const [search, setSearch] = useState('')
  const [owner, setOwner] = useState<DepartureDriver>()
  const q = useDebouncedValue(search.trim(), 250)
  const drivers = useQuery({
    queryKey: ['departure-drivers', ...scopeKey(actor), q],
    queryFn: () => departureDrivers(q),
    enabled: !owner,
  })
  if (owner) return <CreateAnnonceDialog open owner={owner} onClose={close} onPublished={() => published(owner.fullName)} />
  return <Dialog open onClose={close} title="Nouveau départ" icon="route">
    <div className="staff-form">
      <Input label="Chauffeur ou voyageur GP" icon="search" placeholder="Nom ou téléphone"
        value={search} onChange={e => setSearch(e.target.value)} />
      <small>Choisissez le véhicule du trajet. La ligne, les arrêts et les kilos disponibles seront enregistrés sur le compte du chauffeur.</small>
      {drivers.isError ? <Toast tone="error" message={drivers.error.message} />
        : drivers.isLoading || search.trim() !== q ? 'Recherche…'
        : !drivers.data?.length ? <p>Aucun chauffeur avec un véhicule disponible dans votre périmètre.</p>
        : drivers.data.map(d => <button key={d.vehicle.id} type="button" className="departure-driver" onClick={() => setOwner(d)}>
          <Icon name={d.vehicle.serviceType === 'gp' ? 'luggage' : d.vehicle.serviceType === 'shuttle' ? 'directions_bus' : 'local_shipping'} />
          <span><strong>{d.fullName}</strong>
            <small>{[d.phone, d.garageName].filter(Boolean).join(' · ')}</small>
            <small>{vehicleTypes.find(t => t.value === d.vehicle.type)?.label ?? d.vehicle.type} · {d.vehicle.model}</small>
          </span>
          <Icon name="chevron_right" />
        </button>)}
    </div>
  </Dialog>
}
