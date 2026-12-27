import { useSiteContent } from './useSiteContent'
import { SupportEmailLink } from './SupportLinks'
import { MarketingLayout, MarketingHero, MarketingSection, MarketingAlert, MarketingFeatureGrid } from './MarketingLayout'

export function ConfidentialitePage() {
    const site = useSiteContent()

    return (
        <MarketingLayout>
            <MarketingHero
                eyebrow="Vie privée"
                eyebrowIcon="lock"
                title={site.privacyTitle}
                lead={site.privacyLead}
                updated={site.privacyUpdated}
            />
            <div className="mkt-sections">
                <MarketingAlert tone="info">
                    {site.brandName} accorde une importance primordiale à la protection de vos données personnelles. La présente politique de confidentialité décrit les données que nous collectons, comment nous les utilisons et les droits dont vous disposez.
                </MarketingAlert>

                <MarketingSection title="1. Données collectées" icon="database" iconTone="teal">
                    <p>Dans le cadre de l'utilisation de la plateforme, nous collectons les données suivantes :</p>
                    <MarketingFeatureGrid items={site.privacyDataCollected} />
                </MarketingSection>

                <MarketingSection title="2. Finalités du traitement" icon="target" iconTone="teal">
                    <p>Vos données sont collectées et traitées pour les finalités suivantes :</p>
                    <MarketingFeatureGrid items={site.privacyPurposes} />
                </MarketingSection>

                <MarketingSection title="3. Base légale" icon="gavel" iconTone="indigo">
                    <p>Le traitement de vos données repose sur les bases légales suivantes :</p>
                    <MarketingFeatureGrid items={site.privacyLegalBasis} />
                </MarketingSection>

                <MarketingSection title="4. Conservation des données" icon="schedule" iconTone="teal">
                    <p>Vos données personnelles sont conservées pour une durée limitée :</p>
                    <MarketingFeatureGrid items={site.privacyRetention} />
                </MarketingSection>

                <MarketingSection title="5. Destinataires des données" icon="group" iconTone="teal">
                    <p>Vos données sont accessibles uniquement aux destinataires suivants :</p>
                    <MarketingFeatureGrid items={site.privacyRecipients} />
                    <MarketingAlert tone="info" title="Engagements">
                        {site.brandName} ne vend ni ne partage vos données personnelles à des tiers à des fins commerciales.
                    </MarketingAlert>
                </MarketingSection>

                <MarketingSection title="6. Sécurité des données" icon="shield" iconTone="teal">
                    <p>Nous mettons en œuvre des mesures techniques et organisationnelles appropriées :</p>
                    <MarketingFeatureGrid items={site.privacySecurity} />
                </MarketingSection>

                <MarketingSection title="7. Vos droits" icon="account_circle" iconTone="teal">
                    <p>Conformément à la réglementation applicable, vous disposez des droits suivants :</p>
                    <MarketingFeatureGrid items={site.privacyRights} />
                    <p>
                        Pour exercer vos droits, contactez-nous à{' '}
                        <SupportEmailLink />
                    </p>
                </MarketingSection>

                <MarketingSection title="8. Délégué à la protection des données (DPO)" icon="support_agent" iconTone="teal">
                    <p>
                        Pour toute question relative à la protection de vos données personnelles, contactez notre DPO :{' '}
                        <SupportEmailLink />
                    </p>
                </MarketingSection>

                <MarketingSection title="9. Cookies" icon="cookie" iconTone="amber">
                    <p>La plateforme {site.brandName} utilise des cookies strictement nécessaires à son fonctionnement :</p>
                    <MarketingFeatureGrid items={site.privacyCookies} />
                    <p>
                        Aucun cookie publicitaire ou de suivi tiers n'est utilisé sur la plateforme. Vous pouvez configurer
                        votre navigateur pour bloquer les cookies, mais certaines fonctionnalités pourraient ne plus être
                        accessibles.
                    </p>
                </MarketingSection>

                <MarketingSection title="10. Modifications de la politique de confidentialité" icon="edit_note" iconTone="teal">
                    <p>
                        {site.brandName} se réserve le droit de modifier la présente politique à tout moment. En cas de
                        modification substantielle, les utilisateurs seront informés par email ou via une notification
                        sur la plateforme au moins {site.noticeDays} jours avant l'entrée en vigueur des modifications.
                    </p>
                    <MarketingAlert tone="amber">
                        Nous vous invitons à consulter régulièrement cette page pour prendre connaissance de toute mise à jour.
                    </MarketingAlert>
                </MarketingSection>
            </div>
        </MarketingLayout>
    )
}
