import { useSiteContent } from './useSiteContent'
import { SupportContactCards, SupportEmailLink } from './SupportLinks'
import type { ReactNode } from 'react'
import { MarketingLayout, MarketingHero, MarketingSection, MarketingAlert, MarketingFeatureGrid } from './MarketingLayout'

export function RemboursementPage() {
    const site = useSiteContent()

    const steps: Array<{ step: string; label: string; desc: ReactNode }> = [
        { step: '1', label: 'Signaler le problème', desc: `dans les ${site.claimHours} heures suivant la livraison (ou la date prévue)` },
        { step: '2', label: 'Envoyer un email', desc: (
                <>
                    à <strong><SupportEmailLink /></strong> avec votre numéro de suivi,
                    une description du problème et des photos le cas échéant
                </>
            ) },
        { step: '3', label: 'Évaluation', desc: `notre équipe évaluera votre dossier et vous proposera une solution dans un délai de ${site.resolutionDays} jours ouvrés` }
    ]


    return (
        <MarketingLayout>
            <MarketingHero
                eyebrow="Garantie"
                eyebrowIcon="verified_user"
                title={site.refundTitle}
                lead={site.refundLead}
                updated={site.refundUpdated}
            />
            <div className="mkt-sections">
                <MarketingAlert tone="amber" title="Information importante" icon="info">
                    Les remboursements sont traités selon les conditions décrites ci-dessous. En cas de doute, contactez notre support.
                </MarketingAlert>

                <MarketingSection title="1. Annulation avant prise en charge" icon="check_circle" iconTone="green">
                    <p>
                        Vous pouvez annuler une expédition <strong>sans frais</strong> tant que le chauffeur n'a pas
                        confirmé la prise en charge du colis. Dans ce cas :
                    </p>
                    <FeatureList items={site.refundBeforePickup} />
                </MarketingSection>

                <MarketingSection title="2. Annulation après prise en charge" icon="autorenew" iconTone="amber">
                    <p>Si le colis a déjà été pris en charge par le chauffeur, l'annulation peut entraîner des frais :</p>
                    <MarketingFeatureGrid items={site.refundAfterPickup} />
                </MarketingSection>

                <MarketingSection title="3. Conditions de remboursement" icon="rule" iconTone="teal">
                    <p>Les remboursements sont effectués selon les modalités suivantes :</p>
                    <FeatureList items={site.refundConditions} />
                </MarketingSection>

                <MarketingSection title="4. Colis perdu ou endommagé" icon="report" iconTone="rose">
                    <p>En cas de colis perdu ou endommagé pendant le transport, vous devez suivre la procédure de réclamation suivante :</p>
                    <div className="mkt-steps">
                        {steps.map((item) => (
                            <div key={item.step} className="mkt-step">
                                <div className="mkt-step-num">{item.step}</div>
                                <div className="mkt-step-body">
                                    <div className="mkt-step-title">{item.label}</div>
                                    <div className="mkt-step-text">{item.desc}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </MarketingSection>

                <MarketingSection title="5. Délais de remboursement" icon="schedule" iconTone="teal">
                    <p>Les délais de remboursement varient selon la méthode de paiement :</p>
                    <div className="mkt-grid">
                        {site.refundDelays.map((item, index) => (
                            <div key={index} className="mkt-feature">
                                <div className="mkt-feature-icon">
                                    <span className="material-symbols-rounded" aria-hidden="true">{item.icon}</span>
                                </div>
                                <div className="mkt-feature-title">{item.label}</div>
                                <div className="mkt-feature-text">{item.desc}</div>
                                <div style={{
                                    marginTop: 8,
                                    paddingTop: 8,
                                    borderTop: '1px solid var(--border-subtle)',
                                    fontSize: 13,
                                    fontWeight: 600,
                                    color: 'var(--color-primary)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4
                                }}>
                                    <span className="material-symbols-rounded" aria-hidden="true" style={{ fontSize: 16 }}>schedule</span>
                                    {item.delay}
                                </div>
                            </div>
                        ))}
                    </div>
                </MarketingSection>

                <MarketingSection title="6. Cas de non-remboursement" icon="block" iconTone="rose">
                    <p>Aucun remboursement ne sera accordé dans les cas suivants :</p>
                    <MarketingFeatureGrid items={site.refundNonRefund} />
                </MarketingSection>

                <MarketingSection title="7. Contact pour les réclamations" icon="support_agent" iconTone="teal">
                    <p>Pour toute question relative à un remboursement ou pour déposer une réclamation, contactez-nous :</p>
                    <SupportContactCards />
                    <p style={{ marginTop: 12, fontSize: 13, color: 'var(--text-muted)' }}>
                        Nous nous engageons à traiter votre demande avec diligence et à vous tenir informé de l'évolution de
                        votre dossier.
                    </p>
                </MarketingSection>
            </div>
        </MarketingLayout>
    )
}

function FeatureList({ items }: { items: string[] }) {
    return (
        <ul>
            {items.map((item, index) => (
                <li key={`feature-${index}`}>{item}</li>
            ))}
        </ul>
    )
}
