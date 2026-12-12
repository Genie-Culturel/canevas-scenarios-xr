# Consignes pour les agents et les contributeurs

Plusieurs personnes et agents travaillent en parallèle sur ce dépôt. Avant toute modification, il faut être à jour avec `origin/main`.

## À faire avant tout travail

1. Récupérer les références distantes et regarder l’état local :

   ```bash
   git fetch origin
   git status
   ```

2. Se placer sur `main` et la mettre à jour, uniquement en avance rapide :

   ```bash
   git checkout main
   git pull --ff-only origin main
   ```

   Ou, pour un nouveau travail, partir directement d’une branche à jour :

   ```bash
   git checkout -b <nom-de-branche> origin/main
   ```

3. Vérifier que l’on est à jour avec `origin/main` (même commit, ou branche créée depuis ce commit).

Si des changements locaux non commités existent, ou si la branche est en retard ou a divergé de `origin/main`, s’arrêter et le signaler. Ne pas écraser le travail local (`git reset --hard`, `git checkout --`, `git push --force`, etc.).

## Règles Git

- Ne jamais pousser directement sur `main`.
- Une branche par travail (noms du type `feature/…`, `fix/…`, `docs/…`, `chore/…`, ou `cursor/…` pour les agents).
- Pas de force-push, pas de réécriture d’historique.
- Rester sur sa branche jusqu’à ce que la PR soit fusionnée.
- Ouvrir une PR, attendre que le contrôle **i18n-check** soit vert, puis fusionner avec un *merge commit* (pas de squash ni de rebase).

## Interface multilingue (i18n)

- Toute chaîne d’**interface** (boutons, libellés, toasts, dialogues, `confirm`/`alert`, aria-labels, bannières brouillon/présence, etc.) passe par `GCI18n.t('clé', params)` ou `data-i18n` — jamais de texte UI en dur hors dictionnaires.
- Le contenu des **scénarios** (saisi par les auteurs) n’est pas traduit.
- Dictionnaires : `i18n/fr.js` (source de vérité) et `i18n/de.js` (chaque entrée `{ text, source }` avec `source` = texte FR exact). Une nouvelle langue = un fichier de plus.
- Toute clé ajoutée ou modifiée doit l’être **dans toutes les langues dans le même changement**, en suivant `i18n/GLOSSARY.md` (allemand suisse, Sie, ss jamais ß).
- Contrôle CI obligatoire : job GitHub Actions **`i18n-check`** (`node verify-i18n.cjs`) — clés manquantes, traductions périmées (`source` ≠ FR), phrases UI en dur.
- Après modification d’un JS/CSS chargé par l’app : incrémenter le cache-buster `?v=` (`index.html`, et `access.js` pour `app.js` / `workflow.js`).

## Publication

Le circuit de publication est : branche → pull request vers `main` → fusion avec un *merge commit* (pas de squash ni de rebase de la PR sur `main`), **seulement quand la personne qui pilote l’agent demande explicitement de publier**.

Les personnes qui demandent une publication ne connaissent pas forcément git. Tout passe par l’agent (Codex ou un autre). Quand la personne dit « publie » (ou un équivalent), l’agent fait lui-même tout le circuit :

1. `git fetch origin`
2. Si `main` a bougé, fusionner `origin/main` dans la branche de travail (merge commit), puis pousser la branche.
3. Relancer les tests `node verify*.cjs` (tous les scripts `verify*.cjs` à la racine). Corriger les échecs avant de continuer.
4. Pousser la branche et ouvrir une pull request si ce n’est pas déjà fait.
5. Fusionner avec `gh pr merge <n> --merge`.
6. Vérifier le site en ligne : https://genie-culturel.github.io/canevas-scenarios-xr/

La fusion sur `main` déclenche la mise en ligne via GitHub Pages.

L’agent répond ensuite à la personne en langage simple, sans jargon technique.

Si l’agent n’a pas les droits pour fusionner, il ne lui demande pas d’utiliser git. Il lui donne le lien de la pull request et une instruction en une phrase : ouvrir ce lien, cliquer sur le bouton vert « Merge pull request », puis sur « Confirm merge », en gardant l’option « Create a merge commit » (ne pas choisir Squash ni Rebase).

Avant d’ouvrir une pull request : si un fichier JS ou CSS chargé par l’app a été modifié, mettre à jour le paramètre de cache `?v=` correspondant (dans `index.html`, et aussi dans `access.js` pour `app.js` et `workflow.js`, qui sont chargés dynamiquement). Lancer aussi les tests `node verify*.cjs` et corriger les échecs.

## Base Supabase et suppressions

- Ne pas toucher la base Supabase (migrations, schéma, données, politiques RLS, fonctions) sans l’accord de Julien.
- Ne rien supprimer (fichier, donnée, compte, migration, contenu) sans d’abord expliquer ce que c’est et à quoi ça sert.

## Aperçu du projet

Application web statique (HTML, JS, CSS, pas de compilation) pour concevoir des scénarios de soin en VR ou en réalité mixte. Site en ligne : https://genie-culturel.github.io/canevas-scenarios-xr/ (GitHub Pages, branche `main`, racine du dépôt).

Fichiers principaux :

- `index.html`, `style.css` : page et styles
- `app.js` : canevas (fiches, édition, IndexedDB)
- `access.js` : connexion, rôles, annuaire, aperçu Super admin
- `cloud.js` : synchronisation avec Supabase
- `history.js` : brouillon local, publication et historique des versions
- `workflow.js` : demandes et suivi
- `features.js`, `fiches.js`, `nda.js`, `ltt-content.js` : fonctions par site, fiches, confidentialité, contenu LTT
- `supabase/migrations/` : migrations SQL (à n’appliquer qu’avec accord)
- `verify*.cjs` : tests à lancer avant une PR
- `tests-fixtures/` : jeux de données fictifs pour les tests

Projet Supabase : `sgotxbhscddbzfxbspez` (région Zurich). Auth, RLS et Storage (`scenario-media`). Les scénarios d’exemple ne sont pas dans le dépôt : ils viennent de la base après connexion, selon le rôle et le site.
