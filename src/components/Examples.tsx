import { useState } from 'react'
import { api } from '@/lib/api/client'
import { Button, Icon, Toast } from '@/ds'
import './examples.css'

// Les modèles sont publics. Leur adresse suit le même serveur que le compte,
// y compris quand la PWA et l'API sont sur deux domaines distincts.
const base = () => (api.defaults?.baseURL || '/api/v1').replace(/\/$/, '')
const url = (file: string) => base() + '/public/examples/' + file

export function ImportExamples({ kind, limit }: { kind: 'colis' | 'navettes'; limit: number }) {
  const parcels = kind === 'colis'
  return <section className="pc-examples">
    <strong>{parcels ? 'Modèle d’envoi groupé' : 'Modèle de ligne de bus'}</strong>
    <p>{parcels
      ? 'Une ligne par colis, jusqu’à ' + limit + '. Renseignez le nom, le téléphone, la description et le poids en kg. Adresse et e-mail facultatifs.'
      : 'Un arrêt par ligne, jusqu’à 50 par fichier. Répétez le numéro de la navette, indiquez la zone ou son identifiant et les minutes depuis le départ. Commencez à 0 puis augmentez à chaque arrêt. Prévoyez 2 à 40 arrêts par trajet.'}</p>
    <p>Gardez les en-têtes et remplacez les exemples avant l’import.</p>
    <div>{['xlsx', 'csv'].map(ext => <a key={ext} href={url(kind + '.' + ext)} download>
      <Icon name="download" size={17} />{ext === 'xlsx' ? 'Modèle Excel' : 'Modèle CSV'}
    </a>)}</div>
  </section>
}

const languages = { 'Node.js': 'procolis.mjs', 'Java': 'ProColis.java', 'Python': 'procolis.py' }
type Language = keyof typeof languages

export function DeveloperExamples() {
  const [language, select] = useState<Language>('Node.js')
  const [sample, setSample] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function read(lang: Language) {
    select(lang)
    setBusy(true)
    setMessage('')
    setSample('')
    try {
      const response = await fetch(url(languages[lang]), { credentials: 'omit' })
      if (!response.ok) throw new Error()
      const source = await response.text()
      if (!source.includes('PROCOLIS_API_KEY')) throw new Error()
      setSample(source)
    } catch {
      setMessage('Exemple indisponible. Réessayez ou téléchargez le kit complet.')
    } finally {
      setBusy(false)
    }
  }
  return <section className="pc-examples">
    <strong>Exemples pour votre serveur</strong>
    <p>Le kit contient les trois programmes, un fichier colis.json et un guide. La commande liste permet de tester la lecture. La commande creer publie un vrai colis.</p>
    <div><a href={url('kit-api.zip')} download><Icon name="download" size={18} />Télécharger le kit API</a></div>
    <p>Définissez <code>PROCOLIS_API_KEY</code> sur le serveur et utilisez cette adresse pour <code>PROCOLIS_API_URL</code>.</p>
    <code>{new URL(base() + '/public/business', window.location.origin).href}</code>
    <div>{(Object.keys(languages) as Language[]).map(lang =>
      <Button key={lang} size="sm" variant={sample && lang === language ? 'primary' : 'secondary'}
        disabled={busy} onClick={() => void read(lang)}>{lang}</Button>)}</div>
    {busy && <p role="status">Chargement de l’exemple…</p>}
    {sample && <>
      <pre tabIndex={0}><code>{sample}</code></pre>
      <div>
        <Button size="sm" icon="content_copy" onClick={async () => {
          try { await navigator.clipboard.writeText(sample); setMessage('Code copié.') }
          catch { setMessage('Sélectionnez le code ou téléchargez le fichier.') }
        }}>Copier</Button>
        <a href={url(languages[language])} download>{languages[language]}</a>
        <a href={url('colis.json')} download>colis.json</a>
      </div>
    </>}
    {message && <Toast message={message} />}
  </section>
}
