// Magasin in-memory isolé : brouillons, archives, publication, présence.
// Sert aux tests multi-utilisateurs (verify-multiuser-concurrency.cjs).
// Aucun accès réseau / Supabase. API alignée sur les RPC scenario_drafts.
(function(root){
'use strict';

function clone(v){return JSON.parse(JSON.stringify(v));}

function createStore(opts={}){
 const maxDraftBytes=opts.maxDraftBytes||8000000;
 const transientFailRate=opts.transientFailRate||0;
 const delayMs=opts.delayMs||0;
 let clock=opts.now||Date.now();
 const scenarios=new Map(); // id -> {version, data, updatedAt}
 const drafts=new Map(); // key scenarioId::userId -> row
 const archives=[];
 const presence=new Map(); // scenarioId -> Map(userId -> meta)
 const locks=new Map(); // key -> Promise chain for serialized ops per draft key
 let ops=0, conflicts=0, upserts=0, discards=0, publishes=0, restores=0, transientErrors=0;

 const nowIso=()=>new Date(clock).toISOString();
 const draftKey=(sid,uid)=>sid+'::'+uid;
 const sizeOf=data=>JSON.stringify(data).length;
 const sleep=ms=>ms?new Promise(r=>setTimeout(r,ms)):Promise.resolve();

 async function withLock(key,fn){
  const prev=locks.get(key)||Promise.resolve();
  let release;
  const gate=new Promise(r=>{release=r;});
  locks.set(key,prev.then(()=>gate));
  await prev.catch(()=>{});
  try{return await fn();}finally{release();if(locks.get(key)===gate)locks.delete(key);}
 }

 function maybeTransient(){
  if(transientFailRate>0&&Math.random()<transientFailRate){
   transientErrors++;
   const e=Error('réseau temporairement indisponible');
   e.offline=true;e.transient=true;
   throw e;
  }
 }

 function publishScenario(user,{id,data,baseVersion,comment}){
  ops++;publishes++;
  maybeTransient();
  const cur=scenarios.get(id);
  if(baseVersion==null){
   if(cur){conflicts++;return {ok:false,conflict:true,current_version:cur.version};}
   const row={version:1,data:clone(data),updatedAt:nowIso()};
   scenarios.set(id,row);
   archiveAndDeleteDraft(id,user.id,'published');
   return {ok:true,version:1,updated_at:row.updatedAt,version_no:1,comment:comment||''};
  }
  if(!cur){const e=Error('Action non autorisée pour votre rôle.');e.code='42501';throw e;}
  if(cur.version!==baseVersion){conflicts++;return {ok:false,conflict:true,current_version:cur.version};}
  cur.version+=1;cur.data=clone(data);cur.updatedAt=nowIso();
  archiveAndDeleteDraft(id,user.id,'published');
  return {ok:true,version:cur.version,updated_at:cur.updatedAt,version_no:cur.version,comment:comment||''};
 }

 function archiveAndDeleteDraft(scenarioId,userId,reason){
  const key=draftKey(scenarioId,userId);
  const row=drafts.get(key);
  if(!row)return {deleted:0,archived:false,archive_id:null};
  const archive={
   id:'arch-'+archives.length+'-'+clock,
   scenario_id:row.scenario_id,
   user_id:row.user_id,
   author_name:row.author_name,
   author_email:row.author_email,
   data:clone(row.data),
   base_version:row.base_version,
   changed_block_ids:row.changed_block_ids.slice(),
   draft_updated_at:row.updated_at,
   discarded_at:nowIso(),
   reason:reason||'discard'
  };
  archives.push(archive);
  drafts.delete(key);
  return {deleted:1,archived:true,archive_id:archive.id};
 }

 function upsertDraft(user,{scenarioId,data,baseVersion,changedBlockIds}){
  ops++;upserts++;
  maybeTransient();
  if(!scenarios.has(scenarioId)){const e=Error('Action non autorisée pour votre rôle.');e.code='42501';throw e;}
  if(sizeOf(data)>maxDraftBytes){const e=Error('Brouillon trop volumineux.');e.code='22023';throw e;}
  const key=draftKey(scenarioId,user.id);
  const row={
   scenario_id:scenarioId,
   user_id:user.id,
   author_name:user.name||user.email||'',
   author_email:user.email||'',
   data:clone(data),
   base_version:baseVersion,
   changed_block_ids:(changedBlockIds||[]).slice(),
   updated_at:nowIso()
  };
  drafts.set(key,row);
  return {ok:true,scenario_id:scenarioId,user_id:user.id,updated_at:row.updated_at,base_version:baseVersion,changed_block_ids:row.changed_block_ids};
 }

 function deleteDraft(user,{scenarioId,reason}){
  ops++;discards++;
  maybeTransient();
  return Object.assign({ok:true},archiveAndDeleteDraft(scenarioId,user.id,reason||'discard'));
 }

 function listDraftMeta(reader,{scenarioId}){
  const out=[];
  for(const row of drafts.values()){
   if(scenarioId&&row.scenario_id!==scenarioId)continue;
   out.push({
    scenario_id:row.scenario_id,
    user_id:row.user_id,
    author_name:row.author_name,
    author_email:row.author_email,
    base_version:row.base_version,
    changed_block_ids:row.changed_block_ids.slice(),
    updated_at:row.updated_at
   });
  }
  return out.sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)));
 }

 function fetchMyDraft(user,scenarioId){
  return drafts.get(draftKey(scenarioId,user.id))||null;
 }

 function restoreVersion(user,{id,versionNo,baseVersion}){
  ops++;restores++;
  maybeTransient();
  const cur=scenarios.get(id);
  if(!cur){const e=Error('scénario introuvable');throw e;}
  if(cur.version!==baseVersion){conflicts++;return {ok:false,conflict:true,current_version:cur.version};}
  // Simule restauration : republie le contenu courant tagué (contenu déjà en place dans ce mock).
  cur.version+=1;cur.updatedAt=nowIso();
  archiveAndDeleteDraft(id,user.id,'published');
  return {ok:true,version:cur.version,version_no:cur.version,restored_from:versionNo};
 }

 function trackPresence(user,{scenarioId,blockId}){
  if(!presence.has(scenarioId))presence.set(scenarioId,new Map());
  const room=presence.get(scenarioId);
  room.set(user.id,{user_id:user.id,name:user.name,email:user.email,block_id:blockId||'',last_active:nowIso()});
  return [...room.values()].filter(p=>p.user_id!==user.id);
 }

 function leavePresence(user,scenarioId){
  presence.get(scenarioId)?.delete(user.id);
 }

 // Client léger : file d’attente + invalidation (miroir du flush/discard du canevas)
 function createEditorSession(user){
  let dirty=false,saving=false,gen=0,activeDraft=false,busy=false;
  let lastDoc=null,baseVersion=1,scenarioId=null;

  async function open(id,doc,version){
   scenarioId=id;lastDoc=clone(doc);baseVersion=version;activeDraft=false;gen++;dirty=false;
  }
  function markDirty(doc){lastDoc=clone(doc);dirty=true;activeDraft=true;}
  function invalidate(){gen++;dirty=false;}
  async function flush(force=false){
   if(saving||!scenarioId||!activeDraft)return null;
   if(!force&&!dirty)return null;
   const my=++gen;saving=true;
   try{
    await sleep(delayMs);
    if(my!==gen||!activeDraft)return {skipped:true,reason:'invalidated'};
    maybeTransient();
    const res=await withLock(draftKey(scenarioId,user.id),()=>upsertDraft(user,{
     scenarioId,data:lastDoc,baseVersion,changedBlockIds:lastDoc._changed||['b1']
    }));
    if(my!==gen||!activeDraft)return {skipped:true,reason:'invalidated-after'};
    dirty=false;
    return res;
   }finally{saving=false;}
  }
  async function discard(){
   if(busy||!activeDraft)return {skipped:true};
   busy=true;
   try{
    invalidate();
    let n=0;while(saving&&n<100){await sleep(5);n++;}
    await sleep(delayMs);
    const res=await withLock(draftKey(scenarioId,user.id),()=>deleteDraft(user,{scenarioId,reason:'discard'}));
    activeDraft=false;lastDoc=null;
    return res;
   }finally{busy=false;}
  }
  async function publish(comment){
   if(busy)return {skipped:true};
   busy=true;
   try{
    invalidate();
    let n=0;while(saving&&n<100){await sleep(5);n++;}
    const res=publishScenario(user,{id:scenarioId,data:lastDoc,baseVersion,comment});
    if(res.ok){activeDraft=false;baseVersion=res.version;}
    return res;
   }finally{busy=false;}
  }
  return {
   get user(){return user;},
   get busy(){return busy;},
   get activeDraft(){return activeDraft;},
   get dirty(){return dirty;},
   open,markDirty,flush,discard,publish,invalidate,
   presence:(blockId)=>trackPresence(user,{scenarioId,blockId})
  };
 }

 return {
  tick(ms=1){clock+=ms;},
  seedScenario(id,data,version=1){scenarios.set(id,{version,data:clone(data),updatedAt:nowIso()});},
  publishScenario,upsertDraft,deleteDraft,listDraftMeta,fetchMyDraft,restoreVersion,
  trackPresence,leavePresence,createEditorSession,withLock,
  getDrafts:()=>[...drafts.values()].map(clone),
  getArchives:()=>archives.map(clone),
  getScenario:(id)=>scenarios.has(id)?clone(scenarios.get(id)):null,
  stats:()=>({ops,conflicts,upserts,discards,publishes,restores,transientErrors,drafts:drafts.size,archives:archives.length,maxDraftBytes})
 };
}

const api={createStore,clone};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.GCConcurrencyStore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
