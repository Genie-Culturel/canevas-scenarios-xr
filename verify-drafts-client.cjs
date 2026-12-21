// Vérifie brouillons serveur, présence, avis simplifiés et panneau « Travail en cours » (client).
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
globalThis.GCI18N_DICTS={};
require('./i18n/fr.js');require('./i18n/de.js');
const I18n=require('./i18n.js');I18n.init();I18n.setLocale('fr',{persist:false});
const D=require('./drafts.js');

assert.strictEqual(D.INACTIVITY_MS,20*60*1000);
assert.strictEqual(D.AUTOSAVE_MS,60*1000);
assert.strictEqual(D.WARNING_TITLE,'⚠️ Ne modifiez pas ce bloc pour l’instant');
assert.strictEqual(D.relativeAgo('2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:00:30Z')),'il y a moins d’1 min');
assert.strictEqual(D.relativeAgo('2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:03:00Z')),'il y a 3 min');

// Nom = member_access.name (trim) ; e-mail seulement si nom vide
assert.strictEqual(D.personDisplayName({name:'Julien Quinodoz',email:'j@ex.test',institution:'Génie Culturel'}),'Julien Quinodoz');
assert.strictEqual(D.personDisplayName({name:'Génie Culturel',email:'info@genieculturel.ch',institution:'Génie Culturel'}),'Génie Culturel');
assert.strictEqual(D.personDisplayName({name:'  ',email:'admin@ex.test'}),'admin@ex.test');
assert.strictEqual(D.personDisplayName({author_name:'Paul Martin',author_email:'paul@ex.test'}),'Paul Martin');
assert.strictEqual(D.personDisplayName({name:'',email:'info@genieculturel.ch'}),'info@genieculturel.ch');

assert.match(D.presenceLiveBody('Marie'),/Marie est en train de le modifier/);
assert.match(D.presenceLiveBody('Marie'),/l’une des deux versions sera écrasée/);
assert.match(D.presenceLiveBody('Marie'),/Attendez que Marie ait publié/);
assert.match(D.presenceLiveBody('Marie'),/contactez Marie/);
assert(!/elle\/il|contactez-la\/le|écrivez-lui/.test(D.presenceLiveBody('Marie')),'présence : nom répété, pas de elle/il');
assert.match(D.presenceInactiveBody('Marie','2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:25:00Z')),/aucune activité depuis 25 min/);
assert.match(D.presenceInactiveBody('Marie','2026-12-12T10:00:00Z',Date.parse('2026-12-12T10:25:00Z')),/Contactez Marie avant/);
assert.match(D.offlineDraftBody('Paul',[{title:'Accueil'}],'2026-12-12T10:00:00Z',{now:Date.parse('2026-12-12T10:03:00Z'),focusBlock:true}),/brouillon non publié sur ce bloc/);
assert.match(D.offlineDraftBody('Paul',[{title:'Accueil'}],'2026-12-12T10:00:00Z',{now:Date.parse('2026-12-12T10:03:00Z'),focusBlock:true}),/dernière modification il y a 3 min/);
assert.match(D.offlineDraftBody('Paul',[{title:'Accueil'}],'2026-12-12T10:00:00Z',{now:Date.parse('2026-12-12T10:03:00Z'),focusBlock:true}),/risquez d’écraser/);
assert.match(D.offlineDraftBody('Paul',[{title:'Accueil'}],'2026-12-12T10:00:00Z',{now:Date.parse('2026-12-12T10:03:00Z'),focusBlock:true}),/Contactez Paul avant/);
assert.match(D.conflictConfirmText('Marie'),/Marie travaille sur ce bloc/);
assert.match(D.conflictConfirmText('Marie'),/Voulez-vous vraiment le modifier maintenant/);

const pub={blocks:[{id:'b1',title:'Accueil',actions:[]},{id:'b2',title:'Examen',actions:[]}]};
const draft={blocks:[{id:'b1',title:'Accueil modifié',actions:[]},{id:'b2',title:'Examen',actions:[]}]};
assert.deepStrictEqual(D.changedBlockIds(pub,draft),['b1']);

const live=D.presenceBannerHtml({user_id:'u1',name:'Marie <b>',email:'marie@exemple.test',last_active:new Date().toISOString()});
assert(live.includes('is-strong')&&live.includes('presence-title')&&live.includes('Ne modifiez pas ce bloc')&&live.includes('mailto:')&&live.includes('presence-contact')&&!live.includes('Écrire à')&&!live.includes('presence-write')&&!live.includes('<b>'),'bannière live : mailto sur contactez, pas de bouton');
assert(live.includes('sera écrasée')&&/contactez[\s\S]*Marie/.test(live),'message + lien contactez');
const grey=D.presenceBannerHtml({user_id:'u1',name:'Marie',email:'marie@exemple.test',last_active:'2026-12-12T10:00:00Z'},{now:Date.parse('2026-12-12T10:25:00Z')});
assert(grey.includes('is-inactive')&&grey.includes('aucune activité depuis 25 min')&&grey.includes('mailto:')&&!grey.includes('Écrire à'),'inactive + contactez mailto');
const off=D.offlineBannerHtml({user_id:'u2',author_name:'Paul',author_email:'paul@exemple.test',changed_block_ids:['b1'],updated_at:'2026-12-12T10:00:00Z'},pub,{now:Date.parse('2026-12-12T10:03:00Z'),meId:'u1',focusBlockId:'b1'});
assert(off.includes('is-strong')&&off.includes('sur ce bloc')&&off.includes('mailto:')&&off.includes('n’est pas encore visible')&&!off.includes('Écrire à'),'avis brouillon fort sans bouton');
assert.strictEqual(D.offlineBannerHtml({user_id:'u1',author_name:'Julien',author_email:'j@ex.test',changed_block_ids:['b1'],updated_at:'2026-12-12T10:00:00Z'},pub,{meId:'u1',focusBlockId:'b1'}),'','pas de bannière pour soi');
const offName=D.offlineBannerHtml({user_id:'u2',author_name:'Génie Culturel',author_email:'info@genieculturel.ch',changed_block_ids:['b1'],updated_at:'2026-12-12T10:00:00Z'},pub,{meId:'u1',focusBlockId:'b1'});
assert(offName.includes('Génie Culturel')&&!offName.includes('info@genieculturel.ch est')&&offName.includes('mailto:'),'affiche le nom membre');

const wip=D.workInProgressHtml([
 {user_id:'u2',author_name:'Paul',author_email:'paul@exemple.test',changed_block_ids:['b1','b2'],updated_at:'2026-12-12T10:00:00Z'},
 {user_id:'u1',author_name:'Moi',author_email:'moi@ex.test',changed_block_ids:[],updated_at:'2026-12-12T10:00:00Z'}
],pub,{meId:'u1',now:Date.parse('2026-12-12T10:03:00Z'),ownChangedBlockIds:['b1']});
assert(wip.includes('brouillon non publié')&&wip.includes('dernière modification il y a 3 min')&&wip.includes('Écrire à Paul')&&wip.includes('mailto:'),'WIP : lien texte Écrire à');
assert(wip.includes('Vous')&&wip.includes('le bloc Accueil')&&wip.includes('pensez à publier')&&!/Écrire à Vous/.test(wip),'WIP Vous : blocs locaux + pensez à publier');
assert.ok(D.writeLink('a@b.c','Marie').includes('Écrire à Marie')&&D.writeLink('a@b.c','Marie').includes('mailto:'));
assert(!wip.includes('presence-write')&&!live.includes('presence-actions'),'aucun gros bouton');

const store={'gc-canevas-equipe-session':JSON.stringify({access_token:'jeton',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3000,user:{id:'u',email:'ed@exemple.test'}})};
let calls=[],answer=()=>[],status=200;
const fetchStub=async(url,opts={})=>{calls.push({url:url.replace(/^https:\/\/[^/]+/,''),method:opts.method||'GET',body:opts.body?JSON.parse(opts.body):undefined});const a=answer();return {ok:status<400,status,json:async()=>a,text:async()=>JSON.stringify(a)};};
const ctx={globalThis:{},fetch:fetchStub,localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}},Blob,setTimeout,WebSocket:undefined};
vm.runInNewContext(read('cloud.js'),ctx);const Cloud=ctx.globalThis.Cloud;
(async()=>{
 assert.strictEqual(await Cloud.draftsAvailable(),true);
 assert(Cloud.isMutatingRequest('/rest/v1/rpc/upsert_scenario_draft','POST'));
 assert.strictEqual(Cloud.isMutatingRequest('/rest/v1/rpc/list_scenario_draft_meta','POST'),false);

 const app=read('app.js'),fn=name=>{const i=app.indexOf(name);assert(i>=0,'introuvable : '+name);let depth=0,j=app.indexOf('{',i),k=j;for(;k<app.length;k++){if(app[k]==='{')depth++;else if(app[k]==='}'&&--depth===0)break;}return app.slice(i,k+1);};
 assert(/personDisplayName/.test(fn('function presenceSelf(')),'présence : personDisplayName');
 assert(/access\?\.profile\|\|null/.test(fn('function presenceSelf(')),'profil réel');
 assert(/computeOwnChangedBlockIds|publishedBaseline|rememberPublished/.test(app),'baseline publiée + blocs locaux');
 assert(/function scenarioPresenceHtml\(\)\{return '';\}/.test(app.replace(/\s+/g,''))||/function scenarioPresenceHtml\(\)\{\s*return '';\s*\}/.test(app),'pas d’avis scénario en tête');
 assert(/m\.user_id===me/.test(fn('function blockPresenceHtml('))&&/seen\.add/.test(fn('function blockPresenceHtml(')),'un avis par personne et par bloc, hors soi');
 assert(/ownChangedBlockIds/.test(app)&&/draft\.wip_publish_hint|pensez à publier/.test(read('drafts.js')+read('i18n/fr.js')),'WIP soi avec blocs + hint');
 assert(/confirmBlockConflict|blockConflictPerson/.test(app),'garde conflit à l’édition');
 assert(/block-conflict-dialog/.test(app+read('index.html'))&&(/Modifier quand même|dialog\.block_conflict_force|draft\.conflict_force/.test(app+read('index.html')+read('i18n/fr.js'))),'dialogue Attendre / Modifier quand même');
 assert(/async function mutateEditor/.test(app)&&/confirmBlockConflict/.test(fn('async function mutateEditor(')),'mutateEditor attend la confirmation');
 assert(/is-strong|WARNING_TITLE|draft\.warning_title|Ne modifiez pas ce bloc/.test(read('drafts.js')+read('style.css')+read('i18n/fr.js')),'style d’alerte fort');
 assert(read('style.css').includes('presence-contact')&&read('style.css').includes('is-strong')&&!read('style.css').includes('presence-write'),'CSS lien mailto, plus de bouton');
 const idx=read('index.html');
 for(const id of ['block-conflict-dialog','block-conflict-wait','block-conflict-force','block-conflict-text','draft-remind-dialog'])assert(idx.includes('id="'+id+'"'),'#'+id);
 assert(/i18n-de-\d+/.test(idx),'cache-buster i18n-de-N');
 assert(/i18n-de-\d+/.test(read('access.js')),'access.js cache i18n-de-N');
 assert(/translate="no"/.test(idx)&&/notranslate/.test(idx),'anti auto-traduction');
 assert(/>v\.1\.3</.test(idx),'version discrète v.1.3');
 assert(typeof Cloud.removeDraft==='function');
 // Repli archives : removeDraft tente p_reason
 const removeSrc=read('cloud.js');
 assert(/p_reason/.test(removeSrc)&&/draftArchiveOn/.test(removeSrc),'removeDraft avec repli p_reason');
 console.log('PASS : nom membre, mailto contactez, WIP seul en tête, blocs soi, sans bouton, v.1.3, anti-traduction.');
})().catch(e=>{console.error(e);process.exit(1);});
