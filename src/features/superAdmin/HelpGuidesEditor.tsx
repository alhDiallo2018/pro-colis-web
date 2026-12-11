import { useRef, useState } from 'react'
import { Button, Input, Select, Switch, Textarea } from '@/ds'
import { api } from '@/lib/api/client'
import { uploadHelpAudio } from '@/lib/api/uploads'

type Guide = {
  id: string
  language: 'fr' | 'wo'
  title: string
  text: string
  audioUrl: string | null
  published: boolean
}

function parseGuides(raw: string): Guide[] {
  try {
    const v = JSON.parse(raw)
    if (!Array.isArray(v)) return []
    return v.map((g, i) => ({
      id: String(g?.id ?? i),
      language: g?.language === 'wo' ? 'wo' : 'fr',
      title: String(g?.title ?? ''),
      text: String(g?.text ?? ''),
      audioUrl: typeof g?.audioUrl === 'string' ? g.audioUrl : null,
      published: Boolean(g?.published),
    }))
  } catch {
    return []
  }
}

interface Props {
  value: string
  onChange: (next: string) => void
  error?: string
}

export function HelpGuidesEditor({ value, onChange, error }: Props) {
  const guides = parseGuides(value)

  const commit = (next: Guide[]) => onChange(JSON.stringify(next, null, 2))

  const update = (i: number, patch: Partial<Guide>) => {
    const next = [...guides]
    next[i] = { ...next[i], ...patch }
    commit(next)
  }

  const add = () =>
    commit([
      ...guides,
      {
        id: crypto.randomUUID(),
        language: 'fr',
        title: '',
        text: '',
        audioUrl: null,
        published: false,
      },
    ])

  const remove = (i: number) => commit(guides.filter((_, idx) => idx !== i))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>
          Guides audio ({guides.length})
        </span>
        <Button variant="secondary" icon="add" onClick={add}>
          Ajouter un guide
        </Button>
      </div>

      {guides.length === 0 && (
        <p style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', margin: '4px 0' }}>
          Aucun guide. Cliquez sur « Ajouter un guide » pour commencer.
        </p>
      )}

      {guides.map((guide, i) => (
        <GuideRow
          key={guide.id}
          index={i}
          guide={guide}
          onChange={(patch) => update(i, patch)}
          onRemove={() => remove(i)}
        />
      ))}

      {error && (
        <span style={{ color: 'var(--color-danger)', fontSize: 12 }}>{error}</span>
      )}
    </div>
  )
}

interface GuideRowProps {
  index: number
  guide: Guide
  onChange: (patch: Partial<Guide>) => void
  onRemove: () => void
}

function GuideRow({ index, guide, onChange, onRemove }: GuideRowProps) {
  const [uploading, setUploading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const mediaRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const resolvedAudioUrl = guide.audioUrl
    ? new URL(
        guide.audioUrl,
        new URL(api.defaults.baseURL ?? '/api/v1', window.location.origin),
      ).href
    : null

  const handleFile = async (file: File) => {
    setUploading(true)
    setUploadError(null)
    try {
      const url = await uploadHelpAudio(file)
      onChange({ audioUrl: url })
    } catch {
      setUploadError("Échec de l'upload. Vérifiez le format (mp3, m4a, webm, wav).")
    } finally {
      setUploading(false)
    }
  }

  const startRecording = async () => {
    setUploadError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4'
      const ext = mimeType === 'audio/webm' ? '.webm' : '.m4a'
      const recorder = new MediaRecorder(stream, { mimeType })
      chunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        setRecording(false)
        const blob = new Blob(chunksRef.current, { type: mimeType })
        await handleFile(new File([blob], `guide-${index + 1}${ext}`, { type: mimeType }))
      }
      recorder.start()
      mediaRef.current = recorder
      setRecording(true)
    } catch {
      setUploadError('Accès microphone refusé.')
    }
  }

  const stopRecording = () => mediaRef.current?.stop()

  return (
    <div
      style={{
        border: '1px solid var(--border-subtle)',
        borderRadius: 8,
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        background: 'var(--surface-raised)',
      }}
    >
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 20 }}>#{index + 1}</span>
        <Select
          label="Langue"
          value={guide.language}
          onChange={(e) => onChange({ language: e.target.value as 'fr' | 'wo' })}
          options={[
            { value: 'fr', label: 'Français' },
            { value: 'wo', label: 'Wolof' },
          ]}
        />
        <Switch
          label="Publié"
          checked={guide.published}
          onChange={(v) => onChange({ published: v })}
        />
        <div style={{ marginLeft: 'auto' }}>
          <Button variant="ghost" icon="delete" tone="danger" onClick={onRemove}>
            Supprimer
          </Button>
        </div>
      </div>

      <Input
        label="Titre"
        value={guide.title}
        onChange={(e) => onChange({ title: e.target.value })}
        placeholder="Envoyer un colis"
      />

      <Textarea
        label="Texte"
        value={guide.text}
        onChange={(e) => onChange({ text: e.target.value })}
        rows={3}
        placeholder="Renseignez le destinataire et le trajet…"
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>Audio</span>

        {resolvedAudioUrl && (
          <audio controls preload="none" src={resolvedAudioUrl} style={{ width: '100%' }} />
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleFile(f)
              e.target.value = ''
            }}
          />
          <Button
            variant="secondary"
            icon="upload_file"
            loading={uploading && !recording}
            onClick={() => fileInputRef.current?.click()}
          >
            Uploader un fichier
          </Button>
          <Button
            variant={recording ? 'danger' : 'secondary'}
            icon={recording ? 'stop' : 'mic'}
            loading={uploading && !recording}
            onClick={recording ? stopRecording : () => void startRecording()}
          >
            {recording ? 'Arrêter' : 'Enregistrer en direct'}
          </Button>
          {guide.audioUrl && !recording && (
            <Button variant="ghost" icon="delete" onClick={() => onChange({ audioUrl: null })}>
              Retirer audio
            </Button>
          )}
        </div>

        {recording && (
          <span style={{ color: 'var(--color-warning)', fontSize: 12 }}>
            Enregistrement en cours… Cliquez sur « Arrêter » pour terminer et sauvegarder.
          </span>
        )}
        {uploadError && (
          <span style={{ color: 'var(--color-danger)', fontSize: 12 }}>{uploadError}</span>
        )}
      </div>
    </div>
  )
}
