import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HomeBanner, HomeButton, HomeDue, HomeError, HomeLoading, HomePage, HomeRow } from '@/components/home/HomeBlocks'
import { Button, Dialog, Toast } from '@/ds'
import type { SupportTicket, TicketStatus } from '@/lib/api/support-roles'
import { isTicketLate, techniqueHome, ticketDue } from '@/lib/supportHome'
import { useAuthStore } from '@/store/auth'
import { useIncidents } from '../observability/hooks'
import { useSupportTechniqueStats, useTickets, useUpdateTicket } from './hooks'
import { REQUESTER_ROLE_LABEL } from './labels'

/** Accueil du support technique : le ticket le plus urgent et son action. */
export function TechniqueHome() {
  const navigate = useNavigate()
  const me = useAuthStore((s) => s.user?.id)
  const tickets = useTickets({ limit: 100 })
  const incidents = useIncidents(false)
  const stats = useSupportTechniqueStats()
  const update = useUpdateTicket()
  const [resolving, setResolving] = useState<SupportTicket | null>(null)
  const [message, setMessage] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(null)

  const home = techniqueHome(tickets.data?.tickets ?? [], incidents.data ?? [], me)
  const { next, major, others, otherIncidents, waitingClient } = home
  const goTickets = () => navigate('/support-admin/tickets')
  const goIncidents = () => navigate('/support-admin/incidents')
  const goMessages = () => navigate('/support-admin/conversations')

  const setStatus = async (ticket: SupportTicket, status: TicketStatus) => {
    setMessage(null)
    try {
      const updated = await update.mutateAsync({ ticketId: ticket.id, payload: { status } })
      // Un collègue a pu le prendre entre-temps : le serveur le lui laisse alors.
      const taken = status === 'in_progress' && updated?.assigneeId && updated.assigneeId !== me
      setMessage(taken
        ? { tone: 'info', text: `${ticket.reference} est déjà suivi par ${updated.assigneeName ?? 'un collègue'}.` }
        : { tone: 'success', text: `${ticket.reference} ${status === 'resolved' ? 'résolu' : 'pris en charge'}.` })
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Le ticket n’a pas pu être mis à jour. Réessayez.' })
    }
  }

  const panel = () => {
    // Une panne ne doit pas laisser croire que la file est vide.
    if (!tickets.data) {
      return tickets.isError
        ? <HomeError title="Tickets indisponibles" onRetry={() => { void tickets.refetch(); void incidents.refetch() }} />
        : <HomeLoading>Chargement des tickets…</HomeLoading>
    }
    if (!next) {
      const resolved = stats.data?.resolvedToday ?? 0
      return (
        <div className="home-panel">
          <h2>Aucun ticket à traiter</h2>
          <p>{resolved > 0 ? `${resolved} ticket${resolved > 1 ? 's résolus' : ' résolu'} aujourd’hui.` : 'Les nouvelles demandes s’afficheront ici.'}</p>
          <div className="home-actions"><HomeButton kind="panel" icon="forum" onClick={goMessages}>Ouvrir la messagerie</HomeButton></div>
        </div>
      )
    }
    const mine = next.status === 'in_progress'
    const due = ticketDue(next)
    const role = next.requesterRole && (REQUESTER_ROLE_LABEL[next.requesterRole] ?? next.requesterRole).toLowerCase()
    const requester = [next.requesterName, role].filter(Boolean).join(', ')
    return (
      <div className="home-panel">
        <h2>{next.subject || next.reference}</h2>
        {requester && <p>{requester}</p>}
        {next.body?.trim() && <p className="home-excerpt">{next.body.trim()}</p>}
        {due && <HomeDue late={isTicketLate(next)}>{due}</HomeDue>}
        <div className="home-actions">
          <HomeButton kind="panel" icon={mine ? 'check' : undefined} loading={update.isPending} onClick={() => (mine ? setResolving(next) : void setStatus(next, 'in_progress'))}>
            {mine ? 'Marquer résolu' : 'Prendre en charge'}
          </HomeButton>
          {others > 0 && <HomeButton kind="outline" onClick={goTickets}>{others > 1 ? `Voir les ${others} autres tickets` : 'Voir l’autre ticket'}</HomeButton>}
        </div>
      </div>
    )
  }

  return (
    <>
      <HomePage
        tone="technique"
        label="Accueil support technique"
        main={
          <>
            {major && (
              <HomeBanner urgent title={major.title} detail={major.impactedUsers > 0 ? `Incident majeur, ${major.impactedUsers} personne${major.impactedUsers > 1 ? 's' : ''}` : 'Incident majeur'} action="Voir" onClick={goIncidents} />
            )}
            {panel()}
            {message && <div role="status"><Toast tone={message.tone} message={message.text} onClose={() => setMessage(null)} /></div>}
          </>
        }
        aside={
          <div className="home-list">
            {waitingClient > 0 && <HomeRow icon="hourglass_bottom" tone="pending" title={`${waitingClient} ticket${waitingClient > 1 ? 's' : ''} en attente`} detail="Réponse du client attendue" onClick={goTickets} />}
            {otherIncidents.length > 0 && <HomeRow icon="bug_report" tone="pending" title={`${otherIncidents.length} incident${otherIncidents.length > 1 ? 's' : ''} en cours`} detail={otherIncidents[0].title} onClick={goIncidents} />}
            {otherIncidents.length === 0 && !major && !next && incidents.data && <HomeRow icon="check" tone="delivered" title="Plateforme sans incident" detail="Aucune panne signalée" onClick={goIncidents} />}
            {/* Sans ticket, la messagerie est déjà le bouton principal. */}
            {(next || !tickets.data) && <HomeRow icon="forum" tone="confirmed" title="Messagerie support" detail="Conversations avec les utilisateurs" onClick={goMessages} />}
            <HomeRow icon="contact_support" tone="delivered" title="Mes assistances" detail="Noter une aide rendue" onClick={() => navigate('/support-admin/assistances')} />
          </div>
        }
      />
      <Dialog
        open={resolving !== null}
        title="Marquer ce ticket résolu ?"
        icon="check"
        onClose={() => setResolving(null)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setResolving(null)}>Annuler</Button>
            <Button onClick={() => { if (resolving) void setStatus(resolving, 'resolved'); setResolving(null) }}>Marquer résolu</Button>
          </>
        }
      >
        <p style={{ margin: 0, textAlign: 'center' }}>Une notification sera envoyée à {resolving?.requesterName || 'la personne concernée'}.</p>
      </Dialog>
    </>
  )
}
