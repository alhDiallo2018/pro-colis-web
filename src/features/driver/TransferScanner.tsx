import { useEffect, useRef, useState } from 'react'
import { Button } from '@/ds'
import { readTransferCode, type IncomingHandover } from '@/lib/api/handovers'

export function TransferScanner({ transfer, onRead, onClose }: {
  transfer: IncomingHandover; onRead: (value: string) => void; onClose: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [message, setMessage] = useState('Placez le QR du chauffeur dans le cadre.')
  const { id, parcelId } = transfer

  useEffect(() => {
    let stopped = false
    let timer: number | undefined
    let stream: MediaStream | undefined
    const preview = video.current!
    const stop = () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach(track => track.stop())
      preview.srcObject = null
    }

    // Le flux reste sur l’appareil. Limiter le décodage à cinq images par seconde.
    async function start() {
      try {
        const { default: decode } = await import('jsqr')
        if (stopped) return
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (stopped) { stream.getTracks().forEach(track => track.stop()); return }
        preview.srcObject = stream
        await preview.play()
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!
        const scan = () => {
          if (stopped) return
          if (preview.readyState >= 2 && preview.videoWidth) {
            const ratio = Math.min(1, 800 / Math.max(preview.videoWidth, preview.videoHeight))
            canvas.width = Math.round(preview.videoWidth * ratio)
            canvas.height = Math.round(preview.videoHeight * ratio)
            ctx.drawImage(preview, 0, 0, canvas.width, canvas.height)
            const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
            const qr = decode(frame.data, frame.width, frame.height)
            if (qr) {
              const token = readTransferCode(qr.data, { id, parcelId })
              if (token) { stop(); onRead(token); return }
              setMessage('Ce QR ne correspond pas au colis sélectionné.')
            }
          }
          timer = window.setTimeout(scan, 200)
        }
        scan()
      } catch {
        if (!stopped) {
          stop()
          setMessage('Caméra indisponible. Autorisez-la en HTTPS ou saisissez le code manuellement.')
        }
      }
    }
    void start()
    return stop
  }, [id, parcelId, onRead])
  return <div>
    <video ref={video} muted playsInline aria-label="Lecture du QR" style={{ width: '100%', maxHeight: '36vh', borderRadius: 12 }} />
    <p role="status">{message}</p>
    <Button variant="ghost" onClick={onClose}>Fermer la caméra</Button>
  </div>
}
