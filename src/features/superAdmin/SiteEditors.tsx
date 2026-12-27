import { Button, Input, Switch, Textarea } from '@/ds'
import { newSiteRow, readCustomLinks, readNetwork, readRows, type CustomNetworkLink, type SiteRow } from './siteFields'
import type { FieldDef } from './systemConfigSchema'

interface Props {
  field: FieldDef
  value: string
  error?: string
  onChange: (value: string) => void
}

export function SocialEditor({ field, value, error, onChange }: Props) {
  const network = readNetwork(value)
  const whatsapp = field.key === 'social.whatsapp'
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <Switch
        style={{ flex: '0 0 175px' }}
        label={field.label}
        checked={network.enabled}
        onChange={enabled => onChange(JSON.stringify({ ...network, enabled }))}
      />
      <div style={{ flex: '1 1 300px', minWidth: 0 }}>
        <Input
          label={whatsapp ? 'Numéro ou lien WhatsApp' : 'Adresse ' + field.label}
          type={whatsapp ? 'text' : 'url'}
          value={network.url}
          placeholder={whatsapp ? '+221 … ou https://wa.me/…' : 'https://…'}
          help={whatsapp ? 'Incluez l’indicatif du pays ou collez le lien d’une discussion, d’un groupe ou d’une chaîne.' : undefined}
          onChange={event => onChange(JSON.stringify({ ...network, url: event.target.value }))}
          error={error}
        />
      </div>
    </div>
  )
}

export function CustomSocialEditor({ field, value, error, onChange }: Props) {
  const links = readCustomLinks(value)
  const update = (index: number, patch: Partial<CustomNetworkLink>) => {
    onChange(JSON.stringify(links.map((link, i) => i === index ? { ...link, ...patch } : link)))
  }

  return (
    <div style={{ display: 'grid', gap: 12, minWidth: 0, borderTop: '1px solid var(--border-subtle)', paddingTop: 16 }}>
      <div>
        <strong>{field.label}</strong>
        <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
          Le nom du réseau apparaîtra à côté de son icône de lien dans le pied de page.
        </p>
      </div>
      {links.map((link, index) => (
        <fieldset key={index} style={{ minWidth: 0, margin: 0, padding: 14, border: '1px solid var(--border-subtle)', borderRadius: 12 }}>
          <legend style={{ fontSize: 13, fontWeight: 600 }}>Réseau {index + 1}</legend>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <Input
              label="Nom du réseau"
              value={link.name}
              maxLength={48}
              placeholder="Ex. Telegram"
              style={{ flex: '1 1 180px' }}
              onChange={event => update(index, { name: event.target.value })}
            />
            <Input
              label="Adresse du réseau"
              type="url"
              value={link.url}
              placeholder="https://…"
              style={{ flex: '3 1 280px' }}
              onChange={event => update(index, { url: event.target.value })}
            />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, gap: 8 }}>
            <Switch label="Afficher dans le pied de page" checked={link.enabled} onChange={enabled => update(index, { enabled })} />
            <Button
              type="button" variant="ghost" size="sm" icon="delete"
              onClick={() => onChange(JSON.stringify(links.filter((_, i) => i !== index)))}
            >
              Retirer
            </Button>
          </div>
        </fieldset>
      ))}
      {error && <span role="alert" style={{ color: 'var(--color-danger)', fontSize: 13 }}>{error}</span>}
      <div>
        <Button
          type="button" variant="secondary" icon="add" disabled={links.length >= 40}
          onClick={() => onChange(JSON.stringify([...links, { name: '', url: '', enabled: true }]))}
        >
          Ajouter un réseau
        </Button>
      </div>
    </div>
  )
}

const labels: Record<string, string> = {
  title: 'Titre', text: 'Description', label: 'Libellé', desc: 'Description',
  value: 'Valeur', from: 'Départ', to: 'Arrivée', eta: 'Durée', price: 'Tarif affiché',
  trips: 'Nombre de colis', delay: 'Délai',
}

export function SiteRowsEditor({ field, value, error, onChange }: Props) {
  const rows = readRows(value)
  const blank = newSiteRow(field)
  const columns = Object.keys(blank).filter(key => labels[key])
  const update = (index: number, patch: SiteRow) => {
    onChange(JSON.stringify(rows.map((row, i) => i === index ? { ...row, ...patch } : row)))
  }
  return (
    <fieldset style={{ border: 0, minWidth: 0, margin: 0, padding: 0, display: 'grid', gap: 12 }}>
      <legend style={{ marginBottom: 10, fontWeight: 600 }}>{field.label}</legend>
      {field.description && <small>{field.description}</small>}
      {rows.map((row, i) => (
        <div key={i} style={{
          padding: 14, border: '1px solid var(--border-subtle)', borderRadius: 12,
          display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 165px), 1fr))',
        }}>
          {columns.map(key => {
            const numeric = typeof blank[key] === 'number'
            const label = key === 'price' && numeric ? 'Prix par colis' : labels[key]
            const props = {
              label,
              value: String(row[key] ?? ''),
              onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                update(i, { [key]: event.target.value }),
            }
            return key === 'text' || key === 'desc'
              ? <div key={key} style={{ gridColumn: '1 / -1' }}><Textarea {...props} rows={2} /></div>
              : <Input key={key} {...props} type={numeric ? 'number' : 'text'} min={numeric ? Number(blank[key]) : undefined} />
          })}
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            {field.key === 'site.stats' && (
              <Switch label="Mettre en avant" checked={row.highlight === true} onChange={highlight => update(i, { highlight })} />
            )}
            <Button
              type="button" variant="secondary" size="sm" icon="delete" disabled={rows.length === 1}
              onClick={() => onChange(JSON.stringify(rows.filter((_, index) => index !== i)))}
            >
              Retirer
            </Button>
          </div>
        </div>
      ))}
      {error && <span role="alert" style={{ color: 'var(--color-danger)' }}>{error}</span>}
      <div>
        <Button
          type="button" variant="secondary" size="sm" icon="add" disabled={rows.length >= 40}
          onClick={() => onChange(JSON.stringify([...rows, blank]))}
        >
          Ajouter une ligne
        </Button>
      </div>
    </fieldset>
  )
}
