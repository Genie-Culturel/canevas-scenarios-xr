// Vérifie que la carte « Connecté », le bouton admin et le libellé des demandes
// sont appliqués dès l’entrée (avant le chargement d’app.js), et que « Aucun
// scénario attribué » n’apparaît pas tant que la bibliothèque n’est pas prête.
const fs=require('fs'),assert=require('assert/strict');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const css=fs.readFileSync(__dirname+'/style.css','utf8');
const app=fs.readFileSync(__dirname+'/app.js','utf8');
const access=fs.readFileSync(__dirname+'/access.js','utf8');

const enter=access.slice(access.indexOf('function enter(p)'),access.indexOf('async function init()'));
assert(enter.indexOf('root.GCAccess=')<enter.indexOf("classList.remove('access-locked')"),
  'GCAccess doit être posé avant d’afficher le canevas');
assert(enter.indexOf('interfaceRules();')<enter.indexOf("classList.remove('access-locked')"),
  'interfaceRules doit remplir la barre (carte, bouton admin, libellé demandes) avant d’afficher le canevas');
assert(/app\.src='app\.js\?v=[a-z0-9-]+'/.test(enter),'app.js chargé avec un cache-buster');

assert(/function renderAccountCard\(\)\{[^}]*card\.hidden=false/.test(access),
  'la carte Connecté est affichée dès qu’un profil existe, sans filtre de rôle');
assert(/role-badge role-'\+profile\.role/.test(access),'le badge de rôle reflète le profil (éditeur, lecteur, admin de site, super admin)');
assert(/badgeNames\[profile\.role\]\|\|/.test(access)&&(/En attente/.test(access)||/role\.waiting/.test(access)),'un rôle inconnu affiche En attente, sans masquer la carte');
assert(/#access-admin'\)\.hidden=!manager\(actor\)/.test(access),'Utilisateurs et accès seulement pour Super admin et administrateur de site');
assert(/requestNav\.textContent=/.test(access)&&(/Demandes reçues/.test(access)||/nav\.requests/.test(access)),
  'interfaceRules met à jour le libellé des demandes selon le rôle');

assert(/libraryReady=false/.test(app),'libraryReady est faux tant que IndexedDB / le catalogue n’a pas fini');
assert(/if\(access&&!libraryReady&&view!=='requests'\)/.test(app),'render() ne prétend pas l’absence de scénario pendant le chargement');
assert(app.includes('library.loading_title')||app.includes('app.loading_scenarios')||app.includes('Chargement des scénarios'),'un message de chargement remplace le faux « Aucun scénario attribué »');
assert(/libraryReady=true;render\(\)/.test(app)&&/libraryReady=true;renderScenarioPicker\(\);render\(\)/.test(app),
  'libraryReady passe à vrai à la fin de openDB et openAccessDB, puis render() relance l’affichage');
assert(/access\?\.interfaceRules\(\);\s*openDB\(\);/.test(app),'app.js ré-applique la barre dès son chargement, avant d’ouvrir la base');

assert(css.includes('.selected-scenario-card[hidden]{display:none!important}'),
  'display:grid ne doit pas laisser visible la carte « Scénario sélectionné » une fois hidden');
assert(/\n\.institution-filter\{display:none\}/.test(css)||css.includes('.institution-filter{display:none}'),
  'les filtres Institution / Sites restent masqués tant que JS ne les a pas remplis');
assert(/style\.display=admin\?'flex':'none'/.test(app)&&/style\.display=superAdmin\?'flex':'none'/.test(app),
  'les filtres passent en flex seulement pour le Super admin, une fois remplis');

assert(/id="selected-scenario-card"[^>]*\bhidden/.test(html),'la carte sélectionnée est hidden dans le HTML initial');
assert(/style\.css\?v=[a-z0-9-]+/.test(html)&&/access\.js\?v=[a-z0-9-]+/.test(html),
  'index.html pointe vers des ressources versionnées');

const emptyIdx=app.indexOf('if(access&&!activeScenarioId&&view!==\'requests\')');
const loadingIdx=app.indexOf('if(access&&!libraryReady&&view!==\'requests\')');
assert(loadingIdx>=0&&emptyIdx>loadingIdx,'le garde de chargement précède le message « Aucun scénario attribué »');

console.log('PASS : barre appliquée dès enter(), pas de faux « Aucun scénario » avant libraryReady, carte sélectionnée vraiment masquée.');
