import { SITE_DEFAULTS, type SiteContent } from '../marketing/siteContent'
import { SOCIAL_PLATFORMS } from '../marketing/siteLinks'
import type { FieldDef, SectionDef } from './systemConfigSchema'

function siteField(key: Exclude<keyof SiteContent, 'brandName'>, label: string, kind: FieldDef['kind']): FieldDef {
  const defaultValue = SITE_DEFAULTS[key]
  let description: string | undefined
  if (kind === 'lines') description = 'Un élément par ligne.'
  if (key === 'privacyRecipients') description = 'Les codes {marque} et {prestataires} reprennent la marque, le prestataire de paiement et l’hébergeur.'
  if (key === 'claimsProcessingDelays') description = 'Les codes {accuse} et {resolution} reprennent les délais configurés.'
  if (typeof defaultValue === 'string' && /\{marque\}/i.test(defaultValue)) {
    description = 'Le code {marque} reprend le nom de l’application. Utilisez {MARQUE} pour les majuscules.'
  }
  return { key: 'site.' + key, label, kind, defaultValue, description }
}

export const SITE_SECTIONS: SectionDef[] = [
  {
    id: 'social', title: 'Réseaux sociaux', icon: 'share',
    subtitle: 'Activez chaque lien à afficher dans le pied de page. Désactiver un lien conserve son adresse.',
    fields: [
      ...Object.entries(SOCIAL_PLATFORMS).map(([id, label]): FieldDef => ({
        key: 'social.' + id, kind: 'social', label,
      })),
      { key: 'social.custom', kind: 'custom-social', label: 'Autres réseaux', defaultValue: [] },
    ],
  },
  {
    id: "site-general", title: "Pied de page et téléchargement", icon: "language",
    subtitle: "Localisation, présentation et liens de téléchargement de l’application.",
    fields: [
      siteField("footerDescription", "Présentation", "textarea"),
      siteField("location", "Ville et pays", "text"),
      siteField("mapUrl", "Lien vers la carte (vide pour rechercher la ville)", "url"),
      siteField("playStoreUrl", "Google Play", "url"),
      siteField("appStoreUrl", "App Store (vide pour utiliser le guide iOS)", "url"),
    ],
  },
  {
    id: "site-hero", title: "Accueil · Présentation", icon: "smartphone",
    subtitle: "Bannière principale, avantages et démonstration sur iPhone.",
    fields: [
      siteField("heroBadge", "Surtitre", "text"),
      siteField("heroTitle", "Titre", "text"),
      siteField("heroAccent", "Deuxième ligne", "text"),
      siteField("heroLead", "Présentation", "textarea"),
      siteField("shipmentAction", "Bouton d’envoi", "text"),
      siteField("driverAction", "Bouton chauffeur", "text"),
      siteField("perks", "Avantages", "rows"),
      siteField("demoVideo", "Vidéo MP4", "url"),
      siteField("demoPoster", "Image d’aperçu", "url"),
      siteField("demoFrom", "Départ de la démonstration", "text"),
      siteField("demoTo", "Arrivée de la démonstration", "text"),
      siteField("demoDescription", "Description accessible", "textarea"),
    ],
  },
  {
    id: "site-routes", title: "Accueil · Chiffres et trajets", icon: "route",
    subtitle: "Les chiffres sont aussi affichés sur la page À propos. Les tarifs sont indicatifs.",
    fields: [
      siteField("stats", "Chiffres clés", "rows"),
      siteField("howBadge", "Surtitre", "text"),
      siteField("howTitle", "Titre", "text"),
      siteField("howLead", "Description", "textarea"),
      siteField("steps", "Fonctionnement", "rows"),
      siteField("corridorBadge", "Surtitre", "text"),
      siteField("corridorTitle", "Titre", "text"),
      siteField("corridorLead", "Description", "textarea"),
      siteField("corridors", "Trajets populaires", "rows"),
    ],
  },
  {
    id: "site-drivers", title: "Accueil · Chauffeurs", icon: "local_shipping",
    subtitle: "La simulation utilise le montant par colis multiplié par le nombre de colis.",
    fields: [
      siteField("driverBadge", "Surtitre", "text"),
      siteField("driverTitle", "Titre", "text"),
      siteField("driverLead", "Description", "textarea"),
      siteField("driverBenefits", "Avantages pour les chauffeurs", "rows"),
      siteField("simulation", "Exemples de revenus", "rows"),
      siteField("simulationTitle", "Titre de la simulation", "text"),
      siteField("simulationTotal", "Libellé du total", "text"),
      siteField("simulationCurrency", "Devise de la simulation", "text"),
    ],
  },
  {
    id: "site-pricing", title: "Accueil · Tarification et inscription", icon: "payments",
    fields: [
      siteField("pricingBadge", "Surtitre", "text"),
      siteField("pricingTitle", "Titre", "text"),
      siteField("pricingLead", "Description", "textarea"),
      siteField("pricing", "Tarification", "rows"),
      siteField("ctaTitle", "Invitation à s’inscrire", "text"),
      siteField("ctaLead", "Texte d’inscription", "textarea"),
      siteField("registerAction", "Bouton d’inscription", "text"),
      siteField("helpAction", "Bouton d’aide", "text"),
    ],
  },
  {
    id: "site-policies", title: "Délais et juridiction", icon: "schedule",
    subtitle: "Informations publiées sur les pages d’aide et les documents légaux. Les règles de traitement des colis restent inchangées.",
    fields: [
      siteField("claimHours", "Signalement après livraison (heures)", "number"),
      siteField("ackHours", "Accusé de réception (heures)", "number"),
      siteField("resolutionDays", "Traitement (jours ouvrés)", "number"),
      siteField("appealDays", "Recours (jours ouvrés)", "number"),
      siteField("noticeDays", "Préavis de modification (jours)", "number"),
      siteField("courtCity", "Ville des juridictions compétentes", "text"),
      siteField("courtCountry", "Pays", "text"),
    ],
  },
  {
    id: 'site-install', title: 'Aide et installation sur iPhone', icon: 'install_mobile',
    fields: [
      siteField('helpTitle', 'Titre du centre d’aide', 'text'),
      siteField('helpLead', 'Présentation du centre d’aide', 'text'),
      siteField('installTitle', 'Titre de la page d’installation', 'text'),
      siteField('installAccent', 'Deuxième ligne', 'text'),
      siteField('installLead', 'Présentation', 'textarea'),
      siteField('installTagline', 'Slogan', 'text'),
      siteField('installStepsTitle', 'Titre du guide', 'text'),
      siteField('installSteps', 'Étapes d’installation', 'rows'),
      siteField('installTip', 'Conseil', 'textarea'),
    ],
  },
  {
    id: "site-about", title: "À propos", icon: "article",
    fields: [
      siteField("aboutTitle", "Titre", "text"),
      siteField("aboutLead", "Présentation", "text"),
      siteField("aboutUpdated", "Date de mise à jour", "text"),
      siteField("aboutValues", "Nos valeurs", "rows"),
      siteField("aboutSteps", "Comment ça marche", "rows"),
      siteField("aboutParagraph1", "Qui sommes-nous", "textarea"),
      siteField("aboutParagraph2", "Qui sommes-nous", "textarea"),
      siteField("aboutParagraph3", "Notre mission", "textarea"),
      siteField("aboutParagraph4", "Notre mission", "textarea"),
      siteField("aboutParagraph5", "Comment ça marche", "text"),
    ],
  },
  {
    id: "site-contact", title: "Contact", icon: "article",
    fields: [
      siteField("contactTitle", "Titre", "text"),
      siteField("contactLead", "Présentation", "text"),
      siteField("contactUpdated", "Date de mise à jour", "text"),
      siteField("contactParagraph1", "Nous contacter", "textarea"),
      siteField("contactParagraph2", "Formulaire de contact", "textarea"),
    ],
  },
  {
    id: "site-claims", title: "Réclamations", icon: "article",
    fields: [
      siteField("claimsTitle", "Titre", "text"),
      siteField("claimsLead", "Présentation", "text"),
      siteField("claimsUpdated", "Date de mise à jour", "text"),
      siteField("claimsInfoRequired", "2. Informations à fournir", "rows"),
      siteField("claimsProcessingDelays", "4. Délais de traitement", "rows"),
      siteField("claimsReclamationCategories", "5. Types de réclamations traitées", "rows"),
    ],
  },
  {
    id: "site-refund", title: "Remboursement", icon: "article",
    fields: [
      siteField("refundTitle", "Titre", "text"),
      siteField("refundLead", "Présentation", "text"),
      siteField("refundUpdated", "Date de mise à jour", "text"),
      siteField("refundDelays", "Délais par moyen de paiement", "rows"),
      siteField("refundBeforePickup", "1. Annulation avant prise en charge", "lines"),
      siteField("refundConditions", "3. Conditions de remboursement", "lines"),
      siteField("refundAfterPickup", "2. Annulation après prise en charge", "rows"),
      siteField("refundNonRefund", "6. Cas de non-remboursement", "rows"),
    ],
  },
  {
    id: "site-payment", title: "Paiement", icon: "article",
    fields: [
      siteField("paymentTitle", "Titre", "text"),
      siteField("paymentLead", "Présentation", "text"),
      siteField("paymentUpdated", "Date de mise à jour", "text"),
      siteField("paymentProvider", "Prestataire de paiement affiché", "text"),
      siteField("paymentMethods", "1. Méthodes de paiement acceptées", "rows"),
      siteField("paymentSecurity", "3. Sécurité des transactions", "rows"),
      siteField("paymentFees", "4. Frais et commissions", "rows"),
      siteField("paymentDelays", "5. Délais de traitement", "rows"),
      siteField("paymentRefunds", "6. Remboursements", "rows"),
    ],
  },
  {
    id: "site-items", title: "Colis interdits", icon: "article",
    fields: [
      siteField("itemsTitle", "Titre", "text"),
      siteField("itemsLead", "Présentation", "text"),
      siteField("itemsUpdated", "Date de mise à jour", "text"),
      siteField("prohibited", "1. Colis strictement interdits", "rows"),
      siteField("itemsRegulated", "2. Produits réglementés", "rows"),
      siteField("itemsConsequences", "3. Conséquences du non-respect", "rows"),
      siteField("itemsPackaging", "4. Conseils d'emballage pour colis autorisés", "rows"),
    ],
  },
  {
    id: "site-transport", title: "Conditions de transport", icon: "article",
    fields: [
      siteField("transportTitle", "Titre", "text"),
      siteField("transportLead", "Présentation", "text"),
      siteField("transportUpdated", "Date de mise à jour", "text"),
      siteField("transportSenderObligations", "2. Obligations de l'expéditeur", "rows"),
      siteField("transportForbidden", "3. Colis interdits", "rows"),
      siteField("transportDelays", "5. Délais de livraison", "rows"),
      siteField("transportCancel", "7. Annulation", "rows"),
    ],
  },
  {
    id: "site-terms", title: "Conditions générales", icon: "article",
    fields: [
      siteField("termsTitle", "Titre", "text"),
      siteField("termsLead", "Présentation", "text"),
      siteField("termsUpdated", "Date de mise à jour", "text"),
      siteField("termsServices", "2. Description des services", "rows"),
      siteField("termsAccountRules", "3. Inscription et compte", "rows"),
      siteField("termsUserObligations", "4. Obligations des utilisateurs", "rows"),
      siteField("termsCancellation", "8. Annulation et remboursement", "rows"),
      siteField("termsLimitations", "10. Responsabilité et limitations", "rows"),
      siteField("termsTermination", "11. Résiliation et suspension de compte", "rows"),
    ],
  },
  {
    id: "site-privacy", title: "Confidentialité", icon: "article",
    fields: [
      siteField("privacyTitle", "Titre", "text"),
      siteField("privacyLead", "Présentation", "text"),
      siteField("privacyUpdated", "Date de mise à jour", "text"),
      siteField("privacyDataCollected", "1. Données collectées", "rows"),
      siteField("privacyPurposes", "2. Finalités du traitement", "rows"),
      siteField("privacyLegalBasis", "3. Base légale", "rows"),
      siteField("privacyRecipients", "Destinataires des données", "rows"),
      siteField("privacyRetention", "4. Conservation des données", "rows"),
      siteField("privacySecurity", "6. Sécurité des données", "rows"),
      siteField("privacyRights", "7. Vos droits", "rows"),
      siteField("privacyCookies", "9. Cookies", "rows"),
    ],
  },
  {
    id: "site-legal", title: "Mentions légales", icon: "article",
    fields: [
      siteField("legalTitle", "Titre", "text"),
      siteField("legalLead", "Présentation", "text"),
      siteField("legalUpdated", "Date de mise à jour", "text"),
      siteField("legalPurpose", "4. Objet de la plateforme", "lines"),
      siteField("legalOperation", "5. Fonctionnement", "lines"),
      siteField("legalRestrictions", "6. Transport de colis", "lines"),
      siteField("legalLiability", "7. Responsabilité", "lines"),
      siteField("legalPayments", "8. Paiements", "lines"),
      siteField("legalData", "9. Données personnelles", "lines"),
      siteField("legalUsage", "Finalités de la collecte", "lines"),
      siteField("legalAccounts", "10. Comptes utilisateurs", "lines"),
      siteField("legalDrivers", "11. Chauffeurs et transporteurs", "lines"),
      siteField("legalRatings", "12. Système de réputation", "lines"),
      siteField("legalWallet", "13. Portefeuille chauffeur (Wallet)", "lines"),
      siteField("legalChanges", "17. Modification des mentions légales", "lines"),
    ],
  },
]
