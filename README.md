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

## Sauvegarde et limites

Les modifications restent dans le navigateur (IndexedDB). Exporter le ZIP pour conserver ou remettre les réponses et médias. Le dépôt public ne synchronise pas les saisies. Le filtre Institution facilite la consultation et ne constitue pas un contrôle d’accès.

Comptes, droits institutionnels, sauvegarde partagée, notifications, demandes d’intégration et validations administrateur côté serveur restent à connecter. L’exécution XR et les rapports de débriefing ne sont pas intégrés.

## Vérification

Avec Node.js récent : `node verify.cjs`. Les dossiers préremplis sont dans scenarios/preconfigured.json et les exemples visuels dans assets/.


## Accès du mockup par code

Reprend le fonctionnement des concepts Mockup : code SHA-256 et ouverture mémorisée pour la session. L’administrateur voit Utilisateurs et accès : rôle administrateur/éditeur/lecteur, statut et cases des scénarios attribués. Seul un accès administrateur générique est publié. Les noms et institutions saisis dans la gestion restent sur cet appareil ; l’export de configuration les remplace par des identifiants neutres. Aucun email envoyé.

Les changements d’accès sont sauvegardés sur cet appareil. Exporter access-config.json et publier ce fichier à la racine du dépôt pour les rendre disponibles aux autres navigateurs. Chaque code actif doit être distinct. Les scénarios et variantes visibles sont filtrés par profil ; le lecteur dispose d’une interface de consultation. Le profil administrateur conserve les brouillons antérieurs, les autres profils ont un stockage local séparé.

Ce mécanisme filtre l’interface dans le navigateur. Il n’est pas une authentification serveur : les fichiers et l’historique GitHub restent publics. Ni synchronisation des saisies ni sauvegarde partagée ne sont ajoutées.


## Rôles par site dans le mockup

Super admin : tous les sites, attribution des administrateurs de site. Administrateur de site : scénarios et référents de son site uniquement ; création et gestion des droits Éditeur/Lecteur sans possibilité de promotion administrative. La fonction pédagogique ou clinique est distincte du droit de saisie ou consultation. Le site est verrouillé lors de la création par un administrateur de site. Les modifications de comptes restent locales jusqu’à intégration de leur configuration publiée.


## Conversion et demandes dans le prototype local

Le menu Mes demandes / Demandes reçues suit les demandes d’intégration et de conversion VR/Mixte. Un dossier figé avec médias est conservé avec auteur, version, matériel et historique. Étapes distinctes de validation, compléments, estimation, accord, réalisation et livraison ; aucun chiffrage automatique. Une conversion crée une demande, puis permet de préparer une variante de travail sans remplacer la source. Le matériel physique doit être renseigné pour les demandes concernant le Mixte. La validation interne est requise avant intégration.

Le Super admin peut déléguer la validation des demandes d’un site. Référents, administrateurs de site et validateurs ont des vues limitées à leur périmètre. Le suivi se conserve sur cet appareil dans IndexedDB ; il n’est pas synchronisé et aucun email n’est envoyé. Les destinataires prévus restent indiqués comme notifications non envoyées. L’hébergement d’un service partagé et l’envoi d’emails restent à connecter.

Institution et sites sont distincts : HE-Arc Santé, avec le site actif HE-Arc Santé Soins Infirmiers et un futur site Physiothérapie inactif. Scène et personnages remplace Patient et lieu, avec accordéons et vignette rattachée au patient. Prescriptions disponibles au début de la simulation est le titre du champ correspondant.


## Version publique et codes existants

La version publique inclut désormais la gestion des accès, la hiérarchie des sites et le suivi local des demandes. Quatre profils pseudonymisés utilisent les codes existants de leurs titulaires, après autorisation explicite de publication de leurs empreintes. Les noms et coordonnées des comptes ne sont pas publiés. La connexion peut lire les profils publiés dans un autre navigateur ; les brouillons et les demandes restent propres à chaque navigateur. Les changements ultérieurs de comptes doivent toujours être publiés pour être disponibles sur les autres appareils.


Institutions et sites : le Super admin crée les institutions, leurs sites et attribue leur chef dans Utilisateurs et accès. Les catalogues sont inclus dans l’export access-config.json, à publier pour les autres navigateurs. Le Super admin filtre par institution puis site ; les autres rôles arrivent sur leur site. Le site du scénario est choisi à sa création ou dans sa fiche par le Super admin. Vérification : node verify-directory.cjs.


Fiches réutilisables : convertir une action, un comportement ou un état clinique en modèle. Super admin : tous les sites et modèles communs ; chef de site : fiches de son site. Les éditeurs réutilisent les fiches de leur site et les modèles communs en copies indépendantes. Médias, matériel et mesures sont conservés ; les déclencheurs et liens contextuels sont à définir dans le scénario de destination. Bibliothèque IndexedDB locale, avec export/import JSON pour transfert entre appareils ; aucun partage serveur automatique. Vérification : node verify-fiches.cjs.


Confidentialité : engagement obligatoire inspiré de la case du Mockup Génie Culturel, présenté avant le chargement du canevas. Case non précochée, validation bloquée tant qu’elle n’est pas cochée. Accusé enregistré par identifiant utilisateur, version et texte sur le navigateur ; un texte/version modifié exige une nouvelle acceptation. Le formulaire ne remplace pas un NDA bilatéral signé et les fichiers GitHub restent publics. Le Super admin/chef de site voit le statut local dans Utilisateurs et accès. Vérification : node verify-nda.cjs.


Matériel physique : chaque objet de la Fiche scénario dispose de photos et légendes, avec aperçu, téléchargement et retrait. Les photos sont conservées dans les variantes, demandes de production et exports ZIP réimportables. NDA v2 : accès personnel, usage interne à l’institution et aux sites autorisés, pas de partage des comptes/codes ou de mise à disposition externe sans accord écrit GC. La case ne cède aucun droit sur les contenus tiers et n’autorise aucune mutualisation interinstitutions.


Configuration par site : Hôpital du Valais–LTT utilise le profil solo VR d’avril 2027. Mixte, conversions, création de variantes/scénarios supplémentaires, bibliothèque de fiches et avatars supplémentaires sont visibles mais verrouillés. Les dialogues écrits, réactions scénarisées, états cliniques, critères et médias restent éditables. Intervention du professeur : option visible mais désactivée ; déclenchements automatiques autorisés. Les demandes d’intégration refusent les modes exclus. HE-Arc conserve sa configuration. Aucun contenu existant supprimé. Vérification : node verify-features.cjs.

## LTT solo et choix de communication — 4 décembre 2026

Version ltt-choices-59 : configuration hvs-ltt VR seule, Mixte visible/verrouillé, variantes/nouveaux scénarios/bibliothèque/avatars supplémentaires/conversion/professeur verrouillés ; changements automatiques et périmètre casting/traces/évaluation conservés. HE-Arc complet inchangé. Contrôles interface et demandes, tests verify-features.

Quatre actions relationnelles préremplies, douze choix de réponse/attitude : questionner, rassurer, attitude d’accompagnement, transmission. Formulations, évaluation et effets relationnels proposés par GC et explicitement à valider par les référents ; ne sont pas des dialogues cliniques validés. Référent édite prompt/choix/critères/réaction/comportement associé et audio facultatif. Aperçu des bulles. Validation des choix visible par action ; demande d’intégration refuse choix incomplets ou propositions non validées. Aucun dialogue spontané ni audio généré.

Préremplissage à la première ouverture de cette version, une seule fois et uniquement LTT-SCN-001 : conserve textes/choix personnalisés, rattache les comportements documentés DOC_04 et complète les transitions décrites sans inventer délai ni condition clinique. Les suppressions ultérieures ne sont pas annulées par une réouverture. Nouvelles installations et brouillons existants utilisent la même fonction ltt-content.js ; aucun ancien scénario supprimé. États sources et chiffres inchangés. Les propositions rassurantes ne normalisent pas automatiquement les constantes.

Tests verify.cjs, verify-features.cjs, verify-ltt-choices.cjs, verify-fiches.cjs, verify-nda.cjs passés. Protection actuelle toujours côté navigateur, stockage local et non partagé ; ces restrictions ne constituent pas une authentification serveur.
