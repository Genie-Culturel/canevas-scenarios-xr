// Vérifie les suppressions (scénarios, accès), la limite de 200 Mo et le retrait de access-config.json.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const core=require('./access.js');
const MB=1024*1024;

// 1. Droits (même règle que la base) : suppression d'un accès
const admin={id:'a',email:'admin@exemple.test',role:'admin',active:true,scenarioRefs:[]};
const sah={id:'s1',email:'sah@exemple.test',role:'site-admin',siteId:'hvs-ltt',active:true,scenarioRefs:[]};
const sar={id:'s2',email:'sar@exemple.test',role:'site-admin',siteId:'hearc-sante',active:true,scenarioRefs:[]};
const ed={id:'e',email:'ed@exemple.test',role:'editor',siteId:'hvs-ltt',active:true,scenarioRefs:[]};
const rd={id:'r',email:'rd@exemple.test',role:'reader',siteId:'hvs-ltt',active:true,scenarioRefs:[]};
const edOther={...ed,id:'e2',email:'ed2@exemple.test',siteId:'hearc-sante'};
const waiting={id:'w',email:'wait@exemple.test',role:null,waiting:true,active:true,scenarioRefs:[]};
const can=(a,t)=>core.canDeleteMember(a,t);
for(const t of [sah,sar,ed,rd,edOther,waiting])assert(can(admin,t),'Super admin supprime '+t.email);
assert(!can(admin,admin),'pas soi-même (Super admin)');
assert(!core.canDeleteMember({...admin,id:'autre'},{...admin,id:'b'},'admin@exemple.test'),'pas sa propre adresse');
assert(can(sah,ed)&&can(sah,rd),'administrateur de site : éditeur et lecteur de son site');
assert(!can(sah,edOther)&&!can(sah,sar)&&!can(sah,admin)&&!can(sah,sah)&&!can(sah,waiting),'administrateur de site : jamais un autre site, un administrateur, lui-même ni un compte en attente');
assert(!can(ed,rd)&&!can(rd,ed)&&!can({...admin,active:false},ed),'éditeur, lecteur ou accès inactif : jamais');
// Suppression d'un scénario : Super admin partout, administrateur du site du scénario, personne d'autre
assert(core.canDeleteScenario(admin,'hvs-ltt')&&core.canDeleteScenario(admin,'hearc-sante'),'Super admin : tous les sites');
assert(core.canDeleteScenario(sah,'hvs-ltt')&&!core.canDeleteScenario(sah,'hearc-sante'),'administrateur de site : son site seulement');
assert(!core.canDeleteScenario(ed,'hvs-ltt')&&!core.canDeleteScenario(rd,'hvs-ltt')&&!core.canDeleteScenario({...sah,active:false},'hvs-ltt'),'éditeur, lecteur, inactif : jamais');
assert(!core.canDeleteScenario({...sah,siteId:''},''),'administrateur sans site : jamais');

// 2. Client Supabase : limite 200 Mo, ordre fichiers puis scénario, refus explicites
const store={'gc-canevas-equipe-session':JSON.stringify({access_token:'jeton',refresh_token:'r',expires_at:Math.floor(Date.now()/1000)+3000,user:{id:'u',email:'admin@exemple.test'}})};
let calls=[],answers=[];
const fetchStub=async(url,opts={})=>{calls.push({url,method:opts.method||'GET',body:opts.body});const a=answers.shift()??[];return {ok:true,status:200,json:async()=>a,text:async()=>JSON.stringify(a),blob:async()=>a};};
const ctx={globalThis:{},fetch:fetchStub,localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}},Blob,setTimeout};
vm.runInNewContext(read('i18n/fr.js'),ctx);
vm.runInNewContext(read('cloud.js'),ctx);const Cloud=ctx.globalThis.Cloud;
assert.strictEqual(Cloud.MAX_FILE,200*MB,'limite côté site : 200 Mo');
(async()=>{
 answers=[[{storage_path:'sc-1/m1-a.png'}],[{id:'x',name:'orphelin.png'},{id:null,name:'sous-dossier'}],[{name:'sc-1/m1-a.png'}],[{id:'sc-1'}]];
 const removed=await Cloud.deleteScenario('sc-1','sc-1');
 assert.strictEqual(removed,2,'fichier indexé + fichier orphelin du dossier');
 const seq=calls.map(c=>c.method+' '+c.url.replace(/^https:\/\/[^/]+/,''));
 assert(seq[0].startsWith('GET /rest/v1/scenario_media')&&seq[1].startsWith('POST /storage/v1/object/list/scenario-media'),'médias recensés avant suppression');
 assert(seq[2]==='DELETE /storage/v1/object/scenario-media'&&JSON.parse(calls[2].body).prefixes.join()==='sc-1/m1-a.png,sc-1/orphelin.png','fichiers supprimés par l’API Storage');
 assert(seq[3].startsWith('DELETE /rest/v1/scenarios?select=id&id=eq.sc-1'),'scénario supprimé après ses fichiers');
 // refus par la base : 0 ligne supprimée alors que le scénario existe encore
 calls=[];answers=[[],[],[],[{id:'sc-2'}]];
 await assert.rejects(()=>Cloud.deleteScenario('sc-2','sc-2'),/Suppression refusée/,'refus explicite');
 // déjà supprimé par quelqu'un d'autre : pas d'erreur
 answers=[[],[],[],[]];await Cloud.deleteScenario('sc-3','sc-3');
 answers=[[]];await assert.rejects(()=>Cloud.deleteMember('m-1'),/Suppression refusée/,'accès : refus si 0 ligne supprimée');
 calls=[];answers=[[{id:'m-1'}]];await Cloud.deleteMember('m-1');assert(calls[0].method==='DELETE'&&calls[0].url.includes('/rest/v1/member_access?select=id&id=eq.m-1'));

 // 3. Interface : boutons et confirmations en français avant chaque suppression
 const html=read('index.html'),app=read('app.js'),access=read('access.js');
 assert(html.includes('id="delete-scenario"')&&html.includes('Supprimer ce scénario'),'bouton scénario');
 assert(/confirm\('Supprimer définitivement « '[\s\S]*?irréversible/.test(app)&&app.includes('Cloud.deleteScenario(id,fileName(String(id)))'),'confirmation scénario puis suppression base + fichiers');
 assert(/putCachedScenarios\(\[\],\[id\]\)/.test(app),'copie locale IndexedDB supprimée');
 assert((/confirm\('Supprimer définitivement l’accès de/.test(access)||access.includes("t('access.delete_confirm'")||access.includes('t("access.delete_confirm"'))&&access.includes('Cloud.deleteMember(id)')&&(access.includes('Supprimer cet accès')||access.includes("t('access.delete_access')")||access.includes('t("access.delete_access")')),'bouton et confirmation accès');
 assert(app.includes('gone.push(item.id)')&&app.includes('delete cloudState[item.id]'),'scénario supprimé ailleurs retiré à la synchronisation, sans ressusciter');
 assert(!app.includes('50 Mo par fichier')&&app.includes('Cloud.MAX_FILE/1048576'),'message de limite basé sur 200 Mo');

 // 4. Base : migration (limite, politiques, garde-fous)
 const sql=read('supabase/migrations/20261207140000_suppressions_et_limite_200mo.sql');
 for(const s of ['file_size_limit = 209715200','create policy "Rôle : supprimer un scénario de son périmètre"','can_delete_scenario(site_id)','role = \'site-admin\' and a.site_id <> \'\' and a.site_id = p_site','on storage.objects for delete','private.can_delete_media_path(name)','drop policy "Accès : supprimer (Super admin)"','role in (\'editor\',\'reader\')','Vous ne pouvez pas supprimer votre propre accès.','Conservez au moins un accès Super admin actif.','member_access_after_delete','delete from auth.users','revoke all on function private.can_delete_scenario'])assert(sql.includes(s),'migration : '+s);
 assert(!/delete from storage\.objects/i.test(sql),'jamais de suppression de fichiers par SQL');
 assert(!sql.includes('service_role')&&!/service[_-]?key/i.test(read('cloud.js')),'aucune clé de service côté client');

 // 5. access-config.json supprimé, plus aucune référence
 assert(!fs.existsSync(__dirname+'/access-config.json'),'access-config.json supprimé');
 for(const f of fs.readdirSync(__dirname).filter(f=>/\.(js|cjs|html|json)$/.test(f)&&f!=='verify-deletions.cjs'&&f!=='verify-email-login.cjs'))assert(!read(f).includes('access-config.json'),'référence restante dans '+f);
 assert(!/50 Mo/.test(read('README.md')),'README : plus de limite à 50 Mo');
 console.log('PASS : suppression des accès et des scénarios (droits par rôle et par site, soi-même et dernier Super admin protégés, fichiers puis scénario, copie locale), limite de 200 Mo, aucune clé de service côté client, access-config.json supprimé.');
})().catch(e=>{console.error(e);process.exit(1);});
