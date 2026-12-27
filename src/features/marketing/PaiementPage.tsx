import { useSiteContent } from './useSiteContent'
import { SupportEmailLink } from './SupportLinks'
import { MarketingLayout, MarketingHero, MarketingSection, MarketingAlert, MarketingFeatureGrid } from './MarketingLayout'

export function PaiementPage() {
    const site = useSiteContent()
    return (
        <MarketingLayout>
            <MarketingHero
                eyebrow="Paiement"
                eyebrowIcon="payments"
                title={site.paymentTitle}
                lead={site.paymentLead}
                updated={site.paymentUpdated}
            />
            <div className="mkt-sections">
                <MarketingAlert tone="info" title="Paiements sécurisés">
                    Tous les paiements sont traités via {site.paymentProvider}, notre partenaire agréé, avec la plus haute sécurité pour vos transactions.
                </MarketingAlert>

                <MarketingSection title="1. Méthodes de paiement acceptées" icon="credit_card" iconTone="teal">
                    <p>{site.brandName} propose plusieurs méthodes de paiement adaptées au marché sénégalais et aux envois internationaux :</p>
                    <MarketingFeatureGrid items={site.paymentMethods} />
                </MarketingSection>

                <MarketingSection title="2. Traitement des paiements" icon="hub" iconTone="teal">
                    <MarketingAlert tone="info" title="Partenaire">
                        Tous les paiements électroniques sont traités par l'intermédiaire de {site.paymentProvider}, notre partenaire de paiement agréé, qui garantit la conformité avec les normes de sécurité internationales.
                    </MarketingAlert>
                    <MarketingAlert tone="info" title="Compte séquestre">
                        Le montant est débité immédiatement et conservé sur un compte séquestre de la plateforme jusqu'à la confirmation de la livraison du colis.
                    </MarketingAlert>
                </MarketingSection>

                <MarketingSection title="3. Sécurité des transactions" icon="shield" iconTone="teal">
                    <p>La sécurité de vos transactions est notre priorité. {site.brandName} met en œuvre les mesures suivantes :</p>
                    <MarketingFeatureGrid items={site.paymentSecurity} />
                </MarketingSection>

                <MarketingSection title="4. Frais et commissions" icon="payments" iconTone="amber">
                    <p>{site.brandName} prélève une commission sur chaque transaction réussie. Le montant de la commission est :</p>
                    <MarketingFeatureGrid items={site.paymentFees} />
                    <p>
                        Des frais additionnels peuvent s'appliquer pour les paiements par carte bancaire ou mobile money,
                        conformément aux conditions des prestataires de paiement.
                    </p>
                </MarketingSection>

                <MarketingSection title="5. Délais de traitement" icon="schedule" iconTone="teal">
                    <p>Les délais de traitement varient selon la méthode de paiement utilisée :</p>
                    <MarketingFeatureGrid items={site.paymentDelays} />
                </MarketingSection>

                <MarketingSection title="6. Remboursements" icon="autorenew" iconTone="teal">
                    <p>Les remboursements sont traités selon notre politique d'annulation et de remboursement :</p>
                    <MarketingFeatureGrid items={site.paymentRefunds} />
                </MarketingSection>

                <MarketingSection title="7. Litiges de paiement" icon="report" iconTone="rose">
                    <p>
                        En cas de litige concernant un paiement, contactez immédiatement notre service client à{' '}
                        <SupportEmailLink />.
                    </p>
                    <div style={{
                        marginTop: 16,
                        padding: 16,
                        background: 'var(--surface-sunken)',
                        borderRadius: 12,
                        border: '1px solid var(--border-subtle)'
                    }}>
                        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-strong)', marginBottom: 10 }}>
                            Nos engagements :
                        </div>
                        <ul>
                            <li><strong>Accusé de réception</strong> — sous {site.ackHours} heures ouvrées</li>
                            <li><strong>Enquête et suivi</strong> — vous tenir informé de l'avancement</li>
                            <li><strong>Solution</strong> — dans un délai maximum de {site.resolutionDays} jours ouvrés</li>
                        </ul>
                    </div>
                    <p>Si le litige n'est pas résolu à l'amiable, vous pouvez saisir les autorités compétentes au {site.courtCountry}.</p>
                </MarketingSection>
            </div>
        </MarketingLayout>
    )
}
