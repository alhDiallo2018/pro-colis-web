// Catalogue partagé par les pages publiques et le formulaire de personnalisation.
// L’API ne renvoie que les champs personnalisés. Les installations existantes
// et le premier rendu hors connexion gardent donc les textes d’origine.
interface SiteCard {
  icon: string
  tone: 'teal' | 'amber' | 'green' | 'rose' | 'indigo'
  title: string
  text: string
}

export const SITE_DEFAULTS = {
  brandName: 'SendProColis',
  helpTitle: "Centre d'aide",
  helpLead: 'Trouvez des réponses à vos questions sur {marque}',
  installTitle: 'Vos colis.',
  installAccent: 'À portée de main.',
  installLead: 'Retrouvez {marque} sur votre écran d’accueil, avec votre compte habituel. Sans passer par l’App Store.',
  installTagline: 'Envoyez. Suivez. Recevez.',
  installStepsTitle: 'Trois étapes, et c’est à vous.',
  installSteps: [
    { title: 'Ouvrez ce site dans Safari', text: 'Si vous venez de WhatsApp, Facebook ou d’un autre navigateur, copiez le lien de cette page puis ouvrez-le dans Safari.' },
    { title: 'Touchez Partager', text: 'Repérez le carré avec une flèche vers le haut. Selon votre version d’iOS, il se trouve dans le menu de la page.' },
    { title: 'Choisissez « Sur l’écran d’accueil »', text: 'Activez « Ouvrir comme app web » si cette option apparaît, puis touchez « Ajouter ». L’icône {marque} est prête.' },
  ],
  installTip: 'L’option n’apparaît pas ? Faites défiler le menu Partager et vérifiez « Modifier les actions ».',
  footerDescription: "La plateforme qui connecte expéditeurs et chauffeurs vérifiés pour livrer vos colis au Sénégal, en Afrique et à l'international.",
  location: "Dakar, Sénégal",
  mapUrl: "",
  playStoreUrl: "https://play.google.com/store/apps/details?id=com.sendprocolis.app",
  appStoreUrl: "",
  heroBadge: "Livraison interurbaine & internationale",
  heroTitle: "Envoyez vos colis,",
  heroAccent: "payez à la livraison",
  heroLead: "La plateforme qui connecte expéditeurs et chauffeurs vérifiés pour des livraisons rapides et sécurisées — au Sénégal, en Afrique et à l'international.",
  shipmentAction: "Publier un colis",
  driverAction: "Devenir chauffeur",
  perks: [
    { icon: 'verified', text: 'Chauffeurs vérifiés' },
    { icon: 'shield', text: 'Paiement sécurisé' },
    { icon: 'speed', text: 'Livraison express' },
    { icon: 'support_agent', text: 'Support 6j/7' },
  ],
  demoVideo: "/videos/envoi-ios.mp4",
  demoPoster: "/images/envoi-ios.webp",
  demoFrom: "Dakar",
  demoTo: "Kaolack",
  demoDescription: "Envoi de Dakar à Kaolack dans {marque} avec les options Fragile, Express et paiement à la livraison.",
  stats: [
    { value: '14 régions', label: 'au Sénégal & international', icon: 'public' },
    { value: '1 200+', label: 'chauffeurs vérifiés', icon: 'verified_user' },
    { value: '45 min', label: 'délai avant 1ʳᵉ offre', icon: 'timer', highlight: true },
    { value: '98,4 %', label: 'colis livrés à temps', icon: 'check_circle' },
  ],
  howBadge: "Simple et rapide",
  howTitle: "En trois étapes, votre colis arrive à bon port",
  howLead: "Pas d'intermédiaire opaque : vous fixez votre prix et choisissez votre chauffeur.",
  steps: [
    {
      icon: 'edit_note',
      tone: 'teal',
      title: 'Déclarez votre colis',
      text: 'Trajet, destinataire, poids, prix. Photo et note vocale pour plus de détails.',
    },
    {
      icon: 'gavel',
      tone: 'indigo',
      title: 'Comparez les offres',
      text: 'Les chauffeurs vérifiés enchérissent. Vous comparez prix, notes, délais.',
    },
    {
      icon: 'local_shipping',
      tone: 'green',
      title: 'Suivez en temps réel',
      text: 'Tracking live, contact direct avec le chauffeur, confirmation par code PIN.',
    },
  ] satisfies SiteCard[],
  corridorBadge: "Trajets populaires",
  corridorTitle: "Des corridors couverts chaque jour",
  corridorLead: "Plus de 50 corridors actifs au Sénégal et à l'international. Départs toutes les heures sur les axes principaux.",
  corridors: [
    { from: 'Dakar', to: 'Thiès', price: 'dès 2 500 FCFA', eta: '2 h' },
    { from: 'Dakar', to: 'Saint-Louis', price: 'dès 5 000 FCFA', eta: '4 h' },
    { from: 'Dakar', to: 'Kaolack', price: 'dès 4 000 FCFA', eta: '3 h' },
    { from: 'Thiès', to: 'Touba', price: 'dès 3 500 FCFA', eta: '2 h' },
    { from: 'Dakar', to: 'Ziguinchor', price: 'dès 9 000 FCFA', eta: '10 h' },
    { from: 'Dakar', to: 'Banjul', price: 'dès 12 000 FCFA', eta: '8 h' },
  ],
  driverBadge: "Opportunité",
  driverTitle: "Gagnez plus avec votre véhicule",
  driverLead: "Vous voyagez entre les villes ? Transportez des colis et rentabilisez vos trajets.",
  driverBenefits: [
    { icon: 'schedule', text: 'Travaillez quand vous voulez' },
    { icon: 'payments', text: 'Paiement sécurisé après livraison' },
    { icon: 'stars', text: 'Points & visibilité à la clé' },
  ],
  simulation: [
    { from: 'Dakar', to: 'Thiès', price: 7000, trips: 3 },
    { from: 'Dakar', to: 'Saint-Louis', price: 12000, trips: 1 },
    { from: 'Thiès', to: 'Kaolack', price: 8500, trips: 2 },
  ],
  simulationTitle: "Simulation de revenus",
  simulationTotal: "Potentiel cette semaine",
  simulationCurrency: "FCFA",
  pricingBadge: "Fonctionnement",
  pricingTitle: "C'est vous qui fixez les règles",
  pricingLead: "Vous fixez librement le prix. Les chauffeurs vous font des offres compétitives. Payez à la livraison.",
  pricing: [
    {
      icon: 'tune',
      tone: 'teal',
      title: 'Prix libre',
      text: 'Vous fixez le prix de votre envoi. Les chauffeurs proposent, vous comparez.',
    },
    {
      icon: 'compare_arrows',
      tone: 'indigo',
      title: 'Mise en concurrence',
      text: 'Jusqu\'à 5 offres sur une même annonce. Prenez la meilleure.',
    },
    {
      icon: 'verified_user',
      tone: 'green',
      title: 'Paiement sécurisé',
      text: 'Payez à la réception. Argent protégé jusqu\'à la confirmation PIN.',
    },
  ] satisfies SiteCard[],
  ctaTitle: "Prêt à envoyer votre premier colis ?",
  ctaLead: "Rejoignez des milliers d'utilisateurs qui font confiance à {marque} pour leurs livraisons.",
  registerAction: "Créer un compte gratuit",
  helpAction: "En savoir plus",
  claimHours: 48,
  ackHours: 48,
  resolutionDays: 7,
  appealDays: 14,
  noticeDays: 15,
  courtCity: "Dakar",
  courtCountry: "Sénégal",
  aboutTitle: "À PROPOS DE {MARQUE}",
  aboutLead: "La plateforme qui connecte expéditeurs et chauffeurs",
  aboutUpdated: "17 juillet 2026",
  aboutValues: [
    {
        icon: 'handshake',
        tone: 'teal',
        title: 'Confiance',
        text: 'Chaque chauffeur est vérifié et évalué par la communauté. Notre système de réputation garantit des prestataires fiables.'
    },
    {
        icon: 'bolt',
        tone: 'amber',
        title: 'Rapidité',
        text: 'Notre système de mise en relation instantanée permet de trouver un chauffeur en un temps record, souvent inférieur à une heure.'
    },
    {
        icon: 'search',
        tone: 'indigo',
        title: 'Transparence',
        text: 'Les prix sont affichés avant validation, le suivi est en temps réel, et aucune commission n\'est cachée.'
    }
  ] satisfies SiteCard[],
  aboutSteps: [
    {
        icon: 'package_2',
        tone: 'teal',
        title: 'Déclarez votre colis',
        text: 'Décrivez le colis (nature, poids, dimensions) et indiquez la ville de départ et la ville d\'arrivée.'
    },
    {
        icon: 'forum',
        tone: 'amber',
        title: 'Recevez des offres',
        text: 'Les chauffeurs disponibles sur le trajet vous font leurs propositions de prix. Vous choisissez celle qui vous convient le mieux.'
    },
    {
        icon: 'pin_drop',
        tone: 'green',
        title: 'Suivez la livraison',
        text: 'Une fois le chauffeur choisi, suivez votre colis en temps réel jusqu\'à sa remise au destinataire avec code PIN de confirmation.'
    }
  ] satisfies SiteCard[],
  aboutParagraph1: "{marque} est une plateforme de transport de colis née au Sénégal et tournée vers l'Afrique et l'international. Nous connectons les expéditeurs qui souhaitent envoyer des colis avec des chauffeurs transporteurs vérifiés qui se déplacent déjà entre les villes du pays et au-delà des frontières.",
  aboutParagraph2: "Fondée à Dakar, notre plateforme s'appuie sur les réalités du marché sénégalais et africain pour offrir une solution de transport rapide, fiable et économique. Nous opérons dans les 14 régions du Sénégal et développons des corridors de livraison vers l'Afrique de l'Ouest et le reste du monde, permettant aux particuliers comme aux entreprises d'envoyer leurs colis en toute sérénité.",
  aboutParagraph3: "Notre mission est de connecter les expéditeurs et les chauffeurs pour simplifier le transport de colis au Sénégal, en Afrique et à l'international. Nous croyons qu'un service de livraison fiable ne devrait pas être un luxe — c'est un besoin quotidien pour les familles, les commerçants et les entreprises.",
  aboutParagraph4: "Nous nous engageons à offrir transparence, sécurité et rapidité à chaque étape : de la déclaration du colis jusqu'à la livraison au destinataire.",
  aboutParagraph5: "Envoyer un colis avec {marque} se fait en trois étapes simples :",
  contactTitle: "CONTACT",
  contactLead: "{marque} — Nous sommes à votre écoute",
  contactUpdated: "17 juillet 2026",
  contactParagraph1: "Notre équipe est à votre écoute pour toute question, suggestion ou assistance. N'hésitez pas à nous joindre par l'un des moyens suivants.",
  contactParagraph2: "Vous pouvez également utiliser le formulaire ci-dessous pour nous envoyer un message. Nous vous répondrons dans les plus brefs délais.",
  claimsTitle: "RÉCLAMATIONS",
  claimsLead: "{marque} — Nous sommes à votre écoute",
  claimsUpdated: "17 juillet 2026",
  claimsInfoRequired: [
    { icon: 'qr_code_2', tone: 'teal', title: 'Numéro de suivi', text: 'exemple : PC-7F3K-2291' },
    { icon: 'event', tone: 'teal', title: 'Date et heure', text: 'de l\'expédition' },
    { icon: 'description', tone: 'teal', title: 'Description détaillée', text: 'du problème rencontré' },
    { icon: 'photo_camera', tone: 'amber', title: 'Photos', text: 'du colis si endommagé' },
    { icon: 'contact_page', tone: 'teal', title: 'Coordonnées', text: 'nom, téléphone, email' }
  ] satisfies SiteCard[],
  claimsProcessingDelays: [
    { icon: 'mark_email_read', tone: 'teal', title: 'Accusé de réception', text: 'sous {accuse} heures ouvrées' },
    { icon: 'search', tone: 'teal', title: 'Analyse et résolution', text: 'sous {resolution} jours ouvrés' },
    { icon: 'hourglass_empty', tone: 'amber', title: 'Cas complexes', text: 'délai supplémentaire possible, vous serez informé' }
  ] satisfies SiteCard[],
  claimsReclamationCategories: [
    { icon: 'schedule', tone: 'amber', title: 'Retard de livraison', text: 'livraison non effectuée dans les délais convenus' },
    { icon: 'package_2', tone: 'rose', title: 'Colis endommagé', text: 'dommages constatés à la livraison (photos requises)' },
    { icon: 'help', tone: 'rose', title: 'Colis perdu', text: 'colis jamais livré, sans justification du chauffeur' },
    { icon: 'credit_card', tone: 'rose', title: 'Problème de paiement', text: 'débit non autorisé, montant incorrect, non-versement' },
    { icon: 'block', tone: 'rose', title: 'Comportement inapproprié', text: 'comportement abusif ou non professionnel' }
  ] satisfies SiteCard[],
  refundTitle: "ANNULATION ET REMBOURSEMENT",
  refundLead: "{marque} — Politique de remboursement",
  refundUpdated: "17 juillet 2026",
  refundDelays: [
    { icon: 'smartphone', label: 'Mobile Money', desc: 'Wave, Orange Money, Free Money', delay: '5 à 7 jours ouvrés' },
    { icon: 'credit_card', label: 'Carte bancaire', desc: 'Visa, Mastercard', delay: '7 à 10 jours ouvrés' },
    { icon: 'payments', label: 'Espèces', desc: 'Paiement en liquide', delay: '5 jours ouvrés' }
  ],
  refundBeforePickup: [
    'le montant total est intégralement remboursé',
    'le remboursement est effectué via le même moyen de paiement utilisé lors de la commande',
    'aucun frais d\'annulation n\'est facturé'
  ],
  refundConditions: [
    'le montant remboursé est calculé automatiquement par la plateforme selon le statut de l\'expédition',
    'le remboursement est crédité sur le même moyen de paiement que la transaction initiale',
    'en cas de paiement en espèces, le remboursement est effectué par mobile money ou virement bancaire selon vos préférences'
  ],
  refundAfterPickup: [
    { icon: 'bar_chart', tone: 'teal', title: 'Remboursement au prorata', text: 'calculé sur le trajet non effectué' },
    { icon: 'payments', tone: 'amber', title: 'Frais de pénalité', text: 'peuvent s\'appliquer selon les circonstances' },
    { icon: 'local_shipping', tone: 'teal', title: 'Indemnisation chauffeur', text: 'pour la partie du trajet déjà parcourue' }
  ] satisfies SiteCard[],
  refundNonRefund: [
    { icon: 'block', tone: 'rose', title: 'Colis interdits', text: 'contenant des marchandises interdites par notre politique' },
    { icon: 'cancel', tone: 'rose', title: 'Informations erronées', text: 'ayant entraîné la perte ou l\'endommagement du colis' },
    { icon: 'do_not_disturb', tone: 'rose', title: 'Refus du destinataire', text: 'sans motif légitime lié à la plateforme' },
    { icon: 'package_2', tone: 'rose', title: 'Emballage inadapté', text: 'ayant causé les dommages' },
    { icon: 'cyclone', tone: 'rose', title: 'Force majeure', text: 'catastrophes naturelles, événements politiques, restrictions gouvernementales' }
  ] satisfies SiteCard[],
  paymentProvider: 'PayDunya',
  paymentTitle: "POLITIQUE DE PAIEMENT",
  paymentLead: "{marque} — Paiements sécurisés",
  paymentUpdated: "17 juillet 2026",
  paymentMethods: [
    { icon: 'smartphone', tone: 'teal', title: 'Wave', text: 'paiement mobile instantané' },
    { icon: 'smartphone', tone: 'teal', title: 'Orange Money', text: 'paiement via Orange Money' },
    { icon: 'smartphone', tone: 'teal', title: 'Free Money', text: 'paiement via Free Money' },
    { icon: 'credit_card', tone: 'indigo', title: 'Carte bancaire', text: 'Visa, Mastercard' },
    { icon: 'payments', tone: 'amber', title: 'Espèces', text: 'à la remise du colis' }
  ] satisfies SiteCard[],
  paymentSecurity: [
    { icon: 'enhanced_encryption', tone: 'teal', title: 'Chiffrement SSL/TLS', text: 'de toutes les communications' },
    { icon: 'shield', tone: 'teal', title: 'Authentification forte', text: 'pour les transactions' },
    { icon: 'check_circle', tone: 'green', title: 'Conformité PCI-DSS', text: 'via nos prestataires' },
    { icon: 'monitoring', tone: 'teal', title: 'Surveillance en temps réel', text: 'des activités suspectes' },
    { icon: 'storage', tone: 'teal', title: 'Données non stockées', text: 'aucune carte bancaire sur nos serveurs' }
  ] satisfies SiteCard[],
  paymentFees: [
    { icon: 'visibility', tone: 'teal', title: 'Clairement indiqué', text: 'avant validation de chaque expédition' },
    { icon: 'credit_card', tone: 'teal', title: 'Déduction automatique', text: 'du montant versé au chauffeur' },
    { icon: 'bar_chart', tone: 'amber', title: 'Commission variable', text: 'selon le type d\'expédition' }
  ] satisfies SiteCard[],
  paymentDelays: [
    { icon: 'smartphone', tone: 'teal', title: 'Mobile Money', text: 'instantané' },
    { icon: 'credit_card', tone: 'indigo', title: 'Carte bancaire', text: 'immédiat' },
    { icon: 'payments', tone: 'amber', title: 'Paiement au chauffeur', text: 'à la livraison' },
    { icon: 'account_balance', tone: 'teal', title: 'Versement chauffeur', text: '48h ouvrées' }
  ] satisfies SiteCard[],
  paymentRefunds: [
    { icon: 'autorenew', tone: 'teal', title: 'Même moyen de paiement', text: 'que la transaction initiale' },
    { icon: 'schedule', tone: 'amber', title: 'Délai de 5 à 10 jours', text: 'selon la méthode de paiement' },
    { icon: 'payments', tone: 'rose', title: 'Frais non remboursables', text: 'frais de transaction' }
  ] satisfies SiteCard[],
  itemsTitle: "COLIS INTERDITS",
  itemsLead: "{marque} — Ce que vous ne pouvez pas envoyer",
  itemsUpdated: "17 juillet 2026",
  prohibited: [
    { label: 'Armes et munitions', desc: 'armes à feu, armes blanches, fusils, pistolets, munitions, pièces d\'armes, armes factices réalistes' },
    { label: 'Explosifs et matières inflammables', desc: 'explosifs, feux d\'artifice, pétards, essence, gaz sous pression, aérosols inflammables, allumettes en grande quantité' },
    { label: 'Drogues et stupéfiants', desc: 'toute substance classée comme drogue ou stupéfiant par la loi sénégalaise ou par celle du pays de destination, y compris les produits à usage dit récréatif' },
    { label: 'Animaux vivants', desc: 'animaux domestiques ou sauvages sans autorisation spéciale et conditions de transport adaptées' },
    { label: 'Produits chimiques dangereux', desc: 'acides, produits corrosifs, toxiques, radioactifs, pesticides, engrais chimiques non autorisés' },
    { label: 'Produits biologiques dangereux', desc: 'déchets médicaux, substances infectieuses, échantillons biologiques non conditionnés selon les normes' },
    { label: 'Contrefaçons', desc: 'produits contrefaits, copies illégales de marques, médicaments falsifiés, logiciels piratés' },
    { label: 'Objets volés ou illicites', desc: 'tout objet obtenu illégalement ou dont la possession est interdite' },
    { label: 'Monnaie et valeurs', desc: 'espèces en grande quantité, métaux précieux, pierres précieuses sans transport sécurisé agréé' },
    { label: 'Objets obscènes ou interdits', desc: 'matériel à caractère obscène ou interdit par les lois sénégalaises ou celles des pays de destination' }
  ],
  itemsRegulated: [
    { icon: 'medication', tone: 'amber', title: 'Médicaments', text: 'nécessitent une ordonnance valide et un emballage scellé' },
    { icon: 'restaurant', tone: 'amber', title: 'Denrées périssables', text: 'nécessitent un conditionnement isotherme ou réfrigéré' },
    { icon: 'battery_charging_full', tone: 'amber', title: 'Produits électroniques avec batterie', text: 'batterie retirée ou protégée contre les courts-circuits' },
    { icon: 'wine_bar', tone: 'amber', title: 'Produits en verre ou fragiles', text: 'emballage renforcé obligatoire avec mention « FRAGILE » visible' },
    { icon: 'description', tone: 'amber', title: 'Documents confidentiels', text: 'emballés dans une enveloppe scellée opaque' }
  ] satisfies SiteCard[],
  itemsConsequences: [
    { icon: 'cancel', tone: 'rose', title: 'Refus immédiat', text: 'du colis par le chauffeur' },
    { icon: 'local_police', tone: 'rose', title: 'Signalement', text: 'aux autorités compétentes si nécessaire' },
    { icon: 'block', tone: 'rose', title: 'Suspension', text: 'temporaire ou définitive du compte' },
    { icon: 'payments', tone: 'rose', title: 'Non-remboursement', text: 'en cas d\'annulation liée au non-respect' },
    { icon: 'gavel', tone: 'rose', title: 'Responsabilité pénale', text: 'de l\'expéditeur en cas d\'infraction' }
  ] satisfies SiteCard[],
  itemsPackaging: [
    { icon: 'package_2', tone: 'teal', title: 'Emballage rigide', text: 'adapté à la taille et au poids du contenu' },
    { icon: 'inventory_2', tone: 'teal', title: 'Remplissage', text: 'papier bulle, mousse ou papier froissé pour combler les vides' },
    { icon: 'straighten', tone: 'teal', title: 'Fermeture solide', text: 'ruban adhésif résistant pour sceller l\'emballage' },
    { icon: 'pin_drop', tone: 'teal', title: 'Adresse claire', text: 'apposez l\'adresse et un numéro de téléphone de contact' },
    { icon: 'warning', tone: 'amber', title: 'Mentions visibles', text: '« FRAGILE » ou « NE PAS RENVERSER » si nécessaire' },
    { icon: 'water_drop', tone: 'indigo', title: 'Liquides', text: 'placer le récipient dans un sac étanche avant emballage' },
    { icon: 'scale', tone: 'teal', title: 'Poids maximum', text: 'ne dépassez pas 25 kg par colis, sauf accord préalable' }
  ] satisfies SiteCard[],
  transportTitle: "CONDITIONS DE TRANSPORT",
  transportLead: "{marque} — Transport de colis",
  transportUpdated: "17 juillet 2026",
  transportSenderObligations: [
    { icon: 'description', tone: 'teal', title: 'Informations exactes', text: 'nature, poids, dimensions, valeur déclarée' },
    { icon: 'package_2', tone: 'teal', title: 'Emballage adéquat', text: 'assurer la protection du colis' },
    { icon: 'gavel', tone: 'indigo', title: 'Respect des lois', text: 'lois applicables au transport' },
    { icon: 'cancel', tone: 'rose', title: 'Colis autorisés', text: 'ne pas confier de colis interdits' }
  ] satisfies SiteCard[],
  transportForbidden: [
    { icon: 'dangerous', tone: 'rose', title: 'Armes et explosifs', text: 'armes à feu, munitions, explosifs' },
    { icon: 'medication', tone: 'rose', title: 'Drogues et stupéfiants', text: 'substances psychotropes' },
    { icon: 'science', tone: 'rose', title: 'Produits dangereux', text: 'corrosifs, inflammables, toxiques' },
    { icon: 'pets', tone: 'rose', title: 'Animaux vivants', text: 'sans autorisation préalable' },
    { icon: 'restaurant', tone: 'rose', title: 'Denrées périssables', text: 'sans conditionnement approprié' },
    { icon: 'sell', tone: 'rose', title: 'Contrefaçons', text: 'marchandises illicites' },
    { icon: 'block', tone: 'rose', title: 'Objets volés', text: 'd\'origine illicite' }
  ] satisfies SiteCard[],
  transportDelays: [
    { icon: 'query_stats', tone: 'teal', title: 'Délais indicatifs', text: 'variables selon circulation, météo, distance' },
    { icon: 'bolt', tone: 'amber', title: 'Option Express', text: 'livraison prioritaire garantie' },
    { icon: 'warning', tone: 'amber', title: 'Aucune garantie ferme', text: 'sauf pour l\'option Express' }
  ] satisfies SiteCard[],
  transportCancel: [
    { icon: 'check_circle', tone: 'green', title: 'Avant prise en charge', text: 'annulation sans frais' },
    { icon: 'warning', tone: 'amber', title: 'Après prise en charge', text: 'frais proportionnels au trajet parcouru' }
  ] satisfies SiteCard[],
  termsTitle: "CONDITIONS GÉNÉRALES D'UTILISATION",
  termsLead: "{marque} — CGU",
  termsUpdated: "17 juillet 2026",
  termsServices: [
    { icon: 'package_2', tone: 'teal', title: 'Envoi de colis', text: 'au Sénégal, en Afrique et à l\'international' },
    { icon: 'handshake', tone: 'teal', title: 'Mise en relation', text: 'entre expéditeurs et chauffeurs vérifiés' },
    { icon: 'forum', tone: 'teal', title: 'Gestion des offres', text: 'enchères et libre service' },
    { icon: 'credit_card', tone: 'teal', title: 'Paiements sécurisés', text: 'traitement des transactions' },
    { icon: 'star', tone: 'amber', title: 'Système de réputation', text: 'notation pour garantir la qualité' }
  ] satisfies SiteCard[],
  termsAccountRules: [
    { icon: 'check_circle', tone: 'green', title: 'Informations exactes', text: 'fournir des données complètes et à jour' },
    { icon: 'lock', tone: 'teal', title: 'Confidentialité', text: 'maintenir la sécurité de ses identifiants' },
    { icon: 'cancel', tone: 'rose', title: 'Authenticité', text: 'ne pas créer de faux compte' },
    { icon: 'campaign', tone: 'amber', title: 'Signalement', text: 'informer en cas d\'utilisation frauduleuse' }
  ] satisfies SiteCard[],
  termsUserObligations: [
    { icon: 'gavel', tone: 'indigo', title: 'Respect des lois', text: 'lois sénégalaises et des pays de destination' },
    { icon: 'description', tone: 'teal', title: 'Informations exactes', text: 'sur les colis expédiés' },
    { icon: 'cancel', tone: 'rose', title: 'Marchandises interdites', text: 'ne pas transporter de produits illicites' },
    { icon: 'lock', tone: 'teal', title: 'Usage légitime', text: 'ne pas détourner la plateforme' },
    { icon: 'handshake', tone: 'teal', title: 'Respect des utilisateurs', text: 'courtoisie dans les échanges' },
    { icon: 'check_circle', tone: 'green', title: 'Honorer les engagements', text: 'offres acceptées et transports convenus' }
  ] satisfies SiteCard[],
  termsCancellation: [
    { icon: 'check_circle', tone: 'green', title: 'Avant prise en charge', text: 'annulation sans frais, remboursement intégral' },
    { icon: 'warning', tone: 'amber', title: 'Après prise en charge', text: 'frais de pénalité selon l\'avancement' },
    { icon: 'autorenew', tone: 'teal', title: 'Annulation par le chauffeur', text: 'remboursement intégral pour l\'expéditeur' }
  ] satisfies SiteCard[],
  termsLimitations: [
    { icon: 'build', tone: 'amber', title: 'Indisponibilité', text: 'maintenance ou incidents techniques' },
    { icon: 'person', tone: 'indigo', title: 'Actes des utilisateurs', text: 'expéditeurs et chauffeurs' },
    { icon: 'payments', tone: 'rose', title: 'Dommages indirects', text: 'pertes de revenus ou préjudices commerciaux' },
    { icon: 'cyclone', tone: 'teal', title: 'Force majeure', text: 'catastrophes, grèves, restrictions' }
  ] satisfies SiteCard[],
  termsTermination: [
    { icon: 'description', tone: 'rose', title: 'Violation des CGU', text: '' },
    { icon: 'cancel', tone: 'rose', title: 'Fausses informations', text: '' },
    { icon: 'block', tone: 'rose', title: 'Utilisation frauduleuse', text: '' },
    { icon: 'gavel', tone: 'rose', title: 'Non-respect des lois', text: '' }
  ] satisfies SiteCard[],
  privacyRecipients: [
    { icon: 'business', tone: 'teal', title: 'Équipes {marque}', text: 'personnel habilité' },
    { icon: 'local_shipping', tone: 'teal', title: 'Chauffeurs transporteurs', text: "nécessaire à l'expédition" },
    { icon: 'build', tone: 'teal', title: 'Prestataires techniques', text: '{prestataires}, liés par contrat' },
    { icon: 'gavel', tone: 'indigo', title: 'Autorités compétentes', text: 'sur demande légale' }
  ] satisfies SiteCard[],
  privacyTitle: "POLITIQUE DE CONFIDENTIALITÉ",
  privacyLead: "{marque} — Protection de vos données personnelles",
  privacyUpdated: "17 juillet 2026",
  privacyDataCollected: [
    { icon: 'badge', tone: 'teal', title: 'Données d\'identification', text: 'nom, prénom, téléphone, email' },
    { icon: 'person', tone: 'teal', title: 'Données de profil', text: 'photo, adresse, ville de résidence' },
    { icon: 'pin_drop', tone: 'teal', title: 'Données de localisation', text: 'position pour le suivi des colis' },
    { icon: 'package_2', tone: 'teal', title: 'Données relatives aux colis', text: 'nature, poids, dimensions, valeur' },
    { icon: 'credit_card', tone: 'teal', title: 'Données de transaction', text: 'historique, montants, moyens de paiement' },
    { icon: 'computer', tone: 'teal', title: 'Données techniques', text: 'IP, appareil, OS, journaux de connexion' }
  ] satisfies SiteCard[],
  privacyPurposes: [
    { icon: 'person', tone: 'teal', title: 'Gestion de compte', text: 'création et gestion de votre compte utilisateur' },
    { icon: 'package_2', tone: 'teal', title: 'Suivi des expéditions', text: 'traitement et suivi de vos colis' },
    { icon: 'handshake', tone: 'teal', title: 'Mise en relation', text: 'entre expéditeurs et chauffeurs' },
    { icon: 'credit_card', tone: 'teal', title: 'Paiements', text: 'traitement des paiements et des commissions' },
    { icon: 'lock', tone: 'teal', title: 'Sécurité', text: 'sécurisation de la plateforme et lutte contre la fraude' },
    { icon: 'trending_up', tone: 'teal', title: 'Amélioration', text: 'amélioration continue du service' },
    { icon: 'forum', tone: 'teal', title: 'Communication', text: 'notifications, confirmations, support' }
  ] satisfies SiteCard[],
  privacyLegalBasis: [
    { icon: 'description', tone: 'teal', title: 'Exécution du contrat', text: 'nécessaire à la fourniture de nos services' },
    { icon: 'check_circle', tone: 'green', title: 'Votre consentement', text: 'pour certains traitements spécifiques' },
    { icon: 'gavel', tone: 'indigo', title: 'Obligation légale', text: 'conservation des données comptables et fiscales' },
    { icon: 'target', tone: 'teal', title: 'Intérêt légitime', text: 'amélioration du service, sécurité, prévention de la fraude' }
  ] satisfies SiteCard[],
  privacyRetention: [
    { icon: 'person', tone: 'teal', title: 'Données de compte', text: 'pendant toute la durée du compte + 3 ans' },
    { icon: 'bar_chart', tone: 'teal', title: 'Données de transaction', text: '10 ans (obligations comptables)' },
    { icon: 'pin_drop', tone: 'teal', title: 'Données de localisation', text: '6 mois après chaque expédition' },
    { icon: 'computer', tone: 'teal', title: 'Données de connexion', text: '12 mois maximum' }
  ] satisfies SiteCard[],
  privacySecurity: [
    { icon: 'enhanced_encryption', tone: 'teal', title: 'Chiffrement en transit', text: 'HTTPS/TLS' },
    { icon: 'lock', tone: 'teal', title: 'Chiffrement au repos', text: 'données sensibles' },
    { icon: 'shield', tone: 'teal', title: 'Authentification forte', text: 'double facteur' },
    { icon: 'vpn_key', tone: 'teal', title: 'Contrôle d\'accès', text: 'strict par les équipes' },
    { icon: 'bar_chart', tone: 'teal', title: 'Surveillance continue', text: 'de la sécurité' }
  ] satisfies SiteCard[],
  privacyRights: [
    { icon: 'visibility', tone: 'teal', title: 'Droit d\'accès', text: 'obtenir une copie de vos données' },
    { icon: 'edit', tone: 'teal', title: 'Droit de rectification', text: 'corriger vos données inexactes' },
    { icon: 'block', tone: 'rose', title: 'Droit d\'opposition', text: 'pour des motifs légitimes' },
    { icon: 'ios_share', tone: 'teal', title: 'Droit à la portabilité', text: 'recevoir vos données dans un format structuré' },
    { icon: 'delete', tone: 'rose', title: 'Droit à l\'effacement', text: 'dans les conditions prévues par la loi' }
  ] satisfies SiteCard[],
  privacyCookies: [
    { icon: 'vpn_key', tone: 'teal', title: 'Cookies de session', text: 'pour l\'authentification' },
    { icon: 'shield', tone: 'teal', title: 'Cookies de sécurité', text: 'pour la protection de votre compte' },
    { icon: 'settings', tone: 'teal', title: 'Cookies de préférences', text: 'pour l\'affichage' }
  ] satisfies SiteCard[],
  legalTitle: "MENTIONS LÉGALES",
  legalLead: "{marque} — Plateforme de mise en relation expéditeurs & transporteurs",
  legalUpdated: "17 juillet 2026",
  legalPurpose: [
    'permettre la création et le suivi d\'expéditions de colis au Sénégal, en Afrique et à l\'international',
    'mettre en relation des expéditeurs avec des chauffeurs transporteurs vérifiés',
    'assurer le suivi en temps réel des colis',
    'gérer les paiements liés aux expéditions',
    'prélever des commissions sur les transactions réalisées via la plateforme',
    'faciliter la communication entre les utilisateurs'
  ],
  legalOperation: [
    'facilite la mise en relation entre expéditeurs et chauffeurs transporteurs',
    'sécurise les transactions financières entre les parties',
    'assure le suivi des colis depuis l\'enlèvement jusqu\'à la livraison finale',
    'permet l\'évaluation et la notation des chauffeurs pour garantir la qualité du service'
  ],
  legalRestrictions: [
    'les armes, explosifs, stupéfiants, produits dangereux',
    'animaux vivants sans autorisation',
    'contrefaçons, biens culturels',
    'et tout objet dont le transport est prohibé par la loi'
  ],
  legalLiability: [
    'des retards, pertes ou avaries survenant pendant le transport, qui relèvent de la responsabilité du transporteur',
    'des dommages indirects, pertes de données, ou préjudices commerciaux résultant de l\'utilisation de la plateforme',
    'des actes ou omissions des chauffeurs transporteurs ou des expéditeurs',
    'des cas de force majeure'
  ],
  legalPayments: [
    'Mobile money (Wave, Orange Money, etc.)',
    'Carte bancaire (Visa, Mastercard)',
    'Espèces (via les points de collecte)'
  ],
  legalData: [
    'Nom, prénom, numéro de téléphone, adresse email',
    'Adresse postale et données de localisation',
    'Informations relatives aux colis expédiés',
    'Données de connexion et d\'utilisation de la plateforme'
  ],
  legalUsage: [
    'Création et gestion des comptes utilisateurs',
    'Mise en relation entre expéditeurs et chauffeurs',
    'Suivi des expéditions',
    'Traitement des paiements',
    'Sécurité de la plateforme',
    'Amélioration continue du service'
  ],
  legalAccounts: [
    'fournir des informations exactes, complètes et à les maintenir à jour',
    'préserver la confidentialité de leurs identifiants de connexion',
    'ne pas créer de faux comptes ou usurper l\'identité d\'autrui',
    'utiliser la plateforme de manière loyale et conforme aux lois en vigueur'
  ],
  legalDrivers: [
    'fournir des documents valides (permis de conduire, carte grise, assurance, pièce d\'identité)',
    'respecter le code de la route et les réglementations applicables au transport de marchandises',
    'assurer la sécurité et l\'intégrité des colis confiés',
    'respecter les délais de livraison convenus'
  ],
  legalRatings: [
    'des notes (de 1 à 5 étoiles)',
    'des points de réputation (Score)',
    'des badges de performance'
  ],
  legalWallet: [
    'de cumuler les gains issus des livraisons',
    'de gérer les commissions prélevées',
    'd\'effectuer des retraits sécurisés'
  ],
  legalChanges: [
    'par email',
    'via une notification sur la plateforme',
    'par un message lors de leur prochaine connexion'
  ],
}

export type SiteContent = typeof SITE_DEFAULTS
