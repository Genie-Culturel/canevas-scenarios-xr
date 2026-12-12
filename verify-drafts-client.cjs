// Vérifie brouillons serveur, rappel à l’ouverture, beforeunload, présence et panneau « Travail en cours » (client).
// La base (table, RLS, RPC) est vérifiée par verify-drafts-sql.cjs.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const D=require('./drafts.js');

// 1. Helpers purs
assert.strictEqual(D.INACTIVITY_MS,20*60*1000);
assert.strictEqual(D.AUTOSAVE_MS,60*1000);
assert.strictEqual(D.formatDate('2026-12-12T10:00:00Z'),'12.12.2026 11:00');
assert.strictEqual(D.minutesAgo('2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:03:00Z')),3);
assert.strictEqual(D.relativeAgo('2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:03:00Z')),'il y a 3 min');
assert.strictEqual(D.isInactive('2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:19:00Z')),false);
assert.strictEqual(D.isInactive('2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:20:00Z')),true);
assert.match(D.inactiveSince('2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:25:00Z')),/25 min/);
const pub={blocks:[{id:'b1',title:'Accueil',actions:[{id:'a1'}]},{id:'b2',title:'Examen',actions:[]}]};
const draft={blocks:[{id:'b1',title:'Accueil',actions:[{id:'a1'},{id:'a2'}]},{id:'b3',title:'Sortie',actions:[]}]};
assert.deepStrictEqual(D.changedBlockIds(pub,draft).sort(),['b1','b2','b3']);
assert.deepStrictEqual(D.changedBlockIds(pub,JSON.parse(JSON.stringify(pub))),[]);
assert.match(D.reminderText('2026-12-12T10:00:00Z'),/modifications non publiées du 12\.12\.2026 11:00/);
assert.match(D.presenceLiveText('Marie'),/Marie modifie ce bloc/);
assert.match(D.presenceInactiveText('Marie','2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:25:00Z')),/inactive depuis 25 min/);
assert.match(D.offlineDraftText('Paul',[{title:'Accueil'},{title:'Examen'}],'2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:03:00Z')),/blocs Accueil et Examen/);
assert.match(D.offlineDraftText('Paul',[{title:'Accueil'},{title:'Examen'}],'2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:03:00Z')),/il y a 3 min/);
assert.ok(D.mailtoHref('marie@exemple.test','Marie').startsWith('mailto:'));
assert.strictEqual(D.mailtoHref('pas-un-mail'),'');
const live=D.presenceBannerHtml({user_id:'u1',name:'Marie <b>',email:'marie@exemple.test',last_active:new Date().toISOString()});
assert(live.includes('presence-banner is-live')&&live.includes('mailto:')&&!live.includes('<b>')&&live.includes('Marie &lt;b&gt;'),'bannière live échappée + mailto');
const grey=D.presenceBannerHtml({user_id:'u1',name:'Marie',email:'marie@exemple.test',last_active:'2026-12-12T10:00:00Z'},{now:Date.parse('2026-12-12T10:25:00Z')});
assert(grey.includes('is-inactive')&&grey.includes('25 min'),'bannière inactive');
const off=D.offlineBannerHtml({user_id:'u2',author_name:'Paul',changed_block_ids:['b1'],updated_at:'2026-12-12T10:00:00Z'},pub,{now:Date.parse('2026-12-12T10:03:00Z')});
assert(off.includes('is-offline')&&off.includes('Accueil')&&off.includes('il y a 3 min'),'bannière offline');
const wip=D.workInProgressHtml([{user_id:'u2',author_name:'Paul',author_email:'paul@exemple.test',changed_block_ids:['b1','b2'],updated_at:'2026-12-12T10:00:00Z'}],pub,{meId:'u1'});
assert(wip.includes('Travail en cours')&&wip.includes('Paul')&&wip.includes('mailto:'),'panneau travail en cours');
assert.strictEqual(D.workInProgressHtml([{user_id:'u1',author_name:'Moi'}],pub,{meId:'u1'}),'','pas de panneau pour soi seul');

// 2. Cloud : API brouillons + présence
const store={'gc-canevas-equipe-session':JSON.stringify({access_token:'jeton',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3000,user:{id:'u',email:'ed@exemple.test'}})};
let calls=[],answer=()=>[],status=200;
const fetchStub=async(url,opts={})=>{calls.push({url:url.replace(/^https:\/\/[^/]+/,''),method:opts.method||'GET',body:opts.body?JSON.parse(opts.body):undefined});const a=answer();return {ok:status<400,status,json:async()=>a,text:async()=>JSON.stringify(a)};};
const ctx={globalThis:{},fetch:fetchStub,localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}},Blob,setTimeout,WebSocket:undefined};
vm.runInNewContext(read('cloud.js'),ctx);const Cloud=ctx.globalThis.Cloud;
(async()=>{
 answer=()=>({ok:true,updated_at:'2026-12-12T10:00:00Z'});
 calls=[];await Cloud.upsertDraft('sc-1',{a:1},4,['b1','b2']);
 assert.deepStrictEqual(calls[0],{url:'/rest/v1/rpc/upsert_scenario_draft',method:'POST',body:{p_scenario_id:'sc-1',p_data:{a:1},p_base_version:4,p_changed_block_ids:['b1','b2']}},'upsert brouillon');
 calls=[];await Cloud.removeDraft('sc-1');
 assert.deepStrictEqual(calls[0],{url:'/rest/v1/rpc/delete_scenario_draft',method:'POST',body:{p_scenario_id:'sc-1'}},'suppression brouillon');
 calls=[];answer=()=>[{scenario_id:'sc-1',data:{x:1}}];assert.strictEqual((await Cloud.fetchMyDraft('sc-1')).scenario_id,'sc-1');
 assert(calls[0].url.includes('scenario_drafts')&&calls[0].url.includes('user_id=eq.u'),'lecture de mon brouillon');
 calls=[];answer=()=>[{author_name:'Paul'}];await Cloud.listDraftMeta('sc-1');
 assert.deepStrictEqual(calls[0].body,{p_scenario_id:'sc-1'},'métadonnées via RPC');
 status=404;answer=()=>({code:'42P01',message:'relation does not exist'});assert.strictEqual(await Cloud.draftsAvailable(),false,'table absente');
 status=200;answer=()=>[];assert.strictEqual(await Cloud.draftsAvailable(),true,'table présente');
 assert.strictEqual(typeof Cloud.presenceChannel,'function','client présence exposé');
 assert(Cloud.isMutatingRequest('/rest/v1/rpc/upsert_scenario_draft','POST'),'upsert = mutation');
 assert(Cloud.isMutatingRequest('/rest/v1/rpc/delete_scenario_draft','POST'),'delete draft = mutation');
 assert.strictEqual(Cloud.isMutatingRequest('/rest/v1/rpc/list_scenario_draft_meta','POST'),false,'list meta = lecture (aperçu OK)');

 // 3. Canevas
 const app=read('app.js'),fn=name=>{const i=app.indexOf(name);assert(i>=0,'introuvable : '+name);let depth=0,j=app.indexOf('{',i),k=j;for(;k<app.length;k++){if(app[k]==='{')depth++;else if(app[k]==='}'&&--depth===0)break;}return app.slice(i,k+1);};
 assert(/beforeunload',e=>\{if\(pending\|\|saving\|\|saveFailed\|\|hasUnpublished\(\)\)/.test(app),'beforeunload si brouillon');
 assert(/scheduleServerDraft|flushServerDraft/.test(app)&&/AUTOSAVE_MS|60000/.test(app+read('drafts.js')),'autosave ~1 min');
 assert(/visibilitychange/.test(app)&&/flushServerDraft\(true\)/.test(app),'flush sur blur/visibilité');
 assert(/maybeRemindDraft/.test(app)&&/draft-remind-dialog|reminderText/.test(app),'rappel à l’ouverture');
 assert(/Abandonner|discardDraft/.test(fn('async function maybeRemindDraft(')+app),'abandon depuis le rappel');
 assert(/upsertDraft|flushServerDraft/.test(app),'sauvegarde serveur');
 assert(/removeDraft|clearServerDraft/.test(fn('async function discardDraft(')+fn('async function clearServerDraft(')),'brouillon serveur effacé à l’abandon');
 assert(/presenceChannel|joinPresence|presence-banner|blockPresenceHtml/.test(app),'présence par bloc');
 assert(/workInProgressHtml|Travail en cours|work-in-progress/.test(app),'panneau travail en cours');
 assert(/writesBlocked/.test(fn('async function flushServerDraft('))&&/writesBlocked/.test(fn('async function clearServerDraft(')),'aperçu : pas d’écriture de brouillon');
 assert(/fetchMyDraft/.test(app)&&/restaur/.test(fn('async function maybeRemindDraft(')),'restauration si IndexedDB vide');
 const idx=read('index.html');
 for(const id of ['draft-remind-dialog','draft-remind-publish','draft-remind-discard','draft-remind-continue','draft-remind-text'])assert(idx.includes('id="'+id+'"'),'#'+id);
 assert(idx.includes('drafts.js'),'drafts.js chargé');
 assert(idx.indexOf('drafts.js')<idx.indexOf('access.js'),'drafts.js avant access.js');
 assert(read('style.css').includes('.presence-banner')&&read('style.css').includes('.work-in-progress'),'styles présence');
 console.log('PASS : brouillons serveur et présence (client) — helpers, API Cloud, beforeunload, autosave, rappel, bannières, panneau travail en cours, garde aperçu.');
})().catch(e=>{console.error(e);process.exit(1);});
