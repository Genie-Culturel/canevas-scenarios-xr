#!/usr/bin/env node
/**
 * Replace exact FR dictionary string literals with t('key') in UI JS files.
 * Skips: comparisons, object keys, already-t(), demo scenario blob in app.js,
 * known persisted domain enums.
 */
'use strict';
const fs=require('fs');
const path=require('path');
const root=path.join(__dirname,'..');

globalThis.GCI18N_DICTS={};
require('../i18n/fr.js');
const fr=globalThis.GCI18N_DICTS.fr;

const DOMAIN=new Set([
  'Ordre variable','Ordre obligatoire','À compléter','Patient','Intervention du professeur',
  'Physique','Hybride','Physique et virtuel','Virtuel','VR','Mixte','À préciser','En attente',
  'Après une action','Au démarrage d’un bloc','Quand un bloc est terminé','Selon une condition particulière',
  'Au démarrage','Précisé','précisé','admin','site-admin','editor','reader',
  'gc-ltt-scenario','draft','published',
  // interaction / assessment / proposal enums stored in data
  'Réponse verbale à choisir','Attitude à choisir','Attendu','Non attendu','Validé par les référents',
  'Geste clinique','Étape','Changement de comportement','Changement d’état clinique','Dialogue',
  'LTT / Hôpital du Valais','HE-Arc Santé','Site à préciser','Génie Culturel','Génie Culturel × LTT',
  'Hôpital du Valais','Hôpital du Valais – LTT','HE-Arc Santé Soins Infirmiers','HE-Arc Santé Physiothérapie',
  // feature profile labels used as identifiers in tests sometimes
  'SimIA (complet)','LTT solo avril 2027'
]);

function frText(v){return typeof v==='string'?v:v?.text;}

// Prefer stable keys: avoid .one/.other; prefer shorter key names among duplicates
const byText=new Map();
for(const [k,v] of Object.entries(fr)){
  const text=frText(v);
  if(!text||text.length<4)continue;
  if(DOMAIN.has(text))continue;
  if(!byText.has(text))byText.set(text,k);
  else{
    const prev=byText.get(text);
    const score=x=>{
      let s=0;
      if(/\.one$|\.other$/.test(x))s-=5;
      if(x.startsWith('app.')||x.startsWith('common.'))s+=1;
      s-=x.length/100;
      return s;
    };
    if(score(k)>score(prev))byText.set(text,k);
  }
}

const texts=[...byText.keys()].sort((a,b)=>b.length-a.length);

function ensureTHelper(src,file){
  const helper='const t=(k,p)=>{if(root.GCI18n?.t)return root.GCI18n.t(k,p);const fr=root.GCI18N_DICTS?.fr?.[k];let text=typeof fr===\'string\'?fr:fr?.text;if(text==null)return k;if(p)text=String(text).replace(/\\{(\\w+)\\}/g,(_,x)=>p[x]==null?\'\':String(p[x]));return text;};';
  if(file==='workflow.js'||file==='features.js'||file==='fiches.js'||file==='cloud.js'||file==='nda.js'){
    if(/\bconst t\s*=/.test(src)||/\bfunction t\s*\(/.test(src)){
      // upgrade weak helpers that return key when GCI18n missing
      return src.replace(/const t=\(k,p\)=>root\.GCI18n\?\.t\?\.\(k,p\)\?\?k;/, helper);
    }
    return src.replace(/(\(function\s*\(\s*root\s*\)\s*\{)/, '$1\n'+helper);
  }
  return src;
}

function isInDemoBlob(src, index, file){
  if(file!=='app.js')return false;
  // Skip the initial=... demo content until `let data=clone(initial)`
  const start=src.indexOf('const initial={');
  const end=src.indexOf('let data=clone(initial)');
  if(start<0||end<0)return false;
  return index>=start&&index<end;
}

function aheadIsObjectKey(src, endIdx){
  let i=endIdx;
  while(i<src.length&&/\s/.test(src[i]))i++;
  return src[i]===':';
}

function behindIsComparison(src, startIdx){
  const before=src.slice(Math.max(0,startIdx-20), startIdx);
  if(/(===|!==|==|!=|case\s+|includes\(|indexOf\(|startsWith\(|endsWith\(|\.test\()\s*$/.test(before))return true;
  // skip string elements inside array literals (domain enums / option values)
  let i=startIdx-1; while(i>=0&&/\s/.test(src[i]))i--;
  if(i>=0&&(src[i]==='['||src[i]===',')){
    // allow UI arrays that are only labels if not followed soon by .includes/.indexOf — heuristic: look ahead 80 chars after string end handled elsewhere
    return true;
  }
  return false;
}

function behindIsTCall(src, startIdx){
  const before=src.slice(Math.max(0,startIdx-3), startIdx);
  return /t\(\s*$/.test(before);
}

function replaceFile(file){
  const abs=path.join(root,file);
  let src=fs.readFileSync(abs,'utf8');
  src=ensureTHelper(src,file);
  let replacements=0;
  const used=new Set();

  // Walk string literals
  let out='';
  let i=0;
  while(i<src.length){
    const c=src[i];
    // skip comments
    if(c==='/'&&src[i+1]==='/'){
      const j=src.indexOf('\n',i);
      const end=j<0?src.length:j+1;
      out+=src.slice(i,end);i=end;continue;
    }
    if(c==='/'&&src[i+1]==='*'){
      const j=src.indexOf('*/',i+2);
      const end=j<0?src.length:j+2;
      out+=src.slice(i,end);i=end;continue;
    }
    if(c==="'"||c==='"'){
      const quote=c;
      let j=i+1, lit='';
      while(j<src.length){
        if(src[j]==='\\'){lit+=src[j]+src[j+1];j+=2;continue;}
        if(src[j]===quote)break;
        lit+=src[j++];
      }
      if(j>=src.length){out+=src.slice(i);break;}
      const full=src.slice(i,j+1);
      const raw=lit; // unescaped content roughly — for our FR strings we mostly don't use escapes except \'
      // Decode simple escapes for lookup
      const decoded=raw.replace(/\\'/g,"'").replace(/\\"/g,'"').replace(/\\\\/g,'\\');
      const key=byText.get(decoded);
      const start=i, end=j+1;
      if(key && !isInDemoBlob(src,start,file) && !aheadIsObjectKey(src,end) && !behindIsComparison(src,start) && !behindIsTCall(src,start) && !DOMAIN.has(decoded)){
        // Avoid replacing inside template? we're only on ' and "
        out+=`t(${JSON.stringify(key)})`;
        replacements++;
        used.add(key);
        i=end;
        continue;
      }
      out+=full;i=end;continue;
    }
    if(c==='`'){
      // skip template literals wholesale (too risky)
      let j=i+1;
      while(j<src.length){
        if(src[j]==='\\'){j+=2;continue;}
        if(src[j]==='`'){j++;break;}
        if(src[j]==='$'&&src[j+1]==='{'){
          // skip nested braces roughly
          j+=2; let depth=1;
          while(j<src.length&&depth){
            if(src[j]==="'"||src[j]==='"'){
              const q=src[j++];
              while(j<src.length){
                if(src[j]==='\\'){j+=2;continue;}
                if(src[j]===q){j++;break;}
                j++;
              }
              continue;
            }
            if(src[j]==='`'){ // nested template — skip simply
              j++; while(j<src.length&&src[j]!=='`'){if(src[j]==='\\')j++;j++;} j++; continue;
            }
            if(src[j]==='{')depth++;
            else if(src[j]==='}')depth--;
            j++;
          }
          continue;
        }
        j++;
      }
      out+=src.slice(i,j);i=j;continue;
    }
    out+=c;i++;
  }
  fs.writeFileSync(abs,out);
  return {replacements, keys:used.size};
}

const files=['app.js','access.js','workflow.js','features.js','fiches.js','cloud.js','history.js','nda.js'];
for(const f of files){
  const r=replaceFile(f);
  console.log(f, 'replacements', r.replacements, 'keys', r.keys);
}
