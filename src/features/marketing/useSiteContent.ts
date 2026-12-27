import { useMemo } from 'react'
import { usePublicConfig } from '@/lib/usePublicConfig'
import { SITE_DEFAULTS, type SiteContent } from './siteContent'
import { isSiteUrlKey, validSiteUrl } from './siteLinks'

// Sélectionner uniquement les champs connus. Un tableau invalide ne doit
// jamais empêcher le reste de la page de s'afficher pendant une mise à jour.
function compatible(value: unknown, sample: unknown): boolean {
  if (typeof sample === 'string') return typeof value === 'string' && (sample === '' || value.trim().length > 0)
  if (typeof sample === 'number') return Number.isSafeInteger(value) && Number(value) >= 0
  if (Array.isArray(sample)) return Array.isArray(value) && value.length > 0 &&
    value.every(row => compatible(row, sample[0]))
  if (value && sample && typeof value === 'object' && typeof sample === 'object') {
    return Object.entries(sample).every(([key, expected]) =>
      compatible((value as Record<string, unknown>)[key], expected))
  }
  return false
}

export function resolveSiteContent(overrides?: Partial<SiteContent>, name?: string, host?: string): SiteContent {
  const site = { ...SITE_DEFAULTS, brandName: name?.trim() || SITE_DEFAULTS.brandName }
  for (const [key, value] of Object.entries(overrides ?? {})) {
    if (!Object.hasOwn(SITE_DEFAULTS, key) || key === 'brandName') continue
    const valid = isSiteUrlKey('site.' + key)
      ? typeof value === 'string' && validSiteUrl('site.' + key, value)
      : compatible(value, SITE_DEFAULTS[key as keyof SiteContent])
    if (valid) Object.assign(site, { [key]: value })
  }

  // Substitutions en texte brut. Les mêmes délais alimentent les documents
  // et le message envoyé après le dépôt d'une réclamation.
  const tokens: Record<string, string> = {
    marque: site.brandName, MARQUE: site.brandName.toUpperCase(),
    accuse: String(site.ackHours), resolution: String(site.resolutionDays),
    prestataires: [site.paymentProvider, host].filter(Boolean).join(', '),
  }
  const format = (text: string) => text.replace(/\{(marque|MARQUE|accuse|resolution|prestataires)\}/g, (_, key) => tokens[key])
  for (const [key, value] of Object.entries(site)) {
    if (typeof value === 'string' && key !== 'brandName' && !isSiteUrlKey('site.' + key)) {
      Object.assign(site, { [key]: format(value) })
    }
  }
  site.privacyRecipients = site.privacyRecipients.map(row => ({ ...row, title: format(row.title), text: format(row.text) }))
  site.installSteps = site.installSteps.map(row => ({ ...row, title: format(row.title), text: format(row.text) }))
  site.claimsProcessingDelays = site.claimsProcessingDelays.map(row => ({ ...row, text: format(row.text) }))
  return site
}

export function useSiteContent() {
  const { data } = usePublicConfig()
  const name = data?.branding?.appName
  const site = data?.site
  const host = data?.legal?.hostName
  return useMemo(() => resolveSiteContent(site, name, host), [site, name, host])
}
