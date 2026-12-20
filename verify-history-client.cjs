// Vérifie la partie client de « Publier / Historique » : appels à la base (simulée), différences lisibles,
// dates en heure de Zurich, retombée sur l'ancien enregistrement si la table/RPC n'existe pas, brouillon local,
// conflit, restauration, droits des lecteurs et avertissement avant de quitter.
// La base elle-même (RLS, atomicité, élagage à 30) est vérifiée par verify-history-sql.cjs (vrai PostgreSQL).
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const H=require('./history.js');

// 1. Dates en heure de Zurich (hiver et été)
assert.strictEqual(H.TZ,'Europe/Zurich');
assert.strictEqual(H.formatDate('2026-12-07T11:00:00Z'),'07.12.2026 12:00','hiver : UTC+1');
assert.strictEqual(H.formatDate('2026-07-01T10:00:00Z'),'01.07.2026 12:00','été : UTC+2');
assert.strictEqual(H.formatDate('n’importe quoi'),'');
assert.strictEqual(H.KEEP,30,'30 versions conservées');

// 2. Différences lisibles
const base={format:1,version:1,updatedAt:'a',scenarioInfo:{scenarioTitle:'Chute',objectives:'A',physicalMaterials:[{id:'m',title:'Lit'}]},situation:{room:'Chambre 1',media:[]},blocks:[{id:'b1',title:'Accueil',actions:[]},{id:'b2',title:'Examen'}],characters:[{id:'c1',title:'Enfant'}]};
const next=JSON.parse(JSON.stringify(base));
next.updatedAt='b';next.scenarioInfo.scenarioTitle='Chute à domicile';next.scenarioInfo.physicalMaterials[0].media=[];next.blocks=[next.blocks[0],{id:'b3',title:'Sortie'}];next.situation.room='<img src=x onerror=alert(1)>';
const d=H.diffScenarios(base,next);
assert(d.some(c=>c.kind==='modifié'&&c.path.includes('Nom du scénario')&&c.before==='Chute'&&c.after==='Chute à domicile'),'champ modifié avec avant/après');
assert(d.some(c=>c.kind==='ajouté'&&c.name==='Sortie')&&d.some(c=>c.kind==='retiré'&&c.name==='Examen'),'bloc ajouté et retiré par identifiant');
assert(!d.some(c=>c.path.includes('Médias')),'vide ≙ absent : pas de faux changement');
assert(!d.some(c=>JSON.stringify(c.path).includes('updatedAt')||c.path.includes('UpdatedAt')),'date technique ignorée');
assert.deepStrictEqual(H.diffScenarios(base,JSON.parse(JSON.stringify(base))),[],'documents identiques : aucune différence');
assert(/aucune différence/i.test(H.renderDiff([])),'message quand rien ne change');
const html=H.renderDiff(d);
assert(!html.includes('<img src=x')&&html.includes('&lt;img'),'contenu échappé (pas d’injection HTML)');
assert(html.indexOf('Fiche scénario')<html.indexOf('Scène et personnages')&&html.indexOf('Scène et personnages')<html.indexOf('Objectifs et actions'),'sections dans l’ordre du canevas');

// 3. Liste des versions
const vers=[{version_no:3,created_at:'2026-12-07T11:00:00Z',author_name:'Marie <b>',comment:'Titre',is_restore:false},{version_no:2,created_at:'2026-12-03T10:00:00Z',author_name:'',comment:'',is_restore:true,restored_from:1},{version_no:1,created_at:'2026-11-20T14:30:00Z',author_name:'Julien',comment:'Initiale'}];
const list=H.renderVersionList(vers,{selected:2});
assert.strictEqual((list.match(/data-history-version=/g)||[]).length,3);
assert(list.indexOf('Version actuelle')<list.indexOf('data-history-version="2"'),'« Version actuelle » sur la plus récente seulement');
assert((list.match(/Version actuelle/g)||[]).length===1);
assert(!list.includes('<b>')&&list.includes('Marie &lt;b&gt;'),'auteur échappé');
assert(/Auteur inconnu/.test(list)&&/Sans commentaire/.test(list),'auteur/commentaire manquants gérés');
assert(/restaur/i.test(H.versionLine(vers[1])),'une restauration est signalée');
assert(list.includes('12:00')&&list.includes('07.12.2026'),'dates affichées en heure de Zurich');

// 4. Conflit
assert.strictEqual(H.outcome({ok:true}),'ok');assert.strictEqual(H.outcome({ok:false,conflict:true}),'conflict');assert.strictEqual(H.outcome(null),'error');assert.strictEqual(H.outcome({}),'error');
const ct=H.conflictText({conflict:true,current_author:'Marie Dupont',current_at:'2026-12-07T11:00:00Z',current_version_no:4,current_comment:'Correction'});
assert(ct.includes('Marie Dupont')&&ct.includes('12:00')&&ct.includes('n° 4')&&ct.includes('Correction'),'le conflit dit qui, quand et quoi');

// 5. Client Supabase (cloud.js) avec fetch simulé
const store={'gc-canevas-equipe-session':JSON.stringify({access_token:'jeton',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3000,user:{id:'u',email:'ed@exemple.test'}})};
let calls=[],answer=()=>[],status=200;
const fetchStub=async(url,opts={})=>{calls.push({url:url.replace(/^https:\/\/[^/]+/,''),method:opts.method||'GET',body:opts.body?JSON.parse(opts.body):undefined});const a=answer();return {ok:status<400,status,json:async()=>a,text:async()=>JSON.stringify(a)};};
const ctx={globalThis:{},fetch:fetchStub,localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}},Blob,setTimeout};
vm.runInNewContext(read('cloud.js'),ctx);const Cloud=ctx.globalThis.Cloud;
(async()=>{
 answer=()=>({ok:true,version:5,version_no:7});
 const r=await Cloud.publishScenario('sc-1',{a:1},4,'Mon commentaire');
 assert.strictEqual(r.version_no,7);
 assert.deepStrictEqual(calls[0],{url:'/rest/v1/rpc/publish_scenario',method:'POST',body:{p_id:'sc-1',p_data:{a:1},p_base_version:4,p_comment:'Mon commentaire'}},'publication : un seul appel RPC, avec la version de base');
 calls=[];await Cloud.publishScenario('sc-2',{},undefined,undefined);
 assert.strictEqual(calls[0].body.p_base_version,null,'création : pas de version de base');assert.strictEqual(calls[0].body.p_comment,'');
 calls=[];await Cloud.restoreVersion('sc-1',3,9,'');
 assert.deepStrictEqual(calls[0],{url:'/rest/v1/rpc/restore_scenario_version',method:'POST',body:{p_id:'sc-1',p_version_no:3,p_base_version:9,p_comment:''}},'restauration : RPC dédiée');
 calls=[];answer=()=>[{version_no:2}];await Cloud.listVersions('sc/1');
 assert(calls[0].method==='GET'&&calls[0].url.includes('scenario_versions')&&calls[0].url.includes('order=version_no.desc')&&calls[0].url.includes('scenario_id=eq.sc%2F1'),'liste : lecture seule, de la plus récente à la plus ancienne');
 assert(!/select=\*/.test(calls[0].url)&&!calls[0].url.includes('data'),'la liste ne télécharge pas le contenu des versions');
 calls=[];answer=()=>[{version_no:2,data:{}}];assert.strictEqual((await Cloud.fetchVersion('sc-1',2)).version_no,2);assert(calls[0].url.includes('version_no=eq.2'));
 answer=()=>[];assert.strictEqual(await Cloud.fetchVersion('sc-1',99),null,'version inconnue : null');
 // Détection : table absente -> faux (le canevas retombe sur l'ancien enregistrement)
 status=404;answer=()=>({code:'42P01',message:'relation does not exist'});assert.strictEqual(await Cloud.historyAvailable(),false,'table absente : historique indisponible');
 status=200;answer=()=>[];assert.strictEqual(await Cloud.historyAvailable(),true,'table présente : historique disponible');
 status=200;ctx.fetch=async()=>{throw new TypeError('Failed to fetch');};
 // hors ligne : l'erreur est relayée (le canevas garde la dernière détection connue)
 const ctx2={globalThis:{},fetch:async()=>{throw new TypeError('Failed to fetch');},localStorage:ctx.localStorage,Blob,setTimeout};vm.runInNewContext(read('cloud.js'),ctx2);
 await assert.rejects(()=>ctx2.globalThis.Cloud.historyAvailable(),e=>e.offline===true,'hors ligne ≠ table absente');
 assert(!read('cloud.js').includes('service_role'),'aucune clé de service côté client');

 // 6. Canevas (app.js) : brouillon, publication, conflit, restauration, lecteurs, quitter la page
 const app=read('app.js'),fn=name=>{const i=app.indexOf(name);assert(i>=0,'introuvable : '+name);let depth=0,j=app.indexOf('{',i),k=j;for(;k<app.length;k++){if(app[k]==='{')depth++;else if(app[k]==='}'&&--depth===0)break;}return app.slice(i,k+1);};
 const markDirty=fn('function markDirty()'),save=fn('async function save(force)'),cloudPush=fn('async function cloudPush('),sync=fn('async function cloudSync('),publish=fn('async function publishActive('),discard=fn('async function discardDraft('),restore=fn('async function restoreHistoryVersion('),bar=fn('function renderPublishBar('),detect=fn('async function detectHistory('),openPub=fn('async function openPublishDialog(');
 // brouillon : l'édition d'un scénario publié ne part plus vers la base
 assert(/historyOn&&cloudState\[activeScenarioId\]/.test(markDirty)&&markDirty.includes('draft=true'),'modifier marque un brouillon');
 assert(/draftMode=historyOn&&!!cloudState\[id\]/.test(save)&&/if\(draftMode\)await persistCloudState\(\);else if\(shared\)try\{await cloudPush/.test(save),'brouillon : enregistrement local seulement (pas de cloudPush)');
 assert(/if\(historyOn&&cloudState\[id\]\)return;/.test(cloudPush),'garde-fou : cloudPush n’écrase jamais un scénario publié en mode historique');
 assert(/publishRpc\(id,snapshot,null,/.test(cloudPush),'création d’un scénario : publiée comme version n° 1');
 assert(/known\?\.draft\)remoteAhead\.set/.test(sync)&&/known&&r\.version===known\.version\)\{remoteAhead\.delete\(item\.id\);if\(dirty&&!historyOn\)pushes/.test(sync),'synchro : un brouillon n’est ni envoyé ni écrasé par la version d’un collègue');
 assert(/historyOn\?\(!known&&!pristine\(item\)\)/.test(sync),'synchro : pas de copie de conflit parasite pour un brouillon');
 // publication
 assert(/publishRpc\(id,doc,overwriteBase\?\?known\.version,comment\)/.test(publish),'publication avec la version de base du brouillon');
 assert(/out==='conflict'\)\{[^}]*showConflict/.test(publish),'conflit détecté : dialogue, rien n’est écrasé');
 assert(/(Votre brouillon est conservé|publish\.fail_toast)/.test(publish)&&!/delete cloudState\[id\]/.test(publish),'échec de publication : brouillon conservé');
 assert(/res\.missing/.test(publish)&&/cloudPush\(id,doc\)/.test(publish),'table/RPC absente : repli sur l’ancien enregistrement');
 assert(/validate\(doc\)/.test(publish)&&/uploadPendingMedia\(id,doc\)/.test(publish),'validation puis envoi des fichiers avant la publication');
 assert(/status===404\|\|e\.code==='PGRST202'/.test(app)&&/historyOn=false/.test(fn('async function publishRpc(')),'RPC introuvable : historique désactivé sans erreur');
 assert(/p_base_version|publishScenario/.test(read('cloud.js')));
 // annulation / restauration
 assert(/confirm\(/.test(discard)&&/(discard\.confirm)/.test(discard)&&/access\?\.isReader\?\.\(\)/.test(discard),'annulation : confirmation, interdite aux lecteurs');
 assert(/invalidateServerDraftFlush|serverDraftGen/.test(app),'abandon invalide un flush concurrent');
 assert(/Cloud\.restoreVersion\(id,no,current\.version/.test(restore)&&/confirm\(/.test(restore)&&/(NOUVELLE version|history\.restore_confirm)/.test(restore)&&/access\?\.isReader\?\.\(\)/.test(restore),'restauration : nouvelle version, confirmée, interdite aux lecteurs');
 assert(!/Cloud\.delete|DELETE|deleteScenario|deleteVersion/.test(restore+publish+discard),'aucune suppression côté client');
 assert(/isReader\?\.\(\)\|\|!draft|reader/.test(bar)&&/pub\.hidden=!\(draft&&!reader\)/.test(bar)&&/dis\.hidden=!\(draft&&!reader\)/.test(bar),'lecteurs : ni Publier ni Annuler');
 assert(/access\?\.isReader\?\.\(\)\)return;/.test(openPub),'ouverture de la publication refusée aux lecteurs');
 assert(/!latest/.test(app)&&/canRestore=!access\?\.isReader\?\.\(\)&&!latest/.test(app),'lecteurs : consultation seule de l’historique');
 // détection et repli
 assert(/historyOn=false;if\(!cloudOn\(\)\|\|!globalThis\.GCHistory\)return;/.test(detect),'sans connexion ou sans history.js : ancien comportement');
 assert(/localStorage\.getItem\('gc-xr-history-v1'\)/.test(detect),'hors ligne : dernière détection connue');
 assert(/renderPublishBar\(\)/.test(fn('function renderScenarioPicker'))&&/bar\.hidden=!show/.test(bar)&&/show=historyOn&&cloudOn\(\)/.test(bar),'barre et Historique masqués sans historique');
 // quitter la page / se déconnecter / import
 assert(/beforeunload',e=>\{if\(pending\|\|saving\|\|saveFailed\|\|hasUnpublished\(\)\)/.test(app),'avertissement avant de quitter avec des modifications non publiées');
 assert(/save\(true\)/.test(app),'import d’un dossier : enregistré même sans modification manuelle');
 assert(/modifications non publiées : elles seront perdues/.test(app),'déconnexion : avertissement sur les brouillons');
 // séparation avec la relecture et validation
 assert(!/workflow/i.test(publish+discard+restore),'la publication ne touche pas au workflow de relecture');
 // chargement
 const idx=read('index.html');
 for(const id of ['publish-bar','publish-open','discard-draft','history-open','publish-dialog','publish-comment','publish-confirm','conflict-dialog','conflict-view','conflict-overwrite','conflict-keep','history-dialog','history-list','history-view'])assert(idx.includes('id="'+id+'"'),'index.html : #'+id);
 assert(/Modifications non publiées|Publier les modifications|Annuler mes modifications|Historique/.test(idx)&&idx.includes('history.js'),'index.html : textes français et history.js chargé');
 assert(idx.indexOf('history.js')<idx.indexOf('access.js'),'history.js chargé avant access.js (qui charge app.js)');
 console.log('PASS : publication et historique (client) — brouillon local, publication en une fois, conflit sans écrasement, restauration en nouvelle version, lecteurs en consultation, repli sans table/RPC, dates en heure de Zurich.');
})().catch(e=>{console.error(e);process.exit(1);});
