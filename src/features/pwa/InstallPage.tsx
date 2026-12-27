import { useBranding } from '@/lib/usePublicConfig'
import { useSiteContent } from '@/features/marketing/useSiteContent'
import { Link } from 'react-router-dom'
import { MarketingLayout } from '@/features/marketing/MarketingLayout'
import { usePwa } from './context'

export function InstallPage() {
  const site = useSiteContent()
  const { iconUrl } = useBranding()
  const { installed } = usePwa()
  return (
    <MarketingLayout variant="document">
      <div className="pwa-page">
      <div className="pwa-install-layout">
        <section className="pwa-intro" aria-labelledby="install-title">
          <p className="pwa-eyebrow">IPHONE & IPAD</p>
          <h1 id="install-title">{site.installTitle}<br />{site.installAccent}</h1>
          <p>{site.installLead}</p>
          <div className="pwa-app-preview">
            <img src={iconUrl} alt={'Icône ' + site.brandName} width="88" height="88" />
            <div><strong>{site.brandName}</strong><span>{site.installTagline}</span></div>
          </div>
          <Link className="pwa-primary-link" to="/app">{installed ? 'Ouvrir mon espace' : 'Continuer dans le navigateur'} <span aria-hidden="true">→</span></Link>
        </section>
        <section className="pwa-steps" aria-labelledby="steps-title">
          {installed ? (
            <>
              <p className="pwa-eyebrow">VOUS ÊTES PRÊT</p>
              <h2 id="steps-title">{site.brandName} est ouvert en mode application.</h2>
              <p>Connectez-vous pour retrouver vos colis et vos messages.</p>
            </>
          ) : (
            <>
              <p className="pwa-eyebrow">INSTALLATION GRATUITE</p>
              <h2 id="steps-title">{site.installStepsTitle}</h2>
              <ol>
                {site.installSteps.map((step, i) => (
                  <li key={i}><strong>{step.title}</strong><p>{step.text}</p></li>
                ))}
              </ol>
              <p className="pwa-tip">{site.installTip}</p>
            </>
          )}
          <p className="pwa-connection-note">Une connexion Internet est nécessaire pour les colis, les paiements et les messages.</p>
        </section>
      </div>
      <p className="pwa-other-devices">Sur Android ou ordinateur, utilisez l’option d’installation du menu de votre navigateur lorsqu’elle est disponible.</p>
      </div>
    </MarketingLayout>
  )
}
