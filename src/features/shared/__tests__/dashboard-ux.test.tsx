import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { ClientDashboard } from '@/features/client/ClientDashboard'
import { DriverDashboard } from '@/features/driver/DriverDashboard'
import { useAuthStore } from '@/store/auth'

vi.mock('@/lib/useMediaQuery', () => ({ useMediaQuery: () => false, useIsMobile: () => false }))
const state = vi.hoisted(() => ({ parcels: {} as any, offers: {} as any, free: {} as any, proposals: {} as any, advance: (() => undefined) as any }))
vi.mock('@/features/client/hooks', () => ({useMyParcels: () => state.parcels, useReceivedBids: () => state.offers}))
vi.mock('@/features/driver/hooks', () => ({
  useDriverParcels: () => state.parcels, useDriverFreeParcels: () => state.free,
  useDriverBidsSent: () => state.offers, useDriverProposals: () => state.proposals,
  useAdvanceParcel: () => ({mutate: state.advance, isPending:false, isError:false}),
  useUpdateDriverStatus: () => ({mutate: vi.fn(), isPending:false, isError:false}),
}))
vi.mock('@/lib/useZoneFilter', () => ({useZoneFilter: (items: unknown[]) => ({items, mode:'all',setMode:vi.fn(),hasZone:false,zone:{}})}))
vi.mock('@/features/driver/CommissionDebtNotice', () => ({CommissionDebtNotice: () => null}))
vi.mock('@/features/driver/CreateAnnonceDialog', () => ({CreateAnnonceDialog: () => null}))
vi.mock('@/features/driver/DeliveryDialog', () => ({DeliveryDialog: ({parcel}: {parcel:unknown}) => parcel ? <p>Code demandé</p> : null}))
vi.mock('@/features/driver/DeclareCashDialog', () => ({DeclareCashDialog: () => null}))
vi.mock('@/features/driver/ItineraireDialog', () => ({ItineraireDialog: ({open}: {open:boolean}) => open ? <p>Itinéraire ouvert</p> : null}))
vi.mock('@/components/ParcelDetailDialog', () => ({ParcelDetailDialog: ({parcel}: {parcel:unknown}) => parcel ? <p>Détail ouvert</p> : null}))
const query = (data?: unknown) => ({data, isLoading:false,isError:false,refetch:vi.fn()})
function Location() {const location=useLocation();return <output aria-label="Destination">{location.pathname + location.search}</output>}
function show(node: React.ReactNode) {
  const client = new QueryClient({defaultOptions:{queries:{retry:false}}})
  return render(<QueryClientProvider client={client}><MemoryRouter>{node}<Location /></MemoryRouter></QueryClientProvider>)
}
vi.mock('@/lib/api/dispatch', () => ({
  dispatchApi: {active: async () => null, incoming: async () => ({offers: [], pollMs: 5000})},
}))
const parcel={id:'parcel-1',trackingNumber:'PC-TEST-1',status:'in_transit',departureCity:'Dakar',arrivalCity:'Thiès',receiverName:'Test',price:4500,senderId:'me',assignedDriverId:'me'}
beforeEach(() => { state.parcels=query({parcels:[parcel]});state.offers=query([]);state.free=query({parcels:[]});state.proposals=query([]);state.advance=vi.fn();useAuthStore.setState({user:{id:'me',role:'client',driverStatus:'available'} as any}) })

it('le bouton Suivre ouvre le suivi prérempli sans être remplacé par le clic de la carte', async () => {
  show(<ClientDashboard />)
  await userEvent.click(screen.getByRole('button',{name:'Suivre ce colis'}))
  expect(screen.getByLabelText('Destination')).toHaveTextContent('/client/suivi?tracking=PC-TEST-1')
})
it('le client ne voit pas un faux état vide pendant le chargement', () => {
  state.parcels={...query(),isLoading:true};state.offers={...query(),isLoading:true}
  show(<ClientDashboard />)
  expect(screen.getByText('Chargement de vos colis…')).toBeInTheDocument()
  expect(screen.queryByText(/premier colis/)).not.toBeInTheDocument()
})
it('une panne chauffeur affiche une reprise au lieu de faux montants ou missions vides', async () => {
  state.parcels={...query(),isError:true};state.offers={...query(),isError:true}
  show(<DriverDashboard />)
  expect(screen.getByRole('alert')).toHaveTextContent('Missions indisponibles')
  expect(screen.queryByText(/Pas de mission/)).not.toBeInTheDocument()
  expect(screen.queryByText('0 FCFA')).not.toBeInTheDocument()
  await userEvent.click(screen.getAllByRole('button', {name:'Réessayer'})[0])
  expect(state.parcels.refetch).toHaveBeenCalled()
})
it('ouvrir l’itinéraire ne déclenche pas aussi le détail de mission', async () => {
  show(<DriverDashboard />)
  await userEvent.click(screen.getByRole('button',{name:'Itinéraire'}))
  expect(screen.getByText('Itinéraire ouvert')).toBeInTheDocument()
  expect(screen.queryByText('Détail ouvert')).not.toBeInTheDocument()
})
it('le client voit une panne, pas un compte vide', () => {
  state.parcels={...query(),isError:true}
  show(<ClientDashboard />)
  expect(screen.getByRole('alert')).toHaveTextContent('Colis indisponibles')
  expect(screen.queryByText(/premier colis/)).not.toBeInTheDocument()
})
it('les offres auxquelles répondre passent en tête, avec le prix le plus bas', async () => {
  state.parcels=query({parcels:[{...parcel,status:'free'}]})
  state.offers=query([4000,3500].map((price,i)=>({id:`b${i}`,parcelId:'parcel-1',status:'pending',price,canClientAccept:true})))
  show(<ClientDashboard />)
  const banner=screen.getByRole('button',{name:/2 offres pour Thiès/})
  expect(banner).toHaveTextContent(/À partir de 3\s500 FCFA/)
  await userEvent.click(banner)
  expect(screen.getByLabelText('Destination')).toHaveTextContent('/client/offres')
})
it('le bouton principal enregistre la prochaine étape de la mission', async () => {
  show(<DriverDashboard />)
  await userEvent.click(screen.getByRole('button',{name:'Je suis arrivé à Thiès'}))
  expect(state.advance).toHaveBeenCalledWith({parcelId:'parcel-1',step:'arrived'})
})
it('une livraison demande le code du destinataire avant d’être enregistrée', async () => {
  state.parcels=query({parcels:[{...parcel,status:'out_for_delivery'}]})
  show(<DriverDashboard />)
  await userEvent.click(screen.getByRole('button',{name:'Confirmer la livraison'}))
  expect(screen.getByText('Code demandé')).toBeInTheDocument()
  expect(state.advance).not.toHaveBeenCalled()
})
