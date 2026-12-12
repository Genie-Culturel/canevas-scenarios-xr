#!/usr/bin/env node
/**
 * CI check: i18n dictionaries (job name: i18n-check)
 * - FR and every other locale share the same key set
 * - Non-FR entries store `source` matching the current FR string (stale detection)
 * - Reasonable scan for hardcoded UI French outside dictionaries / allowlist
 */
'use strict';
const fs=require('fs');
const path=require('path');
const assert=require('assert');
const root=__dirname;
const i18nDir=path.join(root,'i18n');

function loadDict(lang){
  const file=path.join(i18nDir,lang+'.js');
  assert.ok(fs.existsSync(file),'missing dictionary: i18n/'+lang+'.js');
  delete require.cache[require.resolve('./i18n/'+lang+'.js')];
  globalThis.GCI18N_DICTS={};
  const mod=require('./i18n/'+lang+'.js');
  const fromGlobal=globalThis.GCI18N_DICTS[lang];
  return fromGlobal||mod;
}
function normalizeFr(dict){
  const out={};
  for(const [k,v] of Object.entries(dict||{})){
    if(typeof v==='string')out[k]=v;
    else if(v&&typeof v.text==='string')out[k]=v.text;
  }
  return out;
}
function normalizeOther(dict){
  const out={};
  for(const [k,v] of Object.entries(dict||{})){
    if(typeof v==='string')out[k]={text:v,source:null};
    else if(v&&typeof v.text==='string')out[k]={text:v.text,source:v.source!=null?String(v.source):null};
  }
  return out;
}

const frRaw=loadDict('fr');
const fr=normalizeFr(frRaw);
const frKeys=Object.keys(fr).sort();
assert.ok(frKeys.length>50,'FR dictionary looks too small ('+frKeys.length+')');

const langs=fs.readdirSync(i18nDir).filter(f=>f.endsWith('.js')).map(f=>f.replace(/\.js$/,'')).filter(l=>l!=='fr').sort();
assert.ok(langs.includes('de'),'German dictionary i18n/de.js required');

let failed=false;
const errors=[];
function fail(msg){failed=true;errors.push(msg);console.error('FAIL:',msg);}

for(const lang of langs){
  const other=normalizeOther(loadDict(lang));
  const otherKeys=Object.keys(other).sort();
  for(const k of frKeys){
    if(!Object.prototype.hasOwnProperty.call(other,k))fail('['+lang+'] missing key: '+k);
  }
  for(const k of otherKeys){
    if(!Object.prototype.hasOwnProperty.call(fr,k))fail('['+lang+'] extra key not in FR: '+k);
  }
  for(const k of frKeys){
    const entry=other[k];
    if(!entry)continue;
    if(!entry.text||!String(entry.text).trim())fail('['+lang+'] empty text for '+k);
    if(entry.source==null)fail('['+lang+'] missing source for '+k+' (required for stale detection)');
    else if(entry.source!==fr[k])fail('['+lang+'] STALE translation for '+k+'\n  FR now: '+JSON.stringify(fr[k])+'\n  source: '+JSON.stringify(entry.source));
    // Swiss DE: no ß
    if(lang==='de'&&/ß/.test(entry.text))fail('[de] uses ß in '+k+' → use ss');
  }
}

// Hardcoded UI French scan (heuristic)
const UI_FILES=['index.html','app.js','access.js','drafts.js','history.js','workflow.js','features.js','fiches.js','nda.js','cloud.js'];
const ALLOW_FILES=new Set([
  'i18n/fr.js','i18n/de.js','i18n.js','i18n/GLOSSARY.md','AGENTS.md',
  'ltt-content.js', // pedagogical content — out of scope
  'verify-i18n.cjs','verify.cjs','verify-drafts-client.cjs','verify-drafts-sql.cjs',
  'verify-history-client.cjs','verify-history-sql.cjs','verify-preview.cjs',
  'verify-access-init.cjs','verify-deletions.cjs','verify-directory.cjs',
  'verify-email-login.cjs','verify-features.cjs','verify-fiches.cjs',
  'verify-first-launch.cjs','verify-ltt-choices.cjs','verify-nda.cjs',
  'verify-sidebar-nav.cjs','verify-ui-acces.cjs'
]);
const ALLOW_LINE=/data-i18n|GCI18n\.t\(|\.t\(|GLOSSARY|source:|\/\* i18n-allow \*\/|ltt-content/;
// Phrases that must go through t() when appearing as UI literals in product code
const BANNED=[
  'Ne modifiez pas ce bloc pour l’instant',
  'Publier les modifications',
  'Travail en cours',
  'Se connecter',
  'Utilisateurs et accès',
  'Attendre',
  'Modifier quand même'
];
function escapeRe(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
for(const file of UI_FILES){
  const abs=path.join(root,file);
  if(!fs.existsSync(abs))continue;
  const lines=fs.readFileSync(abs,'utf8').split(/\n/);
  lines.forEach((line,i)=>{
    if(ALLOW_LINE.test(line))return;
    if(/\bt\(\s*['"]/.test(line)||/data-i18n=/.test(line))return;
    if(/^\s*\/\//.test(line)||/^\s*\*/.test(line))return; // comments
    for(const phrase of BANNED){
      // Uniquement un littéral exact 'Phrase' / "Phrase" / `Phrase` (pas une mention dans un long texte d’aide)
      const lit=new RegExp(`(['"\`])${escapeRe(phrase)}\\1`);
      if(lit.test(line))fail('Hardcoded UI in '+file+':'+(i+1)+' → '+JSON.stringify(phrase));
    }
  });
}

// i18n.js API smoke
delete require.cache[require.resolve('./i18n.js')];
globalThis.GCI18N_DICTS={fr:frRaw,de:loadDict('de')};
const I18n=require('./i18n.js');
I18n.init();
I18n.setLocale('fr',{persist:false});
assert.ok(I18n.has('lang.group_label'),'lang.group_label present');
assert.ok(['FR','Français'].includes(I18n.t('lang.fr_label')),'lang.fr_label');
I18n.setLocale('de',{persist:false});
assert.ok(I18n.has('draft.warning_title'),'draft.warning_title in DE');
assert.ok(!/ß/.test(I18n.t('draft.warning_title')),'DE without ß');

if(failed){
  console.error('\ni18n-check failed with '+errors.length+' issue(s).');
  process.exit(1);
}
console.log('PASS : i18n-check — '+frKeys.length+' keys, locales=['+['fr',...langs].join(', ')+'], no stale DE, no hardcoded banned phrases.');
