import { useEffect, useState } from 'react'
import { Badge, Button } from '@/ds'
import { readImage, type IdentityVerification, type Side } from '@/lib/api/identity'

export function DocumentStatus({ row }: { row?: IdentityVerification }) {
  if (!row) return <Badge>À fournir</Badge>
  if (row.needsInfo) return <Badge tone="amber">Complément demandé</Badge>
  if (row.status === 'rejected') return <Badge tone="red">Refusée</Badge>
  if (!row.complete) return <Badge tone="amber">Incomplète</Badge>
  if (row.status === 'approved') return <Badge tone="green">Approuvée</Badge>
  return <Badge tone="primary">En attente</Badge>
}

export function DocumentImage({
  row,
  side,
  onReady,
}: {
  row: IdentityVerification
  side: Side
  onReady?: () => void
}) {
  const [src, setSrc] = useState('')
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  const label = row.documentType === 'vehicle_photo' ? 'Photo' : side === 'front' ? 'Recto' : 'Verso'

  useEffect(() => {
    // Les aperçus restent en mémoire uniquement pendant l'affichage de la pièce.
    const controller = new AbortController()
    let url = ''
    setError(false)
    setSrc('')
    readImage(row, side, controller.signal)
      .then((blob) => {
        if (!controller.signal.aborted) {
          url = URL.createObjectURL(blob)
          setSrc(url)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true)
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [row, side, attempt])

  if (error)
    return (
      <Button size="sm" variant="ghost" onClick={() => retry((n) => n + 1)}>
        Réessayer
      </Button>
    )
  if (!src) return <span role="status">Chargement…</span>
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" aria-label={'Agrandir ' + label + ' · ' + row.label}>
      <img
        src={src}
        alt={label}
        onLoad={onReady}
        onError={() => setError(true)}
        style={{
          width: '100%',
          display: 'block',
          height: 154,
          objectFit: 'contain',
          borderRadius: 'var(--radius-md)',
          background: 'var(--surface-sunken)',
        }}
      />
    </a>
  )
}
