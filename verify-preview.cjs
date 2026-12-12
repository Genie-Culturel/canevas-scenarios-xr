// Vérifie l’aperçu Super admin : bouton réservé, rôle/site effectifs, écritures bloquées, session ignorée hors Super admin.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const {webcrypto}=require('node:crypto');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const html=read('index.html'),css=read('style.css'),access=read('access.js'),app=read('app.js'),cloud=read('cloud.js'),workflow=read('workflow.js');

// 1. Marquage HTML / CSS
assert(html.includes('id="access-preview"')&&html.includes('Aperçu en tant que…'),'bouton Aperçu en tant que…');
assert(/id="access-preview"[^>]*\bhidden\b/.test(html)||html.includes('hidden>Aperçu en tant que…'),'bouton masqué par défaut');
assert(html.includes('id="preview-banner"')&&html.includes('id="preview-banner-text"')&&/id="preview-exit"[^>]*>Quitter l’aperçu/.test(html),'bandeau et bouton Quitter l’aperçu');
assert(html.includes('id="preview-dialog"')&&html.includes('id="preview-role"')&&html.includes('id="preview-site"'),'dialogue de choix rôle et site');
assert(html.includes('value="site-admin"')&&html.includes('value="editor"')&&html.includes('value="reader"'),'rôles simulés : admin de site, éditeur, lecteur');
assert(html.indexOf('id="access-me"')<html.indexOf('id="access-preview"')&&html.indexOf('id="access-preview"')<html.indexOf('id="access-logout"'),'bouton d’aperçu dans le bloc compte, avant la déconnexion');
assert(css.includes('.preview-banner')&&css.includes('.preview-banner[hidden]')&&css.includes('#access-preview[hidden]'),'styles du bandeau et du bouton');

// 2. Réservé au Super admin, profil effectif, pas d’activation hors admin
assert(access.includes("function canUsePreview(){return !!profile?.active&&profile.role==='admin';}"),'canUsePreview uniquement si le compte réel est Super admin actif');
assert(access.includes('function isPreview(){return !!(preview&&canUsePreview());}'),'isPreview refuse un aperçu si le compte n’est plus Super admin');
assert(access.includes("if(previewBtn)previewBtn.hidden=!canUsePreview()||isPreview()"),'le bouton n’est visible que pour le Super admin, hors aperçu');
assert(access.includes('function writesBlocked(){return isPreview();}')&&/(Aperçu : aucune modification n’est envoyée à la base\.|publish\.preview_blocked)/.test(access),'écritures bloquées en aperçu');
assert(access.includes("sessionStorage.setItem(PREVIEW_KEY")&&access.includes('sessionStorage.removeItem(PREVIEW_KEY)')&&access.includes('function restorePreview()'),'aperçu mémorisé en sessionStorage');
assert(access.includes('if(!canUsePreview()){try{sessionStorage.removeItem(PREVIEW_KEY);}')||access.includes("if(!canUsePreview()){try{sessionStorage.removeItem(PREVIEW_KEY);}catch{}return;}"),'une session d’aperçu n’est pas restaurée pour un non-Super-admin');
assert(access.includes('getProfile:()=>effectiveProfile()')&&access.includes("isReader:()=>effectiveProfile()?.role==='reader'"),'getProfile et isReader suivent le rôle simulé');
assert(access.includes("if(isPreview()&&['site-admin','editor','reader'].includes(actor?.role))return !!profileSite(actor)&&profileSite(actor)===(siteId||siteForReference(ref))"),'en aperçu, les scénarios sont filtrés par le site choisi');
assert(access.includes("dbName:p.role==='admin'?'gc-ltt-canevas'"),'la base locale reste celle du Super admin');
assert(access.includes('function renderAccountCard()')&&/role-badge role-'\+profile\.role/.test(access),'la carte Connecté garde l’identité réelle');

// 3. Gardes d’écriture côté app, cloud, accès, demandes
assert(app.includes('access?.writesBlocked?.()')&&/(Aperçu : les modifications ne sont pas enregistrées|save\.preview_blocked)/.test(app)&&/(Aperçu : aucune modification n’est envoyée à la base\.|publish\.preview_blocked)/.test(app),'app.js bloque sauvegarde, publication et suppressions');
for(const fn of ['function writeScenario','async function save','function createVariantRecord','async function upload','async function cloudPush','async function deleteActiveScenario','async function publishActive','async function discardDraft','async function restoreHistoryVersion','async function flushServerDraft','async function clearServerDraft'])
  assert(app.includes(fn)&&app.slice(app.indexOf(fn),app.indexOf(fn)+500).includes('writesBlocked'),'garde writesBlocked autour de '+fn);
assert(cloud.includes('function isMutatingRequest')&&cloud.includes("GCAccess?.writesBlocked?.()")&&cloud.includes("e.code='PREVIEW_READONLY'"),'Cloud refuse les requêtes mutantes en aperçu');
assert(access.includes('if(writesBlocked())throw Error(previewWriteMessage())')||access.includes('if(writesBlocked())throw Error'),'saveConfig bloqué');
assert(access.includes("if(writesBlocked())return;")&&access.includes('function grant('),'grant bloqué');
assert(workflow.includes("GCAccess?.writesBlocked?.()")&&/(Aperçu : aucune modification n’est envoyée à la base\.|publish\.preview_blocked)/.test(workflow),'demandes (workflow) bloquées en aperçu');

// 4. Comportement exécuté : Cloud.isMutatingRequest
const mutating=(()=>{const m=cloud.match(/function isMutatingRequest\(path,method\)\{[^]*?return false;\}/);assert(m,'isMutatingRequest introuvable');const ctx={};vm.createContext(ctx);vm.runInContext(m[0]+';globalThis.isMutatingRequest=isMutatingRequest;',ctx);return ctx.isMutatingRequest;})();
assert.equal(mutating('/rest/v1/scenarios?select=id','GET'),false);
assert.equal(mutating('/rest/v1/scenario_versions?select=id&limit=1','GET'),false);
assert.equal(mutating('/storage/v1/object/sign/scenario-media/x','POST'),false);
assert.equal(mutating('/storage/v1/object/list/scenario-media','POST'),false);
assert.equal(mutating('/storage/v1/object/authenticated/scenario-media/x','GET'),false);
assert.equal(mutating('/rest/v1/rpc/publish_scenario','POST'),true);
assert.equal(mutating('/rest/v1/rpc/restore_scenario_version','POST'),true);
assert.equal(mutating('/rest/v1/rpc/upsert_scenario_draft','POST'),true);
assert.equal(mutating('/rest/v1/rpc/delete_scenario_draft','POST'),true);
assert.equal(mutating('/rest/v1/rpc/list_scenario_draft_meta','POST'),false);
assert.equal(mutating('/rest/v1/scenarios','POST'),true);
assert.equal(mutating('/rest/v1/scenarios?id=eq.1','PATCH'),true);
assert.equal(mutating('/rest/v1/scenarios?id=eq.1','DELETE'),true);
assert.equal(mutating('/rest/v1/member_access','POST'),true);
assert.equal(mutating('/rest/v1/member_access?id=eq.1','PATCH'),true);
assert.equal(mutating('/rest/v1/access_directory?id=eq.1','PATCH'),true);
assert.equal(mutating('/storage/v1/object/scenario-media/a/b','POST'),true);
assert.equal(mutating('/storage/v1/object/scenario-media','DELETE'),true);

// 5. Comportement exécuté : non-admin ne voit pas le bouton ; aperçu refusé ; écritures bloquées ; session ignorée
function el(hidden=true){return {hidden,textContent:'',className:'',value:'',innerHTML:'',options:[],selectedIndex:0,onclick:null,addEventListener(){},showModal(){},close(){},querySelector:()=>el(),querySelectorAll:()=>[]};}
function runAccess(role,sessionPreview){
  const nodes={};
  const byId=id=>{nodes[id]||=el(id==='access-preview'||id==='preview-banner'||id==='access-admin'||id==='access-me');return nodes[id];};
  const store={};
  const elList=()=>{const a=[];a.forEach=Array.prototype.forEach;return a;};
  const ctx={
    crypto:webcrypto,TextEncoder,console,Error,JSON,Set,Map,Array,Object,Promise,structuredClone,
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];},clear(){for(const k of Object.keys(store))delete store[k];},get length(){return Object.keys(store).length;},key(i){return Object.keys(store)[i]||null;}},
    sessionStorage:null,
    document:{documentElement:{classList:{toggle(){},remove(){},add(){}}},getElementById:id=>byId(id),querySelector:sel=>{if(sel.startsWith('#'))return byId(sel.slice(1));return byId(sel.replace(/^#/,'').replace(/[^a-z0-9-]/gi,'_'));},querySelectorAll:()=>elList(),addEventListener(){},dispatchEvent(){},createElement:()=>({src:'',onload:null,onerror:null})},
    location:{hash:'',search:'',pathname:'/',href:'http://local/'},
    history:{replaceState(){}},
    CustomEvent:class CustomEvent{constructor(n,o){this.type=n;this.detail=o?.detail;}},
    Cloud:{user:()=>({id:'u',email:'info@genieculturel.ch'}),onChange(){}},
    globalThis:null
  };
  ctx.globalThis=ctx;
  ctx.window=ctx;
  ctx.sessionStorage={
    _d:{},
    getItem(k){return this._d[k]??null;},
    setItem(k,v){this._d[k]=String(v);},
    removeItem(k){delete this._d[k];},
    clear(){this._d={};}
  };
  if(sessionPreview)ctx.sessionStorage.setItem('gc-xr-preview',JSON.stringify(sessionPreview));
  vm.createContext(ctx);
  // Dictionnaires i18n (bannières / libellés) avant access.js
  vm.runInContext(read('i18n/fr.js'),ctx);
  vm.runInContext(read('i18n/de.js'),ctx);
  vm.runInContext(read('i18n.js'),ctx);
  vm.runInContext('GCI18n.init();GCI18n.setLocale("fr",{persist:false});',ctx);
  // Load only the IIFE; stub missing deps by not calling init... access.js calls init() at the end.
  // Prevent init side effects: mock Cloud.user as requested role's user, but init would try afterAuth.
  // Instead, extract and eval without the trailing init(); 
  let src=access.replace(/\n init\(\);\n\}\)\(globalThis\);\s*$/,'\n root.__enter=enter;root.__accessReady=true;\n})(globalThis);\n');
  assert(src!==access,'échec pour désarmer init()');
  vm.runInContext(src,ctx);
  // directory defaults are already in the IIFE. We need to set a profile via a test hook...
  // The helpers close over `profile`. We can't set it from outside unless we call enter().
  // enter() needs GCFeatures and GCNDA.
  ctx.GCFeatures={};
  ctx.GCNDA={accepted:()=>true,require(){}};
  // build a profile
  const profiles={
    admin:{id:'a1',email:'info@genieculturel.ch',name:'Génie Culturel',role:'admin',active:true,siteId:'',institution:'Génie Culturel',scenarioRefs:[]},
    'site-admin':{id:'s1',email:'marie@hearc.ch',name:'Marie',role:'site-admin',active:true,siteId:'hearc-sante',institution:'HE-Arc Santé Soins Infirmiers',siteName:'HE-Arc Santé Soins Infirmiers',scenarioRefs:[]},
    editor:{id:'e1',email:'paul@hearc.ch',name:'Paul',role:'editor',active:true,siteId:'hearc-sante',institution:'HE-Arc Santé Soins Infirmiers',siteName:'HE-Arc Santé Soins Infirmiers',scenarioRefs:['HEARC-SIMIA-SCN-001']},
    reader:{id:'r1',email:'lea@hvs.ch',name:'Léa',role:'reader',active:true,siteId:'hvs-ltt',institution:'Hôpital du Valais – LTT',siteName:'Hôpital du Valais – LTT',scenarioRefs:['LTT-001']}
  };
  const p=profiles[role];
  // enter() assigns GCAccess. document.body.appendChild is needed.
  ctx.document.body={appendChild(){}};
  vm.runInContext('__enter('+JSON.stringify(p)+');',ctx);
  return {ctx,nodes,btn:byId('access-preview'),banner:byId('preview-banner'),GCAccess:ctx.GCAccess,session:ctx.sessionStorage};
}

const admin=runAccess('admin');
assert.equal(admin.GCAccess.canUsePreview(),true,'Super admin peut ouvrir un aperçu');
assert.equal(admin.btn.hidden,false,'le bouton est visible pour le Super admin');
assert.equal(admin.GCAccess.isPreview(),false);
assert.equal(admin.GCAccess.writesBlocked(),false);
assert.equal(admin.GCAccess.getProfile().role,'admin');
assert.equal(admin.GCAccess.isReader(),false);
assert.equal(admin.GCAccess.allows('HEARC-SIMIA-SCN-001','hearc-sante'),true);
assert.equal(admin.GCAccess.allows('LTT-FOO','hvs-ltt'),true);

admin.GCAccess.setPreview('reader','hearc-sante');
assert.equal(admin.GCAccess.isPreview(),true);
assert.equal(admin.GCAccess.writesBlocked(),true);
assert.equal(admin.GCAccess.getProfile().role,'reader');
assert.equal(admin.GCAccess.getProfile().siteId,'hearc-sante');
assert.equal(admin.GCAccess.isReader(),true);
assert.equal(admin.btn.hidden,true,'le bouton d’entrée est masqué pendant l’aperçu');
assert.equal(admin.banner.hidden,false,'le bandeau est visible en aperçu');
assert(String(admin.nodes['preview-banner-text']?.textContent||'').includes('Aperçu : Lecteur'),'bandeau : rôle Lecteur');
assert(String(admin.nodes['preview-banner-text']?.textContent||'').includes('HE-Arc Santé Soins Infirmiers'),'bandeau : nom du site');
assert.equal(admin.GCAccess.allows('HEARC-SIMIA-SCN-001','hearc-sante'),true,'lecteur d’aperçu voit les scénarios du site');
assert.equal(admin.GCAccess.allows('LTT-FOO','hvs-ltt'),false,'lecteur d’aperçu ne voit pas un autre site');
assert.equal(JSON.parse(admin.session.getItem('gc-xr-preview')||'null').role,'reader','session enregistrée');

assert.equal(admin.GCAccess.writesBlocked(),true,'écritures bloquées pendant l’aperçu lecteur');

admin.GCAccess.clearPreview();
assert.equal(admin.GCAccess.isPreview(),false);
assert.equal(admin.GCAccess.writesBlocked(),false);
assert.equal(admin.GCAccess.getProfile().role,'admin');
assert.equal(admin.GCAccess.isReader(),false);
assert.equal(admin.btn.hidden,false);
assert.equal(admin.banner.hidden,true);
assert.equal(admin.session.getItem('gc-xr-preview'),null,'session effacée en quittant');

admin.GCAccess.setPreview('site-admin','hvs-ltt');
assert.equal(admin.GCAccess.getProfile().role,'site-admin');
assert.equal(admin.GCAccess.allows('LTT-FOO','hvs-ltt'),true);
assert.equal(admin.GCAccess.allows('HEARC-SIMIA-SCN-001','hearc-sante'),false);
assert.equal(admin.GCAccess.isReader(),false);

// Restauration session pour Super admin
const restored=runAccess('admin',{role:'editor',siteId:'hearc-sante'});
assert.equal(restored.GCAccess.isPreview(),true,'session restaurée pour le Super admin');
assert.equal(restored.GCAccess.getProfile().role,'editor');
assert.equal(restored.GCAccess.writesBlocked(),true);

// Non-super-admin : pas de bouton, session ignorée, pas d’activation possible
for(const role of ['site-admin','editor','reader']){
  const run=runAccess(role,{role:'reader',siteId:'hearc-sante'});
  assert.equal(run.GCAccess.canUsePreview(),false,role+' ne peut pas ouvrir un aperçu');
  assert.equal(run.GCAccess.isPreview(),false,role+' : aperçu inactif');
  assert.equal(run.GCAccess.writesBlocked(),false,role+' : pas de blocage d’écriture fantôme');
  assert.equal(run.btn.hidden,true,role+' ne voit pas le bouton');
  assert.equal(run.GCAccess.getProfile().role,role,'le rôle réel est conservé');
  assert.equal(run.session.getItem('gc-xr-preview'),null,role+' : session d’aperçu ignorée et effacée');
  let refused=false;
  try{run.GCAccess.setPreview('reader','hearc-sante');}catch(e){refused=true;assert.match(String(e.message),/Super admin/);}
  assert(refused,role+' ne peut pas forcer un aperçu');
}

console.log('PASS : aperçu Super admin (bouton réservé, filtrage par site, écritures bloquées, session ignorée hors Super admin).');
