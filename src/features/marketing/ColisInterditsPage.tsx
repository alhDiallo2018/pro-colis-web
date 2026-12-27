import { useSiteContent } from './useSiteContent'
import { MarketingLayout, MarketingHero, MarketingSection, MarketingAlert, MarketingFeatureGrid } from './MarketingLayout'

export function ColisInterditsPage() {
    const site = useSiteContent()
    return (
        <MarketingLayout>
            <MarketingHero
                eyebrow="Sécurité"
                eyebrowIcon="shield"
                title={site.itemsTitle}
                lead={site.itemsLead}
                updated={site.itemsUpdated}
            />
            <div className="mkt-sections">
                <MarketingAlert tone="danger" title="Attention">
                    Le non-respect de cette politique peut entraîner la suspension de votre compte et des poursuites judiciaires.
                </MarketingAlert>

                <MarketingSection title="1. Colis strictement interdits" icon="block" iconTone="rose">
                    <p>
                        Les articles suivants sont <strong>strictement interdits</strong> au transport sur la plateforme
                        {site.brandName}, conformément à la réglementation sénégalaise et aux réglementations internationales
                        applicables (pays de départ, de transit et de destination) :
                    </p>
                    <List items={site.prohibited} />
                </MarketingSection>

                <MarketingSection title="2. Produits réglementés" icon="rule" iconTone="amber">
                    <p>
                        Certains produits ne sont pas interdits mais nécessitent une <strong>autorisation spéciale</strong>{' '}
                        et un conditionnement conforme :
                    </p>
                    <MarketingFeatureGrid items={site.itemsRegulated} />
                </MarketingSection>

                <MarketingSection title="3. Conséquences du non-respect" icon="warning" iconTone="rose">
                    <p>Le non-respect de la politique relative aux colis interdits entraînera :</p>
                    <MarketingFeatureGrid items={site.itemsConsequences} />
                </MarketingSection>

                <MarketingSection title="4. Conseils d'emballage pour colis autorisés" icon="inventory_2" iconTone="teal">
                    <p>Pour garantir la sécurité de vos colis pendant le transport, suivez ces recommandations :</p>
                    <MarketingFeatureGrid items={site.itemsPackaging} />
                </MarketingSection>
            </div>
        </MarketingLayout>
    )
}

function List({ items }: { items: Array<{ label: string; desc: string }> }) {
    return (
        <ul>
            {items.map((item, index) => (
                <li key={`list-item-${index}`}>
                    <strong>{item.label} :</strong> {item.desc}
                </li>
            ))}
        </ul>
    )
}
