import { Navigate, Outlet } from 'react-router-dom'
import { DashboardLayout, type NavSection } from '@/layouts/DashboardLayout'
import { NavButton, NotifButton } from '@/components/actions'
import { BroadcastBanner } from '@/components/BroadcastBanner'
import { useBusinessProfile } from '@/features/business/profile'
import { BusinessScreen } from './screens'

const CLIENT_NAV: NavSection[] = [
  {
    heading: "Mes envois",
    headingKey: "nav.headingMyShipments",
    items: [
      { label: "Accueil", labelKey: "nav.clientHome", icon: "dashboard", to: "/client", end: true },
      { label: "Mes colis", labelKey: "nav.clientParcels", icon: "package_2", to: "/client/colis" },
      { label: "Outils d’envoi", labelKey: "nav.clientTools", icon: "work", to: "/client/outils" },
      { label: "Offres reçues", labelKey: "nav.clientOffers", icon: "gavel", to: "/client/offres" },
      { label: "Suivre un colis", labelKey: "nav.clientTrack", icon: "qr_code_2", to: "/client/suivi" },
      { label: "Assistant IA", labelKey: "nav.clientAssistant", icon: "auto_awesome", to: "/client/assistant" },
    ],
  },
  {
    heading: "Trouver un chauffeur",
    headingKey: "nav.headingFindDriver",
    items: [
      { label: "Véhicules en direct", labelKey: "nav.clientLiveVehicles", icon: "map", to: "/client/vehicules" },
      { label: "Annonces chauffeurs", labelKey: "nav.clientAnnonces", icon: "campaign", to: "/client/annonces" },
    ],
  },
  {
    heading: "Mon compte",
    headingKey: "nav.headingMyAccount",
    items: [
      { label: "Messages", labelKey: "nav.clientMessages", icon: "forum", to: "/client/messages" },
      { label: "Portefeuille", labelKey: "nav.clientWallet", icon: "account_balance_wallet", to: "/client/portefeuille" },
      { label: "Mes dettes", labelKey: "nav.clientDebts", icon: "receipt_long", to: "/client/dettes" },
      { label: "Paramètres", labelKey: "nav.clientSettings", icon: "settings", to: "/client/parametres" },
      { label: "Historique hors connexion", labelKey: "nav.clientOffline", icon: "offline_pin", to: "/client/hors-ligne" },
      { label: "Profil", labelKey: "nav.clientProfile", icon: "person", to: "/client/profil" },
    ],
  },
];

const PROFESSIONAL_NAV: NavSection[] = [
  CLIENT_NAV[0],
  { heading: 'Entreprise', items: [
    { label: 'Espace professionnel', icon: 'business', to: '/client/professionnel' },
    { label: 'Lots d’envois', icon: 'inventory_2', to: '/client/lots' },
    { label: 'Clés API', labelKey: 'nav.clientApiKeys', icon: 'vpn_key', to: '/client/api-keys' },
  ] },
  ...CLIENT_NAV.slice(1),
]

export function ClientLayout() {
  const professional = useBusinessProfile().data?.profile?.status === 'approved'
  return (
        <DashboardLayout
          nav={professional ? PROFESSIONAL_NAV : CLIENT_NAV}
          roleLabel={professional ? "Client professionnel" : "Client"}
          greetOnIndex
          banner={<BroadcastBanner />}
          actions={
            <>
              <NotifButton />
              <NavButton to="/client/nouveau" icon="add">
                Nouveau colis
              </NavButton>
            </>
          }
        />
  )
}

export function ProfessionalOnly() {
  const query = useBusinessProfile()
  if (!query.data) return <BusinessScreen />
  return query.data.profile?.status === 'approved' ? <Outlet /> : <Navigate replace to="/client/professionnel" />
}
