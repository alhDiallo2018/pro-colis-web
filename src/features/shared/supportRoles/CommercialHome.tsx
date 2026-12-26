import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HomeButton, HomeDue, HomeError, HomeLoading, HomePage, HomeRow } from '@/components/home/HomeBlocks'
import { Button, Dialog, Input, Toast } from '@/ds'
import type { CommercialLead, LeadPayload } from '@/lib/api/support-roles'
import { formatDate, formatFcfa } from '@/lib/format'
import { commercialHome, dayFromNow, dialNumber, leadDue } from '@/lib/supportHome'
import { useLeads, useNetworkCoverage, useSupportCommercialStats, useUpdateLead } from './hooks'
import { LEAD_STAGE_LABEL, nextStage } from './labels'
import { LeadDialog } from './LeadsScreen'

const FOLLOW_UPS = [['Demain', 1], ['Dans 3 jours', 3], ['Dans une semaine', 7], ['Dans un mois', 30]] as const

/** Accueil du support commercial : la prochaine personne à rappeler. */
export function CommercialHome() {
  const navigate = useNavigate()
  const leads = useLeads()
  const stats = useSupportCommercialStats()
  const coverage = useNetworkCoverage()
  const update = useUpdateLead()
  const [adding, setAdding] = useState(false)
  const [planning, setPlanning] = useState<CommercialLead | null>(null)
  const [signing, setSigning] = useState<CommercialLead | null>(null)
  const [customDate, setCustomDate] = useState('')
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const { next, others, othersDetail, upcomingDays } = commercialHome(leads.data?.leads ?? [])
  const gaps = coverage.data?.gaps.length ?? 0

  const save = async (lead: CommercialLead, payload: Partial<LeadPayload>, done: string) => {
    setMessage(null)
    try {
      await update.mutateAsync({ leadId: lead.id, payload })
      setMessage({ tone: 'success', text: done })
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Le prospect n’a pas pu être mis à jour. Réessayez.' })
    }
  }
  const plan = (date: string) => {
    if (planning && date) void save(planning, { nextFollowUpAt: date }, `Rappel de ${planning.name} prévu le ${formatDate(date)}.`)
    setPlanning(null)
  }
  const advance = (lead: CommercialLead) => {
    const stage = nextStage(lead.stage)
    if (stage) void save(lead, { stage }, `${lead.name} passe à « ${LEAD_STAGE_LABEL[stage]} ».`)
  }

  const panel = () => {
    // Une panne ne doit pas laisser croire que tout est à jour.
    if (!leads.data) {
      return leads.isError
        ? <HomeError title="Prospects indisponibles" onRetry={() => { void leads.refetch() }} />
        : <HomeLoading>Chargement des prospects…</HomeLoading>
    }
    if (!next) {
      return (
        <div className="home-panel">
          <h2>{upcomingDays == null ? 'Aucun prospect à suivre' : 'Relances à jour'}</h2>
          <p>{upcomingDays == null ? 'Ajoutez un prospect pour commencer.' : upcomingDays === 1 ? 'Prochain rappel demain.' : `Prochain rappel dans ${upcomingDays} jours.`}</p>
          <div className="home-actions"><HomeButton kind="panel" icon="add" onClick={() => setAdding(true)}>Ajouter un prospect</HomeButton></div>
        </div>
      )
    }
    const contact = next.contactName?.trim()
    const place = [contact && next.name, next.city?.trim()].filter(Boolean).join(', ')
    const number = dialNumber(next)
    const stage = nextStage(next.stage)
    const openPlan = () => { setCustomDate(''); setPlanning(next) }
    return (
      <div className="home-panel">
        <h2>Rappeler {contact || next.name}</h2>
        {place && <p>{place}</p>}
        <HomeDue late={(next.daysToFollowUp ?? 0) < 0}>{leadDue(next)}</HomeDue>
        {/* Le numéro reste lisible sur un ordinateur, qui ne peut pas appeler. */}
        <p>{number ? next.contactPhone : 'Aucun numéro enregistré pour ce prospect.'}</p>
        <div className="home-actions">
          {number && <HomeButton kind="panel" icon="call" href={`tel:${number}`}>Appeler</HomeButton>}
          <HomeButton kind={number ? 'outline' : 'panel'} loading={update.isPending} onClick={openPlan}>Fixer le prochain rappel</HomeButton>
          {stage && (
            <HomeButton kind="outline" disabled={update.isPending} onClick={() => (stage === 'signed' ? setSigning(next) : advance(next))}>
              Passer à « {LEAD_STAGE_LABEL[stage]} »
            </HomeButton>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <HomePage
        tone="commercial"
        label="Accueil support commercial"
        main={
          <>
            {panel()}
            {message && <div role="status"><Toast tone={message.tone} message={message.text} onClose={() => setMessage(null)} /></div>}
            {next && <HomeButton icon="add" onClick={() => setAdding(true)}>Ajouter un prospect</HomeButton>}
          </>
        }
        aside={
          <>
            <div className="home-list">
              {others > 0 && <HomeRow icon="schedule" tone="pending" title={others > 1 ? `${others} autres relances` : '1 autre relance'} detail={othersDetail} onClick={() => navigate('/support-admin/prospects')} />}
              {/* Sans relance à faire, le temps libre peut aller aux zones fragiles. */}
              {!next && leads.data && gaps > 0 && <HomeRow icon="map" tone="pending" title="Zones à renforcer" detail={gaps > 1 ? `${gaps} zones manquent de chauffeurs` : '1 zone manque de chauffeurs'} onClick={() => navigate('/support-admin/couverture')} />}
            </div>
            {stats.data && <Objective revenue={stats.data.monthlyRevenue} objective={stats.data.monthlyObjective} />}
          </>
        }
      />

      <LeadDialog open={adding} onClose={() => setAdding(false)} />
      <Dialog open={planning !== null} title="Prochain rappel" icon="event" onClose={() => setPlanning(null)} actions={<Button variant="ghost" onClick={() => setPlanning(null)}>Annuler</Button>}>
        <div className="home-dates">
          {FOLLOW_UPS.map(([label, days]) => (
            <Button key={label} variant="secondary" block onClick={() => plan(dayFromNow(days))}>{label}, {formatDate(dayFromNow(days))}</Button>
          ))}
        </div>
        <Input label="Choisir une date" type="date" min={dayFromNow(1)} value={customDate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCustomDate(e.target.value)} />
        <Button block disabled={customDate < dayFromNow(1)} style={{ marginTop: 10 }} onClick={() => plan(customDate)}>Enregistrer cette date</Button>
      </Dialog>
      <Dialog
        open={signing !== null}
        title="Contrat signé ?"
        icon="handshake"
        iconTone="green"
        onClose={() => setSigning(null)}
        actions={
          <>
            <Button variant="ghost" onClick={() => setSigning(null)}>Annuler</Button>
            <Button onClick={() => { if (signing) advance(signing); setSigning(null) }}>Confirmer</Button>
          </>
        }
      >
        <p style={{ margin: 0, textAlign: 'center' }}>{signing?.name} comptera dans votre objectif du mois.</p>
      </Dialog>
    </>
  )
}

function Objective({ revenue, objective }: { revenue: number; objective: number }) {
  const percent = Math.round((revenue / objective) * 100)
  return (
    <div className="home-objective">
      <div><span>Objectif du mois</span>{objective > 0 && <span>{percent} %</span>}</div>
      {/* Une jauge à 0 % laisserait croire à un mauvais résultat. */}
      {objective > 0 ? (
        <>
          <div className="home-gauge" aria-hidden="true"><span style={{ width: `${Math.min(100, percent)}%` }} /></div>
          {formatFcfa(revenue)} sur {formatFcfa(objective)}
        </>
      ) : `Pas encore défini. ${formatFcfa(revenue)} réalisés.`}
    </div>
  )
}
