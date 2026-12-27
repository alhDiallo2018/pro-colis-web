import { useState } from 'react'
import { Button, Select, Toast } from '@/ds'
import { ImportExamples } from '@/components/Examples'
import { api } from '@/lib/api/client'

type Row = { number: string; origin: string; destination: string; existing: boolean; stops?: { name: string; offsetMinutes: number }[] }
export function LineImport({ refresh }: { refresh: () => void }) {
  const [operator, setOperator] = useState('ddd')
  const [direction, setDirection] = useState('aller')
  const [file, setFile] = useState<File>()
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const count = rows.filter(row => !row.existing).length

  // Ne jamais confirmer sous un autre réseau ou dans l'autre sens que l'aperçu.
  const clear = () => { setRows([]); setFile(undefined); setError(''); setMessage('') }
  async function send(input: File, preview: boolean) {
    if (preview) clear()
    setBusy(true)
    setError('')
    try {
      if (input.size > 128 * 1024) throw new Error('La limite est de 128 Ko.')
      const form = new FormData()
      form.append('file', input)
      const { data } = await api.post<{ templates: Row[] }>('/shuttle-operator/lines/import' +
        (preview ? '/preview' : ''), form, { params: { operator, direction } })
      if (preview) { setFile(input); setRows(data.templates) }
      else {
        clear()
        setMessage(data.templates.filter(r => !r.existing).length + ' ligne(s) créée(s). Les lignes existantes sont inchangées.')
        refresh()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import impossible.')
    } finally { setBusy(false) }
  }

  return <details className="transport-panel">
    <summary>Importer des lignes Excel ou CSV</summary>
    <ImportExamples kind="navettes" limit={50} />
    <p>Utilisez un seul réseau et un seul sens par fichier. Les numéros déjà présents seront ignorés.</p>
    <div className="pc-field-pair">
      <Select label="Réseau" value={operator} disabled={busy} options={[{value:'ddd',label:'Dakar Dem Dikk'}, {value:'aftu',label:'AFTU / Tata'}]}
        onChange={e => { clear(); setOperator(e.target.value) }} />
      <Select label="Sens" value={direction} disabled={busy} options={[{value:'aller',label:'Aller'},{value:'retour',label:'Retour'}]}
        onChange={e => { clear(); setDirection(e.target.value) }} />
    </div>
    <input type="file" aria-label="Fichier des lignes" accept=".xlsx,.csv" disabled={busy} onChange={e => {
      const next = e.target.files?.[0]
      e.target.value = ''
      if (next) void send(next, true)
    }} />
    {file && <p>{file.name}</p>}
    {rows.map(row => <details key={row.number}>
      <summary>{row.number} · {row.origin} → {row.destination} · {row.existing ? 'Déjà enregistrée' : 'Nouvelle ligne'}</summary>
      {row.stops?.map(s => <div key={s.name}>{s.name} · +{s.offsetMinutes} min</div>)}
    </details>)}
    {file && count > 0 && <Button loading={busy} onClick={() => void send(file,false)}>Enregistrer {count} ligne(s)</Button>}
    {message && <Toast message={message} />}
    {error && <Toast tone="error" message={error} />}
  </details>
}
