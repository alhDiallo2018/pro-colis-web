import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Dialog, Input, Select, Textarea, Toast } from '@/ds'
import { QueryState } from '@/components/QueryState'
import { api } from '@/lib/api/client'
import { incompleteResponse, requireLists } from '@/lib/api/response'
import { useAuthStore } from '@/store/auth'
import { formatDateTime, formatFcfa } from '@/lib/format'

const purposes = {
  personal: 'Effets personnels',
  gift: 'Cadeau',
  commercial: 'Vente',
  sample: 'Échantillon',
  return: 'Retour',
}
interface Declaration {
  id: string
  parcelId: string
  originCountry: string
  destinationCountry: string
  contentsDescription: string
  declaredValue: number
  declaredCurrency: string
  quantity: number
  purpose: keyof typeof purposes
  isDangerous: boolean
  weightKg?: number | null
  hsCode?: string | null
  category?: string | null
  documentsUrls: string[]
  signedAt: string | null
}
interface Offer {
  carrier: string
  service: string
  priceXof: number
  etaDays: number
  confidence: string
}

function parse(row: Declaration, id: string) {
  if (
    !row?.id ||
    row.parcelId !== id ||
    !row.contentsDescription ||
    !row.originCountry ||
    !row.destinationCountry ||
    !Number.isFinite(row.declaredValue) ||
    !row.declaredCurrency ||
    !Number.isInteger(row.quantity) ||
    !Object.hasOwn(purposes, row.purpose) ||
    typeof row.isDangerous !== 'boolean' ||
    !Array.isArray(row.documentsUrls) ||
    !(row.signedAt === null || typeof row.signedAt === 'string')
  )
    throw incompleteResponse('la déclaration')
  return row
}

function CustomsForm({
  row,
  save,
  busy,
  cancel,
}: {
  row?: Declaration
  save: (values: object) => void
  busy: boolean
  cancel: () => void
}) {
  const [purpose, setPurpose] = useState(row?.purpose ?? 'personal')
  return (
    <form
      style={{ display: 'grid', gap: 12 }}
      onSubmit={(e) => {
        e.preventDefault()
        if (busy) return
        const values = new FormData(e.currentTarget)
        const field = (key: string) => String(values.get(key) ?? '').trim()
        // PUT remplace le détail de la déclaration. Conserver les pièces jointes
        // déposées depuis le téléphone en modifiant les données depuis le web.
        save({
          originCountry: field('origin').toUpperCase(),
          destinationCountry: field('destination').toUpperCase(),
          contentsDescription: field('contents'),
          declaredValue: Number(field('amount')),
          declaredCurrency: field('currency').toUpperCase(),
          quantity: Number(field('quantity')),
          weightKg: field('weight') ? Number(field('weight')) : null,
          category: field('category') || null,
          hsCode: field('hsCode') || null,
          isDangerous: values.has('dangerous'),
          purpose,
          documentsUrls: row?.documentsUrls ?? [],
        })
      }}
    >
      <Input
        label="Pays de départ (2 lettres)"
        name="origin"
        defaultValue={row?.originCountry ?? 'SN'}
        required
        pattern="[a-zA-Z]{2}"
        maxLength={2}
      />
      <Input
        label="Pays d’arrivée (2 lettres)"
        name="destination"
        defaultValue={row?.destinationCountry}
        required
        pattern="[a-zA-Z]{2}"
        maxLength={2}
      />
      <Textarea
        label="Contenu du colis"
        name="contents"
        required
        minLength={2}
        maxLength={500}
        defaultValue={row?.contentsDescription}
      />
      <Select
        label="Motif"
        value={purpose}
        onChange={(e) => setPurpose(e.target.value as Declaration['purpose'])}
        options={Object.entries(purposes).map(([value, label]) => ({ value, label }))}
      />
      <Input
        label="Valeur déclarée"
        name="amount"
        type="number"
        step="0.01"
        min="0"
        required
        defaultValue={row?.declaredValue}
      />
      <Input
        label="Devise (3 lettres)"
        name="currency"
        required
        defaultValue={row?.declaredCurrency ?? 'XOF'}
        pattern="[a-zA-Z]{3}"
        maxLength={3}
      />
      <Input
        label="Quantité"
        name="quantity"
        required
        defaultValue={row?.quantity ?? 1}
        type="number"
        step="1"
        min="1"
      />
      <Input
        label="Poids (kg)"
        name="weight"
        defaultValue={row?.weightKg ?? ''}
        type="number"
        step="0.001"
        min="0"
      />
      <Input label="Catégorie" name="category" defaultValue={row?.category ?? ''} maxLength={100} />
      <Input
        label="Code douanier HS (facultatif)"
        name="hsCode"
        defaultValue={row?.hsCode ?? ''}
        pattern="[0-9]{4,10}"
      />
      <label>
        <input type="checkbox" name="dangerous" defaultChecked={row?.isDangerous} /> Marchandises dangereuses
      </label>
      <Button type="submit" loading={busy}>
        Enregistrer la déclaration
      </Button>
      {row && (
        <Button type="button" disabled={busy} variant="ghost" onClick={cancel}>
          Annuler
        </Button>
      )}
    </form>
  )
}

export function Customs({ id, canSign }: { id: string; canSign: boolean }) {
  const [open, show] = useState(false)
  const [edit, change] = useState(false)
  const [confirm, ask] = useState(false)
  const session = useAuthStore((s) => s.sessionId)
  const cache = useQueryClient()
  const key = ['customs', session, id]
  const path = '/parcels/' + encodeURIComponent(id)
  const query = useQuery({
    queryKey: key,
    enabled: open,
    staleTime: 0,
    queryFn: async () => {
      const { data } = await api.get(path + '/customs')
      return data?.customs === null ? null : parse(data?.customs, id)
    },
  })
  const row = query.data
  const quotes = useMutation({
    retry: false,
    mutationFn: async () =>
      requireLists(
        (await api.get<{ offers: Offer[] }>(path + '/international-offers')).data,
        'les offres',
        'offers',
      ).offers,
  })
  const save = useMutation({
    retry: false,
    mutationFn: async (values: object | 'sign') => {
      const { data } =
        values === 'sign'
          ? await api.post(path + '/customs/sign')
          : row
            ? await api.put(path + '/customs', values)
            : await api.post(path + '/customs', values)
      return parse(data?.customs, id)
    },
    onSuccess: (current) => {
      cache.setQueryData(key, current)
      change(false)
      ask(false)
      quotes.reset()
    },
  })
  const close = () => {
    if (!save.isPending) {
      show(false)
      ask(false)
      change(false)
      save.reset()
      quotes.reset()
    }
  }
  return (
    <>
      <Button variant="secondary" icon="public" onClick={() => show(true)}>
        Douane et devis internationaux
      </Button>
      {open && (
        <Dialog open title="Déclaration douanière" onClose={close}>
          <QueryState
            isLoading={query.isLoading || (query.isFetching && !row)}
            isError={query.isError}
            error={query.error}
            onRetry={() => query.refetch()}
          >
            <div style={{ display: 'grid', gap: 14, overflowWrap: 'anywhere' }}>
              {save.isError && <Toast tone="error" message={save.error.message} />}
              {row && (!edit || row.signedAt) ? (
                <>
                  <strong>
                    {row.originCountry} → {row.destinationCountry} · {purposes[row.purpose]}
                  </strong>
                  <div>
                    {row.quantity} × {row.contentsDescription} · {row.declaredValue} {row.declaredCurrency}
                  </div>
                  {row.weightKg != null && <div>{row.weightKg} kg</div>}
                  {row.category && <div>{row.category}</div>}
                  {row.hsCode && <div>Code HS {row.hsCode}</div>}
                  <div>{row.isDangerous ? 'Marchandises dangereuses' : 'Marchandises non dangereuses'}</div>
                  {row.signedAt ? (
                    <p>Déclaration signée le {formatDateTime(row.signedAt)}</p>
                  ) : confirm ? (
                    <>
                      <p>
                        Vérifiez les informations ci-dessus. Après signature, la déclaration ne pourra plus
                        être modifiée.
                      </p>
                      <Button
                        disabled={!canSign || query.isFetching}
                        loading={save.isPending}
                        onClick={() => save.mutate('sign')}
                      >
                        Confirmer ma signature
                      </Button>
                      <Button variant="ghost" disabled={save.isPending} onClick={() => ask(false)}>
                        Annuler
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="secondary" onClick={() => change(true)}>
                        Modifier la déclaration
                      </Button>
                      {canSign && <Button onClick={() => ask(true)}>Signer la déclaration</Button>}
                    </>
                  )}
                  {!confirm && (
                    <Button variant="secondary" loading={quotes.isPending} onClick={() => quotes.mutate()}>
                      Comparer les devis
                    </Button>
                  )}
                  {quotes.isError && <Toast tone="error" message={quotes.error.message} />}
                  {quotes.data && (
                    <section>
                      <strong>
                        {quotes.data.length
                          ? 'Tarifs indicatifs'
                          : 'Aucun transporteur disponible pour ce trajet.'}
                      </strong>
                      {quotes.data.map((offer, i) => (
                        <p key={i}>
                          {offer.carrier} · {offer.service} · {formatFcfa(offer.priceXof)} · {offer.etaDays} j
                        </p>
                      ))}
                    </section>
                  )}
                </>
              ) : (
                <CustomsForm
                  row={row ?? undefined}
                  busy={save.isPending}
                  cancel={() => change(false)}
                  save={(values) => save.mutate(values)}
                />
              )}
            </div>
          </QueryState>
        </Dialog>
      )}
    </>
  )
}
