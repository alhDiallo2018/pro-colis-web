import { useSiteContent } from './useSiteContent'
import { Link } from 'react-router-dom'
import { useLegalConfig, useSupportContact } from '@/lib/usePublicConfig'

/** La configuration arrive après le premier rendu et peut rester indisponible.
 * Un lien interne reste utilisable même sans destinataire pour mailto. */
export function SupportEmailLink() {
  const { email } = useSupportContact()
  return email
    ? <a href={`mailto:${email}`}>{email}</a>
    : <Link to="/contact">la page de contact</Link>
}

export function SupportContactCards() {
  const { email, technicalPhone, phone } = useSupportContact()
  const { address } = useLegalConfig()
  const site = useSiteContent()
  const number = technicalPhone || phone

  return (
    <div className="mkt-grid">
      {email ? (
        <a href={`mailto:${email}`} className="mkt-contact-card">
          <div className="mkt-contact-card-icon"><span className="material-symbols-rounded" aria-hidden="true">mail</span></div>
          <div>
            <div className="mkt-contact-card-label">Email</div>
            <div className="mkt-contact-card-value">{email}</div>
          </div>
        </a>
      ) : (
        <Link to="/contact" className="mkt-contact-card">
          <div className="mkt-contact-card-icon"><span className="material-symbols-rounded" aria-hidden="true">support_agent</span></div>
          <div className="mkt-contact-card-value">Contacter le support</div>
        </Link>
      )}
      {number && (
        <a href={`tel:${number.replace(/\s/g, '')}`} className="mkt-contact-card">
          <div className="mkt-contact-card-icon"><span className="material-symbols-rounded" aria-hidden="true">call</span></div>
          <div>
            <div className="mkt-contact-card-label">Téléphone</div>
            <div className="mkt-contact-card-value">{number}</div>
          </div>
        </a>
      )}
      <div className="mkt-contact-card">
        <div className="mkt-contact-card-icon"><span className="material-symbols-rounded" aria-hidden="true">pin_drop</span></div>
        <div>
          <div className="mkt-contact-card-label">Adresse</div>
          <div className="mkt-contact-card-value">{address || site.location}</div>
        </div>
      </div>
    </div>
  )
}
