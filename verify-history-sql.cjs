// Vérifie la migration « historique et publication » sur un vrai PostgreSQL (PGlite) :
// toutes les migrations du dépôt sont rejouées dans l'ordre, avec un schéma auth/storage minimal à la place de Supabase.
// Contrôle : publication atomique, conflit, droits par rôle (RLS), restauration, élagage à 30, écriture directe interdite, version initiale.
// Nécessite @electric-sql/pglite (npm install --no-save @electric-sql/pglite) ; sans lui, le test est ignoré avec un message.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
let PGlite;
for(const p of ['@electric-sql/pglite',process.env.PGLITE_PATH,'/workspace/csx-test/pg/node_modules/@electric-sql/pglite'].filter(Boolean)){try{({PGlite}=require(p));break;}catch{}}
if(!PGlite){console.log('SKIP : @electric-sql/pglite introuvable (npm install --no-save @electric-sql/pglite) — test SQL ignoré.');process.exit(0);}
const dir=path.join(__dirname,'supabase/migrations/'),files=fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();
const HIST=files.find(f=>/historique_publication/.test(f));
assert(HIST,'migration historique_publication présente');
const PRELUDE=`
 create role anon nologin; create role authenticated nologin; create role service_role nologin;
 create schema auth; create schema storage;
 create table auth.users(id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz default now(), raw_user_meta_data jsonb default '{}');
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner_id text);
 alter table storage.objects enable row level security;
 grant usage on schema auth, storage to authenticated, anon;`;
const U={admin:'00000000-0000-0000-0000-0000000000a1',sa:'00000000-0000-0000-0000-0000000000a2',ed:'00000000-0000-0000-0000-0000000000a3',ed2:'00000000-0000-0000-0000-0000000000a4',rd:'00000000-0000-0000-0000-0000000000a5',out:'00000000-0000-0000-0000-0000000000a6',pend:'00000000-0000-0000-0000-0000000000a7'};
const EMAIL={admin:'info@genieculturel.ch',sa:'sa@hearc.test',ed:'ed@hearc.test',ed2:'ed2@hvs.test',rd:'rd@hearc.test',out:'dehors@exemple.test',pend:'attente@exemple.test'};
async function users(db){
 for(const k of Object.keys(U))await db.query('insert into auth.users(id,email) values($1,$2)',[U[k],EMAIL[k]]);
 // L'inscription (trigger sur auth.users) crée déjà une ligne « en attente » : on lui attribue le rôle.
 const m=(k,name,role,site,refs)=>db.query('insert into public.member_access(email,name,role,site_id,scenario_refs) values($1,$2,$3,$4,$5) on conflict (email) do update set name=excluded.name,role=excluded.role,site_id=excluded.site_id,scenario_refs=excluded.scenario_refs',[EMAIL[k],name,role,site,refs]);
 await m('sa','Marie Dupont','site-admin','hearc-sante',[]);await m('ed','Paul Martin','editor','hearc-sante',['HEARC-SIMIA-SCN-001']);
 await m('ed2','Anne Voisin','editor','hvs-ltt',['LTT-SCN-001']);await m('rd','Rita Lecteur','reader','hearc-sante',['HEARC-SIMIA-SCN-001']);await m('pend','',null,'',[]);
}
const doc=(title,extra={})=>({format:'gc-ltt-scenario',situation:{title,media:[]},scenarioInfo:{reference:'HEARC-SIMIA-SCN-001',siteId:'hearc-sante'},...extra});
const as=async(db,k,fn)=>{await db.query("select set_config('request.jwt.claim.sub',$1,false)",[U[k]]);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub','',false)");}};
const rpc=(db,k,fn,args)=>as(db,k,async()=>(await db.query(`select public.${fn}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as r`,args)).rows[0].r);
const denied=async(p,msg)=>{try{await p;}catch(e){if(process.env.VERBOSE)console.log('  refus attendu —',msg,':',e.message);assert(e.code==='42501'||/permission denied|row-level security|non autoris/i.test(e.message),msg+' ('+e.message+')');return;}assert.fail(msg+' : aurait dû être refusé');};
const count=async(db,sql,args=[])=>Number((await db.query(sql,args)).rows[0].n);
(async()=>{
 // ---- Migration appliquée sur une base qui contient déjà des scénarios : version initiale ----
 const old=new PGlite();await old.exec(PRELUDE);
 for(const f of files.filter(f=>f!==HIST))await old.exec(fs.readFileSync(dir+f,'utf8'));
 await old.query('insert into auth.users(id,email) values($1,$2)',[U.admin,EMAIL.admin]);
 await old.query("select set_config('request.jwt.claim.sub',$1,false)",[U.admin]);
 await old.query("insert into public.scenarios(id,data) values('seed-1',$1),('seed-2',$2)",[JSON.stringify(doc('Un',{situation:{title:'Un',media:[{id:'m1',type:'image/png',name:'a.png',storagePath:'seed-1/m1-a.png',size:12}]}})),JSON.stringify(doc('Deux'))]);
 await old.exec(fs.readFileSync(dir+HIST,'utf8'));
 const seeded=(await old.query('select scenario_id,version_no,scenario_version,comment,author_name,jsonb_array_length(media) as nm from public.scenario_versions order by scenario_id')).rows;
 assert.equal(seeded.length,2,'une version initiale par scénario existant');
 assert(seeded.every(v=>v.version_no===1&&v.scenario_version===1&&/initiale/i.test(v.comment)),'version initiale n° 1, commentaire explicite');
 assert.equal(seeded[0].author_name,'Génie Culturel','auteur retrouvé depuis l’accès de la dernière modification');
 assert.equal(seeded[0].nm,1,'liste des médias résumée dans l’instantané');
 await old.close();

 // ---- Base complète ----
 const db=new PGlite();await db.exec(PRELUDE);for(const f of files)await db.exec(fs.readFileSync(dir+f,'utf8'));await users(db);
 // 1. Création = version 1 ; publication = version 2 ; commentaire et auteur enregistrés
 let r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Départ')),null,'Création']);
 assert(r.ok&&r.version===1&&r.version_no===1,'création : version 1');
 r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Deuxième')),1,'  Titre corrigé  ']);
 assert(r.ok&&r.version===2&&r.version_no===2,'publication : version 2');
 let v=(await db.query("select * from public.scenario_versions where scenario_id='sc-1' order by version_no")).rows;
 assert.equal(v.length,2,'une seule version par publication');
 assert.equal(v[1].comment,'Titre corrigé','commentaire nettoyé');assert.equal(v[1].author_name,'Marie Dupont','auteur = nom de l’accès');assert.equal(v[1].author_id,U.sa);
 assert.equal(v[1].data.situation.title,'Deuxième','instantané du contenu');assert.equal(v[1].is_restore,false);
 assert.equal((await db.query("select data->'situation'->>'title' as t from public.scenarios where id='sc-1'")).rows[0].t,'Deuxième','scénario mis à jour');
 // 2. Atomicité : une écriture refusée ne laisse aucune version
 const before=await count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1'");
 await denied(rpc(db,'ed','publish_scenario',['sc-1',JSON.stringify(doc('Détourné',{scenarioInfo:{reference:'AUTRE-REF-001',siteId:'hvs-ltt'}})),2,'hors périmètre']),'un éditeur ne sort pas le scénario de son périmètre (nouvelle référence/site)');
 assert.equal(await count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1'"),before,'refus = aucune version (atomique)');
 assert.equal((await db.query("select version from public.scenarios where id='sc-1'")).rows[0].version,2,'refus = scénario inchangé');
 // 3. Conflit : base périmée, rien n'est écrasé
 r=await rpc(db,'ed','publish_scenario',['sc-1',JSON.stringify(doc('Version de Paul')),2,'Paul']);assert(r.ok&&r.version===3,'éditeur autorisé publie');
 r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Version de Marie')),2,'Marie']);
 assert(r.ok===false&&r.conflict===true&&r.current_version===3,'conflit détecté sur la version de base');
 assert.equal(r.current_author,'Paul Martin','conflit : auteur de la version publiée entre-temps');assert.equal(r.current_comment,'Paul');
 assert.equal((await db.query("select data->'situation'->>'title' as t from public.scenarios where id='sc-1'")).rows[0].t,'Version de Paul','conflit : rien écrasé');
 assert.equal(await count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1'"),3,'conflit : aucune version créée');
 r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Version de Marie')),3,'Écrase volontairement']);assert(r.ok&&r.version===4,'écraser = republier sur la version actuelle');
 assert.equal(await count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1' and data->'situation'->>'title'='Version de Paul'"),1,'la version de l’autre personne reste dans l’historique');
 r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Création en double')),null,'']);assert(r.ok===false&&r.conflict===true,'créer un identifiant existant = conflit');
 // 4. Droits (mêmes règles que la table scenarios)
 await denied(rpc(db,'rd','publish_scenario',['sc-1',JSON.stringify(doc('Lecteur')),4,'']),'un lecteur ne publie pas');
 await denied(rpc(db,'ed2','publish_scenario',['sc-1',JSON.stringify(doc('Autre site')),4,'']),'un éditeur d’un autre site ne publie pas');
 await denied(rpc(db,'out','publish_scenario',['sc-1',JSON.stringify(doc('Inconnu')),4,'']),'une personne sans accès ne publie pas');
 await denied(rpc(db,'pend','publish_scenario',['sc-1',JSON.stringify(doc('Attente')),4,'']),'un compte en attente ne publie pas');
 await assert.rejects(db.query("select public.publish_scenario('sc-1','{}'::jsonb,4,'')"),/Connexion requise/,'sans connexion, aucune publication');
 await denied(rpc(db,'ed2','publish_scenario',['sc-hvs',JSON.stringify(doc('Création hors périmètre')),null,'']),'création hors du périmètre refusée');
 assert.equal(await count(db,"select count(*) n from public.scenarios where id='sc-hvs'"),0,'création refusée = aucune ligne');
 // 5. Lecture de l'historique : mêmes personnes que le scénario
 const readable=async k=>as(db,k,async()=>count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1'"));
 for(const k of ['admin','sa','ed','rd'])assert.equal(await readable(k),4,k+' lit l’historique');
 for(const k of ['ed2','out','pend'])assert.equal(await readable(k),0,k+' ne voit pas l’historique d’un scénario inaccessible');
 // 6. Aucune écriture directe sur les versions
 await denied(as(db,'admin',()=>db.query("insert into public.scenario_versions(scenario_id,version_no,scenario_version,data) values('sc-1',99,1,'{}')")),'insert direct refusé');
 await denied(as(db,'admin',()=>db.query("update public.scenario_versions set comment='x' where scenario_id='sc-1'")),'update direct refusé');
 await denied(as(db,'admin',()=>db.query("delete from public.scenario_versions where scenario_id='sc-1'")),'delete direct refusé');
 await denied(db.query("update public.scenario_versions set comment='x'"),'même le propriétaire ne modifie pas une version publiée');
 // 7. Écriture directe de scenarios (ancien onglet) : pas de version, mais la version du scénario avance => conflit à la publication
 await as(db,'ed',()=>db.query("update public.scenarios set data=$1 where id='sc-1'",[JSON.stringify(doc('Écriture directe'))]));
 assert.equal(await count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1'"),4,'écriture directe : pas de version (hors publication)');
 r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Après direct')),4,'']);assert(r.conflict===true&&r.current_version===5,'écriture directe détectée comme conflit');
 // 8. Restauration = nouvelle version, rien de supprimé
 const n0=await count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1'");
 r=await rpc(db,'ed','restore_scenario_version',['sc-1',1,5,'']);assert(r.ok&&r.version===6,'restauration publiée');
 v=(await db.query("select * from public.scenario_versions where scenario_id='sc-1' order by version_no desc limit 1")).rows[0];
 assert(v.is_restore===true&&v.restored_from===1&&/Restauration de la version n° 1/.test(v.comment),'restauration marquée dans l’historique');
 assert.equal(v.data.situation.title,'Départ','restauration : contenu de la version 1');assert.ok(v.data.updatedAt,'restauration : date de mise à jour renouvelée');
 assert.equal(await count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1'"),n0+1,'restauration : une version ajoutée, aucune supprimée');
 assert.equal((await db.query("select data->'situation'->>'title' as t from public.scenarios where id='sc-1'")).rows[0].t,'Départ','restauration : scénario revenu au contenu de la version 1');
 await denied(rpc(db,'rd','restore_scenario_version',['sc-1',2,6,'']),'un lecteur ne restaure pas');
 await assert.rejects(rpc(db,'ed2','restore_scenario_version',['sc-1',2,6,'']),/introuvable/i,'un éditeur d’un autre site ne voit même pas les versions à restaurer');
 await assert.rejects(rpc(db,'ed','restore_scenario_version',['sc-1',999,6,'']),/introuvable/i,'version inexistante');
 r=await rpc(db,'ed','restore_scenario_version',['sc-1',2,5,'']);assert(r.conflict===true,'restauration : conflit si la version de base est périmée');
 // 9. Médias : liste résumée dans la version, sans fichiers
 r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Avec médias',{situation:{title:'Avec médias',media:[{id:'m1',type:'video/mp4',name:'v.mp4',storagePath:'sc-1/m1-v.mp4',size:99,section:'room'},{id:'m2',type:'link',name:'Lien',url:'https://exemple.test'}]}})),6,'médias']);
 v=(await db.query("select media from public.scenario_versions where scenario_id='sc-1' order by version_no desc limit 1")).rows[0].media;
 assert.deepEqual(v.map(m=>m.id).sort(),['m1','m2'],'liste des médias de la version');assert(!v.some(m=>'data' in m),'aucun contenu de fichier dans l’historique');
 // 10. Élagage : 30 versions conservées
 let base=r.version;for(let i=0;i<40;i++){const x=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Rev '+i)),base,'v'+i]);assert(x.ok,'publication '+i);base=x.version;}
 const rows=(await db.query("select version_no from public.scenario_versions where scenario_id='sc-1' order by version_no")).rows.map(x=>x.version_no);
 assert.equal(rows.length,30,'30 versions conservées');assert.equal(rows.at(-1),rows[0]+29,'les 30 dernières, sans trou');
 assert.equal((await db.query("select version_no from public.scenario_versions where scenario_id='sc-1' order by version_no desc limit 1")).rows[0].version_no,rows.at(-1),'la plus récente est conservée');
 assert.equal(await count(db,"select count(*) n from public.scenario_versions where scenario_id<>'sc-1'"),0,'élagage limité au scénario concerné');
 // 11. Commentaire borné, suppression du scénario => historique supprimé
 r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Long')),base,'x'.repeat(900)]);assert.equal((await db.query("select length(comment) l from public.scenario_versions where scenario_id='sc-1' order by version_no desc limit 1")).rows[0].l,500,'commentaire limité à 500 caractères');
 await as(db,'admin',()=>db.query("delete from public.scenarios where id='sc-1'"));
 assert.equal(await count(db,"select count(*) n from public.scenario_versions where scenario_id='sc-1'"),0,'suppression du scénario : historique supprimé avec lui');
 // 12. Scénarios indépendants : numérotation par scénario
 await rpc(db,'sa','publish_scenario',['sc-a',JSON.stringify(doc('A')),null,'']);await rpc(db,'sa','publish_scenario',['sc-b',JSON.stringify(doc('B')),null,'']);
 assert.equal(await count(db,"select count(*) n from public.scenario_versions where version_no=1"),2,'chaque scénario commence à la version 1');
 await db.close();
 console.log('PASS : historique et publication (PostgreSQL) — publication atomique, conflit, droits par rôle, restauration, élagage à 30, écriture directe interdite, version initiale des scénarios existants.');
})().catch(e=>{console.error(e);process.exit(1);});
