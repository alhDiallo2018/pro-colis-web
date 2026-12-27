/** Chauffeurs déjà retrouvés par leur numéro, proposés au transfert suivant.
 *  Favoris et récents restent sur l'appareil, isolés par compte. Ils ne font que
 *  préremplir le numéro : le serveur revérifie le chauffeur à chaque fois. */
export interface RelayDriver {
  id: string
  name: string
  phone: string
  favorite: boolean
  /** Dernier transfert lancé vers lui ; 0 s'il est seulement en favori. */
  usedAt: number
}

const MAX_RECENTS = 6
const key = (userId: string) => 'sendprocolis-relay-drivers:' + userId

function sort(rows: RelayDriver[]): RelayDriver[] {
  return [
    ...rows.filter(d => d.favorite).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    ...rows.filter(d => !d.favorite && d.usedAt > 0).sort((a, b) => b.usedAt - a.usedAt).slice(0, MAX_RECENTS),
  ]
}

export function loadRelayDrivers(userId: string | undefined): RelayDriver[] {
  if (!userId) return []
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? '[]')
    if (!Array.isArray(rows)) return []
    return sort(rows.filter(d => typeof d?.id === 'string' && typeof d.name === 'string' && typeof d.phone === 'string'))
  } catch {
    return []
  }
}

/** Ajoute ou met à jour un chauffeur et renvoie la nouvelle liste. */
export function saveRelayDriver(userId: string | undefined, rows: RelayDriver[], driver: RelayDriver): RelayDriver[] {
  const next = sort([...rows.filter(d => d.id !== driver.id), driver])
  if (userId) {
    try {
      localStorage.setItem(key(userId), JSON.stringify(next))
    } catch {
      // Stockage refusé (navigation privée) : la liste vaut pour cette visite.
    }
  }
  return next
}
