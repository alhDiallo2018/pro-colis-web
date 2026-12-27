import { useSupportContact } from '@/lib/usePublicConfig'
import { useSiteContent } from './useSiteContent'
import { SupportContactCards } from './SupportLinks'
import { MarketingLayout, MarketingHero, MarketingSection, MarketingFeatureGrid } from './MarketingLayout'

export function AProposPage() {
    const site = useSiteContent()
    const { availability } = useSupportContact()
    return (
        <MarketingLayout>
            <MarketingHero
                eyebrow="Notre histoire"
                eyebrowIcon="badge"
                title={site.aboutTitle}
                lead={site.aboutLead}
                updated={site.aboutUpdated}
            />
            <div className="mkt-sections">
                <MarketingSection title="Qui sommes-nous" icon="badge" iconTone="teal">
                    <p>{site.aboutParagraph1}</p>
                    <p>{site.aboutParagraph2}</p>
                </MarketingSection>

                <MarketingSection title="Statistiques" icon="bar_chart" iconTone="indigo">
                    <MarketingFeatureGrid items={site.stats.map(({ icon, value, label }) => ({ icon, title: value, text: label }))} />
                </MarketingSection>

                <MarketingSection title="Notre mission" icon="rocket_launch" iconTone="violet">
                    <p>{site.aboutParagraph3}</p>
                    <p>{site.aboutParagraph4}</p>
                </MarketingSection>

                <MarketingSection title="Comment ça marche" icon="route" iconTone="teal">
                    <p>{site.aboutParagraph5}</p>
                    <MarketingFeatureGrid items={site.aboutSteps} />
                </MarketingSection>

                <MarketingSection title="Nos valeurs" icon="favorite" iconTone="rose">
                    <MarketingFeatureGrid items={site.aboutValues} />
                </MarketingSection>

                <MarketingSection title="Contact" icon="support_agent" iconTone="teal">
                    <SupportContactCards />
                    <p style={{ marginTop: 16, fontSize: 13, color: 'var(--text-muted)' }}>
                        <strong>Horaires :</strong> {availability || 'Lundi au vendredi de 8h à 18h · Samedi de 9h à 13h (GMT)'}
                    </p>
                </MarketingSection>
            </div>
        </MarketingLayout>
    )
}
