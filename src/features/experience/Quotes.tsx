import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button, Dialog, Input, Select, Toast } from '@/ds'
import { api } from '@/lib/api/client'
import { incompleteResponse } from '@/lib/api/response'
import { formatFcfa } from '@/lib/format'

const grid = { display: 'grid', gap: 14 }
const terms: Record<string, string> = {
  invoice: 'Facture',
  cn22_or_cn23: 'Formulaire CN22 ou CN23',
  sender_id: 'Pièce d’identité de l’expéditeur',
  war_damage: 'Dommages de guerre',
  natural_disaster: 'Catastrophe naturelle',
  inherent_defect: 'Vice propre',
  improper_packaging: 'Emballage inadapté',
}
const label = (code: string) => terms[code] ?? code.replaceAll('_', ' ')
const refusals: Record<string, string> = {
  disabled: 'Ce service est momentanément désactivé.',
  invalid_value: 'Vérifiez la valeur déclarée.',
  type_not_insurable: 'Ce type de colis ne peut pas être assuré.',
  already_subscribed: 'Ce colis est déjà assuré.',
  duplicate: 'Ce colis est déjà assuré.',
}

export function Insurance({ id, type }: { id: string; type?: string | null }) {
  const [open, show] = useState(false)
  const [value, change] = useState('')
  const [crossBorder, toggle] = useState(false)
  const quote = useMutation({
    retry: false,
    mutationFn: async () => {
      const params = { declaredValueXof: Number(value), parcelType: type, crossBorder }
      const { data } = await api.post('/parcels/insurance/quote', params)
      const result = data?.quote
      if (result?.ok === false) throw Error(refusals[result.reason] ?? 'Devis indisponible pour ce colis.')
      if (
        result?.ok !== true ||
        !Number.isFinite(result.premiumXof) ||
        !Number.isFinite(result.coverageXof) ||
        !Array.isArray(result.exclusions) ||
        result.exclusions.some((line: unknown) => typeof line !== 'string')
      )
        throw incompleteResponse('le devis')
      return {
        params,
        premium: Number(result.premiumXof),
        coverage: Number(result.coverageXof),
        exclusions: result.exclusions as string[],
      }
    },
  })
  // La confirmation reprend exclusivement les données du devis affiché.
  // Ne jamais relancer une souscription après une coupure de réseau.
  const subscribe = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!quote.data) throw Error('Demandez un nouveau devis.')
      const { data } = await api.post(
        '/parcels/' + encodeURIComponent(id) + '/insurance/subscribe',
        quote.data.params,
      )
      if (data?.ok === false) throw Error(refusals[data.reason] ?? 'Souscription refusée pour ce colis.')
      if (data?.ok !== true || data.subscription?.parcelId !== id || !data.subscription?.id)
        throw incompleteResponse('la souscription')
    },
    onSuccess: () => show(false),
  })
  if (subscribe.isSuccess) return <Toast tone="success" message="Assurance souscrite pour ce colis." />
  const busy = quote.isPending || subscribe.isPending
  return (
    <>
      <Button variant="secondary" icon="verified_user" onClick={() => show(true)}>
        Assurance du colis
      </Button>
      {open && (
        <Dialog
          open
          title="Assurance du colis"
          onClose={() => {
            if (!busy) show(false)
          }}
        >
          <div style={grid}>
            <Input
              label="Valeur déclarée (FCFA)"
              type="number"
              min={1}
              step={1}
              value={value}
              disabled={busy}
              onChange={(e) => {
                quote.reset()
                subscribe.reset()
                change(e.target.value)
              }}
            />
            <label>
              <input
                type="checkbox"
                checked={crossBorder}
                disabled={busy}
                onChange={(e) => {
                  quote.reset()
                  subscribe.reset()
                  toggle(e.target.checked)
                }}
              />{' '}
              Envoi international
            </label>
            {quote.isError && <Toast tone="error" message={quote.error.message} />}
            {quote.data ? (
              <>
                <strong>Prime · {formatFcfa(quote.data.premium)}</strong>
                <div>Couverture · {formatFcfa(quote.data.coverage)}</div>
                {quote.data.exclusions.length > 0 && (
                  <p>Exclusions · {quote.data.exclusions.map(label).join(', ')}</p>
                )}
                <Button loading={subscribe.isPending} onClick={() => subscribe.mutate()}>
                  Confirmer la souscription
                </Button>
                {subscribe.isError && <Toast tone="error" message={subscribe.error.message} />}
              </>
            ) : (
              <Button
                loading={quote.isPending}
                disabled={!Number.isSafeInteger(Number(value)) || Number(value) <= 0}
                onClick={() => quote.mutate()}
              >
                Calculer la prime
              </Button>
            )}
          </div>
        </Dialog>
      )}
    </>
  )
}

export function InternationalEstimate() {
  const [open, show] = useState(false)
  const [currency, choose] = useState('XOF')
  const estimate = useMutation({
    retry: false,
    mutationFn: async (form: FormData) => {
      const code = (key: string) => String(form.get(key)).toUpperCase()
      const params = {
        originCountry: code('origin'),
        destinationCountry: code('destination'),
        displayCurrency: currency,
        weightKg: Number(form.get('weight')),
        declareValue: form.has('value'),
      }
      if (params.originCountry === params.destinationCountry) throw Error('Choisissez deux pays différents.')
      const { data } = await api.get('/parcels/international-estimate', { params })
      const q = data?.quote
      if (q?.ok === false)
        throw Error(refusals[q.reason] ?? 'Aucun devis disponible pour ce trajet et ce poids.')
      if (
        !q?.ok ||
        !Number.isFinite(q.priceXof) ||
        !Number.isFinite(q.slaDays) ||
        !Array.isArray(q.requiredDocuments) ||
        q.requiredDocuments.some((d: unknown) => typeof d !== 'string')
      )
        throw incompleteResponse('le devis')
      return {
        price: formatFcfa(q.priceXof),
        days: Number(q.slaDays),
        documents: q.requiredDocuments.map(label).join(', '),
        converted:
          q.displayCurrency !== 'XOF' && Number.isFinite(q.priceDisplay)
            ? String(q.priceDisplay) + ' ' + q.displayCurrency
            : '',
      }
    },
  })
  return (
    <>
      <Button variant="secondary" icon="public" onClick={() => show(true)}>
        Estimer un envoi international
      </Button>
      {open && (
        <Dialog
          open
          title="Estimer un envoi international"
          onClose={() => {
            show(false)
            estimate.reset()
          }}
        >
          <form
            onChange={() => estimate.reset()}
            onSubmit={(e) => {
              e.preventDefault()
              estimate.mutate(new FormData(e.currentTarget))
            }}
          >
            <fieldset disabled={estimate.isPending} style={{ ...grid, border: 0, padding: 0, minWidth: 0 }}>
              <Input
                label="Pays de départ (2 lettres)"
                name="origin"
                defaultValue="SN"
                required
                maxLength={2}
                pattern="[a-zA-Z]{2}"
              />
              <Input
                label="Pays d’arrivée (2 lettres)"
                name="destination"
                required
                maxLength={2}
                pattern="[a-zA-Z]{2}"
              />
              <Input label="Poids (kg)" type="number" name="weight" min="0.001" step="0.001" required />
              <Select
                label="Devise"
                value={currency}
                onChange={(e) => {
                  choose(e.target.value)
                  estimate.reset()
                }}
                options={['XOF', 'EUR', 'USD'].map((value) => ({ label: value, value }))}
              />
              <label>
                <input type="checkbox" name="value" /> Déclarer la valeur du colis
              </label>
              <Button type="submit" loading={estimate.isPending}>
                Obtenir le devis
              </Button>
              {estimate.isError && <Toast tone="error" message={estimate.error.message} />}
              {estimate.data && (
                <section role="status">
                  <strong>
                    {estimate.data.price} · {estimate.data.days} j
                  </strong>
                  {estimate.data.converted && <p>{estimate.data.converted}</p>}
                  {estimate.data.documents && <p>Documents demandés · {estimate.data.documents}</p>}
                </section>
              )}
            </fieldset>
          </form>
        </Dialog>
      )}
    </>
  )
}
