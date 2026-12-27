import { SOCIAL_PLATFORMS, validSiteUrl, whatsappUrl } from '../marketing/siteLinks'
import type { FieldDef } from './systemConfigSchema'

export type SiteRow = Record<string, string | number | boolean>
export interface NetworkLink { url: string; enabled: boolean }
export interface CustomNetworkLink extends NetworkLink { name: string }

export function readCustomLinks(raw: string): CustomNetworkLink[] {
  return readRows(raw).map(row => ({
    name: typeof row.name === 'string' ? row.name : '',
    url: typeof row.url === 'string' ? row.url : '',
    enabled: row.enabled === true,
  }))
}

export function readNetwork(raw: string): NetworkLink {
  try {
    const parsed = JSON.parse(raw)
    return { url: typeof parsed.url === 'string' ? parsed.url : '', enabled: parsed.enabled === true }
  } catch {
    return { url: '', enabled: false }
  }
}

// Les champs invisibles (icône, style) doivent être conservés lors de
// l'édition. Une ligne ajoutée reçoit un style neutre du même type.
export function newSiteRow(field: FieldDef): SiteRow {
  const sample = (field.defaultValue as SiteRow[])[0]
  return Object.fromEntries(Object.entries(sample).map(([key, value]) => {
    if (key === 'tone') return [key, 'teal']
    if (key === 'icon') return [key, 'check_circle']
    if (typeof value === 'number') return [key, key === 'trips' ? 1 : 0]
    return [key, '']
  }))
}

export function readRows(raw: string): SiteRow[] {
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.every(row => row && typeof row === 'object')) return parsed
  } catch {
    // Une clé historique illisible peut être remplacée dans le formulaire.
  }
  return []
}

function required(value: string) {
  if (!value.trim()) throw new Error('Ce champ est obligatoire.')
  if (value.trim().length > 2000) throw new Error('Maximum 2 000 caractères.')
  return value.trim()
}

export function parseSiteInput(field: FieldDef, raw: string) {
  switch (field.kind) {
    case 'social': {
      const network = readNetwork(raw)
      const url = field.key === 'social.whatsapp' ? whatsappUrl(network.url) : network.url.trim()
      if ((network.enabled || url) && !validSiteUrl(field.key, url)) {
        if (field.key === 'social.whatsapp') throw new Error('Utilisez un numéro avec indicatif international ou un lien HTTPS WhatsApp.')
        throw new Error('Saisissez une adresse HTTPS valide pour ' + field.label + '.')
      }
      return { url, enabled: network.enabled }
    }
    case 'custom-social': {
      const names = new Set(Object.keys(SOCIAL_PLATFORMS))
      const links = readCustomLinks(raw)
      if (links.length > 40) throw new Error('Maximum 40 réseaux supplémentaires.')
      return links.map((entry, i) => {
        const name = entry.name.trim()
        const url = entry.url.trim()
        if (!name || name.length > 48) throw new Error('Indiquez le nom du réseau ' + (i + 1) + ' (48 caractères maximum).')
        const normalized = name.normalize('NFKC').toLowerCase().replace(/\s/g, '')
        if (names.has(normalized)) throw new Error('Le réseau « ' + name + ' » existe déjà.')
        names.add(normalized)
        if ((entry.enabled || url) && !validSiteUrl(field.key, url)) {
          throw new Error('Saisissez une adresse HTTPS valide pour ' + name + '.')
        }
        return { name, url, enabled: entry.enabled }
      })
    }
    case 'url': {
      const value = raw.trim()
      if (!validSiteUrl(field.key, value)) throw new Error('Adresse invalide pour cette destination.')
      return value
    }
    case 'number': {
      const n = Number(raw)
      if (!Number.isInteger(n) || n < 1 || n > 3650) throw new Error('Entier attendu entre 1 et 3 650.')
      return n
    }
    case 'lines': {
      // Une virgule peut faire partie d'une phrase. Seul un saut de ligne sépare les éléments.
      const lines = raw.split('\n').map(line => line.trim()).filter(Boolean)
      if (!lines.length || lines.length > 40) throw new Error('Indiquez entre 1 et 40 lignes.')
      return lines.map(required)
    }
    case 'rows': {
      const rows = readRows(raw)
      if (!rows.length || rows.length > 40) throw new Error('Indiquez entre 1 et 40 éléments.')
      const example = newSiteRow(field)
      return rows.map((row, i) => {
        const result = { ...row }
        for (const [key, sample] of Object.entries(example)) {
          const value = String(row[key] ?? '').trim()
          if (typeof sample === 'number') {
            const n = Number(value)
            const min = key === 'trips' ? 1 : 0
            const max = key === 'trips' ? 3650 : 1000000000
            if (!value || !Number.isInteger(n) || n < min || n > max) {
              throw new Error('Vérifiez le nombre de colis et le prix de la ligne ' + (i + 1) + '.')
            }
            result[key] = n
          } else {
            if ((key === 'from' || key === 'to') && value.length > 100) throw new Error('Ville trop longue.')
            const optional = field.key === 'site.termsTermination' && key === 'text'
            result[key] = optional && !value ? '' : required(value)
          }
        }
        return result
      })
    }
    default:
      return required(raw)
  }
}
