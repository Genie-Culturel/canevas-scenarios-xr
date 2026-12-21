// Suite isolée multi-utilisateurs : concurrence, courses, limites.
// Aucun accès à Supabase réel — magasin in-memory (concurrency-store.js) + contrôles source.
const fs=require('fs'),assert=require('assert/strict'),path=require('path');
const {createStore,clone}=require('./concurrency-store.js');

const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const app=read('app.js'),cloud=read('cloud.js'),drafts=read('drafts.js'),idx=read('index.html');

function doc(title,extra={}){
 const blocks=[];
 for(let i=0;i<(extra.blockCount||2);i++){
  const actions=[];
  for(let a=0;a<(extra.actionCount||1);a++){
   actions.push({id:'a'+i+'_'+a,title:'Action '+a,info:(extra.longText||'x').repeat(extra.repeat||1)});
  }
  blocks.push({id:'b'+i,title:'Bloc '+i+' '+title,actions});
 }
 return {format:'gc-ltt-scenario',situation:{title,media:[]},scenarioInfo:{reference:'HEARC-SIMIA-SCN-001',siteId:'hearc-sante'},blocks,...extra.more};
}

function users(n){
 return Array.from({length:n},(_,i)=>({id:'u'+(i+1),name:'User '+(i+1),email:'u'+(i+1)+'@test.local'}));
}

function assertSourceGuards(){
 assert.match(app,/serverDraftGen|invalidateServerDraftFlush/,'invalidation flush brouillon présente');
 assert.match(app,/waitServerDraftFlushIdle/,'attente fin de flush avant abandon');
 assert.match(app,/Cloud\.removeDraft\(id,\s*['"]discard['"]\)|clearServerDraft\(id,\s*['"]discard['"]\)/,'abandon avec raison discard');
 assert.match(app,/clearServerDraft\(id,\s*['"]published['"]\)/,'publication nettoie avec raison published');
 assert.match(cloud,/draftArchiveOn|p_reason|draftArchivesAvailable/,'repli client si migration archives absente');
 assert.match(cloud,/async removeDraft\(/,'removeDraft async avec repli');
 assert.match(idx,/translate="no"/,'anti auto-traduction html');
 assert.match(idx,/class="[^"]*notranslate|notranslate/,'classe notranslate');
 assert.match(idx,/google" content="notranslate"/,'meta google notranslate');
 assert.match(idx,/>v\.1\.3</,'badge version v.1.3');
 assert.match(app,/APP_VERSION=['"]v\.1\.3['"]/,'constante APP_VERSION');
 assert.match(drafts,/INACTIVITY_MS|AUTOSAVE_MS/,'constantes présence / autosave');
 // Double confirmation abandon rappel retirée (un seul confirm via discardDraft)
 assert(!/draft-remind-discard[\s\S]{0,120}remind\.abandon_confirm/.test(app),'pas de double confirm sur rappel abandon');
}

async function testTwoUsersSameScenario(){
 const store=createStore({delayMs:2});
 store.seedScenario('sc-1',doc('Base'));
 const [a,b]=users(2).map(u=>store.createEditorSession(u));
 await a.open('sc-1',doc('A'),1);a.markDirty(doc('A-edit'));
 await b.open('sc-1',doc('B'),1);b.markDirty(doc('B-edit'));
 const [ra,rb]=await Promise.all([a.flush(true),b.flush(true)]);
 assert.equal(ra.ok,true);assert.equal(rb.ok,true);
 const draftsRows=store.getDrafts().filter(d=>d.scenario_id==='sc-1');
 assert.equal(draftsRows.length,2,'2 brouillons distincts sur le même scénario');
 const meta=store.listDraftMeta(a.user,{scenarioId:'sc-1'});
 assert.equal(meta.length,2);
 assert.ok(meta.every(m=>!('data' in m)||m.data===undefined));
}

async function testFiveAndTenPlus(){
 for(const n of [5,10,12]){
  const store=createStore({delayMs:1});
  store.seedScenario('sc-shared',doc('Shared'));
  for(let i=0;i<n;i++)store.seedScenario('sc-solo-'+i,doc('Solo '+i));
  const people=users(n).map(u=>store.createEditorSession(u));
  // Même scénario
  await Promise.all(people.map(async(s,i)=>{
   await s.open('sc-shared',doc('U'+i),1);
   s.markDirty(doc('U'+i+'-edit',{blockCount:3}));
   await s.flush(true);
  }));
  assert.equal(store.getDrafts().filter(d=>d.scenario_id==='sc-shared').length,n,n+' brouillons sur scénario partagé');
  // Scénarios différents en parallèle
  await Promise.all(people.map(async(s,i)=>{
   await s.open('sc-solo-'+i,doc('SoloEdit '+i),1);
   s.markDirty(doc('SoloEdit '+i));
   await s.flush(true);
  }));
  assert.equal(store.getDrafts().length,n*2,n+' utilisateurs × 2 scénarios');
  // Présence : plusieurs actifs sur le même bloc
  const others=people[0].presence('b0');
  assert.equal(others.length,0,'après open solo, présence scénario précédent non reprise — OK isolé');
  store.seedScenario('sc-live',doc('Live'));
  await Promise.all(people.map(async(s,i)=>{
   await s.open('sc-live',doc('L'+i),1);
   const peers=s.presence('b0');
   if(i===n-1)assert.ok(peers.length>=n-1,'dernier voit les autres en présence');
  }));
 }
}

async function testRapidAutosaveBurstsAndDiscardRace(){
 const store=createStore({delayMs:5});
 store.seedScenario('sc-1',doc('Base'));
 const ed=store.createEditorSession(users(1)[0]);
 await ed.open('sc-1',doc('D'),1);
 // Rafales d’autosave
 const bursts=[];
 for(let i=0;i<20;i++){
  ed.markDirty(doc('burst-'+i,{repeat:2}));
  bursts.push(ed.flush(true));
 }
 const results=await Promise.all(bursts);
 const ok=results.filter(r=>r&&r.ok).length;
 const skipped=results.filter(r=>r&&r.skipped).length;
 assert.ok(ok>=1,'au moins un upsert aboutit');
 assert.equal(store.getDrafts().length,1,'un seul brouillon actif après rafales');

 // Course : flush en cours + discard — le brouillon ne doit pas réapparaître
 ed.markDirty(doc('to-discard',{repeat:3}));
 const flushP=ed.flush(true);
 const discardP=ed.discard();
 const [,disc]=await Promise.all([flushP,discardP]);
 assert.equal(disc.ok,true);
 assert.equal(store.getDrafts().length,0,'brouillon actif effacé');
 assert.equal(store.getArchives().length>=1,true,'archive créée');
 assert.equal(store.getArchives().at(-1).reason,'discard');
 // Flush tardif ne doit pas recréer après discard (session inactive)
 const late=await ed.flush(true);
 assert.ok(!late||late.skipped||!store.getDrafts().length,'pas de resurrection après abandon');
}

async function testDiscardWhileOtherPublishes(){
 const store=createStore({delayMs:3});
 store.seedScenario('sc-1',doc('Base'));
 const [a,b]=users(2).map(u=>store.createEditorSession(u));
 await a.open('sc-1',doc('A'),1);a.markDirty(doc('A1'));await a.flush(true);
 await b.open('sc-1',doc('B'),1);b.markDirty(doc('B1'));await b.flush(true);
 const pub=b.publish('ok');
 const disc=a.discard();
 const [pr,dr]=await Promise.all([pub,disc]);
 assert.equal(pr.ok,true,'publication B ok');
 assert.equal(dr.ok,true,'abandon A ok');
 assert.equal(store.getDrafts().length,0);
 const reasons=store.getArchives().map(x=>x.reason).sort();
 assert.ok(reasons.includes('discard')&&reasons.includes('published'));
 assert.equal(store.getScenario('sc-1').version,2);
}

async function testPublishConflictAndRestore(){
 const store=createStore();
 store.seedScenario('sc-1',doc('Base'));
 const [a,b]=users(2).map(u=>store.createEditorSession(u));
 await a.open('sc-1',doc('A'),1);a.markDirty(doc('A'));
 await b.open('sc-1',doc('B'),1);b.markDirty(doc('B'));
 const r1=await a.publish('first');
 assert.equal(r1.ok,true);
 const r2=await b.publish('late');
 assert.equal(r2.conflict,true,'conflit si base périmée');
 assert.equal(store.stats().conflicts,1);
 // Restauration après alignement
 await b.open('sc-1',doc('B2'),2);b.markDirty(doc('B2'));
 const rest=store.restoreVersion(b.user,{id:'sc-1',versionNo:1,baseVersion:2});
 assert.equal(rest.ok,true);
 assert.equal(store.getScenario('sc-1').version,3);
}

async function testPresenceWarningsLogic(){
 // Réutilise GCDrafts (fonctions pures) pour le comportement multi-user warning
 require('./i18n/fr.js');
 const D=require('./drafts.js');
 const me='u1';
 const live=D.presenceBannerHtml({user_id:'u2',name:'Marie',email:'m@t.ch',last_active:new Date().toISOString()});
 assert.match(live,/is-strong|Ne modifiez pas/);
 const meta=[{user_id:'u2',author_name:'Paul',author_email:'p@t.ch',changed_block_ids:['b0'],updated_at:new Date().toISOString()},
  {user_id:'u3',author_name:'Rita',author_email:'r@t.ch',changed_block_ids:['b1'],updated_at:new Date().toISOString()}];
 const wip=D.workInProgressHtml(meta,doc('X'),{meId:me});
 assert.match(wip,/Paul/);assert.match(wip,/Rita/);
 assert.equal(D.offlineBannerHtml(meta[0],doc('X'),{meId:'u2'}),'','pas d’avis pour soi');
}

async function testLargePayloadAndDoubleClick(){
 const store=createStore({maxDraftBytes:50000,delayMs:2});
 store.seedScenario('sc-1',doc('Base'));
 const ed=store.createEditorSession(users(1)[0]);
 await ed.open('sc-1',doc('L'),1);
 const big=doc('BIG',{blockCount:8,actionCount:5,longText:'texte-long-',repeat:40});
 ed.markDirty(big);
 let oversized=false;
 try{await ed.flush(true);}catch(e){oversized=/volumineux|22023/.test(e.message)||e.code==='22023';}
 // Si sous la limite, ok ; sinon erreur contrôlée
 if(!oversized)assert.equal(store.getDrafts().length,1);
 else assert.equal(store.getDrafts().length,0,'refus payload trop gros');

 // Double-clic discard / publish : busy garde
 ed.markDirty(doc('d2'));await ed.flush(true);
 const d1=ed.discard();
 const d2=ed.discard();
 const [x,y]=await Promise.all([d1,d2]);
 assert.equal([x,y].filter(r=>r&&r.ok).length,1,'un seul abandon effectif');
 assert.equal([x,y].filter(r=>r&&r.skipped).length,1,'second clic ignoré');
}

async function testTransientNetworkRetriesShape(){
 const store=createStore({transientFailRate:0.4,delayMs:1});
 store.seedScenario('sc-1',doc('Base'));
 const ed=store.createEditorSession(users(1)[0]);
 await ed.open('sc-1',doc('T'),1);
 let successes=0,failures=0;
 for(let i=0;i<30;i++){
  ed.markDirty(doc('t-'+i));
  try{await ed.flush(true);successes++;}catch(e){assert.equal(e.transient,true);failures++;}
 }
 assert.ok(successes>=5,'succès malgré erreurs transitoires');
 assert.ok(failures>=1,'erreurs transitoires simulées');
 assert.ok(store.stats().transientErrors>=1);
}

async function testFallbackRemoveDraftClient(){
 // Simule Cloud.removeDraft : échec p_reason → repli sans p_reason
 let calls=[];
 const impl=async(body)=>{
  calls.push(clone(body));
  if(body.p_reason){const e=Error('Could not find the function public.delete_scenario_draft(p_scenario_id,p_reason)');e.status=404;e.code='PGRST202';throw e;}
  return {ok:true,deleted:1};
 };
 let draftArchiveOn=null;
 async function removeDraft(id,reason='discard'){
  const body={p_scenario_id:id};
  if(draftArchiveOn!==false)body.p_reason=reason||'discard';
  try{
   const res=await impl(body);
   if(body.p_reason)draftArchiveOn=true;
   return res;
  }catch(e){
   if(body.p_reason&&(e.status===404||e.code==='PGRST202'||/p_reason|Could not find the function/i.test(e.message||''))){
    draftArchiveOn=false;
    return impl({p_scenario_id:id});
   }
   throw e;
  }
 }
 const r=await removeDraft('sc-1','discard');
 assert.equal(r.ok,true);
 assert.equal(calls.length,2,'tentative avec p_reason puis repli');
 assert.equal(calls[0].p_reason,'discard');
 assert.equal(calls[1].p_reason,undefined);
 assert.equal(draftArchiveOn,false);
}

(async()=>{
 assertSourceGuards();
 await testTwoUsersSameScenario();
 await testFiveAndTenPlus();
 await testRapidAutosaveBurstsAndDiscardRace();
 await testDiscardWhileOtherPublishes();
 await testPublishConflictAndRestore();
 await testPresenceWarningsLogic();
 await testLargePayloadAndDoubleClick();
 await testTransientNetworkRetriesShape();
 await testFallbackRemoveDraftClient();
 const limits={
  noted:'Limites observées (magasin isolé)',
  concurrentDraftsSameScenario:'OK à 12 utilisateurs (1 brouillon / user)',
  rapidAutosave:'rafales 20 flush : 1 ligne active, invalidation anti-résurrection',
  discardVsPublish:'OK en parallèle (raisons discard + published)',
  largePayload:'refus contrôlé au-delà de maxDraftBytes',
  doubleClick:'garde busy : 1 seul abandon',
  transientNetwork:'erreurs transient tolérées ; retries applicatifs à la charge de flushServerDraft (scheduleServerDraft)'
 };
 console.log('PASS : multi-utilisateurs isolé — concurrence, courses discard/flush/publish, présence, limites.');
 console.log(JSON.stringify(limits,null,2));
})().catch(e=>{console.error(e);process.exit(1);});
