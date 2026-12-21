// Vérifie la migration scenario_drafts sur PostgreSQL (PGlite) : table, RLS, upsert, métadonnées, effacement à la publication.
const fs=require('fs'),path=require('path'),assert=require('assert/strict');
let PGlite;
for(const p of ['@electric-sql/pglite',process.env.PGLITE_PATH,'/workspace/csx-test/pg/node_modules/@electric-sql/pglite'].filter(Boolean)){try{({PGlite}=require(p));break;}catch{}}
if(!PGlite){console.log('SKIP : @electric-sql/pglite introuvable (npm install --no-save @electric-sql/pglite) — test SQL ignoré.');process.exit(0);}
const dir=path.join(__dirname,'supabase/migrations/'),files=fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort();
const DRAFT=files.find(f=>/scenario_drafts/.test(f));
assert(DRAFT,'migration scenario_drafts présente');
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
 const m=(k,name,role,site,refs)=>db.query('insert into public.member_access(email,name,role,site_id,scenario_refs) values($1,$2,$3,$4,$5) on conflict (email) do update set name=excluded.name,role=excluded.role,site_id=excluded.site_id,scenario_refs=excluded.scenario_refs',[EMAIL[k],name,role,site,refs]);
 await m('sa','Marie Dupont','site-admin','hearc-sante',[]);await m('ed','Paul Martin','editor','hearc-sante',['HEARC-SIMIA-SCN-001']);
 await m('ed2','Anne Voisin','editor','hvs-ltt',['LTT-SCN-001']);await m('rd','Rita Lecteur','reader','hearc-sante',['HEARC-SIMIA-SCN-001']);await m('pend','',null,'',[]);
}
const doc=(title,extra={})=>({format:'gc-ltt-scenario',situation:{title,media:[]},scenarioInfo:{reference:'HEARC-SIMIA-SCN-001',siteId:'hearc-sante'},blocks:[{id:'b1',title:'Accueil',actions:[]},{id:'b2',title:'Examen',actions:[]}],...extra});
const as=async(db,k,fn)=>{await db.query("select set_config('request.jwt.claim.sub',$1,false)",[U[k]]);await db.exec('set role authenticated');try{return await fn();}finally{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub','',false)");}};
const rpc=(db,k,fn,args)=>as(db,k,async()=>(await db.query(`select public.${fn}(${args.map((_,i)=>'$'+(i+1)).join(',')}) as r`,args)).rows[0].r);
const denied=async(p,msg)=>{try{await p;}catch(e){assert(e.code==='42501'||/permission denied|row-level security|non autoris/i.test(e.message),msg+' ('+e.message+')');return;}assert.fail(msg+' : aurait dû être refusé');};
const count=async(db,sql,args=[])=>Number((await db.query(sql,args)).rows[0].n);
(async()=>{
 const db=new PGlite();await db.exec(PRELUDE);for(const f of files)await db.exec(fs.readFileSync(dir+f,'utf8'));await users(db);
 // Scénario publié
 let r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Départ')),null,'Création']);
 assert(r.ok&&r.version===1,'scénario créé');
 // 1. Upsert brouillon par éditeur autorisé
 r=await rpc(db,'ed','upsert_scenario_draft',['sc-1',JSON.stringify(doc('Brouillon Paul',{blocks:[{id:'b1',title:'Accueil modifié',actions:[]},{id:'b2',title:'Examen',actions:[]}]})),1,['b1']]);
 assert(r.ok&&r.base_version===1,'upsert ok');
 let rows=await as(db,'ed',async()=>(await db.query("select * from public.scenario_drafts where scenario_id='sc-1'")).rows);
 assert.equal(rows.length,1,'une ligne pour Paul');
 assert.equal(rows[0].author_name,'Paul Martin');assert.equal(rows[0].author_email,'ed@hearc.test');
 assert.deepEqual(rows[0].changed_block_ids,['b1']);assert.equal(rows[0].data.situation.title,'Brouillon Paul');
 // 2. Contenu invisible aux autres (RLS)
 rows=await as(db,'sa',async()=>(await db.query("select * from public.scenario_drafts where scenario_id='sc-1'")).rows);
 assert.equal(rows.length,0,'Marie ne lit pas le contenu du brouillon de Paul');
 rows=await as(db,'rd',async()=>(await db.query("select * from public.scenario_drafts where scenario_id='sc-1'")).rows);
 assert.equal(rows.length,0,'lecteur ne lit pas le contenu');
 // 3. Métadonnées visibles à ceux qui peuvent lire le scénario
 let meta=await rpc(db,'sa','list_scenario_draft_meta',['sc-1']);
 // rpc returns a single row object when using select fn() - for setof, PGlite returns differently
 // Better query as table:
 meta=await as(db,'sa',async()=>(await db.query("select * from public.list_scenario_draft_meta('sc-1')")).rows);
 assert.equal(meta.length,1,'métadonnées visibles admin site');
 assert.equal(meta[0].author_name,'Paul Martin');assert.deepEqual(meta[0].changed_block_ids,['b1']);
 assert.equal(meta[0].data,undefined);assert.ok(!('data' in meta[0])||meta[0].data===undefined,'pas de data dans les métadonnées');
 meta=await as(db,'rd',async()=>(await db.query("select * from public.list_scenario_draft_meta('sc-1')")).rows);
 assert.equal(meta.length,1,'lecteur voit les métadonnées');
 meta=await as(db,'ed2',async()=>(await db.query("select * from public.list_scenario_draft_meta('sc-1')")).rows);
 assert.equal(meta.length,0,'autre site : pas de métadonnées');
 // 4. Lecteur / hors périmètre ne peuvent pas écrire
 await denied(rpc(db,'rd','upsert_scenario_draft',['sc-1',JSON.stringify(doc('X')),1,['b1']]),'lecteur ne sauvegarde pas de brouillon');
 await denied(rpc(db,'ed2','upsert_scenario_draft',['sc-1',JSON.stringify(doc('X')),1,['b1']]),'autre site ne sauvegarde pas');
 await denied(rpc(db,'out','upsert_scenario_draft',['sc-1',JSON.stringify(doc('X')),1,['b1']]),'sans accès refuse');
 // 5. Deux personnes = deux brouillons
 r=await rpc(db,'sa','upsert_scenario_draft',['sc-1',JSON.stringify(doc('Brouillon Marie')),1,['b2']]);
 assert(r.ok,'deuxième brouillon');
 assert.equal(await count(db,"select count(*) n from public.scenario_drafts where scenario_id='sc-1'"),2);
 // 6. delete_scenario_draft n’efface que le sien et archive le snapshot
 const ARCHIVE=files.find(f=>/scenario_draft_archives|draft_archive/.test(f));
 assert(ARCHIVE,'migration scenario_draft_archives présente');
 r=await rpc(db,'ed','delete_scenario_draft',['sc-1']);assert(r.ok&&r.deleted===1,'Paul abandonne');
 assert.equal(r.archived,true,'abandon marque archived');
 assert.ok(r.archive_id,'archive_id renvoyé');
 assert.equal(await count(db,"select count(*) n from public.scenario_drafts where scenario_id='sc-1'"),1,'Marie reste');
 assert.equal(await count(db,"select count(*) n from public.scenario_draft_archives where scenario_id='sc-1' and user_id=$1 and reason='discard'",[U.ed]),1,'archive discard Paul');
 const arch=await as(db,'ed',async()=>(await db.query("select data,reason,author_name from public.scenario_draft_archives where id=$1",[r.archive_id])).rows);
 assert.equal(arch.length,1);assert.equal(arch[0].reason,'discard');assert.equal(arch[0].data.situation.title,'Brouillon Paul');
 const archOther=await as(db,'sa',async()=>(await db.query("select id from public.scenario_draft_archives where user_id=$1",[U.ed])).rows);
 assert.equal(archOther.length,0,'Marie ne lit pas l’archive de Paul (RLS)');
 // 7. Publication archive puis efface le brouillon de l’auteur
 await rpc(db,'sa','upsert_scenario_draft',['sc-1',JSON.stringify(doc('Encore Marie')),1,['b2']]);
 r=await rpc(db,'sa','publish_scenario',['sc-1',JSON.stringify(doc('Publié Marie')),1,'ok']);
 assert(r.ok&&r.version===2,'publication');
 assert.equal(await count(db,"select count(*) n from public.scenario_drafts where scenario_id='sc-1' and user_id=$1",[U.sa]),0,'brouillon auteur effacé à la publication');
 assert.equal(await count(db,"select count(*) n from public.scenario_draft_archives where scenario_id='sc-1' and user_id=$1 and reason='published'",[U.sa]),1,'archive published Marie');
 // 8. Sans connexion
 await assert.rejects(db.query("select public.upsert_scenario_draft('sc-1','{}'::jsonb,1,'{}')"),/Connexion requise/);
 console.log('PASS : brouillons serveur (SQL) — upsert, RLS, métadonnées, delete+archive, publication+archive.');
 await db.close();
})().catch(e=>{console.error(e);process.exit(1);});
