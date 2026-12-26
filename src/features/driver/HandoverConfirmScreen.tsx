import { usePwa } from '@/features/pwa/context'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Input, Toast } from '@/ds'
import { useAuthStore } from '@/store/auth'
import { confirmHandover, incomingHandovers, type IncomingHandover } from '@/lib/api/handovers'
import { TransferScanner } from './TransferScanner'

export function HandoverConfirmScreen() {
  const { online } = usePwa()
  const [params, setParams] = useSearchParams()
  const id = params.get('handoverId')
  const userId = useAuthStore(s => s.user?.id)
  const [received, setReceived] = useState('')
  const incoming = useQuery({
    queryKey: ['handovers', 'incoming', userId], queryFn: incomingHandovers,
    refetchInterval: 15000, refetchOnMount: 'always', refetchOnWindowFocus: 'always', gcTime: 0,
  })
  const rows = incoming.data ?? []
  const selected = id ? rows.find(row => row.id === id) : rows.length === 1 ? rows[0] : undefined
  return <div className="cm-detail-page" style={{ maxWidth: 600 }}>
    <header className="cm-page-head"><div className="cm-page-head-body">
      <h1>Recevoir un colis</h1>
      <p className="cm-page-head-sub">Un autre chauffeur vous confie un colis en cours de livraison. Vérifiez le numéro sur le colis avant de confirmer la remise.</p>
    </div></header>
    {received && <Card><Toast tone="success" message={'Le colis ' + received + ' rejoint vos missions.'} /><Link to="/driver/missions">Voir mes missions</Link></Card>}
    {!online && <p role="status">Reconnectez-vous pour vérifier les transferts et confirmer la remise.</p>}
    {incoming.isLoading && <p role="status">Recherche des transferts…</p>}
    {incoming.isError && <Toast tone="error" message="Impossible de vérifier les transferts. Vérifiez votre connexion." />}
    {incoming.isSuccess && !rows.length && !received && <Card>
      <h2>Aucun colis en attente</h2><p>Le chauffeur qui vous remet le colis doit d’abord sélectionner votre numéro de téléphone depuis ses missions.</p>
    </Card>}
    {id && !selected && incoming.isSuccess && !received && <p>Ce transfert n’est plus disponible.</p>}
    {!received && !selected && rows.map(row => <Button key={row.id} variant="secondary" icon="package_2"
      onClick={() => setParams({ handoverId: row.id })}>{row.parcel.trackingNumber} · {row.fromDriver.fullName}</Button>)}
    {online && selected && !received && <Receipt key={selected.id} transfer={selected} onDone={() => {
      setReceived(selected.parcel.trackingNumber)
      setParams({}, { replace: true })
    }} />}
    {received ? <Button onClick={() => setReceived('')}>Voir les transferts en attente</Button>
      : selected && rows.length > 1 ? <Button variant="ghost" onClick={() => setParams({})}>Changer de colis</Button>
        : <Button variant="ghost" icon="refresh" onClick={() => incoming.refetch()}>Actualiser</Button>}
  </div>
}

// Le composant est recréé à chaque changement de colis pour effacer les deux preuves.
function Receipt({ transfer, onDone }: { transfer: IncomingHandover; onDone: () => void }) {
  const qc = useQueryClient()
  const [scanning, setScanning] = useState(false)
  const [manual, setManual] = useState(false)
  const [pin, setPin] = useState('')
  const [qrToken, setToken] = useState('')
  // Quitter le scanner dès que la PWA passe à l’arrière-plan, sans perdre le PIN.
  useEffect(() => {
    if (!scanning) return
    const hide = () => { if (document.hidden) setScanning(false) }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [scanning])
  const onRead = useCallback((token: string) => { setToken(token); setScanning(false) }, [])
  const confirm = useMutation({
    mutationFn: () => confirmHandover(transfer.parcelId, transfer.id, { pin, qrToken }),
    retry: false, networkMode: 'always', gcTime: 0,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['driver', 'parcels'] })
      void qc.invalidateQueries({ queryKey: ['handovers'] })
      onDone()
    },
  })
  return <Card><div style={{ display: 'grid', gap: 14 }}>
    <strong>{transfer.parcel.trackingNumber} · {transfer.fromDriver.fullName}</strong>
    {scanning ? <TransferScanner transfer={transfer} onRead={onRead} onClose={() => setScanning(false)} /> : <>
      {manual ? <Input label="Code de remplacement du QR" autoComplete="off" value={qrToken}
        onChange={e => setToken(e.target.value.trim())} maxLength={32} />
        : qrToken ? <p role="status">QR reconnu pour ce colis.</p> : null}
      <Button variant="secondary" icon="qr_code_scanner" onClick={() => { setToken(''); setManual(false); setScanning(true) }}>
        {qrToken ? 'Scanner de nouveau' : 'Scanner le QR du chauffeur'}
      </Button>
      {!manual && !qrToken && <Button variant="ghost" onClick={() => setManual(true)}>Saisir le code sans caméra</Button>}
      <Input label="Code de remise à 6 chiffres" value={pin} inputMode="numeric" autoComplete="off" placeholder="000000"
        maxLength={6} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} />
      <small>Demandez ce code au chauffeur. Gardez votre PIN personnel confidentiel.</small>
      {confirm.error && <Toast tone="error" message={confirm.error.message} />}
      <Button disabled={confirm.isPending || pin.length !== 6 || !/^[\w-]{32}$/.test(qrToken)}
        loading={confirm.isPending} onClick={() => confirm.mutate()}>Confirmer la réception du colis</Button>
    </>}
  </div></Card>
}
