#!/usr/bin/env node
/**
 * Headless DE UI scan (part of job i18n-check).
 * Renders each editor view + key admin chrome with GCI18n locale=de and fails if
 * visible UI chrome still contains French (accents / stopwords), excluding
 * author/fixture content and an allowlist (brand, catalog names, technical ids).
 */
'use strict';
const fs=require('fs');
const path=require('path');
const vm=require('vm');
const assert=require('assert');
const {webcrypto}=require('crypto');

const root=__dirname;
globalThis.GCI18N_DICTS={};
require('./i18n/fr.js');
require('./i18n/de.js');
const I18n=require('./i18n.js');
I18n.init();
I18n.setLocale('de',{persist:false});

const fixtures=JSON.parse(fs.readFileSync(path.join(root,'tests-fixtures/example-scenarios.fixture.json'),'utf8'));
const hearc=fixtures.find(x=>String(x.scenarioInfo?.reference||'').startsWith('HEARC-'))||fixtures[1]||fixtures[0];
assert.ok(hearc,'HE-Arc fixture required');

// Author / fixture content: strip known scenario strings from HTML before scanning
const authorChunks=new Set();
function collectAuthor(obj,depth=0){
  if(depth>12||obj==null)return;
  if(typeof obj==='string'){if(obj.length>2)authorChunks.add(obj);return;}
  if(Array.isArray(obj)){obj.forEach(x=>collectAuthor(x,depth+1));return;}
  if(typeof obj==='object')Object.values(obj).forEach(v=>collectAuthor(v,depth+1));
}
collectAuthor(hearc);

const ALLOW_SUBSTR=[
  'Génie Culturel','HE-Arc','Hôpital du Valais','LTT','SimIA','Phönix','VR','Mixte',
  'SpO₂','SpO2','mmHg','DOC_','ZST_','HEARC-','LTT-','GC-SCN','PAT_',
  'info@','·','—','–','€','©'
];
// French UI stopwords / labels that must not appear as chrome in DE
const FR_STOP=[
  /\bRéférence\b/i,/\bNiveau visé\b/i,/\bNom du scénario\b/i,/\bNom de la variante\b/i,
  /\bSite du scénario\b/i,/\bService de soins\b/i,/\bModalité de simulation\b/i,
  /\bPublic visé\b/i,/\bInstitution\s*:/i,/\bMatériel physique\b/i,
  /\bRenseignez ici\b/i,/\bTous les sites\b/i,/\bSe déconnecter\b/i,
  /\bUtilisateurs et accès\b/i,/\bObjectifs pédagogiques\b/i,
  /\bRésumé du scénario\b/i,/\bChoisir un service\b/i,/\bChoisir un site\b/i,
  /\bCréer une variante\b/i,/\bNouveau scénario\b/i,/\bPublier les modifications\b/i,
  /\bFiche scénario\b/i,/\bScène et personnages\b/i,/\bÉtats cliniques\b/i,
  /\bRelecture et validation\b/i,/\bMes demandes\b/i,/\bDemandes reçues\b/i,
  /\bAjouter un\b/i,/\bRetirer\b/i,/\bDupliquer\b/i,/\bEnregistr/i,
  /\bVeuillez\b/i,/\bConfirmer\b/i,/\bAnnuler\b/i,/\bObligatoire\b/i
];

function stripAuthor(html){
  let out=html;
  for(const chunk of authorChunks){
    if(chunk.length<4)continue;
    // escape for split
    out=out.split(chunk).join('⟦AUTHOR⟧');
  }
  // strip input/textarea values and option values (stored FR enums / author data)
  out=out.replace(/<(input|textarea)([^>]*)>/gi,(m,tag,attrs)=>{
    return '<'+tag+attrs.replace(/\s(value|placeholder)="[^"]*"/gi,'')+'>';
  });
  out=out.replace(/<textarea[^>]*>[\s\S]*?<\/textarea>/gi,'<textarea></textarea>');
  out=out.replace(/<option[^>]*value="[^"]*"[^>]*>/gi,(m)=>m.replace(/>[\s\S]*$/,'>'));
  out=out.replace(/value="[^"]*"/gi,'');
  return out;
}
function visibleText(html){
  return stripAuthor(html)
    .replace(/<script[\s\S]*?<\/script>/gi,'')
    .replace(/<style[\s\S]*?<\/style>/gi,'')
    .replace(/<!--[\s\S]*?-->/g,'')
    .replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;/g,' ')
    .replace(/&[a-z]+;/gi,' ')
    .replace(/\s+/g,' ')
    .trim();
}
function isAllowlisted(snippet){
  return ALLOW_SUBSTR.some(a=>snippet.includes(a));
}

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
    const e=Object.assign({},dom,{id,dataset:{},classList:{...dom.classList},style:{}});
    elements.set(id,e);
  }
  return elements.get(id);
}
const documentMock={
  querySelector(sel){
    if(sel&&sel.startsWith('#'))return el(sel.slice(1));
    return dom;
  },
  querySelectorAll(){return [];},
  addEventListener(){},
  documentElement:{lang:'de',classList:{add(){},remove(){},contains(){return false;}}},
  body:{appendChild(){},inert:false},
};
const ctx={
  console,crypto:webcrypto,TextEncoder,TextDecoder,Blob,URL,Uint8Array,DataView,atob,btoa,
  setTimeout,clearTimeout,Promise,JSON,Math,Date,Error,Map,Set,Array,Object,String,Number,Boolean,RegExp,
  document:documentMock,window:{addEventListener(){},document:documentMock},
  localStorage:{getItem(){return null;},setItem(){},removeItem(){}},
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
    interfaceRules(){},grant(){},
  },
  GCFeatures:require('./features.js'),
  GCWorkflow:null,
  GCFiches:null,
  GCHistory:null,
  GCDrafts:null,
  Cloud:null,
};
ctx.globalThis=ctx;
vm.createContext(ctx);
require('./features.js'); // already assigned
vm.runInContext(fs.readFileSync(path.join(root,'features.js'),'utf8'),ctx);
const appSrc=fs.readFileSync(path.join(root,'app.js'),'utf8').replace(/openDB\(\);\s*$/,'');
vm.runInContext(appSrc,ctx);

// Inject scenario
vm.runInContext('data=normalizeOrderRules('+JSON.stringify(hearc)+');view="profile";selected=data.blocks[0].id;libraryReady=true;activeScenarioId="fixture-hearc";',ctx);

const views=['profile','situation','blocks','states','delivery','presentation'];
const failures=[];
const RAW_KEY_RE=/\bhelp\.\.|help\.[a-zA-Z0-9_]*\.(?:title|text)\b|\b(?:access|app|nav|field|common|workflow|dialog|toolbar|history|scenario|physical|care|enum|order|block|media|preview|publish|role|login|users|catalog|fiches)\.[a-zA-Z0-9_.]+\b|\{[a-zA-Z_][a-zA-Z0-9_]*\}|\bundefined\b|\bnull\b/g;
function scanRawKeys(label,html){
  const attrs=[...(String(html||'').matchAll(/\b(?:aria-label|title|placeholder|alt)="([^"]*)"/gi))].map(m=>m[1]);
  const blob=[visibleText(html||''),...attrs].join('\n');
  const hits=blob.match(RAW_KEY_RE)||[];
  for(const h of [...new Set(hits)]){
    if(isAllowlisted(h))continue;
    if(/⟦AUTHOR⟧/.test(h))continue;
    // Brand / technical tokens that look like keys
    if(/^(VR|SpO₂|HEARC|LTT|DOC_|ZST_|PAT_)/.test(h))continue;
    failures.push(`[${label}] unresolved/raw UI token: ${JSON.stringify(h)}`);
  }
  if(/Informationen:\s*help\.|Informations\s*:\s*help\./i.test(blob)){
    failures.push(`[${label}] broken help aria/title (help.. pattern)`);
  }
}
for(const view of views){
  let html='';
  try{
    html=vm.runInContext(`(function(){view=${JSON.stringify(view)};return ({profile:renderProfile,presentation:renderPresentation,blocks:renderBlocks,situation:renderSituation,states:renderStates,delivery:renderDelivery})[view]();})()`,ctx);
  }catch(e){
    failures.push(view+': render error '+e.message);
    continue;
  }
  const text=visibleText(html||'');
  for(const re of FR_STOP){
    const m=text.match(re);
    if(!m)continue;
    const idx=text.search(re);
    const snippet=text.slice(Math.max(0,idx-40),idx+60);
    if(isAllowlisted(snippet))continue;
    if(/⟦AUTHOR⟧/.test(snippet))continue;
    failures.push(`[${view}] French UI chrome: ${m[0]} … « ${snippet.trim()} »`);
  }
  scanRawKeys(view,html);
}

// Empty/unknown help keys must NOT render an info button
const emptyHelp=vm.runInContext('infoButton("")+infoButton(null)+infoButton(undefined)+infoButton("noSuchHelpTopicXYZ")',ctx);
if(/info-button|help\.\./.test(emptyHelp))failures.push('infoButton must return empty for missing/empty help keys, got: '+JSON.stringify(emptyHelp.slice(0,120)));
const stateFields=vm.runInContext(`(function(){const s=data.states[0];return field(t('field.state_name'),"states.0.title",s.title,'','text')+field(t('history.label.signs'),"states.0.signs",s.signs||'')+field(t('history.label.fr'),"states.0.fr",s.fr||'','','text')+field(t('history.label.spo2'),"states.0.spo2",s.spo2||'','','text')+field(t('history.label.pulse'),"states.0.pulse",s.pulse||'','','text')+field(t('history.label.bp'),"states.0.bp",s.bp||'','','text');})()`,ctx);
if(/help\.\.|Informationen:\s*help|Informations\s*:\s*help/i.test(stateFields))failures.push('state vital/title fields still emit broken help aria/title');
// Title/vitals have no field-level help; only media accordion may add a valid media (i) on signs
if(/data-help=""/i.test(stateFields)||/data-help="null"/i.test(stateFields))failures.push('empty data-help info buttons on state fields');
const titleOnly=vm.runInContext(`field(t('field.state_name'),"states.0.title",data.states[0].title,'','text')`,ctx);
if(/info-button/.test(titleOnly))failures.push('state title field must not render an info button');

// Help / info popovers (all known topics)
const helpKeys=['variant','physicalSetup','behavior','history','activation','block','action','dialogue','order','betweenOrder','objective','protocol','prerequisites','assessment','profile','structure','situation','states','delivery','presentation','reactionTrigger','trigger','repeat','choices','expected','infoText','feedback','clinicalChanges','move','media'];
for(const key of helpKeys){
  let topic;
  try{topic=vm.runInContext('helpTopic('+JSON.stringify(key)+')',ctx);}catch(e){failures.push(`[help:${key}] error ${e.message}`);continue;}
  if(!topic||!topic.title){failures.push(`[help:${key}] missing topic`);continue;}
  const blob=(topic.title+' '+topic.text);
  scanRawKeys('help:'+key,`<span title="${topic.title}">${blob}</span>`);
  for(const re of FR_STOP){
    if(re.test(blob)&&!/Génie Culturel|HE-Arc|VR/.test(blob)){
      if(/à|é|è|ê|ù|ç/.test(topic.title)&&!/ä|ö|ü|ß|ss|und|der|die|das|Sie|Bitte/.test(topic.title)){
        failures.push(`[help:${key}] French help title: « ${topic.title} »`);
        break;
      }
    }
  }
  if(topic.title===key||/^help\./.test(topic.title)||/^app\.help\./.test(topic.title)){
    failures.push(`[help:${key}] missing translation (got key echo): ${topic.title}`);
  }
  const btn=vm.runInContext('infoButton('+JSON.stringify(key)+')',ctx);
  if(!/info-button/.test(btn))failures.push(`[help:${key}] infoButton missing`);
  if(/help\.\./.test(btn))failures.push(`[help:${key}] infoButton contains help..`);
}

// Account badge chrome (string builder check)
const accessSrc=fs.readFileSync(path.join(root,'access.js'),'utf8');
if(/role==='admin'\?'Tous les sites'/.test(accessSrc)){
  failures.push('access.js still hardcodes Tous les sites for admin badge');
}
if(!/t\('common\.all_sites'\)/.test(accessSrc)&&!/t\("common\.all_sites"\)/.test(accessSrc)){
  failures.push('access.js should use t(\'common.all_sites\') for admin badge');
}

// Enum display smoke
const ped=vm.runInContext('enumLabel("Pédiatrie")',ctx);
const mix=vm.runInContext('enumLabel("Mixte")',ctx);
if(ped==='Pédiatrie')failures.push('enumLabel(Pédiatrie) still French');
if(mix==='Mixte')failures.push('enumLabel(Mixte) still French');

if(failures.length){
  console.error('FAIL i18n-runtime DE scan ('+failures.length+'):');
  failures.slice(0,40).forEach(f=>console.error(' -',f));
  if(failures.length>40)console.error(' … +'+(failures.length-40)+' more');
  process.exit(1);
}
console.log('PASS : i18n-runtime — DE render of '+views.join(',')+' + help topics; enumLabel DE; fixture author text excluded.');
