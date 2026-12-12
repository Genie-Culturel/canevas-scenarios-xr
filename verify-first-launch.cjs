'use strict';
// Premier lancement d’un utilisateur connecté, sans scenarios/preconfigured.json :
// les exemples viennent de Supabase (simulé), aucun toast d’erreur.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const {webcrypto}=require('node:crypto');

const app=fs.readFileSync(path.join(__dirname,'app.js'),'utf8');
assert.doesNotMatch(app,/scenarios\/preconfigured\.json/,'app.js ne doit plus charger le fichier public des exemples');
assert.doesNotMatch(app,/Les scénarios préremplis n’ont pas pu être chargés/,'plus de toast d’erreur si le fichier public est absent');
assert.match(app,/function isReferenceScenario\(item\)/,'la protection des scénarios de référence reste en place');
assert.match(app,/String\(item\.id\|\|''\)\.startsWith\('builtin-'\)/,'les références sont reconnues par leur identifiant builtin-');
assert.equal(fs.existsSync(path.join(__dirname,'scenarios','preconfigured.json')),false,'le fichier public a bien été retiré');

const fixtures=JSON.parse(fs.readFileSync(path.join(__dirname,'tests-fixtures/example-scenarios.fixture.json'),'utf8'));
const remoteDocs=fixtures.slice(0,2).map((data,i)=>({id:'builtin-'+data.scenarioInfo.reference,version:1,data}));

function memoryIndexedDB(){
  const databases=new Map();
  function makeTx(storeMap){
    let pending=0,completed=false;
    const tx={oncomplete:null,onerror:null,onabort:null,error:null};
    const finish=()=>{if(completed||pending>0)return;completed=true;queueMicrotask(()=>{if(tx.oncomplete)tx.oncomplete();});};
    const requestify=fn=>{
      pending++;
      const req={result:undefined,error:null,onsuccess:null,onerror:null};
      queueMicrotask(()=>{
        try{fn(req);if(req.onsuccess)req.onsuccess();}
        catch(e){req.error=e;tx.error=e;if(req.onerror)req.onerror();if(tx.onerror)tx.onerror();return;}
        finally{pending--;queueMicrotask(finish);}
      });
      return req;
    };
    tx.objectStore=()=>({
      get:key=>requestify(req=>{req.result=storeMap.has(key)?storeMap.get(key):undefined;}),
      put:(value,key)=>requestify(req=>{storeMap.set(key,value);req.result=key;}),
      delete:key=>requestify(req=>{storeMap.delete(key);})
    });
    queueMicrotask(()=>queueMicrotask(finish));
    return tx;
  }
  function dbObject(rec){
    return {
      createObjectStore(name){if(!rec.stores.has(name))rec.stores.set(name,new Map());return {};},
      transaction(name){if(!rec.stores.has(name))rec.stores.set(name,new Map());return makeTx(rec.stores.get(name));},
      close(){}
    };
  }
  return {
    open(name,version=1){
      const req={result:null,error:null,onsuccess:null,onerror:null,onupgradeneeded:null};
      queueMicrotask(()=>{
        let rec=databases.get(name);
        const isNew=!rec;
        if(isNew){rec={version,stores:new Map()};databases.set(name,rec);}
        req.result=dbObject(rec);
        if(isNew&&req.onupgradeneeded)req.onupgradeneeded();
        if(req.onsuccess)req.onsuccess();
      });
      return req;
    }
  };
}

function element(){
  const el={
    textContent:'',value:'',innerHTML:'',hidden:true,disabled:false,title:'',
    dataset:{},classList:{toggle(){},add(){},remove(){},contains(){return false;}},
    style:{display:''},
    addEventListener(){},removeEventListener(){},
    querySelector:()=>element(),querySelectorAll:()=>[],
    closest(){return {style:{display:''}};}
  };
  return el;
}

async function runLaunch({remote,label}){
  const nodes=new Map();
  const toasts=[];
  const fetches=[];
  const $el=sel=>{if(!nodes.has(sel))nodes.set(sel,element());return nodes.get(sel);};
  const access={
    dbName:'gc-test-first-launch-'+label,
    allows:()=>true,
    isReader:()=>false,
    siteForScenario:()=>'hearc-sante',
    siteMeta:()=>({id:'hearc-sante',name:'HE-Arc Santé Soins Infirmiers',institutionId:'hearc-sante',institutionName:'HE-Arc Santé'}),
    getProfile:()=>({role:'editor',siteId:'hearc-sante',institution:'HE-Arc Santé'}),
    profile:{role:'editor',siteId:'hearc-sante',institution:'HE-Arc Santé'},
    getDirectory:()=>({institutions:[{id:'hearc-sante',name:'HE-Arc Santé'}],sites:[{id:'hearc-sante',name:'HE-Arc Santé Soins Infirmiers',institutionId:'hearc-sante',active:true}]}),
    interfaceRules(){},
    canDeleteScenario:()=>false
  };
  const listCalls=[];
  const Cloud={
    user:()=>({id:'user-qa',email:'qa@example.test'}),
    listScenarios:async()=>{listCalls.push(true);return remote.map(r=>({id:r.id,version:r.version,updated_at:r.data.updatedAt,reference:r.data.scenarioInfo.reference,variant_number:r.data.scenarioInfo.variantNumber||0}));},
    fetchScenarios:async ids=>remote.filter(r=>ids.includes(r.id)),
    insertScenario:async()=>{throw Error('insertScenario ne doit pas être appelé au premier lancement d’un lecteur d’exemples déjà en base');},
    updateScenario:async()=>{throw Error('updateScenario ne doit pas être appelé au premier lancement');},
    onChange(){}
  };
  const ctx={
    crypto:webcrypto,TextEncoder,TextDecoder,Blob,URL,Uint8Array,DataView,atob,btoa,
    setTimeout,clearTimeout,console,
    indexedDB:memoryIndexedDB(),
    fetch:async url=>{fetches.push(String(url));throw Error('fetch inattendu : '+url);},
    document:{
      querySelector:sel=>$el(sel),
      querySelectorAll:()=>[],
      addEventListener(){}
    },
    window:{addEventListener(){}},
    MutationObserver:undefined,
    IntersectionObserver:undefined,
    GCAccess:access,
    Cloud
  };
  vm.createContext(ctx);
  let src=app;
  if(!/function toast\(/.test(src)) throw Error('toast introuvable');
  src=src.replace(/function toast\([^)]*\)\{[^}]*\}/,'function toast(msg){globalThis.__toasts.push(String(msg));}');
  src=src.replace(/openDB\(\);\s*$/,'');
  ctx.__toasts=toasts;
  vm.runInContext(src,ctx);
  await vm.runInContext('openDB()',ctx);
  return {
    toasts,
    fetches,
    listCalls:listCalls.length,
    library:vm.runInContext('scenarioLibrary.map(x=>({id:x.id,reference:x.reference,title:x.title}))',ctx),
    activeId:vm.runInContext('activeScenarioId',ctx),
    ready:vm.runInContext('libraryReady',ctx),
    view:nodes.get('#view')?.innerHTML||'',
    status:nodes.get('#save-status')?.textContent||'',
    dataTitle:vm.runInContext('data.situation.title',ctx)
  };
}

(async()=>{
  const withExamples=await runLaunch({remote:remoteDocs,label:'with-examples'});
  assert.equal(withExamples.fetches.length,0,'aucun fetch du fichier public ni d’autre ressource inattendue');
  assert.equal(withExamples.listCalls,1,'les exemples sont demandés à la base de l’équipe');
  assert.equal(withExamples.ready,true);
  assert.deepEqual([...withExamples.library.map(x=>x.id)], remoteDocs.map(r=>r.id));
  assert.equal(withExamples.activeId,remoteDocs[0].id);
  assert.equal(withExamples.dataTitle,remoteDocs[0].data.situation.title);
  assert.equal(withExamples.toasts.some(t=>/préremplis|indisponibles|Ouverture impossible/i.test(t)),false,'pas de toast d’erreur : '+withExamples.toasts.join(' | '));
  assert.doesNotMatch(withExamples.view,/Aucun scénario attribué|app\.no_scenario_title/,'un utilisateur qui a des exemples ne voit pas l’état vide');

  const empty=await runLaunch({remote:[],label:'empty'});
  assert.equal(empty.fetches.length,0);
  assert.equal(empty.listCalls,1);
  assert.equal(empty.library.length,0);
  assert.equal(empty.activeId,'');
  assert.equal(empty.toasts.some(t=>/préremplis|indisponibles|Ouverture impossible/i.test(t)),false,'état vide sans toast d’erreur : '+empty.toasts.join(' | '));
  assert.match(empty.view,/Aucun scénario attribué|app\.no_scenario_title/,'sans exemple autorisé, message neutre plutôt qu’une erreur');

  // Protection des références, sans fichier public.
  assert.match(app,/if\(isReferenceScenario\(item\)\)/);
  assert.match(app,/app\.delete_ref_toast|il ne peut pas être supprimé/);
  const fr=require('./i18n/fr.js');
  assert.match(String(fr['app.delete_ref_toast']||''),/il ne peut pas être supprimé/);

  console.log('PASS : premier lancement sans fichier public, exemples fournis par la base simulée, état vide neutre, références protégées.');
})().catch(err=>{console.error(err);process.exitCode=1;});
