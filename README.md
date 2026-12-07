# Canevas web scénarios XR

Mockup Génie Culturel pour concevoir des scénarios de soin en VR ou en réalité mixte.

Deux thématiques, quatre dossiers : LTT-SCN-001 (dyspnée, VR) et HEARC-SIMIA-SCN-001 (douleurs abdominales en pédiatrie, Mixte), avec référence 1re année et variantes -0001 (2e année) et -0002 (3e année). Les contenus cliniques sont des propositions de travail à valider par les référents.

## Ouvrir

Servir ce dossier avec un serveur HTTP statique, par exemple `python3 -m http.server 8766`, puis ouvrir http://localhost:8766/. GitHub Pages utilise la branche main et la racine. Aucune compilation n’est nécessaire.

## Concevoir

Fiche scénario, patient et lieu, objectifs et compétences, blocs, actions de l’apprenant, dialogues, critères et protocoles visibles, états cliniques, personnages et comportements (deux au maximum), médias et liens par action, chronologie, activation/désactivation, annuler/rétablir et export/import ZIP. Constantes personnalisées : nom, valeur/résultat et unité/échelle. Le bilan de conversion VR/Mixte recense les matériels et travaux de préparation technique.

Créer une variante conserve l’ID thématique et ajoute un suffixe unique. Dupliquer comme nouveau scénario crée un nouvel ID indépendant. Les exemples sont installés sans écraser les brouillons déjà présents.

## Résumer et comparer

Le bouton « Résumer le scénario » donne une synthèse des contenus actifs, des objectifs et des comportements de départ. Pour une variante, il compare au clic son contenu au scénario de référence actuellement enregistré sur cet appareil : blocs et actions activés/désactivés/ajoutés/modifiés, critères de réussite, protocoles, matériel, dialogues, comportements, états cliniques et ordre lorsqu’il est imposé. Les différences des contenus désactivés sont également signalées. Une synthèse courte précède les détails repliables par rubrique. Téléchargement texte disponible.

Ce calcul utilise les champs saisis, sans générer de donnée clinique et sans modifier les dossiers. Une référence absente ou ambiguë est signalée. Les anciennes notes de conception manuelles sont conservées et distinguées du calcul automatique. Il s’agit d’une comparaison avec la référence actuelle, pas d’un historique de versions.

## Exemples pédiatriques

1re année : blocs 1 et 2 actifs, communication, douleur et tour de lit. 2e année : bloc de préparation du médicament ajouté, triangle d’évaluation pédiatrique, poids et unités, calcul et volume, contrôle et gestion des interruptions. Les données numériques de prescription restent à fournir ; l’administration est désactivée dans la préparation.

3e année : quatre blocs actifs ; proposition de baisse nouvelle de vigilance, pause de l’activité non urgente, réévaluation, aide et repriorisation. Les actes techniques peuvent être différés ; administration conditionnée à la prescription validée, à une voie fonctionnelle et à un état compatible. Signes, moments d’apparition et comportements restent à valider par les référents.

Sources : [Horeczko et al., 2013](https://pubmed.ncbi.nlm.nih.gov/22831826/), [Fernández et al., 2017](https://pubmed.ncbi.nlm.nih.gov/27176906/), [NICE NG254](https://www.nice.org.uk/guidance/ng254/chapter/Evaluating-risk-level), [RCH — Abdominal pain, acute](https://www.rch.org.au/clinicalguide/guideline_index/Abdominal_pain_-_acute/). Aucun diagnostic de sepsis n’est présumé dans l’exemple.

## Sauvegarde : cet appareil et base partagée de l’équipe

Sans connexion, rien ne change : les modifications restent dans le navigateur de l’appareil (IndexedDB) et l’export ZIP permet de transmettre un dossier avec ses médias. Les deux scénarios de référence restent consultables sans compte.

## Connexion par e-mail et rôles

L’entrée du canevas se fait par **e-mail et mot de passe** (Supabase Auth, projet `canevas-scenarios-xr`, hébergé à Zurich – eu-central-2). Les codes d’accès ne sont plus utilisés.

- **Créer un compte** : la personne choisit son mot de passe (au moins 10 caractères, avec lettres et chiffres), puis saisit le code à 6 chiffres reçu par e-mail pour confirmer son adresse. Sans rôle attribué, elle voit « En attente d’attribution de rôle par un administrateur » et n’accède à rien : la base elle-même (RLS) refuse scénarios, médias et annuaire.
- **Accès préparé** : dans Utilisateurs et accès, un administrateur indique l’e-mail, le rôle, le site et les scénarios d’une personne avant qu’elle ait un compte. Dès qu’elle crée son compte avec cette adresse et la confirme, son rôle est actif.
- Un rôle ne s’applique qu’à une adresse **confirmée**. **Mot de passe oublié** envoie un code à 6 chiffres pour en choisir un nouveau.
- Rôles inchangés : Super admin (tout), administrateur de site (scénarios et référents éditeurs/lecteurs de son site, comptes en attente), éditeur (scénarios cochés et ceux qu’il crée dans son site), lecteur (scénarios cochés, lecture seule). Désactiver un accès le coupe immédiatement ; au moins un Super admin actif est toujours conservé.
- **Suppressions** (confirmation en français avant chaque suppression, droits appliqués par la base) :
  - *Scénario* (bouton « Supprimer ce scénario ») : Super admin pour tous les scénarios ; administrateur de site pour les scénarios **de son site** ; éditeurs et lecteurs jamais. La base supprime le scénario et ses lignes `scenario_media` ; l’interface supprime d’abord ses fichiers dans le stockage (API Storage, jamais par SQL, pour ne laisser aucun fichier orphelin) puis la copie locale (IndexedDB). Les autres appareils retirent le scénario à leur prochaine synchronisation (s’il y avait des modifications non envoyées, elles sont conservées et partagées à nouveau). Les deux scénarios de référence fournis avec l’application ne se suppriment pas (ils seraient réinstallés) ; les variantes d’un scénario ne sont pas supprimées avec lui.
  - *Accès d’un membre* (bouton « Supprimer cet accès » dans Utilisateurs et accès) : Super admin pour tout le monde (y compris les comptes en attente) sauf lui-même et le dernier Super admin actif ; administrateur de site pour les éditeurs et lecteurs **de son site** uniquement. La suppression retire le rôle **et** supprime le compte de connexion de la personne (elle ne peut plus se connecter et pourra se réinscrire). Les scénarios qu’elle a créés restent dans la base.
- **Interface** : la barre latérale affiche « Connecté en tant que » (nom ou e-mail, rôle, site). « Utilisateurs et accès » présente d'abord les comptes en attente de rôle, puis les institutions et sites (repliables, avec état, chef de site et nombre de membres), puis les utilisateurs avec recherche et filtres par rôle et par site. Les lignes de médias (« Documents, médias et liens ») montrent une miniature : image, première image d'une vidéo, ou icône pour liens, sons et documents ; un clic ouvre l'aperçu habituel.
- Tables : `member_access` (une ligne par e-mail en minuscules, rôle vide = en attente) et `access_directory` (institutions et sites). Schéma et règles dans `supabase/migrations/`.

Sécurité et données : les mots de passe ne sont jamais conservés ni journalisés par le canevas (Supabase Auth les stocke chiffrés par bcrypt) ; la session se trouve dans le navigateur et la déconnexion efface la session, le cache des accès et la copie locale des scénarios. Les fichiers sont dans un stockage privé, affichés par liens signés de 10 minutes. Le fichier `access-config.json` (anciens codes, hachés) a été supprimé du dépôt ; les tests utilisent un jeu fictif dans `tests-fixtures/`. Aucune donnée personnelle n’est publiée dans le dépôt. Loi suisse sur la protection des données (nLPD) : les scénarios peuvent traiter de santé ; n’y saisissez jamais de données réelles de patients (contenus fictifs ou anonymisés uniquement).

## Sauvegarde dans la base de l’équipe

Une fois connecté avec un rôle, le canevas utilise la base Supabase :
- chaque scénario et chaque variante est enregistré dans la table `scenarios` (même format JSON que l’export, colonne `data`) ; le navigateur garde une copie locale pour continuer à travailler sans réseau ;
- les photos, vidéos, sons et documents sont envoyés dans le stockage privé `scenario-media` (200 Mo maximum par fichier : limite du bucket `scenario-media`, contrôlée aussi par le site avant l’envoi ; le plafond global « Upload file size limit » du projet Supabase, dans Storage > Settings du tableau de bord, doit lui aussi être d’au moins 200 Mo) ; les liens (YouTube, vidéo, audio) restent dans le scénario ;
- la table `scenario_media` recense automatiquement tous les médias et liens de chaque scénario ;
- à la connexion, les brouillons de l’appareil sont envoyés dans la base et ceux de l’équipe autorisés pour votre rôle sont récupérés ; au retour sur l’onglet, les modifications des autres sont rechargées ;
- si deux personnes modifient le même scénario en même temps, la version de l’équipe est affichée et l’autre version est conservée en copie (« ma version du … ») : rien n’est écrasé ;
- la déconnexion envoie les dernières modifications puis retire les scénarios de l’appareil.

La validation des modifications par un administrateur, les notifications, les rapports de débriefing et l’exécution d’une simulation XR ne sont pas intégrés. Les contenus cliniques sont des documents de travail à valider par les référents pédagogiques et cliniques. Les fiches réutilisables, demandes et accusés de confidentialité restent sur l’appareil (non synchronisés).


## Publication et historique des versions (branche `feature/historique-publication`)

Quand la migration `supabase/migrations/20261207170000_historique_publication.sql` est appliquée à la base (non appliquée automatiquement : demander l’accord de l’administrateur du projet), le canevas passe de l’enregistrement automatique à la **publication** :
- vos modifications d’un scénario déjà publié restent un **brouillon sur cet appareil** (indicateur « Modifications non publiées ») ; rien n’est envoyé à l’équipe avant « Publier les modifications » (commentaire facultatif), qui envoie tout d’un coup et crée **une seule version** dans l’historique ; « Annuler mes modifications » revient à la dernière version publiée ;
- si quelqu’un d’autre a publié depuis le début de votre brouillon, rien n’est écrasé : le canevas propose de voir sa version, d’écraser (sa version reste dans l’historique) ou de garder votre brouillon ;
- le bouton « Historique » liste les 30 dernières versions (date en heure de Zurich, auteur, commentaire), affiche les différences avec le scénario actuel et permet aux personnes autorisées à modifier de **restaurer** une version : elle est publiée comme une nouvelle version, rien n’est supprimé. Les lecteurs consultent seulement ;
- l’historique contient le contenu du scénario et la liste de ses médias, pas les fichiers eux-mêmes (envoyés dans le stockage au moment de la publication) ;
- la table `scenario_versions` n’est modifiable que par les fonctions `publish_scenario` et `restore_scenario_version` (mêmes droits que les scénarios, publication et version enregistrées ensemble) ;
- sans la migration, le canevas enregistre comme avant et masque « Historique » ;
- ce mécanisme est distinct de « Relecture et validation ».

Vérifications : `node verify-history-client.cjs` et `node verify-history-sql.cjs` (exécute toutes les migrations sur un vrai PostgreSQL embarqué, `@electric-sql/pglite`, si le paquet est installé ; sinon le test est ignoré avec un message).

## Vérification

Avec Node.js récent : `node verify.cjs`, `node verify-email-login.cjs` (connexion e-mail) et `node verify-deletions.cjs` (suppressions, limite de 200 Mo) et `node verify-ui-acces.cjs` (miniatures, panneau des accès). Les jeux de test fictifs sont dans `tests-fixtures/`. Les dossiers préremplis sont dans scenarios/preconfigured.json et les exemples visuels dans assets/.


## Anciens accès par code (retirés)

Les codes SHA-256 du Mockup et l’export `access-config.json` (fichier supprimé du dépôt) sont remplacés par la connexion e-mail ci-dessus. Les quatre profils par code n’avaient pas d’e-mail : ils ne sont pas repris automatiquement ; recréez chaque personne par son e-mail dans Utilisateurs et accès.


## Rôles par site dans le mockup

Super admin : tous les sites, attribution des administrateurs de site. Administrateur de site : scénarios et référents de son site uniquement ; création et gestion des droits Éditeur/Lecteur sans possibilité de promotion administrative. La fonction pédagogique ou clinique est distincte du droit de saisie ou consultation. Le site est verrouillé lors de la création par un administrateur de site. Les accès sont enregistrés dans la base de l’équipe et appliqués par elle.


## Conversion et demandes dans le prototype local

Le menu Mes demandes / Demandes reçues suit les demandes d’intégration et de conversion VR/Mixte. Un dossier figé avec médias est conservé avec auteur, version, matériel et historique. Étapes distinctes de validation, compléments, estimation, accord, réalisation et livraison ; aucun chiffrage automatique. Une conversion crée une demande, puis permet de préparer une variante de travail sans remplacer la source. Le matériel physique doit être renseigné pour les demandes concernant le Mixte. La validation interne est requise avant intégration.

Le Super admin peut déléguer la validation des demandes d’un site. Référents, administrateurs de site et validateurs ont des vues limitées à leur périmètre. Le suivi se conserve sur cet appareil dans IndexedDB ; il n’est pas synchronisé et aucun email n’est envoyé. Les destinataires prévus restent indiqués comme notifications non envoyées. L’hébergement d’un service partagé et l’envoi d’emails restent à connecter.

Institution et sites sont distincts : HE-Arc Santé, avec le site actif HE-Arc Santé Soins Infirmiers et un futur site Physiothérapie inactif. Scène et personnages remplace Patient et lieu, avec accordéons et vignette rattachée au patient. Prescriptions disponibles au début de la simulation est le titre du champ correspondant.


## Version publique et codes existants

Retiré depuis la connexion par e-mail (décembre 2026) : le paragraphe suivant décrit l’ancien fonctionnement par code.

La version publique inclut désormais la gestion des accès, la hiérarchie des sites et le suivi local des demandes. Quatre profils pseudonymisés utilisent les codes existants de leurs titulaires, après autorisation explicite de publication de leurs empreintes. Les noms et coordonnées des comptes ne sont pas publiés. La connexion peut lire les profils publiés dans un autre navigateur ; les brouillons et les demandes restent propres à chaque navigateur. Les changements ultérieurs de comptes doivent toujours être publiés pour être disponibles sur les autres appareils.


Institutions et sites : le Super admin crée les institutions, leurs sites et attribue leur chef dans Utilisateurs et accès. Les catalogues sont enregistrés dans la base (`access_directory`). Le Super admin filtre par institution puis site ; les autres rôles arrivent sur leur site. Le site du scénario est choisi à sa création ou dans sa fiche par le Super admin. Vérification : node verify-directory.cjs.


Fiches réutilisables : convertir une action, un comportement ou un état clinique en modèle. Super admin : tous les sites et modèles communs ; chef de site : fiches de son site. Les éditeurs réutilisent les fiches de leur site et les modèles communs en copies indépendantes. Médias, matériel et mesures sont conservés ; les déclencheurs et liens contextuels sont à définir dans le scénario de destination. Bibliothèque IndexedDB locale, avec export/import JSON pour transfert entre appareils ; aucun partage serveur automatique. Vérification : node verify-fiches.cjs.


Confidentialité : engagement obligatoire inspiré de la case du Mockup Génie Culturel, présenté avant le chargement du canevas. Case non précochée, validation bloquée tant qu’elle n’est pas cochée. Accusé enregistré par identifiant utilisateur, version et texte sur le navigateur ; un texte/version modifié exige une nouvelle acceptation. Le formulaire ne remplace pas un NDA bilatéral signé et les fichiers GitHub restent publics. Le Super admin/chef de site voit le statut local dans Utilisateurs et accès. Vérification : node verify-nda.cjs.


Matériel physique : chaque objet de la Fiche scénario dispose de photos et légendes, avec aperçu, téléchargement et retrait. Les photos sont conservées dans les variantes, demandes de production et exports ZIP réimportables. NDA v2 : accès personnel, usage interne à l’institution et aux sites autorisés, pas de partage des comptes/codes ou de mise à disposition externe sans accord écrit GC. La case ne cède aucun droit sur les contenus tiers et n’autorise aucune mutualisation interinstitutions.


Configuration par site : Hôpital du Valais–LTT utilise le profil solo VR d’avril 2027. Mixte, conversions, création de variantes/scénarios supplémentaires, bibliothèque de fiches et avatars supplémentaires sont visibles mais verrouillés. Les dialogues écrits, réactions scénarisées, états cliniques, critères et médias restent éditables. Intervention du professeur : option visible mais désactivée ; déclenchements automatiques autorisés. Les demandes d’intégration refusent les modes exclus. HE-Arc conserve sa configuration. Aucun contenu existant supprimé. Vérification : node verify-features.cjs.

## LTT solo et choix de communication — 4 décembre 2026

Version ltt-choices-59 : configuration hvs-ltt VR seule, Mixte visible/verrouillé, variantes/nouveaux scénarios/bibliothèque/avatars supplémentaires/conversion/professeur verrouillés ; changements automatiques et périmètre casting/traces/évaluation conservés. HE-Arc complet inchangé. Contrôles interface et demandes, tests verify-features.

Quatre actions relationnelles préremplies, douze choix de réponse/attitude : questionner, rassurer, attitude d’accompagnement, transmission. Formulations, évaluation et effets relationnels proposés par GC et explicitement à valider par les référents ; ne sont pas des dialogues cliniques validés. Référent édite prompt/choix/critères/réaction/comportement associé et audio facultatif. Aperçu des bulles. Validation des choix visible par action ; demande d’intégration refuse choix incomplets ou propositions non validées. Aucun dialogue spontané ni audio généré.

Préremplissage à la première ouverture de cette version, une seule fois et uniquement LTT-SCN-001 : conserve textes/choix personnalisés, rattache les comportements documentés DOC_04 et complète les transitions décrites sans inventer délai ni condition clinique. Les suppressions ultérieures ne sont pas annulées par une réouverture. Nouvelles installations et brouillons existants utilisent la même fonction ltt-content.js ; aucun ancien scénario supprimé. États sources et chiffres inchangés. Les propositions rassurantes ne normalisent pas automatiquement les constantes.

Tests verify.cjs, verify-features.cjs, verify-ltt-choices.cjs, verify-fiches.cjs, verify-nda.cjs passés. Protection actuelle toujours côté navigateur, stockage local et non partagé ; ces restrictions ne constituent pas une authentification serveur.
