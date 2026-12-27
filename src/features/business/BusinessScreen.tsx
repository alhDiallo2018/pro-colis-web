import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Input, Toast } from '@/ds'
import { useAuthStore } from '@/store/auth'
import { api } from '@/lib/api/client'
import { formatFcfa } from '@/lib/format'
import { MembershipCard } from './Membership'
import { hasProfessional, useBusinessProfile, type ProfileResponse, type Profile } from './profile'
import './business.css'

interface Stats {
  volumeTotal: number
  volumeDelivered: number
  volumeInProgress: number
  volumeCancelled: number
  totalBilled: number
  averageCost: number | null
  slaOnTimePercent: number | null
  topDestinations: { zoneId: string; name: string; count: number }[]
}
interface Invoice { id: string; number: string; amount: number; parcelCount: number }

export default function BusinessScreen() {
  const query = useBusinessProfile()
  const profile = query.data?.profile
  if (!query.data) return query.isError || query.isPaused
    ? <Button onClick={() => query.refetch()}>Connexion requise · Réessayer</Button>
    : <p role="status">Vérification du compte…</p>
  return <div className="business-page">
    <header>
      <small>Compte professionnel</small>
      <h1>{profile?.companyName ?? 'Passer à un compte professionnel'}</h1>
      {!profile && <p>Conservez vos colis et vos coordonnées. Vous pourrez importer plusieurs envois, organiser des lots, télécharger vos relevés et connecter votre boutique.</p>}
    </header>
    {query.data.membership && <MembershipCard membership={query.data.membership} approved={profile?.status === 'approved'} />}
    {profile?.status === 'approved' ? (hasProfessional(query.data) ? <Dashboard owner={profile.userId} /> :
      !query.data.membership && <Button onClick={() => query.refetch()}>Revérifier mon accès</Button>) :
      profile?.status === 'pending' ? <Card><div className="business-stack">
        <h2>Demande en cours d’examen</h2>
        <p>Demande envoyée le {new Date(profile.submittedAt).toLocaleDateString('fr-FR')}. Vous recevrez une notification après examen. Vos envois habituels restent accessibles.</p>
        <Link to="/client/colis">Voir mes colis</Link>
      </div></Card> :
        <Application previous={profile} manual={query.data.requireApproval || !!profile} />}
  </div>
}

function Application({ previous, manual }: { previous?: Profile | null; manual: boolean }) {
  const user = useAuthStore(s => s.user)
  const qc = useQueryClient()
  const [companyName, company] = useState(previous?.companyName ?? '')
  const [contactEmail, email] = useState(previous?.contactEmail ?? user?.email ?? '')
  const [address, location] = useState(previous?.address ?? '')
  const [registrationNumber, registration] = useState(previous?.registrationNumber ?? '')
  const submit = useMutation({
    networkMode: 'always',
    mutationFn: async () => (await api.post<ProfileResponse>('/business-shipper/profile',
      { companyName, contactEmail, address, registrationNumber })).data,
    onSuccess: data => {
      qc.setQueryData(['business-profile', user?.id], data)
      void qc.invalidateQueries({ queryKey: ['business-profile'] })
    },
  })
  return <Card><form className="business-stack" onSubmit={e => { e.preventDefault(); submit.mutate() }}>
    {previous && <Toast tone="error" message={'Demande à corriger. ' + previous.reviewNote} />}
    <h2>Informations de l’entreprise</h2>
    <div className="business-grid">
      <Input label="Nom de l’entreprise" required minLength={2} maxLength={140} value={companyName} onChange={e => company(e.target.value)} />
      <Input label="E-mail professionnel" required type="email" maxLength={254} value={contactEmail} onChange={e => email(e.target.value)} />
      <Input label="Adresse de l’entreprise" required minLength={4} maxLength={300} value={address} onChange={e => location(e.target.value)} />
      <Input label="NINEA ou registre de commerce (facultatif)" maxLength={80} value={registrationNumber} onChange={e => registration(e.target.value)} />
    </div>
    <p>{manual ? 'Un administrateur examinera votre demande.' : 'Votre dossier sera validé dès l’envoi.'}</p>
    {submit.error && <Toast tone="error" message={submit.error.message} />}
    <div><Button type="submit" icon="business" disabled={submit.isPending} loading={submit.isPending}>
      {manual ? 'Envoyer ma demande' : 'Valider mon dossier'}
    </Button></div>
  </form></Card>
}

function Dashboard({ owner }: { owner: string }) {
  const [days, setDays] = useState(30)
  const report = useQuery({
    queryKey: ['business', owner, 'dashboard', days],
    queryFn: async () => (await api.get<{ stats: Stats }>('/business-shipper/dashboard',
      { params: { from: new Date(Date.now() - days * 86400000).toISOString() } })).data.stats,
  })
  const invoices = useQuery({
    queryKey: ['business', owner, 'invoices'],
    queryFn: async () => (await api.get<{ invoices: Invoice[] }>('/business-shipper/invoices')).data.invoices,
  })
  const download = useMutation({
    networkMode: 'always', gcTime: 0,
    mutationFn: async (invoice: Invoice) => {
      // Le PDF exige une session. Ne jamais mettre le jeton du client dans une URL.
      const { data } = await api.get<Blob>('/business-shipper/invoices/' + invoice.id + '/pdf', { responseType: 'blob' })
      const anchor = document.createElement('a')
      anchor.href = URL.createObjectURL(data)
      anchor.download = invoice.number + '.pdf'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(anchor.href), 30000)
    },
  })
  const stats = report.data
  return <>
    <nav className="business-actions" aria-label="Outils professionnels">
      <Link to="/client/lots">Gérer les lots</Link><Link to="/client/outils">Importer un CSV ou Excel</Link>
      <Link to="/client/api-keys">Connecter ma boutique</Link>
    </nav>
    <Card><div className="business-stack">
      <div className="business-row"><h2>Envois créés</h2>
        <select className="business-select" aria-label="Période" value={days} onChange={e => setDays(Number(e.target.value))}>
          {[7, 30, 90, 365].map(d => <option value={d} key={d}>{d} derniers jours</option>)}
        </select>
      </div>
      {report.isLoading && <p>Chargement des statistiques…</p>}
      {report.isError && <Button onClick={() => report.refetch()}>Recharger les statistiques</Button>}
      {stats && <>
        <div className="business-stats">
          <div><small>Colis</small><strong>{stats.volumeTotal}</strong></div>
          <div><small>En cours</small><strong>{stats.volumeInProgress}</strong></div>
          <div><small>Livrés</small><strong>{stats.volumeDelivered}</strong></div>
          <div><small>Montant livré</small><strong>{formatFcfa(stats.totalBilled)}</strong></div>
        </div>
        <div className="business-line business-actions">
          <span>Annulés · {stats.volumeCancelled}</span>
          {stats.averageCost != null && <span>Coût moyen · {formatFcfa(stats.averageCost)}</span>}
          {stats.slaOnTimePercent != null && <span>À l’heure · {stats.slaOnTimePercent} %</span>}
        </div>
        {!!stats.topDestinations.length && <p>Principales destinations · {stats.topDestinations.map(d => d.name + ' (' + d.count + ')').join(' · ')}</p>}
      </>}
    </div></Card>
    <Card><div className="business-stack">
      <h2>Relevés mensuels</h2>
      <p>Ces relevés regroupent vos livraisons par mois de livraison, indépendamment de la période sélectionnée.</p>
      {invoices.isError && <Button onClick={() => invoices.refetch()}>Recharger les relevés</Button>}
      {invoices.isLoading && <p>Chargement…</p>}
      {invoices.data?.length === 0 && <p>Votre premier relevé sera disponible après une livraison.</p>}
      {invoices.data?.map(row => <div className="business-row business-line" key={row.id}>
        <div><strong>{row.number}</strong><p>{row.parcelCount} colis · {formatFcfa(row.amount)}</p></div>
        <Button icon="download" variant="secondary" disabled={download.isPending} onClick={() => download.mutate(row)}>Télécharger le PDF</Button>
      </div>)}
      {download.error && <Toast tone="error" message="Le téléchargement a échoué. Réessayez en ligne." />}
    </div></Card>
  </>
}
