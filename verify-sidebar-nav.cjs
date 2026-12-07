// Vérifie que les sections de la barre latérale restent cliquables quand le contenu
// (carte « Connecté », bouton « Utilisateurs et accès » du Super admin) dépasse la fenêtre.
const fs=require('fs'),assert=require('assert/strict');
const css=fs.readFileSync(__dirname+'/style.css','utf8');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const app=fs.readFileSync(__dirname+'/app.js','utf8');
const access=fs.readFileSync(__dirname+'/access.js','utf8');

const sidebar=(css.match(/\.sidebar\{[^}]+\}/)||[])[0]||'';
assert(/overflow-y:\s*auto/.test(sidebar),'la barre latérale doit pouvoir défiler (overflow-y:auto)');
assert(/min-height:\s*0/.test(sidebar),'min-height:0 pour permettre le défilement dans le flex fixe');
assert(/\.sidebar>\*\{flex-shrink:0\}/.test(css),'les blocs (carte, nav, pied) ne doivent pas se superposer en se compressant');

for(const view of ['profile','situation','blocks','states','delivery','requests','presentation']){
  assert(html.includes('data-view="'+view+'"'),'bouton de section manquant : '+view);
}
assert(/if\(b\.dataset\.view\)\{rememberPanels\(\);view=b\.dataset\.view;render\(\);\}/.test(app),'clic délégué sur data-view inchangé');
assert(!/interfaceRules\(\)\{[^}]*\['request-nav'/.test(access)&&!/#request-nav[^;]{0,40}\.disabled\s*=\s*true/.test(access+app),'interfaceRules ne désactive pas les sections');
assert(css.includes('.sidebar-foot{margin-top:auto'),'le pied reste en bas lorsqu’il y a de la place');
console.log('PASS : barre latérale défilable, blocs non superposés, sections toujours cliquables (y compris Super admin).');
