import { api } from './client'

export interface CommissionEstimate {
  amount: number
  commission: number
  netAmount: number
  percentage: number
  minAmount: number
  maxAmount: number
  profile: string
}

/** Estimer la commission pour un montant. La commission provient exclusivement
 *  de l'API (`/commissions/estimate`) : aucune valeur par défaut locale. En cas
 *  d'échec réseau, l'erreur est propagée à l'appelant (useQuery la gère). */
export async function estimate(amount: number): Promise<CommissionEstimate> {
  const { data } = await api.post('/commissions/estimate', { amount })
  const result = data.commission ?? data.data ?? data
  return {
    amount,
    commission: result.commission,
    netAmount: result.netAmount ?? amount - result.commission,
    percentage: result.percentage ?? 0,
    minAmount: result.minAmount ?? 0,
    maxAmount: result.maxAmount ?? 0,
    profile: result.profile ?? data.profile ?? 'local',
  }
}

/** Estimer la commission pour un colis spécifique. */
export async function estimateForParcel(parcelId: string): Promise<CommissionEstimate> {
  const { data } = await api.get(`/driver/parcels/${parcelId}/commission`)
  const c = data.commission ?? data.data
  return { ...c, amount: c.amount ?? c.deliveryAmount ?? 0 }
}
