import { LineImport } from './LineImport'
import { GarageSearchSelect } from '@/components/GarageSearchSelect'
import { useZones } from '@/features/client/hooks'
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Button, Dialog, Icon, Input, Select, Toast } from '@/ds'
import { QueryState } from '@/components/QueryState'
import {
  createLine,
  deleteLine,
  listLines,
  updateLine,
  type CreateLinePayload,
  type ShuttleLine,
  type ShuttleLineStop,
  type TransitDirection,
  type TransitOperatorKind,
} from '@/lib/api/shuttle-operator'
import { ApiError } from '@/lib/api/client'

const OPERATOR_OPTIONS: { value: TransitOperatorKind; label: string }[] = [
  { value: 'ddd', label: 'DDD' },
  { value: 'aftu', label: 'AFTU' },
]
const DIRECTION_OPTIONS: { value: TransitDirection; label: string }[] = [
  { value: 'aller', label: 'Aller' },
  { value: 'retour', label: 'Retour' },
]

interface FormState {
  operator: TransitOperatorKind
  number: string
  direction: TransitDirection
  name: string
  origin: string
  destination: string
  stops: ShuttleLineStop[]
}

function emptyForm(): FormState {
  return {
    operator: 'ddd',
    number: '',
    direction: 'aller',
    name: '',
    origin: '',
    destination: '',
    stops: [
      { order: 1, zoneId: '', label: '' },
      { order: 2, zoneId: '', label: '' },
    ],
  }
}

// Le retour est un brouillon indépendant. Des rues à sens unique peuvent
// imposer des arrêts différents, donc l'opérateur confirme toujours la liste.
export function oppositeForm(line: ShuttleLine): FormState {
  return {
    operator: line.operator,
    number: line.number,
    direction: line.direction === 'aller' ? 'retour' : 'aller',
    name: (line.destination + ' → ' + line.origin).slice(0, 120),
    origin: line.destination,
    destination: line.origin,
    stops: [...line.stops].sort((a, b) => b.order - a.order)
      .map(({ label, zoneId }, index) => ({ label, zoneId, order: index + 1 })),
  }
}

export function ShuttleLinesPage() {
  const qc = useQueryClient()
  const query = useQuery({ queryKey: ['shuttle-operator', 'lines'], queryFn: listLines })
  const [editing, setEditing] = useState<{ initial: ShuttleLine | null; opposite?: ShuttleLine } | null>(null)
  const [error, setError] = useState('')
  const lines = query.data ?? []

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['transit-lines'] })
    void qc.invalidateQueries({ queryKey: ['shuttle-operator', 'lines'] })
    void qc.invalidateQueries({ queryKey: ['shuttle-operator', 'overview'] })
    void qc.invalidateQueries({ queryKey: ['shuttle-operator', 'schedules'] })
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: { id: string | null; data: CreateLinePayload }) => {
      if (payload.id) return updateLine(payload.id, payload.data)
      return createLine(payload.data)
    },
    onSuccess: () => { invalidate(); setEditing(null); setError('') },
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Enregistrement impossible'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteLine(id),
    onSuccess: invalidate,
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Suppression impossible'),
  })

  return (
    <div className="cm-detail-page" style={{ maxWidth: 1040 }}>
      <div className="cm-page-head">
        <div className="cm-page-head-body">
          <h1>Lignes de transit</h1>
          <p className="cm-page-head-sub">Lignes rattachées à votre espace opérateur.</p>
        </div>
        <Button icon="add" onClick={() => { setEditing({ initial: null }); setError('') }}>Nouvelle ligne</Button>
      </div>

      <LineImport refresh={invalidate} />
      {!editing && error && <Toast tone="error" message={error} />}

      <QueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        isEmpty={lines.length === 0}
        emptyTitle="Aucune ligne"
        emptyMessage="Créez votre première ligne de transit pour la rendre disponible aux chauffeurs."
        onRetry={() => query.refetch()}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {lines.map((line) => (
            <div
              key={line.id}
              style={{
                padding: 14,
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                background: 'var(--surface-card)',
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                flexWrap: 'wrap',
              }}
            >
              <Badge tone="neutral">{line.operator.toUpperCase()}</Badge>
              <code style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>#{line.number}</code>
              <div style={{ flex: '1 1 170px', minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{line.name}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>
                  <Icon name="place" size={13} /> {line.origin} → {line.destination} · {line.direction}
                  {' · '}
                  {line.stops.length} arrêt{line.stops.length > 1 ? 's' : ''}
                </div>
              </div>
              {line.stops.length >= 2 && !lines.some(other => other.operator === line.operator &&
                other.number.toLowerCase() === line.number.toLowerCase() && other.direction !== line.direction) && (
                <Button size="sm" variant="secondary" icon="swap_horiz" onClick={() => {
                  setEditing({ initial: null, opposite: line })
                  setError('')
                }}>{line.direction === 'aller' ? 'Préparer le retour' : 'Préparer l’aller'}</Button>
              )}
              <Button size="sm" variant="ghost" icon="edit" onClick={() => { setEditing({ initial: line }); setError('') }}>Modifier</Button>
              <Button size="sm" variant="ghost" icon="delete" onClick={() => {
                if (window.confirm(`Supprimer la ligne « ${line.name} » ? Les horaires associés seront également supprimés.`)) {
                  deleteMutation.mutate(line.id)
                }
              }} loading={deleteMutation.isPending}>Supprimer</Button>
            </div>
          ))}
        </div>
      </QueryState>

      {editing && (
        <LineDialog
          initial={editing.initial}
          opposite={editing.opposite}
          error={error}
          saving={saveMutation.isPending}
          onClose={() => setEditing(null)}
          onSave={(data) => saveMutation.mutate({ id: editing.initial?.id ?? null, data })}
        />
      )}
    </div>
  )
}

function LineDialog({
  initial,
  opposite,
  error,
  onClose,
  onSave,
  saving,
}: {
  initial: ShuttleLine | null
  opposite?: ShuttleLine
  error: string
  onClose: () => void
  onSave: (payload: CreateLinePayload) => void
  saving: boolean
}) {
  const [form, setForm] = useState<FormState>(() => {
    if (opposite) return oppositeForm(opposite)
    if (!initial) return emptyForm()
    return {
      operator: initial.operator,
      number: initial.number,
      direction: initial.direction,
      name: initial.name,
      origin: initial.origin,
      destination: initial.destination,
      stops: initial.stops.length >= 2
        ? initial.stops.map((s) => ({ ...s }))
        : [{ order: 1, zoneId: '', label: '' }, { order: 2, zoneId: '', label: '' }],
    }
  })

  const invalid = useMemo(() => {
    if (!form.number.trim() || !form.name.trim() || !form.origin.trim() || !form.destination.trim()) return true
    if (form.stops.length < 2) return true
    return form.stops.some((s) => !s.label.trim() || !s.zoneId.trim())
  }, [form])

  const zones = useZones()
  const setStop = (i: number, patch: Partial<ShuttleLineStop>) => {
    setForm((f) => ({ ...f, stops: f.stops.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) }))
  }
  const addStop = () => {
    setForm((f) => ({ ...f, stops: [...f.stops, { order: f.stops.length + 1, zoneId: '', label: '' }] }))
  }
  const removeStop = (i: number) => {
    setForm((f) => ({
      ...f,
      stops: f.stops.filter((_, idx) => idx !== i).map((s, idx) => ({ ...s, order: idx + 1 })),
    }))
  }

  const submit = () => {
    if (invalid || saving) return
    onSave({
      operator: form.operator,
      number: form.number.trim(),
      direction: form.direction,
      name: form.name.trim(),
      origin: form.origin.trim(),
      destination: form.destination.trim(),
      stops: form.stops.map((s, i) => ({ order: i + 1, label: s.label.trim(), zoneId: s.zoneId.trim() })),
    })
  }

  return (
    <Dialog
      open
      onClose={onClose}
      icon="route"
      iconTone="primary"
      title={initial ? `Modifier ${initial.name}` : 'Nouvelle ligne'}
      style={{ maxWidth: 640 }}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Annuler</Button>
          <Button icon="save" onClick={submit} disabled={invalid} loading={saving}>Enregistrer</Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {opposite && <p>Les arrêts ont été inversés. Vérifiez les arrêts et les terminus dans ce sens avant d’enregistrer.</p>}
        {error && <Toast tone="error" message={error} />}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
          <Select label="Opérateur" value={form.operator} onChange={(e) => setForm((f) => ({ ...f, operator: e.target.value as TransitOperatorKind }))} options={OPERATOR_OPTIONS} disabled={!!initial} />
          <Input label="Numéro" value={form.number} mono onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))} />
          <Select label="Sens" value={form.direction} onChange={(e) => setForm((f) => ({ ...f, direction: e.target.value as TransitDirection }))} options={DIRECTION_OPTIONS} />
        </div>
        <Input label="Nom public" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Input label="Origine" value={form.origin} onChange={(e) => setForm((f) => ({ ...f, origin: e.target.value }))} />
          <Input label="Destination" value={form.destination} onChange={(e) => setForm((f) => ({ ...f, destination: e.target.value }))} />
        </div>

        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <div style={{ fontWeight: 700, fontSize: 'var(--fs-sm)' }}>Arrêts ({form.stops.length})</div>
            <Button variant="ghost" size="sm" icon="add" onClick={addStop}>Ajouter</Button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {form.stops.map((s, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '32px 1fr 1fr 32px', gap: 8, alignItems: 'center' }}>
                <span style={{ color: 'var(--text-muted)', textAlign: 'center' }}>{i + 1}</span>
                <Input placeholder="Libellé arrêt" value={s.label} onChange={(e) => setStop(i, { label: e.target.value })} />
                <GarageSearchSelect label="Zone de l’arrêt" value={s.zoneId} zones={zones.data ?? []}
                  onChange={id => setStop(i, {zoneId:id, label: zones.data?.find(z => z.id === id)?.name || s.label})} />
                <Button
                  variant="ghost"
                  size="sm"
                  icon="delete"
                  disabled={form.stops.length <= 2}
                  onClick={() => removeStop(i)}
                >{' '}</Button>
              </div>
            ))}
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-xs)', marginTop: 4 }}>
            Choisissez au moins deux arrêts parmi les zones disponibles.
          </div>
        </div>
      </div>
    </Dialog>
  )
}
