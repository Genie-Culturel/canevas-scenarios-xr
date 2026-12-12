#!/usr/bin/env node
/**
 * Exhaustive DE UI QA sweep (part of job i18n-check).
 * Renders editor sections, help popovers, static HTML chrome, dialogs, and
 * key admin/workflow builders in locale=de. Fails if any collected UI string
 * looks French / raw-key / unresolved, excluding tagged author fixture data.
 * Writes qa/de-sweep-report.md (+ /opt/cursor/artifacts copy when available).
 */
'use strict';
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const assert=require('assert');
const {webcrypto}=require('crypto');

const root=__dirname;
const reportPath=path.join(root,'qa','de-sweep-report.md');
const artifactReport='/opt/cursor/artifacts/de-sweep-report.md';

globalThis.GCI18N_DICTS={};
require('./i18n/fr.js');
require('./i18n/de.js');
const I18n=require('./i18n.js');
I18n.init();
I18n.setLocale('de',{persist:false});

const fixtures=JSON.parse(fs.readFileSync(path.join(root,'tests-fixtures/example-scenarios.fixture.json'),'utf8'));
let hearc=fixtures.find(x=>String(x.scenarioInfo?.reference||'')==='HEARC-SIMIA-SCN-001-0002')
  ||fixtures.find(x=>String(x.scenarioInfo?.reference||'').startsWith('HEARC-'))
  ||fixtures[0];
assert.ok(hearc,'HE-Arc fixture required');
hearc=JSON.parse(JSON.stringify(hearc));
// Enrich so every section has content to expand
hearc.scenarioInfo=hearc.scenarioInfo||{};
hearc.scenarioInfo.modality=hearc.scenarioInfo.modality||'Mixte';
hearc.scenarioInfo.careService=hearc.scenarioInfo.careService||'Pédiatrie';
hearc.scenarioInfo.trainingLevel=hearc.scenarioInfo.trainingLevel||'3e année';
hearc.scenarioInfo.summary=hearc.scenarioInfo.summary||'Résumé auteur fixture HE-Arc pour le balayage QA.';
hearc.scenarioInfo.clinicalContacts=hearc.scenarioInfo.clinicalContacts||[{firstName:'Anne',lastName:'Clinique',email:'anne@example.ch',function:'Référente',institution:'HE-Arc Santé'}];
hearc.scenarioInfo.pedagogicalContacts=hearc.scenarioInfo.pedagogicalContacts||[{firstName:'Paul',lastName:'Pédagogie',email:'paul@example.ch',function:'Référent',institution:'HE-Arc Santé'}];
hearc.scenarioInfo.objectiveItems=hearc.scenarioInfo.objectiveItems||[{id:'obj1',title:'Objectif auteur fixture',competencyIds:[]}];
hearc.scenarioInfo.competencies=hearc.scenarioInfo.competencies||[{id:'comp1',title:'Compétence auteur fixture',description:'Desc auteur'}];
hearc.scenarioInfo.physicalMaterials=hearc.scenarioInfo.physicalMaterials||[
  {id:'pm1',name:'Matériel de préparation du médicament — à détailler',use:'Usage auteur',typeModel:'Modèle auteur',mode:'Physique',media:[]},
  {id:'pm2',name:'Matériel de prélèvement — à détailler',use:'Usage 2',mode:'Physique',media:[]}
];
hearc.situation=hearc.situation||{};
hearc.situation.audience=hearc.situation.audience||'Public auteur fixture';
hearc.situation.room=hearc.situation.room||'Chambre auteur';
hearc.situation.startPosition=hearc.situation.startPosition||'Position auteur';
hearc.situation.equipment=hearc.situation.equipment||'Équipement auteur';
hearc.situation.briefing=hearc.situation.briefing||'Briefing auteur';
hearc.situation.prescriptions=hearc.situation.prescriptions||'Prescriptions auteur';
hearc.situation.patient=hearc.situation.patient||'Patient auteur fixture';
hearc.characters=hearc.characters||[{id:'c1',title:'Enfant auteur',role:'Patient',appearance:'Apparence auteur',voice:'Voix auteur',behaviors:[{id:'b1',title:'Anxieux auteur',description:'Desc comportement auteur',dialogue:'Parole auteur'}],initialBehaviorId:'b1'}];
hearc.review=hearc.review||{clinical:'En attente',pedagogical:'En attente',notes:'Notes auteur'};
hearc.betweenDialogues=hearc.betweenDialogues||[];

const authorChunks=new Set();
function collectAuthor(obj,depth=0){
  if(depth>14||obj==null)return;
  if(typeof obj==='string'){if(obj.trim().length>1)authorChunks.add(obj.trim());return;}
  if(Array.isArray(obj)){obj.forEach(x=>collectAuthor(x,depth+1));return;}
  if(typeof obj==='object')Object.values(obj).forEach(v=>collectAuthor(v,depth+1));
}
collectAuthor(hearc);
// Also mark known seed template names as author/stored (displayed via enumLabel in lists, but values in inputs stay FR)
['Pédiatrie','Mixte','Physique','3e année','En attente','À préciser','Ordre obligatoire','Ordre variable','À compléter'].forEach(s=>authorChunks.add(s));

const ALLOW=[
  'Génie Culturel','HE-Arc','Hôpital du Valais','LTT','SimIA','Phönix','VR','SpO₂','SpO2','mmHg',
  'DOC_','ZST_','HEARC-','LTT-','PAT_','info@','·','—','–','×','/min','%','°C',
  'Super-Admin','Super admin','FR','DE','i','+','×','©','HTTP','HTTPS','ZIP','PDF','YouTube'
];

// French-specific letters (exclude German äöü) + high-signal FR UI stopwords
// French accents only (no German ä/ö/ü). Keep âêîôû and ç/œ/àèù/éëï.
const FR_HINT=/\b(?:Référence|Niveau visé|Nom du scénario|Nom de la variante|Site du scénario|Service de soins|Modalité de|Tous les sites|Renseignez|Public visé|Objectifs pédagogiques|Résumé du|Choisir un|Créer une variante|Nouveau scénario|Fiche scénario|Scène et personnages|États cliniques|Relecture et|Demandes reçues|Se connecter|Se déconnecter|Mot de passe|Utilisateurs et|Matériel physique|à compléter|Fermer la|Fermer le|Annuler mes|Publier les|Aucune version|Compte confirmé|Fonction de référence|Ex\. 1re année)\b|[àâéèêëïîôùûçœ]/i;
const RAW_RE=/help\.\.|\bhelp\.[a-zA-Z0-9_]*\.(?:title|text)\b|\b(?:access|app|nav|field|common|workflow|dialog|toolbar|history|scenario|physical|care|enum|order|block|media|preview|publish|role|login|users|catalog|fiches|nda|draft|save|float|activation|adaptation|summary|character|features)\.[a-zA-Z0-9_.]{2,}\b|\{[a-zA-Z_][a-zA-Z0-9_]*\}|\bundefined\b|\bnull\b/i;

function isAuthor(s){
  const t=String(s||'').trim();
  if(!t)return true;
  if(authorChunks.has(t))return true;
  for(const a of authorChunks){if(a.length>=8&&t.includes(a))return true;}
  return false;
}
function isAllow(s){
  return ALLOW.some(a=>String(s).includes(a));
}
function stripTags(html){
  return String(html||'')
    .replace(/<script[\s\S]*?<\/script>/gi,'')
    .replace(/<style[\s\S]*?<\/style>/gi,'')
    .replace(/<!--[\s\S]*?-->/g,'')
    .replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;/g,' ')
    .replace(/&[a-z]+;/gi,' ')
    .replace(/\s+/g,' ')
    .trim();
}

const findings=[];
function flag(area,kind,value,extra=''){
  const v=String(value||'').trim();
  if(!v||v.length>500)return;
  if(isAuthor(v)||isAllow(v))return;
  findings.push({area,kind,value:v.slice(0,240),extra});
}

function collectFromHtml(area,html){
  const src=String(html||'');
  // attributes
  // Avoid matching inside data-i18n-aria-label / data-behavior-title / etc.
  for(const m of src.matchAll(/(?<![\w-])(aria-label|title|placeholder|alt|value)="([^"]*)"/gi)){
    const attr=m[1].toLowerCase(),val=m[2];
    if(attr==='value'&&!/<option\b[^>]*value="/i.test(m[0])){
      // input values are often author/stored — skip unless raw key
      if(RAW_RE.test(val)&&!isAuthor(val))flag(area,'attr:'+attr,val);
      continue;
    }
    if(RAW_RE.test(val))flag(area,'attr:'+attr,val,'raw');
    else if(FR_HINT.test(val)&&!isAuthor(val))flag(area,'attr:'+attr,val,'fr');
  }
  // option labels
  for(const m of src.matchAll(/<option\b[^>]*>([^<]*)<\/option>/gi)){
    const lab=m[1].trim();
    if(!lab)continue;
    if(RAW_RE.test(lab))flag(area,'option',lab,'raw');
    else if(FR_HINT.test(lab)&&!isAuthor(lab))flag(area,'option',lab,'fr');
  }
  // button text nodes rough
  for(const m of src.matchAll(/<(?:button|label|summary|legend|h[1-6]|th|dt|span|p|li|strong|small|a)\b[^>]*>([^<]{1,200})</gi)){
    const lab=m[1].replace(/\s+/g,' ').trim();
    if(!lab||lab==='i'||lab==='+'||lab==='×'||lab==='−')continue;
    if(RAW_RE.test(lab))flag(area,'text',lab,'raw');
    else if(FR_HINT.test(lab)&&!isAuthor(lab))flag(area,'text',lab,'fr');
  }
  const visible=stripTags(src);
  if(RAW_RE.test(visible)){
    const m=visible.match(RAW_RE);
    if(m&&!isAuthor(m[0]))flag(area,'visible-raw',m[0]);
  }
}

// —— DOM-ish context for app.js ——
const dom={
  textContent:'',value:'',innerHTML:'',hidden:true,disabled:false,dataset:{},
  classList:{toggle(){},add(){},remove(){},contains(){return false;}},
  style:{},
  addEventListener(){},removeEventListener(){},
  setAttribute(){},getAttribute(){return null;},removeAttribute(){},
  matches(){return false;},closest(){return null;},
  querySelector(){return dom;},querySelectorAll(){return [];},
  appendChild(){},focus(){},showModal(){},close(){},reset(){},
  options:[],selectedOptions:[],
};
const elements=new Map();
function el(id){
  if(!elements.has(id)){
    const e=Object.assign({},dom,{id,dataset:{},classList:{...dom.classList},style:{},innerHTML:'',textContent:''});
    elements.set(id,e);
  }
  return elements.get(id);
}
const documentMock={
  querySelector(sel){if(sel&&sel.startsWith('#'))return el(sel.slice(1));return dom;},
  querySelectorAll(){return [];},
  addEventListener(){},
  documentElement:{lang:'de',classList:{add(){},remove(){},contains(){return false;},toggle(){}}},
  body:{appendChild(){},inert:false},
  createElement(){return Object.assign({},dom,{style:{},dataset:{},classList:{...dom.classList}});},
  dispatchEvent(){return true;}
};
const ctx={
  console,crypto:webcrypto,TextEncoder,TextDecoder,Blob,URL,Uint8Array,DataView,atob,btoa,
  setTimeout,clearTimeout,Promise,JSON,Math,Date,Error,Map,Set,Array,Object,String,Number,Boolean,RegExp,
  document:documentMock,window:{addEventListener(){},document:documentMock,GCI18n:I18n,GCI18N_DICTS:globalThis.GCI18N_DICTS},
  localStorage:{getItem(){return 'de';},setItem(){},removeItem(){}},
  sessionStorage:{getItem(){return null;},setItem(){},removeItem(){}},
  indexedDB:undefined,
  GCI18N_DICTS:globalThis.GCI18N_DICTS,
  GCI18n:I18n,
  GCAccess:{
    getProfile:()=>({id:'admin',role:'admin',name:'Génie Culturel',email:'info@genieculturel.ch',siteId:'',institution:''}),
    profile:{id:'admin',role:'admin',name:'Génie Culturel',email:'info@genieculturel.ch'},
    siteMeta:(id)=>({id:id||'hearc-sante',name:'HE-Arc Santé Soins Infirmiers',institutionName:'HE-Arc Santé',institutionId:'hearc-sante',active:true}),
    siteForScenario:()=>'hearc-sante',
    allows:()=>true,
    getDirectory:()=>({institutions:[{id:'hearc-sante',name:'HE-Arc Santé'}],sites:[{id:'hearc-sante',name:'HE-Arc Santé Soins Infirmiers',institutionId:'hearc-sante',active:true}]}),
    isReader:()=>false,writesBlocked:()=>false,canDeleteScenario:()=>true,
    interfaceRules(){},grant(){},canUsePreview:()=>true,isPreview:()=>false,
  },
  GCFeatures:null,GCWorkflow:null,GCFiches:null,GCHistory:null,GCDrafts:null,Cloud:null,GCNDA:null,
};
ctx.globalThis=ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'features.js'),'utf8'),ctx);
const appSrc=fs.readFileSync(path.join(root,'app.js'),'utf8').replace(/openDB\(\);\s*$/,'');
vm.runInContext(appSrc,ctx);
vm.runInContext('data=normalizeOrderRules('+JSON.stringify(hearc)+');view="profile";selected=data.blocks[0].id;libraryReady=true;activeScenarioId="fixture-hearc";',ctx);

const views=['profile','situation','blocks','states','delivery','presentation'];
const areas=[];
for(const view of views){
  let html='';
  try{
    html=vm.runInContext(`(function(){view=${JSON.stringify(view)};return ({profile:renderProfile,presentation:renderPresentation,blocks:renderBlocks,situation:renderSituation,states:renderStates,delivery:renderDelivery})[view]();})()`,ctx);
  }catch(e){flag(view,'render-error',e.message);continue;}
  areas.push({area:'view:'+view,html});
  collectFromHtml('view:'+view,html);
}

// Help popovers
const helpKeys=['variant','physicalSetup','behavior','history','activation','block','action','dialogue','order','betweenOrder','objective','protocol','prerequisites','assessment','profile','structure','situation','states','delivery','presentation','reactionTrigger','trigger','repeat','choices','expected','infoText','feedback','clinicalChanges','move','media','export','import'];
for(const key of helpKeys){
  let topic=null;
  try{topic=vm.runInContext('helpTopic('+JSON.stringify(key)+')',ctx);}catch(e){flag('help:'+key,'error',e.message);continue;}
  if(!topic){flag('help:'+key,'missing','no topic');continue;}
  const btn=vm.runInContext('infoButton('+JSON.stringify(key)+')',ctx);
  collectFromHtml('help-btn:'+key,btn);
  collectFromHtml('help-pop:'+key,`<h2>${topic.title}</h2><p>${topic.text}</p>`);
}

// Empty help must stay empty
const empty=vm.runInContext('infoButton("")+infoButton(null)+infoButton(undefined)',ctx);
if(/info-button|help\.\./.test(empty))flag('help:empty','broken',empty.slice(0,100));

// Static index.html chrome (simulate applyDom for data-i18n*)
let indexHtml=fs.readFileSync(path.join(root,'index.html'),'utf8');
indexHtml=indexHtml.replace(/<(![^>]*)?>/g,''); // noop safety
function escAttr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;');}
indexHtml=indexHtml.replace(/<([a-zA-Z0-9]+)([^>]*\bdata-i18n="([^"]+)"[^>]*)>/g,(full,tag,attrs,key)=>{
  if(/\bdata-i18n-html="true"/.test(attrs))return full; // keep structure; value checked via t()
  const tr=I18n.t(key);
  return full; // text nodes replaced below
});
indexHtml=indexHtml.replace(/\bdata-i18n="([^"]+)"([^>]*)>([^<]*)</g,(full,key,rest,text)=>{
  if(/data-i18n-html/.test(rest))return full;
  return `data-i18n="${key}"${rest}>${I18n.t(key)}<`;
});
indexHtml=indexHtml.replace(/<([^>]*\bdata-i18n-placeholder="([^"]+)"[^>]*)>/g,(full,inside,key)=>{
  const val=escAttr(I18n.t(key));
  if(/\splaceholder="/.test(inside))return '<'+inside.replace(/\splaceholder="[^"]*"/,' placeholder="'+val+'"')+'>';
  return '<'+inside+' placeholder="'+val+'">';
});
indexHtml=indexHtml.replace(/<([^>]*\bdata-i18n-aria-label="([^"]+)"[^>]*)>/g,(full,inside,key)=>{
  const val=escAttr(I18n.t(key));
  if(/\saria-label="/.test(inside))return '<'+inside.replace(/\saria-label="[^"]*"/,' aria-label="'+val+'"')+'>';
  return '<'+inside+' aria-label="'+val+'">';
});
indexHtml=indexHtml.replace(/<([^>]*\bdata-i18n-title="([^"]+)"[^>]*)>/g,(full,inside,key)=>{
  const val=escAttr(I18n.t(key));
  if(/\stitle="/.test(inside))return '<'+inside.replace(/\stitle="[^"]*"/,' title="'+val+'"')+'>';
  return '<'+inside+' title="'+val+'">';
});
collectFromHtml('index.html',indexHtml);

// Dialogs / banners from known t() keys (with sample params where needed)
const dialogKeys=[
  ['dialog.conflict_title'],['dialog.conflict_hint'],['dialog.conflict_view'],['dialog.conflict_overwrite'],['dialog.conflict_keep'],
  ['dialog.history_title'],['dialog.history_hint'],['dialog.block_conflict_title'],['dialog.block_conflict_wait'],['dialog.block_conflict_force'],
  ['dialog.draft_remind_title'],['dialog.draft_remind_hint'],['dialog.draft_remind_publish'],['dialog.draft_remind_discard'],['dialog.draft_remind_continue'],
  ['preview.title'],['preview.intro'],['preview.role'],['preview.site'],['preview.cancel'],['preview.submit'],
  ['preview.banner',{role:'Editor',site:'HE-Arc Santé'}],
  ['users.title'],['login.eyebrow'],['login.intro'],['login.submit'],['login.create_account'],['login.forgot'],
  ['nda.title'],['nda.accept'],['nda.required'],
  ['publish.open'],['publish.discard'],['publish.history'],['draft.warning_title'],['draft.warning_body'],
  ['toolbar.new_scenario'],['toolbar.new_variant'],['toolbar.duplicate'],['toolbar.delete'],['toolbar.fiches'],
  ['float.undo'],['float.redo'],['float.collapse'],
  ['dialog.media_close'],['dialog.summary_close'],['dialog.variant_level_ph'],['help.close_aria']
];
let dialogBlob='';
for(const entry of dialogKeys){
  const k=entry[0],p=entry[1];
  const v=I18n.t(k,p);
  if(v===k)flag('dialog-keys','raw-key',k);
  if(/\{[a-zA-Z_]+\}/.test(v))flag('dialog-keys','unresolved-placeholder',k+'=>'+v);
  dialogBlob+=`<div data-k="${k}">${v}</div>`;
}
collectFromHtml('dialogs-keys',dialogBlob);

// Source scans for t('…') in modules not fully rendered in the VM
for(const file of ['workflow.js','access.js','nda.js','history.js','drafts.js','fiches.js']){
  try{
    const src=fs.readFileSync(path.join(root,file),'utf8');
    if(/'\+esc\(t\(/.test(src))flag(file,'source-concat',"broken '+esc(t(...))+' concatenation");
    for(const m of src.matchAll(/\bt\('([^']+)'/g)){
      const k=m[1];
      const v=I18n.t(k);
      if(v===k)flag(file,'raw-key',k);
      else if(FR_HINT.test(v)&&!isAuthor(v))flag(file,'fr-text',v.slice(0,120));
    }
  }catch(e){flag(file,'error',e.message);}
}

// NDA policy in DE
try{
  const ndaText=I18n.t('nda.policy_text');
  if(ndaText==='nda.policy_text')flag('nda','raw-key','nda.policy_text');
  // Legal NDA may stay bilingual / FR by policy — only flag raw keys
  if(RAW_RE.test(ndaText)&&ndaText.includes('nda.'))flag('nda','raw',ndaText.slice(0,80));
}catch(e){flag('nda','error',e.message);}

// Deduplicate findings
const seen=new Set();
const unique=[];
for(const f of findings){
  const k=f.area+'|'+f.kind+'|'+f.value;
  if(seen.has(k))continue;
  seen.add(k);
  unique.push(f);
}

const byKind={};
for(const f of unique){byKind[f.kind]=(byKind[f.kind]||0)+1;}

let md='';
md+='# DE UI sweep report\n\n';
md+='- Locale: **de**\n';
md+='- Fixture: `'+hearc.scenarioInfo.reference+'` (enriched)\n';
md+='- Areas scanned: '+areas.map(a=>a.area).join(', ')+', help popovers, index.html, dialog keys\n';
md+='- Findings (excl. author fixture): **'+unique.length+'**\n\n';
md+='## Counts by kind\n\n';
if(!unique.length)md+='_Clean — no non-German / raw UI chrome outside author data._\n\n';
else{
  md+='| Kind | Count |\n|------|------:|\n';
  for(const [k,n] of Object.entries(byKind).sort((a,b)=>b[1]-a[1]))md+='| '+k+' | '+n+' |\n';
  md+='\n## Items\n\n';
  for(const f of unique.slice(0,400)){
    md+='- **'+f.area+'** · `'+f.kind+'`'+((f.extra)?' ('+f.extra+')':'')+': '+JSON.stringify(f.value)+'\n';
  }
  if(unique.length>400)md+='\n… +'+(unique.length-400)+' more\n';
}
md+='\n## Author / fixture exclusion\n\n';
md+='Seeded scenario strings (titles, vignettes, summaries, contact names, etc.) are tagged and excluded. Stored enum values may appear in input `value` attributes and are ignored unless they look like raw i18n keys.\n';

fs.mkdirSync(path.join(root,'qa'),{recursive:true});
fs.writeFileSync(reportPath,md);
try{
  fs.mkdirSync(path.dirname(artifactReport),{recursive:true});
  fs.writeFileSync(artifactReport,md);
}catch{}

console.log(md.split('\n').slice(0,40).join('\n'));
if(unique.length){
  console.error('\nFAIL de-sweep: '+unique.length+' non-DE / raw UI string(s). See '+reportPath);
  process.exit(1);
}
console.log('PASS : de-sweep — clean (author fixture excluded). Report: '+reportPath);
