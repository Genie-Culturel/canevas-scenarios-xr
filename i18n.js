// Internationalisation UI (FR / DE). Dictionnaires : i18n/fr.js, i18n/de.js.
// Ajouter une langue = un fichier de dictionnaire + l’enregistrer dans LOCALES.
(function(root){
'use strict';
const STORAGE_KEY='gc-xr-lang';
const LOCALES={fr:{bcp47:'fr-CH',label:'FR'},de:{bcp47:'de-CH',label:'DE'}};
const TZ='Europe/Zurich';
let locale='fr';
let dicts=Object.create(null);
let explicitChoice=false;

function normalizeEntry(entry){
 if(entry==null)return null;
 if(typeof entry==='string')return {text:entry,source:entry};
 if(typeof entry==='object'&&typeof entry.text==='string')return {text:entry.text,source:entry.source!=null?String(entry.source):entry.text};
 return null;
}
function register(lang,map){
 if(!LOCALES[lang]||!map||typeof map!=='object')return;
 const clean=Object.create(null);
 for(const [k,v] of Object.entries(map)){const n=normalizeEntry(v);if(n)clean[k]=n;}
 dicts[lang]=clean;
}
function available(){return Object.keys(LOCALES).filter(l=>dicts[l]);}
function defaultLocaleForSite(siteId){
 const s=String(siteId||'');
 if(s==='hvs-ltt')return 'de';
 if(s.startsWith('hearc-'))return 'fr';
 return 'fr';
}
function readStored(){
 try{const v=localStorage.getItem(STORAGE_KEY);if(v==='fr'||v==='de'){explicitChoice=true;return v;}}catch{}
 return null;
}
function writeStored(lang){
 try{localStorage.setItem(STORAGE_KEY,lang);}catch{}
 explicitChoice=true;
}
function resolveLocale(profile){
 const stored=readStored();
 if(stored)return stored;
 return defaultLocaleForSite(profile?.siteId||profile?.site_id);
}
function setLocale(lang,{persist=true,profile=null}={}){
 const next=(lang==='de'||lang==='fr')?lang:resolveLocale(profile);
 locale=next;
 if(persist)writeStored(next);
 try{
  document.documentElement.lang=next==='de'?'de':'fr';
  document.documentElement.setAttribute('translate','no');
  document.documentElement.classList.add('notranslate');
  const meta=document.querySelector('meta[http-equiv="Content-Language"]');
  if(meta)meta.setAttribute('content',next==='de'?'de':'fr');
 }catch{}
 applyDom();
 try{document.dispatchEvent(new CustomEvent('gc-locale-changed',{detail:{locale:next}}));}catch{}
 return next;
}
function getLocale(){return locale;}
function bcp47(){return LOCALES[locale]?.bcp47||'fr-CH';}
function interpolate(template,params){
 if(!params)return template;
 return String(template).replace(/\{(\w+)\}/g,(_,k)=>params[k]==null?'':String(params[k]));
}
function pickPlural(forms,n){
 if(typeof forms==='string')return forms;
 if(!forms||typeof forms!=='object')return '';
 const abs=Math.abs(Number(n));
 if(abs===1&&forms.one!=null)return forms.one;
 if(forms.other!=null)return forms.other;
 if(forms.one!=null)return forms.one;
 return Object.values(forms)[0]||'';
}
function lookup(lang,key){
 const d=dicts[lang];
 if(!d)return null;
 return d[key]||null;
}
function t(key,params){
 const entry=lookup(locale,key)||lookup('fr',key);
 if(!entry)return typeof key==='string'?key:'';
 let text=entry.text;
 if(params&&(params.n!=null||params.count!=null)){
  const n=params.n!=null?params.n:params.count;
  const pluralKey=key+((Math.abs(Number(n))===1)?'.one':'.other');
  const pluralEntry=lookup(locale,pluralKey)||lookup('fr',pluralKey);
  if(pluralEntry)text=pluralEntry.text;
  else if(text.includes('|')){
   const parts=text.split('|');
   text=Math.abs(Number(n))===1?(parts[0]||parts[1]):(parts[1]||parts[0]);
  }
 }
 return interpolate(text,params);
}
function has(key){return !!(lookup(locale,key)||lookup('fr',key));}
function formatDate(iso,opts){
 const d=iso instanceof Date?iso:new Date(iso);
 if(!iso||Number.isNaN(d.getTime()))return '';
 return d.toLocaleString(bcp47(),{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',...(opts||{})});
}
function formatDateOnly(iso){
 const d=iso instanceof Date?iso:new Date(iso);
 if(!iso||Number.isNaN(d.getTime()))return '';
 return d.toLocaleDateString(bcp47(),{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric'});
}
function formatNumber(n,opts){
 return Number(n).toLocaleString(bcp47(),opts);
}
function applyNode(el){
 if(!el||el.nodeType!==1)return;
 const key=el.getAttribute('data-i18n');
 if(key){
  const attr=el.getAttribute('data-i18n-attr');
  const val=t(key);
  if(attr){
   for(const a of attr.split(','))el.setAttribute(a.trim(),val);
  }else if(el.tagName==='TITLE'){
   el.textContent=val;
  }else if(el.children.length&&el.getAttribute('data-i18n-html')==='true'){
   el.innerHTML=val;
  }else{
   const keepChildren=el.getAttribute('data-i18n-keep-children')==='true'||el.querySelector('input,select,textarea,button,strong,[data-access-email-text]');
   if(keepChildren){
    const marked=el.querySelector('[data-i18n-text]');
    if(marked){marked.textContent=val;}
    else{
     let textNode=null;
     for(const n of el.childNodes){if(n.nodeType===3&&n.textContent.trim()){textNode=n;break;}}
     if(textNode)textNode.textContent=val;
     else el.insertBefore(document.createTextNode(val),el.firstChild);
    }
   }else el.textContent=val;
  }
 }
 const ph=el.getAttribute('data-i18n-placeholder');
 if(ph)el.setAttribute('placeholder',t(ph));
 const aria=el.getAttribute('data-i18n-aria-label');
 if(aria)el.setAttribute('aria-label',t(aria));
 const title=el.getAttribute('data-i18n-title');
 if(title)el.setAttribute('title',t(title));
}
function applyDom(rootEl){
 try{
  const root=rootEl||document;
  if(!root?.querySelectorAll)return;
  root.querySelectorAll('[data-i18n],[data-i18n-placeholder],[data-i18n-aria-label],[data-i18n-title]').forEach(applyNode);
  const title=document.querySelector('title[data-i18n]');
  if(title)applyNode(title);
 }catch{}
}
function renderLangSwitcher(){
 return '<div class="lang-switcher" role="group" aria-label="'+t('lang.group_label')+'">'
  +available().map(l=>'<button type="button" class="lang-btn'+(l===locale?' is-active':'')+'" data-set-lang="'+l+'" aria-pressed="'+(l===locale?'true':'false')+'">'+LOCALES[l].label+'</button>').join('')
  +'</div>';
}
const LANG_HOSTS=['#lang-switcher-host','#lang-switcher-gate'];
function remountAllLangSwitchers(){
 for(const sel of LANG_HOSTS){
  const host=document.querySelector(sel);
  if(!host)continue;
  host.innerHTML=renderLangSwitcher();
  host.querySelectorAll('[data-set-lang]').forEach(btn=>{
   btn.onclick=()=>{
    setLocale(btn.getAttribute('data-set-lang'),{persist:true});
    remountAllLangSwitchers();
   };
  });
 }
}
function mountLangSwitcher(selector){
 if(selector){
  const host=typeof selector==='string'?document.querySelector(selector):selector;
  if(!host)return;
  host.innerHTML=renderLangSwitcher();
  host.querySelectorAll('[data-set-lang]').forEach(btn=>{
   btn.onclick=()=>{
    setLocale(btn.getAttribute('data-set-lang'),{persist:true});
    remountAllLangSwitchers();
   };
  });
  return;
 }
 remountAllLangSwitchers();
}
function init(profile){
 // Register dicts already loaded on globalThis
 if(root.GCI18N_DICTS){
  for(const [lang,map] of Object.entries(root.GCI18N_DICTS))register(lang,map);
 }
 locale=resolveLocale(profile);
 try{
  document.documentElement.lang=locale==='de'?'de':'fr';
  document.documentElement.setAttribute('translate','no');
  document.documentElement.classList.add('notranslate');
 }catch{}
 applyDom();
 return locale;
}
function catalog(lang){return dicts[lang]||Object.create(null);}
function sourceOf(lang,key){return lookup(lang,key)?.source??null;}
function textOf(lang,key){return lookup(lang,key)?.text??null;}

const api={STORAGE_KEY,LOCALES,TZ,register,available,defaultLocaleForSite,resolveLocale,setLocale,getLocale,bcp47,t,has,formatDate,formatDateOnly,formatNumber,applyDom,renderLangSwitcher,mountLangSwitcher,init,catalog,sourceOf,textOf,readStored,interpolate};
root.GCI18n=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
