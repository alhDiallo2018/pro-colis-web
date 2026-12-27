import { useState } from 'react'
import { Select, Toast } from '@/ds'
import { getTransitDraft, type TransitLineSummary } from '@/lib/api/transit'
import { TransitLinePicker } from './TransitLinePicker'
import type { Stop } from './domain'
import './transit.css'

export type CatalogueRoute = {
  line: TransitLineSummary
  stops: Stop[]
  estimated: boolean
  first: number
  last: number
}

// Les horaires restent relatifs au premier arrêt desservi. Un départ en
// milieu de ligne doit toujours débuter à zéro, sans décaler les tronçons.
export function section(route: CatalogueRoute) {
  const start = route.stops[route.first].offsetMinutes
  return route.stops.slice(route.first, route.last + 1)
    .map(s => ({ ...s, offsetMinutes: s.offsetMinutes - start }))
}

export function CatalogueDeparture({ route, change, loading }: {
  route?: CatalogueRoute
  change: (next?: CatalogueRoute) => void
  loading: (v: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function pick(line: TransitLineSummary | null) {
    if (!line) { change(); return }
    setBusy(true)
    loading(true)
    setError('')
    try {
      const draft = await getTransitDraft(line.id)
      const stops = draft.itinerary.stops
      if (stops.length < 2) throw new Error('La ligne doit avoir au moins deux arrêts.')
      change({ line, stops, estimated: draft.estimated !== false, first: 0, last: stops.length - 1 })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement de la ligne impossible.')
    } finally {
      loading(false)
      setBusy(false)
    }
  }
  const options = route?.stops.map((s, i) => ({ value: String(i), label: s.name || 'Arrêt ' + (i + 1) })) ?? []
  return <>
    <strong>Reprendre une ligne DDD ou Tata</strong>
    {busy ? <p role="status">Chargement des arrêts…</p>
      : <TransitLinePicker value={route?.line ?? null} onChange={pick} />}
    {error && <Toast tone="error" message={error} />}
    {route && <>
      <div className="pc-field-pair" style={{ gap: 12 }}>
        <Select label="Monter à" value={String(route.first)} options={options.slice(0, route.last)}
          onChange={e => change({ ...route, first: Number(e.target.value) })} />
        <Select label="Descendre à" value={String(route.last)} options={options.slice(route.first+1)}
          onChange={e => change({ ...route, last: Number(e.target.value) })} />
      </div>
      <details className="transport-panel">
        <summary>{route.last - route.first + 1} arrêts · {route.estimated ? 'Durées estimées' : 'Horaires de la ligne'}</summary>
        <ol>{section(route).map((s,i) => <li key={i}>{s.name} · +{s.offsetMinutes} min</li>)}</ol>
      </details>
      {route.last - route.first >= 40 && <Toast tone="warning" message="Choisissez un tronçon de 40 arrêts maximum." />}
    </>}
  </>
}
