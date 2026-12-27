import { useSiteContent } from './useSiteContent'
import { MarketingLayout, MarketingHero, MarketingSection, MarketingAlert, MarketingFeatureGrid } from './MarketingLayout'

export function CGUPage() {
    const site = useSiteContent()
    return (
        <MarketingLayout>
            <MarketingHero
                eyebrow="Légal"
                eyebrowIcon="gavel"
                title={site.termsTitle}
                lead={site.termsLead}
                updated={site.termsUpdated}
            />
            <div className="mkt-sections">
                <MarketingAlert tone="info" title="Acceptation">
                    En créant un compte ou en utilisant nos services, vous acceptez sans réserve les présentes Conditions Générales d'Utilisation (CGU).
                </MarketingAlert>

                <MarketingSection title="1. Objet et acceptation" icon="gavel" iconTone="teal">
                    <p>
                        Les présentes Conditions Générales d'Utilisation (CGU) définissent les modalités d'utilisation de la
                        plateforme {site.brandName}. En créant un compte ou en utilisant nos services, vous acceptez sans réserve
                        les présentes CGU.
                    </p>
                </MarketingSection>

                <MarketingSection title="2. Description des services" icon="apps" iconTone="teal">
                    <p>{site.brandName} propose les services suivants :</p>
                    <MarketingFeatureGrid items={site.termsServices} />
                </MarketingSection>

                <MarketingSection title="3. Inscription et compte" icon="person_add" iconTone="indigo">
                    <p>L'accès aux services nécessite la création d'un compte. L'utilisateur s'engage à :</p>
                    <MarketingFeatureGrid items={site.termsAccountRules} />
                    <p>
                        <strong>Responsabilité :</strong> Chaque utilisateur est responsable de toute activité effectuée via son compte.
                    </p>
                </MarketingSection>

                <MarketingSection title="4. Obligations des utilisateurs" icon="rule" iconTone="amber">
                    <p>Les utilisateurs s'engagent à :</p>
                    <MarketingFeatureGrid items={site.termsUserObligations} />
                </MarketingSection>

                <MarketingSection title={'5. Rôle de ' + site.brandName} icon="hub" iconTone="teal">
                    <MarketingAlert tone="info" title="Intermédiaire">
                        {site.brandName} agit exclusivement en tant que plateforme d'intermédiation entre expéditeurs et chauffeurs transporteurs. Elle ne réalise pas elle-même le transport des colis et n'est pas partie au contrat de transport conclu entre l'expéditeur et le chauffeur.
                    </MarketingAlert>
                </MarketingSection>

                <MarketingSection title="6. Tarifs et commissions" icon="payments" iconTone="amber">
                    <p>
                        Les tarifs de transport sont fixés librement entre l'expéditeur et le chauffeur via le système
                        d'offres de la plateforme. {site.brandName} prélève une commission sur chaque transaction, dont le
                        montant est clairement affiché avant validation.
                    </p>
                </MarketingSection>

                <MarketingSection title="7. Paiements" icon="credit_card" iconTone="teal">
                    <p>
                        Les paiements sont traités via des prestataires partenaires agréés, notamment {site.paymentProvider}. Les méthodes
                        de paiement disponibles incluent :
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                        {site.paymentMethods.map((method, index) => (
                            <span key={index} style={{
                                padding: '6px 14px',
                                background: 'var(--surface-page)',
                                borderRadius: 20,
                                border: '1px solid var(--border-subtle)',
                                fontSize: 13,
                                fontWeight: 600,
                                color: 'var(--text-body)'
                            }}>
                                {method.title}
                            </span>
                        ))}
                    </div>
                    <p style={{ marginTop: 12 }}>
                        Les fonds sont sécurisés sur un compte de la plateforme jusqu'à confirmation de la livraison.
                    </p>
                </MarketingSection>

                <MarketingSection title="8. Annulation et remboursement" icon="autorenew" iconTone="amber">
                    <p>Les conditions d'annulation et de remboursement varient selon le statut de l'expédition :</p>
                    <MarketingFeatureGrid items={site.termsCancellation} />
                </MarketingSection>

                <MarketingSection title="9. Propriété intellectuelle" icon="copyright" iconTone="indigo">
                    <p>
                        Tous les éléments de la plateforme (marque, logo, charte graphique, code source, contenus) sont la
                        propriété exclusive de {site.brandName} et sont protégés par les lois relatives à la propriété
                        intellectuelle. Toute reproduction, modification ou exploitation non autorisée est interdite.
                    </p>
                </MarketingSection>

                <MarketingSection title="10. Responsabilité et limitations" icon="shield" iconTone="amber">
                    <p>{site.brandName} s'engage à mettre en œuvre les moyens nécessaires pour assurer la disponibilité et la
                        sécurité de la plateforme. Toutefois, la responsabilité de {site.brandName} ne saurait être engagée :</p>
                    <MarketingFeatureGrid items={site.termsLimitations} />
                </MarketingSection>

                <MarketingSection title="11. Résiliation et suspension de compte" icon="block" iconTone="rose">
                    <p>{site.brandName} se réserve le droit de suspendre ou de résilier un compte utilisateur en cas de :</p>
                    <MarketingFeatureGrid items={site.termsTermination} />
                    <p>
                        L'utilisateur peut également demander la suppression de son compte à tout moment via les paramètres
                        de son profil.
                    </p>
                </MarketingSection>

                <MarketingSection title="12. Modification des CGU" icon="edit_note" iconTone="teal">
                    <p>
                        {site.brandName} se réserve le droit de modifier les présentes CGU à tout moment. Les utilisateurs seront
                        informés de toute modification substantielle par email ou via une notification sur la plateforme au
                        moins {site.noticeDays} jours avant l'entrée en vigueur des modifications.
                    </p>
                    <MarketingAlert tone="amber">
                        L'utilisation continue de la plateforme après cette date vaut acceptation des nouvelles CGU.
                    </MarketingAlert>
                </MarketingSection>

                <MarketingSection title="13. Droit applicable" icon="gavel" iconTone="indigo">
                    <p>
                        Les présentes CGU sont régies par le droit sénégalais. Tout litige relatif à leur interprétation ou
                        exécution relève de la compétence des tribunaux de {site.courtCity}, {site.courtCountry}.
                    </p>
                </MarketingSection>
            </div>
        </MarketingLayout>
    )
}
