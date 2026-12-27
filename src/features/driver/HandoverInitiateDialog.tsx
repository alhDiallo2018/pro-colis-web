import { usePwa } from '@/features/pwa/context'
import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Avatar, Badge, Button, Dialog, Input, Toast } from '@/ds'
import { QrCode } from '@/components/QrCode'
import { cancelHandover, findReceivingDriver, initiateHandover, listHandovers, searchReceivingDrivers, type DriverSuggestion } from '@/lib/api/handovers'
import type { Parcel } from '@/lib/api/types'
import { getContactsManager, isContactPickerCancellation, toRecipientContact } from '@/lib/contactPicker'
import { vehicleTypes } from '@/features/transport/domain'
import { loadRelayDrivers, saveRelayDriver, type RelayDriver } from '@/lib/relayDrivers'
import { useDebouncedValue } from '@/lib/useDebouncedValue'
import { useAuthStore } from '@/store/auth'

const digits = (value: string) => value.replace(/\D/g, '')
const STATUS = {
  available: { label: 'Disponible', tone: 'green', dot: 'online' },
  busy: { label: 'En livraison', tone: 'amber', dot: 'busy' },
  offline: { label: 'Hors ligne', tone: 'neutral', dot: 'offline' },
} as const

/** Avatar, nom, catégorie de véhicule et statut. Sans fiche, le nom suffit. */
function DriverRow({ name, card, favorite, note }: { name: string; card?: DriverSuggestion; favorite?: boolean; note?: string }) {
  const status = card && STATUS[card.driverStatus ?? 'offline']
  const vehicle = card && (vehicleTypes.find(type => type.value === card.vehicleType?.toLowerCase())?.label ?? card.vehicleType ?? 'Véhicule non renseigné')
  return <>
    <Avatar name={name} src={card?.profilePhoto ?? undefined} status={status?.dot} />
    <span style={{ flex: 1, minWidth: 0 }}>
      <strong style={{ display: 'block' }}>{name}
        {card?.isVerified && <span className="material-symbols-rounded" role="img" aria-label="Identité vérifiée" style={{ fontSize: 16, marginLeft: 4, verticalAlign: 'middle', color: 'var(--teal-600)' }}>verified</span>}
        {favorite && <span className="material-symbols-rounded" role="img" aria-label="Favori" style={{ fontSize: 16, marginLeft: 4, verticalAlign: 'middle', color: 'var(--amber-500)' }}>star</span>}
      </strong>
      {card && <small style={{ display: 'block', color: 'var(--text-muted)' }}>{vehicle} · numéro en …{card.phoneEnd}</small>}
      {note && <small style={{ display: 'block', color: 'var(--text-muted)' }}>{note}</small>}
    </span>
    {status && <Badge tone={status.tone}>{status.label}</Badge>}
  </>
}
const rowStyle = { display: 'flex', alignItems: 'center', gap: 12, minHeight: 60, padding: '8px 12px', textAlign: 'left', font: 'inherit', color: 'var(--text-strong)', background: 'var(--surface-card)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)' } as const

const isPhone = (value: string) => /^\+?\d{8,15}$/.test(value.replace(/[\s()-]/g, ''))

const OWN_NUMBER = 'C’est votre propre numéro. Indiquez celui du chauffeur qui prend le relais.'
/** Les 9 derniers chiffres suffisent : l'indicatif est souvent omis. */
function isOwnNumber(ownPhone: string | null | undefined, number: string) {
  const own = digits(ownPhone ?? '').slice(-9)
  return own.length === 9 && own === digits(number).slice(-9)
}

export function HandoverInitiateDialog({ parcel, onClose }: { parcel: Parcel; onClose: () => void }) {
  const qc = useQueryClient()
  const { online } = usePwa()
  const [phone, setPhone] = useState('')
  const userId = useAuthStore(state => state.user?.id)
  const ownPhone = useAuthStore(state => state.user?.phone)
  const [known, setKnown] = useState(() => loadRelayDrivers(userId))
  const [contactName, setContactName] = useState('')
  const [contactError, setContactError] = useState('')
  // Chauffeur choisi dans les suggestions : son compte est déjà vérifié.
  const [picked, setPicked] = useState<DriverSuggestion>()
  const [copyFailed, setCopyFailed] = useState(false)
  const queryKey = ['handovers', parcel.id]
  const list = useQuery({ queryKey, queryFn: () => listHandovers(parcel.id), refetchInterval: 12000, refetchOnWindowFocus: 'always', refetchOnMount: 'always', gcTime: 0 })
  const typed = phone.trim()
  const text = useDebouncedValue(typed, 300)
  const search = useQuery({
    queryKey: ['handover-drivers', parcel.id, text], queryFn: () => searchReceivingDrivers(parcel.id, { q: text }),
    enabled: online && text.length >= 2 && !picked, placeholderData: keepPreviousData, retry: false, gcTime: 60_000,
  })
  // Photo, véhicule et statut actuels des favoris et récents.
  const knownIds = known.map(d => d.id).sort()
  const cards = useQuery({
    queryKey: ['handover-drivers', parcel.id, knownIds], queryFn: () => searchReceivingDrivers(parcel.id, { ids: knownIds }),
    enabled: online && knownIds.length > 0, placeholderData: keepPreviousData, retry: false, gcTime: 60_000,
  })
  const verify = useMutation({ mutationFn: async (id: string) => {
    const [driver] = await searchReceivingDrivers(parcel.id, { ids: [id] })
    if (!driver) throw new Error('Ce chauffeur n’est plus actif sur SendProcolis.')
    return driver
  }, onSuccess: setPicked })
  const lookup = useMutation({ mutationFn: async (number: string) => {
    if (isOwnNumber(ownPhone, number)) throw new Error(OWN_NUMBER)
    return findReceivingDriver(parcel.id, number)
  } })
  const send = useMutation({
    mutationFn: (driver: { id: string; fullName: string }) => initiateHandover(parcel.id, { toDriverId: driver.id }),
    gcTime: 0, retry: false, networkMode: 'always',
    onSuccess: (_, driver) => { remember(driver, { usedAt: Date.now() }); void qc.invalidateQueries({ queryKey }) },
  })
  const cancel = useMutation({
    mutationFn: (id: string) => cancelHandover(parcel.id, id),
    networkMode: 'always',
    onSuccess: () => {
      send.reset()
      lookup.reset(); verify.reset()
      setPhone(''); setContactName(''); setPicked(undefined)
      void qc.invalidateQueries({ queryKey })
    },
  })
  const remember = (driver: { id: string; fullName: string }, change: { usedAt?: number; favorite?: boolean }) => setKnown(rows => {
    const old = rows.find(d => d.id === driver.id)
    return saveRelayDriver(userId, rows, { id: driver.id, name: driver.fullName, phone: isPhone(phone) ? phone.trim() : old?.phone ?? '', favorite: old?.favorite ?? false, usedAt: old?.usedAt ?? 0, ...change })
  })
  /** Un numéro choisi dans une liste est vérifié aussitôt par le serveur. */
  const choose = (raw: string, name = '') => {
    const number = raw.trim().replace(/^00/, '+')
    setPhone(number); setContactName(name); setContactError(''); setPicked(undefined); lookup.reset(); verify.reset(); send.reset()
    if (isPhone(number)) lookup.mutate(number)
    else setContactError('Ce contact n’a pas de numéro valide. Corrigez-le ou choisissez-en un autre.')
  }
  /** Un favori enregistré depuis une suggestion n'a pas de numéro complet. */
  const chooseKnown = (driver: RelayDriver) => driver.phone ? choose(driver.phone) : verify.mutate(driver.id)
  // Seuls certains navigateurs (Chrome sur Android) donnent accès aux contacts.
  const contacts = getContactsManager()
  const pickContact = async () => {
    if (!contacts) return
    try {
      const [entry] = await contacts.select(['name', 'tel'], { multiple: false })
      if (!entry) return
      const contact = toRecipientContact(entry)
      choose(contact.phone, contact.name)
    } catch (error) {
      if (!isContactPickerCancellation(error)) setContactError('Impossible d’ouvrir les contacts. Saisissez le numéro.')
    }
  }
  const issued = send.data
  const current = list.data?.find(item => item.id === issued?.handover.id)
  const done = current?.status === 'completed' || current?.status === 'cancelled'
  const pending = list.data?.find(item => item.status === 'pending_pickup') ?? (!done && issued?.handover)
  const valid = isPhone(phone)
  const driver = picked ?? lookup.data
  const found = typed.length >= 2 && !search.isError ? search.data ?? [] : []
  const cardOf = (id: string) => [picked, ...found, ...(cards.data ?? [])].find(card => card?.id === id)
  // Les chauffeurs déjà connus répondent sans attendre le serveur.
  const typedDigits = /^[+\d\s().-]+$/.test(typed) ? digits(typed) : ''
  const mine = known.filter(d => !typed || d.name.toLowerCase().includes(typed.toLowerCase())
    || (typedDigits && digits(d.phone).includes(typedDigits)) || found.some(card => card.id === d.id))
  const others = found.filter(card => !known.some(d => d.id === card.id))
  const answered = typed.length >= 2 && text === typed && search.isSuccess && !search.isPlaceholderData
  const isOwn = isPhone(phone) && isOwnNumber(ownPhone, phone)
  const checking = lookup.isPending || verify.isPending
  const favorite = known.some(d => d.id === driver?.id && d.favorite)
  const error = lookup.error || verify.error || send.error || cancel.error || list.error
  const close = () => {
    send.reset()
    void qc.invalidateQueries({ queryKey: ['driver', 'parcels'] })
    onClose()
  }

  return (
    <Dialog open onClose={close} title={'Transférer le colis ' + parcel.trackingNumber} icon="swap_horiz"
      actions={<Button variant="secondary" onClick={close} disabled={send.isPending}>Fermer</Button>}>
      <div style={{ display: 'grid', gap: 14, textAlign: 'left', overflowWrap: 'anywhere' }}>
        {!online && <p role="status">Connexion requise pour lancer ou annuler un transfert.</p>}
        {list.isLoading && <p role="status">Vérification du colis…</p>}
        {list.isError && <Button onClick={() => list.refetch()}>Réessayer</Button>}
        {done && <p role="status">{current.status === 'completed' ? 'Le nouveau chauffeur a confirmé la remise.' : 'Le transfert a été annulé.'}</p>}
        {online && !pending && !done && list.isSuccess && <>
          <p>Cherchez le chauffeur qui va prendre le relais. Vérifiez son nom avec lui avant de lui remettre le colis.</p>
          <Input label="Nom ou téléphone du chauffeur" type="search" icon="search" placeholder="Awa ou 77 000 00 00" autoComplete="off"
            value={picked ? picked.fullName : phone} maxLength={60} disabled={checking || send.isPending}
            onChange={e => { setPhone(e.target.value); setContactName(''); setContactError(''); setPicked(undefined); lookup.reset(); verify.reset(); send.reset() }} />
          {!driver ? <>
            {mine.length + others.length > 0 && <section aria-label={typed ? 'Chauffeurs' : 'Favoris et récents'} style={{ display: 'grid', gap: 8 }}>
              <strong>{typed ? 'Chauffeurs' : 'Favoris et récents'}</strong>
              {mine.map(d => <button key={d.id} type="button" disabled={checking} onClick={() => chooseKnown(d)} style={{ ...rowStyle, cursor: 'pointer' }}>
                <DriverRow name={cardOf(d.id)?.fullName ?? d.name} card={cardOf(d.id)} favorite={d.favorite} />
              </button>)}
              {others.map(card => <button key={card.id} type="button" disabled={checking} onClick={() => setPicked(card)} style={{ ...rowStyle, cursor: 'pointer' }}>
                <DriverRow name={card.fullName} card={card} />
              </button>)}
            </section>}
            {mine.length + others.length === 0 && typed.length >= 2 && <p role="status">{
              isOwn ? OWN_NUMBER
                : search.isError ? 'Suggestions indisponibles. Saisissez le numéro complet du chauffeur.'
                  : answered ? 'Aucun chauffeur actif ne correspond.' : 'Recherche…'
            }</p>}
            {valid && !isOwn && others.length === 0 && <Button icon="search" loading={lookup.isPending} disabled={checking}
              onClick={() => lookup.mutate(phone)}>Rechercher le chauffeur</Button>}
            {contacts && <Button variant="secondary" icon="contacts" disabled={checking} onClick={pickContact}>Choisir dans mes contacts</Button>}
            {contactError && <p role="alert">{contactError}</p>}
          </> : <>
            <div style={rowStyle}><DriverRow name={driver.fullName} card={cardOf(driver.id)} note={contactName ? `Dans vos contacts : ${contactName}` : undefined} /></div>
            <Button variant="ghost" icon="star" onClick={() => remember(driver, { favorite: !favorite })}>
              {favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}</Button>
            <Button icon="send" loading={send.isPending} disabled={send.isPending} onClick={() => send.mutate(driver)}>Lancer le transfert</Button>
          </>}
        </>}
        {pending && <>
          {issued?.pickupQrToken && issued.pickupPin && pending.id === issued.handover.id ? <>
            <p>Demandez à <strong>{driver?.fullName}</strong> de scanner le QR puis communiquez le code de remise à six chiffres.</p>
            <QrCode size={208} value={JSON.stringify({ v: 1, parcelId: parcel.id, handoverId: issued.handover.id, qrToken: issued.pickupQrToken })} />
            <strong style={{ textAlign: 'center', letterSpacing: 6, fontSize: 30, fontFamily: 'var(--font-mono)' }}>{issued.pickupPin}</strong>
            <details>
              <summary>Caméra indisponible</summary>
              <p>Le chauffeur peut aussi saisir ce code à la place du scan.</p>
              <code>{issued.pickupQrToken}</code>
              <Button variant="ghost" icon="content_copy" onClick={async () => {
                try { await navigator.clipboard.writeText(issued.pickupQrToken) } catch { setCopyFailed(true) }
              }}>Copier le code</Button>
              {copyFailed && <p>Sélectionnez le code pour le copier manuellement.</p>}
            </details>
            <small>Gardez cette fenêtre ouverte. Les deux codes disparaîtront à la fermeture.</small>
          </> : <p>Une remise est en attente. Si vous avez perdu les codes, annulez le transfert puis recommencez.</p>}
          <Button variant="danger" disabled={!online || cancel.isPending} loading={cancel.isPending} onClick={() => cancel.mutate(pending.id)}>Annuler le transfert</Button>
        </>}
        {error && <Toast tone="error" message={error.message} />}
      </div>
    </Dialog>
  )
}
