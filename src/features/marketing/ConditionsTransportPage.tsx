import { useSiteContent } from './useSiteContent'
import { SupportEmailLink } from './SupportLinks'
import { MarketingLayout, MarketingHero, MarketingSection, MarketingAlert, MarketingFeatureGrid } from './MarketingLayout'

export function ConditionsTransportPage() {
    const site = useSiteContent()
    return (
        <MarketingLayout>
            <MarketingHero
                eyebrow="Transport"
                eyebrowIcon="local_shipping"
                title={site.transportTitle}
                lead={site.transportLead}
                updated={site.transportUpdated}
            />
            <div className="mkt-sections">
                <MarketingAlert tone="amber" title="À lire attentivement">
                    L'utilisation de la plateforme {site.brandName} pour l'envoi ou le transport de colis implique l'acceptation pleine et entière des présentes conditions de transport.
                </MarketingAlert>

                <MarketingSection title="1. Acceptation des conditions" icon="check_circle" iconTone="green">
                    <p>
                        En créant une expédition, l'expéditeur et le chauffeur reconnaissent avoir pris connaissance
                        et accepté sans réserve ces conditions de transport.
                    </p>
                </MarketingSection>

                <MarketingSection title="2. Obligations de l'expéditeur" icon="rule" iconTone="teal">
                    <p>L'expéditeur s'engage à :</p>
                    <MarketingFeatureGrid items={site.transportSenderObligations} />
                </MarketingSection>

                <MarketingSection title="3. Colis interdits" icon="block" iconTone="rose">
                    <p><strong>Sont strictement interdits au transport :</strong></p>
                    <MarketingFeatureGrid items={site.transportForbidden} />
                </MarketingSection>

                <MarketingSection title="4. Contrôle des colis" icon="search" iconTone="teal">
                    <MarketingAlert tone="info" title="Droit de contrôle">
                        {site.brandName} et les chauffeurs partenaires se réservent le droit de vérifier le contenu des colis en cas de suspicion légitime. Tout refus de contrôle pourra entraîner le refus de prise en charge du colis sans remboursement.
                    </MarketingAlert>
                </MarketingSection>

                <MarketingSection title="5. Délais de livraison" icon="schedule" iconTone="amber">
                    <MarketingFeatureGrid items={site.transportDelays} />
                </MarketingSection>

                <MarketingSection title="6. Livraison et remise du colis" icon="verified" iconTone="green">
                    <MarketingAlert tone="info" title="Code PIN">
                        La livraison est réputée effectuée lorsque le colis est remis au destinataire contre communication du code PIN de confirmation. Le destinataire est tenu de vérifier l'état du colis au moment de la réception.
                    </MarketingAlert>
                </MarketingSection>

                <MarketingSection title="7. Annulation" icon="autorenew" iconTone="amber">
                    <p>L'annulation d'une expédition est possible :</p>
                    <MarketingFeatureGrid items={site.transportCancel} />
                </MarketingSection>

                <MarketingSection title="8. Limitation de responsabilité" icon="shield" iconTone="amber">
                    <MarketingAlert tone="amber" title="Intermédiaire">
                        {site.brandName} agit en tant que plateforme d'intermédiation. La société n'est pas responsable des dommages causés au colis pendant le transport, sauf négligence avérée de la plateforme. La responsabilité du transport incombe au chauffeur mandaté par l'expéditeur.
                    </MarketingAlert>
                </MarketingSection>

                <MarketingSection title="9. Réclamations relatives au transport" icon="report" iconTone="rose">
                    <p>
                        Toute réclamation concernant un colis doit être adressée à{' '}
                        <SupportEmailLink />{' '}
                        dans les <strong>{site.claimHours} heures</strong> suivant la livraison (ou la date prévue de livraison en cas de retard).
                    </p>
                    <div style={{
                        marginTop: 16,
                        padding: 16,
                        background: 'var(--surface-sunken)',
                        borderRadius: 12,
                        border: '1px solid var(--border-subtle)'
                    }}>
                        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-strong)', marginBottom: 10 }}>
                            Informations requises :
                        </div>
                        <ul>
                            <li>numéro de suivi du colis</li>
                            <li>date et heure de l'expédition</li>
                            <li>description détaillée du problème rencontré</li>
                            <li>photos du colis endommagé le cas échéant</li>
                        </ul>
                    </div>
                </MarketingSection>
            </div>
        </MarketingLayout>
    )
}
