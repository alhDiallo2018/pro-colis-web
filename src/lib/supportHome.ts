import type { PlatformIncident } from '@/lib/api/incidents'
import type { CommercialLead, SupportTicket } from '@/lib/api/support-roles'

// Règles des accueils support, alignées sur lib/utils/support_home_summary.dart.

/** Durée courte : « 25 min », « 3 h », « 2 jours ». */
function duration(minutes: number): string {
  const total = Math.floor(Math.abs(minutes))
  if (total < 60) return `${total} min`
  const hours = Math.floor(total / 60)
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} jours`
}

export function techniqueHome(tickets: SupportTicket[], incidents: PlatformIncident[], agentId: string | undefined) {
  // Un ticket déjà traité par un collègue n'est pas à reprendre.
  const queue = tickets.filter((t) => t.status === 'open' || (t.status === 'in_progress' && (!t.assigneeId || t.assigneeId === agentId)))
  const open = incidents.filter((i) => !i.resolvedAt)
  const major = open.find((i) => i.severity === 'sev1' && !i.mitigated) ?? null
  return {
    next: queue[0] ?? null,
    others: Math.max(0, queue.length - 1),
    waitingClient: tickets.filter((t) => t.status === 'pending').length,
    major,
    otherIncidents: open.filter((i) => i !== major),
  }
}

export const isTicketLate = (t: SupportTicket) => t.slaRemainingMinutes != null && t.slaRemainingMinutes < 0

/** « En retard de 25 min », « Encore 3 h » ; `null` sans échéance. */
export function ticketDue(t: SupportTicket): string | null {
  if (t.slaRemainingMinutes == null) return null
  return `${isTicketLate(t) ? 'En retard de' : 'Encore'} ${duration(t.slaRemainingMinutes)}`
}

export function commercialHome(leads: CommercialLead[]) {
  const active = leads.filter((l) => l.stage !== 'signed')
  const dated = active.filter((l) => l.daysToFollowUp != null).sort((a, b) => a.daysToFollowUp! - b.daysToFollowUp!)
  const due = dated.filter((l) => l.daysToFollowUp! <= 0)
  // Sans les prospects sans date, un prospect tout juste créé serait oublié.
  const queue = [...due, ...active.filter((l) => l.daysToFollowUp == null)]
  const rest = queue.slice(1)
  const count = (test: (days: number | null) => boolean, label: string) => {
    const n = rest.filter((l) => test(l.daysToFollowUp ?? null)).length
    return n > 0 ? `${n} ${label}` : null
  }
  return {
    next: queue[0] ?? null,
    others: rest.length,
    othersDetail: [count((d) => d != null && d < 0, 'en retard'), count((d) => d === 0, 'aujourd’hui'), count((d) => d == null, 'sans date')].filter(Boolean).join(', '),
    /** Jours avant le prochain rappel à venir. */
    upcomingDays: dated.find((l) => l.daysToFollowUp! > 0)?.daysToFollowUp ?? null,
  }
}

export function leadDue(l: CommercialLead): string {
  const days = l.daysToFollowUp
  if (days == null) return 'Aucun rappel prévu'
  if (days === 0) return 'À rappeler aujourd’hui'
  if (days < 0) return days === -1 ? 'En retard d’un jour' : `En retard de ${-days} jours`
  return days === 1 ? 'Rappel demain' : `Rappel dans ${days} jours`
}

/** Numéro composable, ou `null` s'il n'y en a pas. */
export const dialNumber = (l: CommercialLead) => (l.contactPhone ?? '').replace(/[^0-9+]/g, '') || null

/** Jour local au format attendu par l'API (AAAA-MM-JJ). */
export function dayFromNow(days: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
