// Vérifie la connexion par e-mail : plus de codes, règles du mot de passe, accès par e-mail, séance et migration.
const fs=require('fs'),assert=require('assert'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
const html=read('index.html'),access=read('access.js'),cloudSrc=read('cloud.js'),app=read('app.js');
const sql=fs.readdirSync(__dirname+'/supabase/migrations').filter(f=>f.endsWith('.sql')).map(f=>read('supabase/migrations/'+f)).join('\n');
// 1. Écran d'entrée : e-mail + mot de passe, inscription, code à 6 chiffres, plus de code d'accès
for(const id of ['access-login-form','access-email','access-password','access-signup-form','access-verify-form','access-otp','access-forgot-form','access-reset-form','access-waiting-text'])assert(html.includes('id="'+id+'"'),'élément manquant : '+id);
assert(!html.includes('id="access-code"')&&!access.includes('access-config.json')&&!access.includes('crypto.subtle.digest'),'le code d’accès ne doit plus être utilisé');
assert(html.includes('autocomplete="one-time-code"')&&html.includes('autocomplete="new-password"'),'champs code et nouveau mot de passe');
assert(access.includes('En attente d’attribution de rôle par un administrateur')||access.includes("t('access.waiting_role')")||require('fs').readFileSync(__dirname+'/i18n/fr.js','utf8').includes('En attente d’attribution de rôle par un administrateur'),'message d’attente');
// 1b. Prénom et nom obligatoires à l'inscription, repris comme nom du membre
assert(html.includes('id="access-signup-name"')&&html.includes('Prénom et nom')&&html.includes('Sert uniquement à vous identifier auprès des administrateurs.'),'champ Prénom et nom sur le formulaire d’inscription');
assert(/maxlength="80"/.test(html.match(/id="access-signup-name"[^>]*/)?.[0]||''),'longueur max. 80');
assert(access.includes("gate('#access-signup-name')")&&(access.includes('Indiquez votre prénom et votre nom.')||access.includes("t('login.name_required')"))&&(access.includes('au plus 80 caractères')||access.includes("t('login.name_too_long')"))&&access.includes('.trim()'),'validation : non vide, trim, 80 caractères');
assert(/signUp\(email,password,name\)/.test(cloudSrc)&&cloudSrc.includes('data:{full_name:fullName}'),'signUp envoie full_name dans user_metadata');
assert(access.includes('Cloud.signUp(gateEmail,pw.value,name)'),'le nom saisi est transmis à signUp');
assert(sql.includes("raw_user_meta_data->>'full_name'")&&sql.includes('insert into public.member_access (email, name, self_signup)'),'le déclencheur copie full_name vers member_access.name');
assert(access.includes('p.name&&p.name!==p.email')&&access.includes('${esc(p.name)}')&&access.includes('class="access-user-email">${esc(p.email)}'),'comptes en attente : nom au-dessus de l’e-mail');
// 2. Règles du mot de passe côté client (le serveur reste la référence)
const store={};const ctx={globalThis:{},localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}}};
vm.runInNewContext(cloudSrc,ctx);const Cloud=ctx.globalThis.Cloud;
assert(Cloud.passwordProblem('court1'),'trop court refusé');assert(Cloud.passwordProblem('abcdefghijk'),'sans chiffre refusé');assert(Cloud.passwordProblem('12345678901'),'sans lettre refusé');assert.strictEqual(Cloud.passwordProblem('Canevas-2026-xr'),'','mot de passe solide accepté');
// 3. Aucun mot de passe ni jeton conservé ailleurs que la session Supabase ; liens signés courts
assert(!/localStorage\.setItem\([^)]*password/i.test(access+cloudSrc)&&!/console\.(log|info|debug)/.test(access+cloudSrc),'mot de passe jamais conservé ni journalisé');
assert(/expiresIn:600\b/.test(cloudSrc),'liens signés de 10 minutes');
assert(access.includes('history.replaceState(null,\'\',location.pathname)'),'jetons retirés de l’URL');
assert(/async function logout\(\)[\s\S]*Cloud\.signOut\(\)[\s\S]*clearLocal\(\)[\s\S]*deleteDatabase/.test(access),'déconnexion : session, cache et copie locale effacés');
assert(app.includes('access.beforeLogout=')&&!app.includes("$('#cloud-login')"),'déconnexion unique via l’accès e-mail');
// 4. Profils par e-mail : validation, unicité, vue partielle d'un administrateur de site
const core=require('./access.js');
const admin={id:'a1',email:'admin@exemple.test',name:'Admin',institution:'',role:'admin',active:true,scenarioRefs:[]};
const editor={id:'e1',email:'redac@exemple.test',name:'Rédaction',institution:'',role:'editor',active:true,siteId:'hvs-ltt',scenarioRefs:['LTT-SCN-001']};
assert.doesNotThrow(()=>core.validateAccessConfig({version:1,profiles:[admin,editor]}),'profils e-mail sans code acceptés');
assert.throws(()=>core.validateAccessConfig({version:1,profiles:[admin,{...editor,email:'admin@exemple.test'}]}),/e-mail distinct/,'e-mail unique');
assert.throws(()=>core.validateAccessConfig({version:1,profiles:[admin,{...editor,email:'pas-un-email'}]}),/invalide/,'e-mail valide requis');
assert.throws(()=>core.validateAccessConfig({version:1,profiles:[editor]}),/administrateur actif/,'un Super admin requis (vue complète)');
assert.doesNotThrow(()=>core.validateAccessConfig({version:1,profiles:[editor]},{partial:true}),'vue partielle d’un chef de site');
assert(core.permitsProfile(editor,'LTT-SCN-001')&&!core.permitsProfile(editor,'HEARC-SIMIA-SCN-001'),'visibilité des scénarios inchangée');
// 5. Base : rôles appliqués par RLS, e-mail confirmé requis, aucune donnée sans rôle
for(const s of ['create table public.member_access','email_confirmed_at is not null','m.active and m.role is not null','alter table public.member_access enable row level security','alter table public.access_directory enable row level security','on auth.users','on conflict (email) do nothing','Conservez au moins un accès Super admin actif','drop table public.team_members','security definer set search_path = \'\''])assert(sql.includes(s),'migration : '+s);
console.log('PASS : connexion e-mail (inscription, code à 6 chiffres, attente sans rôle), mot de passe ≥ 10 caractères jamais conservé, liens signés courts, déconnexion qui efface les données locales, accès par e-mail unique et rôles appliqués par la base.');
