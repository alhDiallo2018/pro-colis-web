import { SlaCrossTierCard } from './SlaCrossTierCard'
import { SupportRoleSummary } from './SupportRoleSummary'
import { useAuthStore } from '@/store/auth'

/** Chiffres et graphiques retirés de l'accueil des deux supports spécialisés. */
export function SupportStatsScreen() {
  const role = useAuthStore((s) => s.user?.role)
  return (
    <div className="cm-page">
      {role === 'support_technique' && <SlaCrossTierCard />}
      <SupportRoleSummary />
    </div>
  )
}
