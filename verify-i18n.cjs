#!/usr/bin/env node
/**
 * CI check: i18n dictionaries + French UI chrome scan (job name: i18n-check)
 * - FR and every other locale share the same key set
 * - Non-FR entries store `source` matching the current FR string (stale detection)
 * - Static scan of JS/HTML for French UI literals in template strings / labels
 * - Headless DE render of every editor section (verify-i18n-runtime.cjs)
 */
'use strict';
const fs=require('fs');
const path=require('path');
const assert=require('assert');
const {spawnSync}=require('child_process');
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
    if(lang==='de'&&/ß/.test(entry.text))fail('[de] uses ß in '+k+' → use ss');
  }
}

// —— Static French UI chrome scan ——
// Catches field('Référence…'), labels in template literals, HTML text nodes, etc.
const UI_FILES=['index.html','app.js','access.js','drafts.js','history.js','workflow.js','features.js','fiches.js','nda.js','cloud.js'];
const ALLOW_LINE=/data-i18n|GCI18n\.t\(|\/\* i18n-allow \*\/|GLOSSARY|source:|i18n-allow FR/;
// Exact banned UI phrases that must go through t() when appearing as string literals
const BANNED=[
  'Ne modifiez pas ce bloc pour l’instant',
  'Publier les modifications',
  'Travail en cours',
  'Se connecter',
  'Utilisateurs et accès',
  'Attendre',
  'Modifier quand même',
  'Référence de la variante',
  'Nom de la variante',
  'Niveau visé',
  'Nom du scénario',
  'Site du scénario',
  'Service de soins',
  'Modalité de simulation',
  'Tous les sites',
  'Matériel physique de la simulation',
  'Renseignez ici le matériel physique',
  'Public visé',
  'Se déconnecter',
  'Objectifs pédagogiques',
  'Résumé du scénario',
  'Choisir un service',
  'Choisir un site',
  'Créer une variante',
  'Nouveau scénario',
  'Fiche scénario',
  'Scène et personnages',
  'États cliniques',
  'Relecture et validation',
  'Demandes reçues',
  'Matériel de préparation du médicament — à détailler',
  'Matériel de prélèvement — à détailler',
  'Bras de simulation ou mannequin — choix à confirmer'
];
// High-signal French editor labels (Julien class) — must not appear as raw UI chrome
const FR_LABEL_CHROME=[
  /\bRéférence de la variante\b/,
  /\bNiveau visé\b/,
  /\bNom de la variante\b/,
  /\bNom du scénario\b/,
  /\bSite du scénario\b/,
  /\bService de soins\b/,
  /\bModalité de simulation\b/,
  /\bTous les sites\b/,
  /\bMatériel physique de la simulation\b/,
  /\bRenseignez ici le matériel\b/,
  /\bPublic visé\b/,
  /\bInstitution\s*:/,
  /\bChoisir un service\b/,
  /\bChoisir un site\b/,
  /\bSe déconnecter\b/,
  /\bUtilisateurs et accès\b/,
  /\bObjectifs pédagogiques généraux\b/,
  /\bRésumé du scénario\b/
];
function escapeRe(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function lineAllowed(line){
  if(ALLOW_LINE.test(line))return true;
  if(/\bt\(\s*['"]/.test(line)||/data-i18n=/.test(line))return true;
  if(/^\s*\/\//.test(line)||/^\s*\*/.test(line))return true;
  if(/CARE_SERVICE_KEYS|enumLabel|selectOpts|DOMAIN|MATERIAL_KEYS|pediatricSummary|helpTopic\(/.test(line))return true;
  if(/(===|!==|==|!=|includes\(|indexOf\(|startsWith\(|endsWith\(|case\s+)/.test(line)&&BANNED.some(p=>line.includes(p)))return true;
  return false;
}
for(const file of UI_FILES){
  const abs=path.join(root,file);
  if(!fs.existsSync(abs))continue;
  const src=fs.readFileSync(abs,'utf8');
  const lines=src.split(/\n/);
  lines.forEach((line,i)=>{
    if(lineAllowed(line))return;
    for(const phrase of BANNED){
      const lit=new RegExp(`(['"\`])${escapeRe(phrase)}[^'"\`]{0,80}\\1`);
      if(lit.test(line)||(line.includes('`')&&line.includes(phrase)&&!/\bt\(/.test(line))){
        if(/^\s*['"]/.test(line.trim())&&line.includes(':'))continue;
        // Seed / export / allowlisted regions
        if(/Export\(|readable\(|\/\* i18n-allow/.test(line))continue;
        fail('Hardcoded UI in '+file+':'+(i+1)+' → '+JSON.stringify(phrase));
      }
    }
    // Label chrome in product UI files (not export HTML, not seed)
    if(['app.js','access.js','workflow.js','index.html'].includes(file)){
      if(/Export\(|readable\(|\/\* i18n-allow|const initial=|pediatricSummary|references\(\)|summaryHTML\(/.test(line))return;
      for(const re of FR_LABEL_CHROME){
        if(!re.test(line))continue;
        if(/\bt\(/.test(line)||/enumLabel\(/.test(line)||/data-i18n=/.test(line))continue;
        if(/(===|!==|includes\(|case\s+)/.test(line))continue;
        fail('French UI label chrome in '+file+':'+(i+1)+' → '+re.toString());
        break;
      }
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
assert.ok(!/Référence de la variante|Tous les sites|Service de soins/.test(I18n.t('scenario.variant_ref')+I18n.t('common.all_sites')+I18n.t('history.label.careService')),'DE labels not French');

if(failed){
  console.error('\ni18n-check failed with '+errors.length+' issue(s).');
  process.exit(1);
}
console.log('PASS : i18n-check — '+frKeys.length+' keys, locales=['+['fr',...langs].join(', ')+'], no stale DE, no hardcoded banned phrases.');

// Headless DE section render + exhaustive DE sweep (same job, keep CI fast)
for(const script of ['verify-i18n-runtime.cjs','verify-i18n-de-sweep.cjs']){
  const abs=path.join(root,script);
  if(!fs.existsSync(abs))continue;
  const r=spawnSync(process.execPath,[abs],{cwd:root,encoding:'utf8',timeout:90000});
  if(r.stdout)process.stdout.write(r.stdout);
  if(r.stderr)process.stderr.write(r.stderr);
  if(r.status!==0){
    console.error('i18n-check failed: '+script);
    process.exit(r.status||1);
  }
}
