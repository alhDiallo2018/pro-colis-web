# Parité transport web et PWA

Le web et la PWA utilisent les mêmes composants React et les mêmes API que le mobile.

- Client / Nouveau colis : sept catégories dont le taxi-brousse, poids, rayon, chauffeurs vérifiés, carte et sélection directe. Localisation facultative, recherche possible autour de la zone de retrait. Distances à vol d’oiseau et positions approximatives explicitement signalées.
- Client / Annonces chauffeurs : filtre GP/navettes/trajets, ligne, retrait/remise intermédiaires et poids ; filtration serveur avant pagination. Offre sur itinéraire liée à un colis compatible ; capacité réévaluée côté serveur.
- Client / Véhicules en direct : un repère par départ, référence du véhicule, chauffeur, ligne, sens, horaire, précision et âge de mesure. Actualisation 5 secondes ; disparition à expiration (60 secondes), coupure ou arrière-plan.
- Chauffeur / Nouvelle annonce : véhicule enregistré réutilisé, catégorie déduite, arrêts ordonnés et durées. Enregistrement automatique du trajet habituel.
- Chauffeur / Mes annonces : réutilisation d’un trajet, publication de 1 à 100 départs avec aperçu, inversion/alternance des sens et reprise idempotente après fermeture ou réponse réseau perdue. Aucune activation GPS automatique.
- Chauffeur / Partage GPS : consentement explicite, mesures réelles seulement, session liée à un départ et compte. Le navigateur arrête le partage en arrière-plan, hors réseau ou à la sortie de la page. Le suivi écran verrouillé nécessite l’application mobile ; référence : https://www.w3.org/TR/geolocation/ (documents actifs et visibles).
- Hors connexion : shell public et bundles précachés à l’installation de la PWA ; session déjà ouverte et profil conservés ; menu Historique hors connexion, copie minimale des 300 derniers colis chargés, date de sauvegarde et lecture seule. Pas de première authentification hors réseau. Copie isolée par compte et effacée à la déconnexion ; aucun cache de positions, disponibilité, codes de remise ou documents d’identité. Pas de file automatique d’opérations métier.

## Remise directe au chauffeur

Depuis l’accueil, **Remettre au chauffeur** ouvre les voyages. Sur mobile, **Trouver un tiak-tiak** conserve la recherche de coursiers proches. Le nouveau parcours s’applique aux trajets avec arrêts et aux navettes. Il exclut les motos et les voyages GP.

1. Dans **Mes annonces**, le chauffeur ouvre un départ et choisit l’arrêt où il est immobilisé. Il peut y ouvrir la collecte pendant dix minutes, dès trente minutes avant le départ. En repartant, il ferme cet arrêt. Le choix du prochain arrêt rend les précédents indisponibles.
2. L’expéditeur choisit une remise sur place ou un arrêt à venir. Le QR affiché par le chauffeur ouvre le voyage sur le web. Un compte client et une connexion sont nécessaires. Le client peut créer un colis sur place ou en sélectionner un compatible. Chaque colis a sa propre offre.
3. Le chauffeur accepte ou refuse depuis son annonce. La capacité est réservée sur les portions utilisées. Après accord, l’expéditeur demande le **PIN de collecte** sur ce voyage. Il le montre uniquement au moment de remettre le colis. Le chauffeur sélectionne **Vérifier le PIN** sur l’offre acceptée. Ce code à six chiffres est valable dix minutes et permet cinq essais. Seul le dernier code émis est valide.
4. Le chauffeur poursuit la mission habituelle. Le code de livraison reste distinct. Pour une nouvelle saisie, le client choisit PayDunya ou les espèces à la livraison.

Le chauffeur peut déclarer une pause sans activer le GPS. L’heure affichée repose sur cette déclaration et les horaires publiés. Chaque nouvelle proposition et chaque acceptation font l’objet d’un contrôle côté serveur. Le QR public ne contient aucun code de remise.

[Aperçu expéditeur](remise-directe/expediteur-flutter.png) · [Aperçu chauffeur](remise-directe/chauffeur-flutter.png)

Pour le déploiement, coordonner la mise à jour de l’API et des deux clients. L’API exige désormais le PIN pour la première collecte des réservations concernées. Les anciens écrans de mission n’offrent pas la saisie de ce code. Vérifier que l’URL publique du QR mobile pointe vers le même environnement que l’API.

## Livraison rapide et reprise

**Trouver un Tiak-Tiak** ouvre le formulaire de création en mode rapide. Le poids détermine le véhicule comme dans Flutter. Jusqu’à 5 kg, le client sollicite une moto. Au-delà, un tricycle accepte jusqu’à 20 kg et un camion jusqu’à 100 kg. Le prix se saisit en francs CFA entiers. Le récapitulatif précède toujours la confirmation.

Après la création, le navigateur mémorise l’identifiant du colis et termine l’envoi des pièces jointes. Il vérifie ensuite si une recherche existe avant de la lancer. Le paramètre `optional=true` autorise une réponse vide au propriétaire. Les autres comptes ne peuvent pas consulter cette recherche. En cas de coupure, rouvrir la fiche du colis permet de reprendre sans le recréer.

Le chauffeur disponible peut accepter, refuser ou proposer son tarif depuis son accueil. Le client peut accepter la contre-proposition, augmenter son prix, arrêter la recherche ou ouvrir le colis aux offres selon son état. Le serveur décide de l’affectation. Pour un colis livré et encore impayé, le client peut passer de PayDunya aux espèces et inversement tant que le paiement ou la déclaration ne bloque pas la modification.

## Abonnements et renouvellement

Appliquer la migration API `20261227100000_memberships` avant de publier les clients. Les deux offres démarrent désactivées. Configurer PayDunya, puis ouvrir **Comptes professionnels → Abonnements** avec un compte super-administrateur. Pour chaque offre, saisir un prix entier en FCFA et une durée de 1 à 3 650 jours. Cocher **Exiger un abonnement** et enregistrer pour rendre l’accès payant. Une offre désactivée laisse les fonctionnalités accessibles gratuitement, sous réserve des autres contrôles.

- **Client professionnel** — Le dossier doit être validé avant paiement. Une fois l'offre activée, l'abonnement est nécessaire pour les imports en masse, les lots, le tableau de bord, les relevés et les intégrations par clé API. L'expiration suspend également les envois de webhooks liés à ces clés. Les colis individuels restent accessibles.
- **Chauffeur Plus** — Dans les paramètres chauffeur, le paiement ouvre l’optimisation des tournées. Pour la recherche de proximité, la mise en avant est réservée aux abonnés vérifiés, disponibles et ayant partagé une position récente. Le classement conserve la priorité de chaque tranche kilométrique sur les suivantes. Les remises et les livraisons restent accessibles sans abonnement.

PayDunya confirme chaque paiement à l’API. L’offre, le prix et la durée restent ceux de la facture émise. Un renouvellement manuel prolonge la période en cours ou commence le jour du paiement si elle a expiré. Aucun prélèvement automatique. Avant de rendre l’accès payant, vérifier en environnement de test le retour de paiement, l’expiration, le renouvellement et l’ouverture d’un lien direct vers les clés.

## Mise à jour du web et de la PWA

Le navigateur demande le document à jour au prochain chargement en ligne. Le service worker active sa nouvelle version après précache réussi, sans bandeau de mise à jour ni rechargement forcé des formulaires ouverts. L’aide à l’installation et l’indication hors connexion restent disponibles.

## Clés API

- L’expéditeur professionnel gère ses propres clés dans `/client/api-keys` sur le web et `/business/api-keys` dans Flutter.
- Le super-administrateur gère les intégrations partenaires dans `/admin/api-keys`. Les trois profils de support disposent de la consultation dans `/support-admin/api-keys`. L’interface de consultation masque les adresses des webhooks et les commandes de modification.
- Le kit contient des exemples Node.js, Java et Python. Le serveur de la boutique conserve les secrets. Après fermeture de la fenêtre de création ou de renouvellement, une nouvelle consultation ne permet plus de les récupérer.

## Vérification des trois dépôts

Lancer `npm run check:contracts` depuis le dépôt web avec ses dépendances installées. Par défaut, la commande cherche l’API dans `../ProColis-Api` et Flutter dans `../../Mobile/ProColis`. Les variables `PROCOLIS_API_DIR` et `PROCOLIS_MOBILE_DIR` permettent d’indiquer d’autres chemins.

La commande lit les routes Express, le contrat mobile et les appels TypeScript. Elle signale les chemins non résolus, les routes absentes et les opérations communes manquantes. Elle contrôle les verbes et les chemins. Les droits, les réponses et les transitions de statut sont vérifiés par les tests fonctionnels.

Pour les tests API, utiliser une base PostgreSQL de test dédiée avec les migrations appliquées. Exécuter `npm test -- --testTimeout=90000` dans l’API, `npm test -- --maxWorkers=2 --testTimeout=30000` et `npm run build` dans le web, puis `flutter test` et `dart analyze lib test` dans Flutter.

Pour contrôler la PWA sur le build de production, ouvrir deux sessions de test séparées. Confirmer le récapitulatif, vérifier la création d’un seul colis, proposer un autre tarif avec le chauffeur, accepter côté client et vérifier le tarif enregistré. Contrôler les deux changements de paiement sur un colis livré impayé, puis le rechargement hors connexion sans réponses API dans le cache du service worker.

## Validation et limites

Build TypeScript/Vite et suite Vitest. Tests de 50 départs, reprise du même requestId après réouverture, rejet des chevauchements, changement de compte, expiration GPS, arrêt en arrière-plan, historique minimal et worker sans cache API. Contrôle visuel Safari sur les données fictives de la base locale.

Déploiement : utiliser le build `dist`, HTTPS, fallback SPA pour les routes et servir `/sw.js` sans cache prolongé. Le serveur doit inclure les migrations discovery, journey_live et route_templates. La carte Google nécessite la configuration Places/Maps existante et une connexion. Le worker est activé en build de production uniquement ; le serveur Vite de développement n’installe pas la PWA.

Pas de déploiement de production effectué. Vérification physique Android/iOS recommandée pour l’installation et la suspension de la PWA.
