import { describe, expect, it } from 'vitest'
import { SITE_DEFAULTS } from '../marketing/siteContent'
import { resolveSiteContent } from '../marketing/useSiteContent'
import { SITE_SECTIONS } from './siteSections'
import { parseFieldInput, stringifyFieldValue } from './systemConfigSchema'

const fields = SITE_SECTIONS.flatMap(section => section.fields)
const youtube = fields.find(field => field.key === 'social.youtube')!

describe('Configuration du site public', () => {
  it('propose un champ éditable pour chaque valeur du catalogue, sans perdre les virgules', () => {
    const { brandName, ...defaults } = SITE_DEFAULTS
    expect(brandName).toBeTruthy()
    const siteFields = fields.filter(field => field.key.startsWith('site.'))
    expect(siteFields.map(field => field.key).sort()).toEqual(Object.keys(defaults).map(key => 'site.' + key).sort())
    for (const field of siteFields) {
      const raw = stringifyFieldValue(field, field.defaultValue)
      expect(parseFieldInput(field, raw), field.key).toEqual(field.defaultValue)
    }
  })

  it('conserve une adresse désactivée et limite les liens au domaine du réseau', () => {
    const link = { url: 'https://www.youtube.com/@demo', enabled: false }
    expect(parseFieldInput(youtube, stringifyFieldValue(youtube, link))).toEqual(link)
    for (const url of ['', 'http://youtube.com', 'https://youtube.com.example.net', 'https://x@youtube.com']) {
      expect(() => parseFieldInput(youtube, JSON.stringify({ url, enabled: true }))).toThrow()
    }
  })

  it('convertit un numéro international et accepte les liens WhatsApp officiels', () => {
    const field = fields.find(field => field.key === 'social.whatsapp')!
    const parse = (url: string) => parseFieldInput(field, JSON.stringify({ enabled: true, url }))
    expect(parse('+221 77 123 45 67')).toEqual({ enabled: true, url: 'https://wa.me/221771234567' })
    expect(parse('00221771234567')).toEqual(parse('+221771234567'))
    const url = 'https://www.whatsapp.com/channel/exemple'
    expect(parse(url)).toEqual({ enabled: true, url })
    for (const bad of ['+221', '771234567', 'https://wa.me.example.org/', 'javascript:alert(1)']) {
      expect(() => parse(bad)).toThrow()
    }
  })

  it('autorise de nouveaux réseaux sans doublon et le retrait du dernier lien', () => {
    const field = fields.find(field => field.key === 'social.custom')!
    const link = { name: 'Mastodon', url: 'https://social.example.org/@demo', enabled: true }
    const parse = (links: unknown[]) => parseFieldInput(field, JSON.stringify(links))
    expect(parse([link])).toEqual([link])
    expect(parse([])).toEqual([])
    expect(() => parse([link, { ...link, name: ' MASTODON ' }])).toThrow()
    expect(() => parse([{ ...link, name: 'WhatsApp' }])).toThrow()
    expect(() => parse([{ ...link, url: 'javascript:alert(1)' }])).toThrow()
  })

  it('utilise les délais communs et ignore une surcharge mal formée', () => {
    const site = resolveSiteContent({
      ackHours: 24, resolutionDays: 3, stats: [], demoVideo: '//example.org/file.mp4',
    }, 'Ma marque')
    expect(site.stats).toEqual(SITE_DEFAULTS.stats)
    expect(site.demoVideo).toEqual(SITE_DEFAULTS.demoVideo)
    expect(site.contactLead).toContain('Ma marque')
    expect(site.claimsProcessingDelays[0].text).toContain('24 heures')
    expect(site.claimsProcessingDelays[1].text).toContain('3 jours')
  })
})
