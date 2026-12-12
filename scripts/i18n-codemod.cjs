#!/usr/bin/env node
/**
 * Remplace les littéraux FR exacts par t('key') / GCI18n.t('key') dans les fichiers cibles.
 * Usage: node scripts/i18n-codemod.cjs [--write]
 */
'use strict';
const fs=require('fs');
const path=require('path');
const root=path.join(__dirname,'..');
globalThis.GCI18N_DICTS={};
const fr=require('../i18n/fr.js');
const dict=globalThis.GCI18N_DICTS.fr||fr;
const byText=new Map();
for(const [k,v] of Object.entries(dict)){
  const text=typeof v==='string'?v:v?.text;
  if(!text||text.length<2)continue;
  if(!byText.has(text))byText.set(text,k);
}
const write=process.argv.includes('--write');
const targets=['drafts.js','nda.js','history.js','features.js','fiches.js','workflow.js','cloud.js','access.js','app.js'];
function replaceInFile(file){
  let src=fs.readFileSync(path.join(root,file),'utf8');
  let hits=0;
  // Sort longest first to avoid partial overlaps
  const texts=[...byText.keys()].sort((a,b)=>b.length-a.length);
  for(const text of texts){
    const key=byText.get(text);
    // Skip very short or ambiguous
    if(text.length<4)continue;
    if(['VR','Mixte','LTT','PDF','ZIP','OK'].includes(text))continue;
    const variants=[
      ["'"+text.replace(/\\/g,'\\\\').replace(/'/g,"\\'")+"'", "t('"+key+"')"],
      ['"'+text.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"', 't("'+key+'")'],
      ['`'+text.replace(/\\/g,'\\\\').replace(/`/g,'\\`')+'`', 't(\''+key+'\')']
    ];
    for(const [from,to] of variants){
      if(!src.includes(from))continue;
      // Avoid replacing inside i18n dict files or comments about the string only once
      const parts=src.split(from);
      if(parts.length<2)continue;
      let rebuilt=parts[0];
      for(let i=1;i<parts.length;i++){
        const before=rebuilt.slice(-80);
        if(/data-i18n|GCI18n\.t\(|\bt\(\s*['"]/.test(before)||/source:\s*$/.test(before)){
          rebuilt+=from+parts[i];
        }else{
          rebuilt+=to+parts[i];
          hits++;
        }
      }
      src=rebuilt;
    }
  }
  if(hits&&write)fs.writeFileSync(path.join(root,file),src);
  return hits;
}
let total=0;
for(const f of targets){
  if(!fs.existsSync(path.join(root,f)))continue;
  const n=replaceInFile(f);
  total+=n;
  console.log(f+': '+n+(write?' replaced':' would replace'));
}
console.log('Total:',total,write?'(written)':'(dry-run)');
