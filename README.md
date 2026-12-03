# Canevas web scénarios XR

Mockup de Génie Culturel pour concevoir des scénarios de soin en VR ou en réalité mixte.

Deux scénarios préremplis sont inclus :
- **LTT-SCN-001** : prise en charge de Claudia Meier, avec dyspnée, en VR.
- **HEARC-SIMIA-SCN-001** : prise en soins d’un enfant hospitalisé pour des douleurs abdominales, HE-Arc Santé, en réalité mixte.

## Ouvrir le mockup

Servir ce dossier avec un serveur HTTP statique, par exemple `python3 -m http.server 8766`, puis ouvrir `http://localhost:8766/`.
Aucune compilation ni dépendance applicative n’est nécessaire. Le contenu du dossier peut également être publié avec GitHub Pages depuis la branche `main` et la racine `/`.

## Fonctions

Fiche scénario, patient et lieu, objectifs et compétences, blocs et actions de l’apprenant, dialogues, états cliniques et changements chez le patient, médias et liens, réorganisation et chronologie, activation/désactivation, annuler/rétablir, export/import ZIP et conversion VR/mixte avec liste de préparation technique.

« Créer une variante » conserve l’ID thématique et ajoute un suffixe unique. « Dupliquer comme nouveau scénario » crée un nouvel ID. Les deux scénarios de référence sont installés au premier chargement sans écraser les dossiers déjà modifiés sur cet appareil.

## Sauvegarde et limites du mockup

Les modifications restent dans le navigateur de chaque appareil (IndexedDB). Utiliser l’export ZIP pour transmettre ou conserver un dossier avec ses médias. Le dépôt public ne synchronise pas les saisies.

La réception partagée, les comptes et droits institutionnels, les notifications et la validation des modifications par un administrateur restent à connecter. Les rapports de débriefing et l’exécution d’une simulation XR ne sont pas intégrés. Les contenus cliniques sont des documents de travail à valider par les référents pédagogiques et cliniques.

## Vérification

Avec Node.js récent : `node verify.cjs`.

`scenarios/preconfigured.json` contient les deux dossiers préremplis. Les exemples et le guide sont dans `assets/`.
