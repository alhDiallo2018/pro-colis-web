import { Insurance, InternationalEstimate } from './Quotes'
import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { BatchEvents } from '@/features/business/BatchEvents'
import { DeliveryProof } from '@/features/driver/DeliveryProof'
import { Customs } from './Customs'

const declaration = {
  id: 'c',
  parcelId: 'p',
  originCountry: 'SN',
  destinationCountry: 'GM',
  contentsDescription: 'Tissu',
  declaredValue: 12000,
  declaredCurrency: 'XOF',
  quantity: 1,
  purpose: 'gift',
  isDangerous: false,
  documentsUrls: ['/uploads/photo.jpg'],
  signedAt: null,
}

function show(view: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}>{view}</QueryClientProvider>)
}
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('conserve les documents mobiles et interdit au chauffeur de signer', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { customs: declaration } })
  const put = vi.spyOn(api, 'put').mockResolvedValue({ data: { customs: declaration } })
  show(<Customs id="p" canSign={false} />)
  fireEvent.click(screen.getByText(/Douane et devis/))
  fireEvent.click(await screen.findByText('Modifier la déclaration'))
  fireEvent.change(screen.getByLabelText('Contenu du colis'), { target: { value: 'Tissu en coton' } })
  fireEvent.click(screen.getByText('Enregistrer la déclaration'))
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith(
      '/parcels/p/customs',
      expect.objectContaining({
        documentsUrls: declaration.documentsUrls,
        contentsDescription: 'Tissu en coton',
        declaredValue: 12000,
      }),
    ),
  )
  await screen.findByText('Modifier la déclaration')
  expect(screen.queryByText('Signer la déclaration')).toBeNull()
})
it('confirme la signature de l’expéditeur puis verrouille la déclaration', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { customs: declaration } })
  const sign = vi
    .spyOn(api, 'post')
    .mockResolvedValue({ data: { customs: { ...declaration, signedAt: '2026-01-01T00:00:00Z' } } })
  show(<Customs id="p" canSign />)
  fireEvent.click(screen.getByText(/Douane et devis/))
  fireEvent.click(await screen.findByText('Signer la déclaration'))
  expect(sign).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Confirmer ma signature'))
  expect(await screen.findByText(/Déclaration signée le/)).toBeTruthy()
  expect(screen.queryByText('Modifier la déclaration')).toBeNull()
  expect(sign).toHaveBeenCalledWith('/parcels/p/customs/sign')
})
it('enregistre une étape sur le bon lot et relit son historique', async () => {
  const read = vi
    .spyOn(api, 'get')
    .mockResolvedValueOnce({ data: { events: [] } })
    .mockResolvedValue({
      data: {
        events: [{ id: 'e', label: 'Arrivée', stopLabel: 'Diamniadio', occurredAt: '2026-01-01T00:00:00Z' }],
      },
    })
  const send = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
  show(<BatchEvents id="lot" editable />)
  fireEvent.click(screen.getByText('Étapes du lot'))
  fireEvent.change(await screen.findByLabelText(/Arrêt ou lieu/), { target: { value: 'Diamniadio' } })
  fireEvent.click(screen.getByText('Ajouter au journal'))
  expect(await screen.findByText(/Arrivée · Diamniadio/)).toBeTruthy()
  expect(read).toHaveBeenCalledTimes(2)
  expect(send).toHaveBeenCalledWith(
    '/shipment-batches/lot/stop-events',
    expect.objectContaining({ type: 'arrival', stopLabel: 'Diamniadio', parcelId: null }),
  )
})
it('la preuve seule ne modifie pas le paiement ni la livraison', async () => {
  const send = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
  show(<DeliveryProof id="p" />)
  fireEvent.click(screen.getByText('Ajouter une preuve de livraison'))
  fireEvent.change(screen.getByLabelText(/Note de livraison/), {
    target: { value: 'Remis en mains propres' },
  })
  fireEvent.click(screen.getByText('Enregistrer la preuve'))
  expect(await screen.findByText(/Preuve de livraison enregistrée/)).toBeTruthy()
  expect(send).toHaveBeenCalledExactlyOnceWith('/driver/parcels/p/proof', {
    photoUrl: null,
    note: 'Remis en mains propres',
  })
})

it('une modification de valeur impose un nouveau devis avant confirmation', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue({
      data: { quote: { ok: true, premiumXof: 300, coverageXof: 12000, exclusions: ['war_damage'] } },
    })
  show(<Insurance id="p" type="package" />)
  fireEvent.click(screen.getByText('Assurance du colis'))
  const amount = screen.getByLabelText(/Valeur déclarée/)
  fireEvent.change(amount, { target: { value: '12000' } })
  fireEvent.click(screen.getByText('Calculer la prime'))
  expect(await screen.findByText(/Dommages de guerre/)).toBeTruthy()
  fireEvent.change(amount, { target: { value: '15000' } })
  expect(screen.queryByText('Confirmer la souscription')).toBeNull()
  fireEvent.click(screen.getByText('Calculer la prime'))
  const approve = await screen.findByText('Confirmer la souscription')
  post.mockResolvedValue({ data: { ok: true, subscription: { id: 's', parcelId: 'p' } } })
  fireEvent.click(approve)
  expect(await screen.findByText(/Assurance souscrite/)).toBeTruthy()
  expect(post).toHaveBeenLastCalledWith('/parcels/p/insurance/subscribe', {
    declaredValueXof: 15000,
    parcelType: 'package',
    crossBorder: false,
  })
})
it('estime un envoi sans le publier puis retire le tarif lors d’un changement de poids', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      quote: { ok: true, priceXof: 4000, slaDays: 3, displayCurrency: 'XOF', requiredDocuments: ['invoice'] },
    },
  })
  show(<InternationalEstimate />)
  fireEvent.click(screen.getByText('Estimer un envoi international'))
  fireEvent.change(screen.getByLabelText(/Pays d’arrivée/), { target: { value: 'GM' } })
  const weight = screen.getByLabelText(/Poids/)
  fireEvent.change(weight, { target: { value: '1.5' } })
  fireEvent.click(screen.getByText('Obtenir le devis'))
  expect(await screen.findByText(/Documents demandés · Facture/)).toBeTruthy()
  fireEvent.change(weight, { target: { value: '2' } })
  await waitFor(() => expect(screen.queryByText(/Documents demandés/)).toBeNull())
})
