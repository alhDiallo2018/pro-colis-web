import { ImportExamples } from '@/components/Examples'
import { api } from '@/lib/api/client'
import { useRef, useState } from 'react'
import { Button, Dialog, Icon, Toast, Select } from '@/ds'
import { useZones } from './hooks'
import { bulkCreate, type BulkCreateRowResult, type BulkParcelPayload } from '@/lib/api/parcels'
import { queryClient } from '@/lib/queryClient'

interface ParsedRow {
  lineNumber: number
  receiverName: string
  receiverPhone: string
  description: string
  weightKg: number
  receiverEmail?: string
  receiverAddress?: string
  parseError?: string
}

interface Outcome {
  row: ParsedRow
  success: boolean
  message?: string
}

const EXAMPLE_CSV = 'Nom;Téléphone;Description;Poids;Adresse;Email\nAwa Exemple;+221770000001;Boîte de livres;2.5;Mermoz, Dakar;awa@example.com\nMoussa Exemple;+221770000002;Deux chemises;0.75;Ouakam, Dakar;'

// Les mêmes contrôles s'appliquent à Excel et au CSV, y compris les
// guillemets, les accents et les téléphones qui commencent par +221.
export async function previewBulkFile(file: File): Promise<ParsedRow[]> {
  const form = new FormData()
  form.append('file', file, file.name.replace(/\.txt$/i, '.csv'))
  const { data } = await api.post<{
    errors: { line: number; message: string }[]
    drafts: { line: number; data: Pick<BulkParcelPayload, 'receiverName' | 'receiverPhone' | 'description' | 'weight' | 'receiverAddress' | 'receiverEmail'> }[]
  }>('/experience/imports/preview?mode=bulk', form)
  if (data.errors.length) throw new Error(data.errors.map(e => 'Ligne ' + e.line + ' — ' + e.message).join(' • '))
  return data.drafts.map(({ line, data: row }) => ({
    lineNumber: line, receiverName: row.receiverName, receiverPhone: row.receiverPhone,
    description: row.description, weightKg: row.weight,
    receiverAddress: row.receiverAddress || undefined, receiverEmail: row.receiverEmail || undefined,
  }))
}

export function CsvBulkImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [fileName, setFileName] = useState<string | null>(null)
  const [preview, setPreview] = useState<ParsedRow[]>([])
  const [outcomes, setOutcomes] = useState<Outcome[]>([])
  const [reading, setReading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const zones = useZones()
  const options = (zones.data ?? []).map(zone => ({ value: zone.id, label: zone.name }))
  const [departure, setDeparture] = useState('')
  const [arrival, setArrival] = useState('')
  // Une même ligne garde sa clé en cas de réponse perdue, jusqu'au changement de fichier.
  const requestIds = useRef(new Map<number, string>())
  const validRows = preview.filter((r) => !r.parseError)
  // Le modèle peut être prévisualisé librement. Une ligne de démonstration
  // restée dans le lot ne doit pas déclencher une livraison réelle.
  const exampleLeft = validRows.some(row => ['Awa Exemple', 'Moussa Exemple'].includes(row.receiverName))
  const invalidCount = preview.length - validRows.length
  const successes = outcomes.filter((o) => o.success).length
  const failures = outcomes.filter((o) => !o.success).length

  const reset = () => {
    setFileName(null)
    setPreview([])
    setOutcomes([])
    setError('')
    setNotice('')
  }

  const handleFile = async (file: File) => {
    reset()
    setReading(true)
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('Fichier limité à 2 Mo.')
      const rows = await previewBulkFile(file)
      if (rows.length > 200) throw new Error('Maximum 200 lignes par import.')
      requestIds.current = new Map(rows.map(row => [row.lineNumber, crypto.randomUUID()]))
      setFileName(file.name)
      setPreview(rows)
      setOutcomes([])
      setError('')
      setNotice('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lecture impossible')
    } finally {
      setReading(false)
    }
  }

  const upload = async () => {
    if (exampleLeft || !departure || !arrival || arrival === departure || !validRows.length || uploading) return
    setUploading(true)
    setError('')
    const payloads: BulkParcelPayload[] = validRows.map((r) => ({
      requestId: requestIds.current.get(r.lineNumber)!,
      departureZoneId: departure, arrivalZoneId: arrival, isFreeForBidding: true,
      receiverName: r.receiverName,
      receiverPhone: r.receiverPhone,
      description: r.description,
      weight: r.weightKg,
      ...(r.receiverEmail ? { receiverEmail: r.receiverEmail } : {}),
      ...(r.receiverAddress ? { receiverAddress: r.receiverAddress } : {}),
    }))

    try {
      const bulk = await bulkCreate(payloads)
      const next: Outcome[] = validRows.map((row, i) => {
        const r: BulkCreateRowResult | undefined = bulk.results[i]
        return {
          row,
          success: r?.success === true,
          message: r?.message ?? (r?.success ? 'Importé' : 'Réponse serveur incomplète'),
        }
      })
      setOutcomes(next)
      setNotice(`${bulk.createdCount} importé(s) · ${bulk.failedCount} échec(s)`)
      void queryClient.invalidateQueries({ queryKey: ['client', 'parcels'] })
      void queryClient.invalidateQueries({ queryKey: ['business'] })
    } catch (e) {
      // Une erreur réseau ne prouve pas que le serveur n’a rien enregistré.
      setError(e instanceof Error ? e.message : 'Import impossible. Réessayez sans changer de fichier.')
    } finally {
      setUploading(false)
    }
  }

  const copyExample = async () => {
    try {
      await navigator.clipboard.writeText(EXAMPLE_CSV)
      setNotice('Exemple copié dans le presse-papiers.')
    } catch {
      setError('Copie impossible — copiez manuellement.')
    }
  }

  if (!open) return null

  return (
    <Dialog
      open
      onClose={() => { if (!uploading) onClose() }}
      icon="upload_file"
      iconTone="primary"
      title="Import groupé"
      style={{ maxWidth: 680 }}
      actions={
        <>
          <Button variant="secondary" onClick={onClose} disabled={uploading}>
            Fermer
          </Button>
          <Button icon="cloud_upload" disabled={exampleLeft || !departure || !arrival || departure === arrival || !validRows.length || uploading || !!outcomes.length} loading={uploading} onClick={upload}>
            {uploading ? `Import en cours… ${outcomes.length}/${validRows.length}` : `Importer ${validRows.length} colis`}
          </Button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'left' }}>
        <Select label="Zone de départ" value={departure} options={options} disabled={uploading} placeholder="Choisir une zone" onChange={e => setDeparture(e.target.value)} />
        <Select label="Zone d’arrivée" value={arrival} options={options.filter(o => o.value !== departure)} disabled={uploading} placeholder="Choisir une zone" onChange={e => setArrival(e.target.value)} />
        {zones.isError && <Button variant="ghost" onClick={() => zones.refetch()}>Recharger les zones</Button>}
        <p>Les lignes valides seront publiées sur ce trajet et ouvertes aux offres des chauffeurs.</p>
        <ImportExamples kind="colis" limit={200} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt,.xlsx,text/csv,text/plain"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleFile(file)
              e.target.value = ''
            }}
          />
          <Button variant="secondary" icon="upload_file" onClick={() => fileInputRef.current?.click()} disabled={uploading || reading} loading={reading}>
            {fileName ? 'Changer de fichier' : 'Choisir un fichier'}
          </Button>
          <Button variant="ghost" size="sm" icon="content_copy" onClick={copyExample}>
            Copier un exemple
          </Button>
          {preview.length > 0 && !uploading && (
            <Button variant="ghost" size="sm" icon="refresh" onClick={reset}>
              Réinitialiser
            </Button>
          )}
        </div>

        {fileName && (
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
            {fileName} · {preview.length} ligne(s) ({validRows.length} valides, {invalidCount} à corriger)
          </div>
        )}

        {exampleLeft && <Toast tone="warning" message="Remplacez les destinataires d’exemple avant l’envoi, puis chargez à nouveau le fichier." />}
        {error && <Toast tone="error" message={error} />}
        {notice && !error && <Toast tone="info" message={notice} />}

        <div style={{ maxHeight: 320, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {preview.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 28, color: 'var(--text-muted)', gap: 6 }}>
              <Icon name="description" size={32} />
              <span style={{ fontSize: 'var(--fs-sm)', textAlign: 'center' }}>
                Choisissez un fichier Excel ou CSV pour prévisualiser les colis.
              </span>
            </div>
          ) : (
            preview.map((row, i) => {
              const outcome = outcomes[i]
              const state = outcome ? (outcome.success ? 'ok' : 'err') : row.parseError ? 'invalid' : 'pending'
              const bg = state === 'ok' ? 'rgba(16, 185, 129, 0.08)' : state === 'err' || state === 'invalid' ? 'rgba(239, 68, 68, 0.08)' : 'var(--surface-sunken)'
              const toneColor = state === 'ok' ? 'var(--green-700)' : state === 'err' || state === 'invalid' ? 'var(--red-600)' : 'var(--text-muted)'
              const icon = state === 'ok' ? 'check_circle' : state === 'err' || state === 'invalid' ? 'error' : 'pending'
              const label = outcome
                ? (outcome.success ? 'Importé' : outcome.message ?? 'Échec')
                : row.parseError ?? `${row.weightKg.toLocaleString("fr-FR", { maximumFractionDigits: 6 })} kg`
              return (
                <div
                  key={`${row.lineNumber}-${i}`}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, borderRadius: 'var(--radius-sm)', background: bg }}
                >
                  <Icon name={icon} size={18} style={{ color: toneColor }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 'var(--fs-sm)' }}>
                      {row.parseError ? `Ligne ${row.lineNumber}` : `${row.receiverName} · ${row.receiverPhone}`}
                    </div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: toneColor }}>{label}</div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {outcomes.length > 0 && (
          <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, color: failures === 0 ? 'var(--green-700)' : 'var(--text-body)' }}>
            ✓ {successes} importé{successes > 1 ? 's' : ''} · ✗ {failures} échec{failures > 1 ? 's' : ''}
          </div>
        )}
      </div>
    </Dialog>
  )
}
