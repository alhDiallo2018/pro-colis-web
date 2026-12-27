import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Input, Toast } from '@/ds'
import { api } from '@/lib/api/client'
import { formatFcfa } from '@/lib/format'
import { useDriverMembership, type Membership, type Plan } from './profile'
import './business.css'

const labels = { business: 'Client professionnel', driver: 'Chauffeur Plus' }
const benefits = {
  business: 'Import en masse, gestion des lots, statistiques, relevés et accès aux clés API.',
  driver:
    'Optimisation des tournées et priorité à distance comparable pour les chauffeurs vérifiés qui partagent leur position.',
}

export function DriverMembership() {
  const query = useDriverMembership()
  if (query.isError && !query.data)
    return <Button onClick={() => query.refetch()}>Recharger Chauffeur Plus</Button>
  return query.data && <MembershipCard membership={query.data} />
}

export function MembershipCard({
  membership: m,
  approved = true,
}: {
  membership: Membership
  approved?: boolean
}) {
  const cache = useQueryClient()
  const checkout = useMutation({
    networkMode: 'always',
    retry: false,
    gcTime: 0,
    mutationFn: async () => {
      // Le serveur fige le tarif de cette révision. Un retour du navigateur
      // ne constitue jamais une preuve de paiement.
      const { data } = await api.post<{ paymentUrl: string }>('/payments/paydunya/create', {
        type: 'membership',
        plan: m.code,
        revision: m.revision,
      })
      const url = new URL(data.paymentUrl)
      if (url.protocol !== 'https:') throw new Error('Lien PayDunya invalide.')
      window.location.assign(url.href)
    },
    onError: () =>
      cache.invalidateQueries({ queryKey: [m.code === 'driver' ? 'driver-membership' : 'business-profile'] }),
  })
  if (!m.enabled && !m.paid) return null
  return (
    <Card>
      <div className="business-stack">
        <div className="business-row">
          <h2>{labels[m.code]}</h2>
          {m.enabled && (
            <strong>
              {formatFcfa(m.priceXof)} · {m.durationDays} jour{m.durationDays > 1 ? 's' : ''}
            </strong>
          )}
        </div>
        <p>{benefits[m.code]}</p>
        {m.expiresAt && (
          <strong>
            {m.paid ? 'Abonnement actif jusqu’au' : 'Abonnement expiré le'}{' '}
            {new Date(m.expiresAt).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}
          </strong>
        )}
        {!m.enabled ? (
          <p>Accès actuellement gratuit.</p>
        ) : !approved ? (
          <p>Paiement après validation du dossier.</p>
        ) : (
          <>
            <p>
              {m.paid && 'Les jours achetés s’ajoutent à la période en cours. '}Paiement unique, sans
              renouvellement automatique.
            </p>
            <div>
              <Button
                disabled={checkout.isPending}
                loading={checkout.isPending}
                onClick={() => checkout.mutate()}
              >
                {m.paid ? 'Renouveler avec PayDunya' : 'S’abonner avec PayDunya'}
              </Button>
            </div>
            {checkout.error && <Toast tone="error" message={checkout.error.message} />}
          </>
        )}
      </div>
    </Card>
  )
}

type AdminPlan = Plan & { subscribers: number }
const queryKey = ['admin', 'membership-plans']
export function PlanSettings() {
  const plans = useQuery({
    queryKey,
    queryFn: async () =>
      (await api.get<{ plans: AdminPlan[]; minAmount: number }>('/admin/membership-plans')).data,
  })
  return (
    <section className="business-stack" aria-label="Abonnements">
      <h2>Abonnements</h2>
      <p>
        Configurez PayDunya avant d’activer une offre. Si vous la désactivez, l’accès redevient gratuit. Les
        périodes déjà payées sont conservées.
      </p>
      {plans.isLoading && <p role="status">Chargement des tarifs…</p>}
      {plans.isError && <Button onClick={() => plans.refetch()}>Recharger les tarifs</Button>}
      <div className="business-grid">
        {plans.data?.plans?.map((plan) => (
          <PlanEditor key={plan.code} plan={plan} minimum={plans.data.minAmount} />
        ))}
      </div>
    </section>
  )
}

function PlanEditor({ plan, minimum }: { plan: AdminPlan; minimum: number }) {
  const cache = useQueryClient()
  // Conserver la révision affichée pendant la saisie, même après un
  // rafraîchissement en arrière-plan ou la sauvegarde de l'autre offre.
  const [draft, setDraft] = useState({
    enabled: plan.enabled,
    price: String(plan.priceXof),
    days: String(plan.durationDays),
    revision: plan.revision,
  })
  const save = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async () =>
      (
        await api.put<{ plan: Plan }>('/admin/membership-plans/' + encodeURIComponent(plan.code), {
          enabled: draft.enabled,
          priceXof: Number(draft.price),
          durationDays: Number(draft.days),
          revision: draft.revision,
        })
      ).data.plan,
    onSuccess: (saved) => {
      setDraft((old) => ({ ...old, revision: saved.revision }))
      return cache.invalidateQueries({ queryKey })
    },
    onError: () => cache.invalidateQueries({ queryKey }),
  })
  const stale = draft.revision !== plan.revision && !save.isPending
  return (
    <Card>
      <form
        className="business-stack"
        aria-label={labels[plan.code]}
        onSubmit={(e) => {
          e.preventDefault()
          if (!stale && !save.isPending) save.mutate()
        }}
        onChange={() => save.reset()}
      >
        <div className="business-row">
          <strong>{labels[plan.code]}</strong>
          <small>
            {plan.subscribers} abonné{plan.subscribers === 1 ? '' : 's'}
          </small>
        </div>
        <p>{benefits[plan.code]}</p>
        <label className="business-check">
          <input
            type="checkbox"
            checked={draft.enabled}
            disabled={save.isPending}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
          />
          Exiger un abonnement
        </label>
        <div className="business-grid">
          <Input
            type="number"
            label="Prix (FCFA)"
            required
            disabled={save.isPending}
            min={draft.enabled ? Math.max(minimum, 1) : 0}
            max={999999999}
            step={1}
            value={draft.price}
            onChange={(e) => setDraft({ ...draft, price: e.target.value })}
          />
          <Input
            type="number"
            label="Durée (jours)"
            required
            disabled={save.isPending}
            min={1}
            max={3650}
            step={1}
            value={draft.days}
            onChange={(e) => setDraft({ ...draft, days: e.target.value })}
          />
        </div>
        <small>Minimum PayDunya · {formatFcfa(minimum)}</small>
        {stale && (
          <>
            <p>Cette offre a changé.</p>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                save.reset()
                setDraft({
                  enabled: plan.enabled,
                  price: String(plan.priceXof),
                  days: String(plan.durationDays),
                  revision: plan.revision,
                })
              }}
            >
              Charger le nouveau tarif
            </Button>
          </>
        )}
        {save.error && <Toast tone="error" message={save.error.message} />}
        {save.isSuccess && !stale && <p role="status">Tarif enregistré.</p>}
        <div>
          <Button type="submit" disabled={stale || save.isPending} loading={save.isPending}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Card>
  )
}
