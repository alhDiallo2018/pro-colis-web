import type { ApiParcelStatus } from '@/lib/api/types'
import type { DriverStep } from '@/lib/api/roles'

/** Prochaine étape d'une mission, commune à l'accueil et à « Mes missions ». */
export const DRIVER_NEXT_STEP: Partial<Record<ApiParcelStatus, { step: DriverStep; label: string; icon: string }>> = {
  pending: { step: 'confirm', label: 'Confirmer la prise en charge', icon: 'check_circle' },
  confirmed: { step: 'pickup', label: 'Marquer ramassé', icon: 'package_2' },
  picked_up: { step: 'transit', label: 'Marquer en transit', icon: 'local_shipping' },
  in_transit: { step: 'arrived', label: 'Marquer arrivé', icon: 'pin_drop' },
  arrived: { step: 'out-for-delivery', label: 'En livraison', icon: 'moving' },
  out_for_delivery: { step: 'deliver', label: 'Confirmer livraison', icon: 'task_alt' },
}
