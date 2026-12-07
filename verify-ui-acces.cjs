// Vérifie les miniatures de médias, le panneau « Utilisateurs et accès » restructuré et la carte « Connecté en tant que ».
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {webcrypto}=require('node:crypto');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const app=read('app.js'),access=read('access.js'),html=read('index.html'),css=read('style.css');

// 1. Miniatures : helpers exécutés dans le même contexte que verify.cjs
const dom={textContent:'',value:'',dataset:{},classList:{toggle(){}},addEventListener(){},innerHTML:'',hidden:true};
const ctx={crypto:webcrypto,TextEncoder,TextDecoder,Blob,URL,Uint8Array,DataView,atob,btoa,setTimeout,clearTimeout,console,document:{querySelector:()=>dom,addEventListener(){},querySelectorAll:()=>[]},window:{addEventListener(){}}};
vm.createContext(ctx);
vm.runInContext(app.replace(/openDB\(\);\s*$/,'')+'\nglobalThis.t={mediaKind,mediaThumb,mediaThumbLabel};',ctx);
const t=ctx.t;
assert.equal(t.mediaKind({type:'image/png'}),'image');assert.equal(t.mediaKind({type:'video/mp4'}),'video');assert.equal(t.mediaKind({type:'audio/mpeg'}),'audio');assert.equal(t.mediaKind({type:'link'}),'link');assert.equal(t.mediaKind({type:'application/pdf'}),'document');
assert.equal(t.mediaThumbLabel({name:'protocole.pdf'},'document'),'PDF');assert.equal(t.mediaThumbLabel({name:'x'},'link'),'LIEN');
const th=t.mediaThumb('situation.media',2,{type:'video/mp4',name:'<b>v.mp4</b>'});
assert(th.includes('data-media="situation.media.2"')&&th.includes('data-thumb="situation.media.2"')&&th.includes('data-kind="video"'),'la miniature ouvre le même aperçu que « Voir / télécharger »');
assert(!th.includes('<b>v.mp4'),'nom échappé');
assert(app.includes('class="media-row has-thumb">${mediaThumb(path,i,m)}')&&app.includes('Voir / télécharger'),'miniature dans chaque ligne de média, bouton conservé');
assert(/IntersectionObserver/.test(app)&&/preload='metadata'/.test(app)&&app.includes("'#t=0.1'"),'chargement paresseux, première image de la vidéo');
assert(/loadThumb\(el,true\)/.test(app)&&/Date\.now\(\)-hit\.at>480000/.test(app),'lien signé renouvelé (10 min)');
assert(/\.media-thumb\{display:none\}/.test(css)&&css.includes('.media-row.has-thumb'),'style des miniatures');

// 2. Panneau Utilisateurs et accès : mêmes éléments, mieux organisé
for(const s of ['id="directory-add-institution"','data-edit-institution','data-add-site','data-edit-site','data-new-chief','Créer une institution','Modifier l’institution','Créer un site','Configurer le site et son chef','Créer l’accès du chef de site','data-access-edit','data-access-waiting','data-access-delete','Supprimer cet accès','id="access-add"','id="directory-institution-form"','id="directory-site-form"','id="access-user-form"'])assert(access.includes(s),'élément conservé : '+s);
for(const s of ['access-section-pending','access-section-directory','access-section-users','<details class="access-institution" open>','state-badge ${x.active?\'on\':\'off\'}','Chef de site : à attribuer','id="access-filter-text"','id="access-filter-role"','id="access-filter-site"','data-user-row','Que peut faire chaque rôle ?','Attribuer un rôle'])assert(access.includes(s),'nouvelle structure : '+s);
assert(access.indexOf('${waitingUI()}${admin?directoryUI():\'\'}${usersUI()}')>0,'comptes en attente en premier, puis institutions et sites, puis utilisateurs');
assert(/canDeleteMember\(profile,p,Cloud\.user\(\)\?\.email\)/.test(access),'droits de suppression inchangés');

// 3. Carte « Connecté en tant que »
for(const id of ['access-me','access-profile-name','access-profile-email','access-profile-role','access-profile-site'])assert(html.includes('id="'+id+'"'),'élément manquant : '+id);
assert(html.includes('Connecté en tant que')&&html.includes('id="access-logout">Se déconnecter')&&html.includes('id="access-admin"'),'déconnexion et gestion conservées');
assert(html.indexOf('id="access-me"')<html.indexOf('id="access-admin"'),'carte au-dessus des boutons');
assert(html.indexOf('class="brand"')<html.indexOf('class="access-account"')&&html.indexOf('class="access-account"')<html.indexOf('class="presentation-entry"'),'carte sous le logo, présentation en dessous');
assert(/function renderAccountCard\(\)/.test(access)&&/Super admin/.test(access)&&/Admin de site/.test(access)&&/'Éditeur'/.test(access)&&/'Lecteur'/.test(access)&&/En attente/.test(access),'badges de rôle');
console.log('PASS : miniatures (image, première image de vidéo, icônes), panneau Utilisateurs et accès restructuré avec les mêmes éléments, carte « Connecté en tant que ».');
