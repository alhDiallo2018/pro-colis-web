import type { Advertisement } from '@/lib/api/advertisements'

export function activePickup(ad: Advertisement, now = Date.now()) {
  const window = ad.pickupPlan?.window
  if (
    ad.status !== 'open' ||
    !window ||
    window.closed ||
    Date.parse(window.openUntil) <= now
  )
    return undefined
  return ad.itinerary?.stops.find((s) => s.zoneId === window.zoneId)
}

// Le terminus n'est jamais un lieu de collecte. L'API renvoie le délai
// corrigé de chaque arrêt et la charge disponible jusqu'au suivant.
export function choices(ad: Advertisement, now = Date.now()) {
  const stops = ad.itinerary?.stops ?? []
  return stops.slice(0, -1).filter((s, i) => {
    const leg = ad.pickupPlan?.legs[i]
    return ad.status === 'open' && leg?.zoneId === s.zoneId && leg.until > now
  })
}
export function capacity(ad: Advertisement, from: string, to: string) {
  const stops = ad.itinerary?.stops ?? []
  const first = stops.findIndex((s) => s.zoneId === from)
  const last = stops.findIndex((s) => s.zoneId === to)
  if (first < 0 || last <= first) return 0
  const legs = ad.pickupPlan?.legs.slice(first, last) ?? []
  if (legs.length !== last - first || legs.some((l) => l.remainingKg == null))
    return null
  return Math.min(...legs.map((l) => l.remainingKg!))
}
