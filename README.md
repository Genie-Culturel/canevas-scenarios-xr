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
