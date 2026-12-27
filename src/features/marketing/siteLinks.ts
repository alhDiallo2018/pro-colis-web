export const SOCIAL_PLATFORMS = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  whatsapp: 'WhatsApp',
} as const

export type Platform = keyof typeof SOCIAL_PLATFORMS

const destinations: Record<string, string[]> = {
  'social.facebook': ['facebook.com'],
  'social.instagram': ['instagram.com'],
  'social.linkedin': ['linkedin.com'],
  'social.tiktok': ['tiktok.com'],
  'social.youtube': ['youtube.com', 'youtu.be'],
  'social.whatsapp': ['wa.me', 'whatsapp.com'],
  'social.custom': [],
  'site.playStoreUrl': ['play.google.com'],
  'site.appStoreUrl': ['apps.apple.com'],
  'site.mapUrl': [],
  'site.demoVideo': [],
  'site.demoPoster': [],
}

// Le numéro n'est converti qu'avec un indicatif explicite. Les liens
// WhatsApp de groupe, de chaîne et de discussion passent tels quels.
export function whatsappUrl(input: string): string {
  const compact = input.replace(/[\s().-]/g, '')
  const number = /^(?:\+|00)([1-9]\d{6,14})$/.exec(compact)
  return number ? 'https://wa.me/' + number[1] : input.trim()
}

// Valider aussi à l'affichage pour ne jamais créer de lien exécutable,
// même si une ancienne API ou un cache renvoie une URL mal formée.
export function validSiteUrl(key: string, value: string): boolean {
  const domains = destinations[key]
  if (!domains || typeof value !== 'string' || value.length > 2048) return false
  if (key === 'site.demoVideo' || key === 'site.demoPoster') {
    if (/^\/(?!\/)[^\s\\]+$/.test(value)) return true
  }
  if (!value) return key === 'site.appStoreUrl' || key === 'site.mapUrl'
  try {
    const url = new URL(value)
    return /^https:\/\//i.test(value) && !url.username && !url.password && !url.port &&
      (!domains.length || domains.some(host => url.hostname === host || url.hostname.endsWith('.' + host)))
  } catch {
    return false
  }
}

export function isSiteUrlKey(key: string) {
  return Object.hasOwn(destinations, key)
}
