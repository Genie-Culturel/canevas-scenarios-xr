// Base partagée de l'équipe (Supabase) : connexion par e-mail et mot de passe, scénarios et fichiers.
// Sans bibliothèque externe. La clé publique « anon » peut figurer ici : les droits sont contrôlés
// côté base (RLS) et réservés aux membres de l'équipe connectés.
(()=>{
const BASE='https://sgotxbhscddbzfxbspez.supabase.co';
const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNnb3R4YmhzY2RkYnpmeGJzcGV6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NTU5OTUsImV4cCI6MjA3MjAzMTk5NX0.UIGhuB8kmupa7HXzutlKfET14fWE4PkALRwSatlvA1s';
const BUCKET='scenario-media',SESSION_KEY='gc-canevas-equipe-session',MAX_FILE=50*1024*1024;
let session=null,refreshing=null;
try{session=JSON.parse(localStorage.getItem(SESSION_KEY)||'null');}catch{session=null;}
const listeners=new Set();
function keepSession(next){session=next;try{if(next)localStorage.setItem(SESSION_KEY,JSON.stringify(next));else localStorage.removeItem(SESSION_KEY);}catch{}for(const f of listeners)try{f(next);}catch{}}
function authMessage(j,status){const code=j.error_code||j.code||'';if(code==='invalid_credentials'||j.error==='invalid_grant')return 'E-mail ou mot de passe incorrect.';if(code==='email_not_confirmed')return 'Adresse e-mail pas encore confirmée.';if(/rate_limit/.test(code)||status===429)return 'Trop de tentatives. Réessayez dans quelques minutes.';return j.msg||j.error_description||j.message||'Connexion impossible';}
async function auth(path,body){const r=await fetch(BASE+'/auth/v1/'+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(authMessage(j,r.status));return j;}
function fromAuth(j){keepSession({access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),user:{id:j.user?.id||session?.user?.id,email:j.user?.email||session?.user?.email}});}
async function token(){if(!session)throw Error('Connexion à la base de l’équipe requise.');if(session.expires_at-60>Date.now()/1000)return session.access_token;refreshing||=auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token}).then(fromAuth).catch(()=>{keepSession(null);throw Error('Session expirée : reconnectez-vous.');}).finally(()=>{refreshing=null;});await refreshing;return session.access_token;}
async function call(path,{method='GET',body,headers={},as='json'}={}){
 const file=typeof Blob!=='undefined'&&body instanceof Blob;
 const r=await fetch(BASE+path,{method,headers:{apikey:KEY,Authorization:'Bearer '+await token(),...(body!==undefined&&!file?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:file?body:JSON.stringify(body)});
 if(!r.ok){const j=await r.json().catch(()=>({}));const e=Error(j.message||j.msg||j.error||('Erreur '+r.status));e.status=Number(j.statusCode)||r.status;e.code=j.code||j.error;if(r.status===401&&/jwt|expired/i.test(e.message))keepSession(null);throw e;}
 if(as==='blob')return r.blob();const text=await r.text();return text?JSON.parse(text):null;}
const objectPath=path=>path.split('/').map(encodeURIComponent).join('/');
const inList=ids=>'('+ids.map(id=>'"'+String(id).replace(/["\\]/g,'')+'"').join(',')+')';
globalThis.Cloud={
 MAX_FILE,
 user:()=>session?.user||null,
 onChange(f){listeners.add(f);},
 async signIn(email,password){fromAuth(await auth('token?grant_type=password',{email:email.trim().toLowerCase(),password}));const member=await call('/rest/v1/team_members?select=email&limit=1').catch(()=>[]);if(!member?.length){await this.signOut();throw Error('Ce compte n’est pas autorisé : demandez à Génie Culturel de l’ajouter à l’équipe.');}return session.user;},
 async signOut(){const t=session?.access_token;keepSession(null);if(t)await fetch(BASE+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+t}}).catch(()=>{});},
 listScenarios:()=>call('/rest/v1/scenarios?select=id,version,updated_at,reference,variant_number&order=updated_at.desc'),
 fetchScenarios:ids=>ids.length?call('/rest/v1/scenarios?select=id,version,data&id=in.'+encodeURIComponent(inList(ids))):Promise.resolve([]),
 insertScenario:(id,data)=>call('/rest/v1/scenarios?select=id,version',{method:'POST',headers:{Prefer:'return=representation'},body:{id,data}}),
 updateScenario:(id,data,version)=>call('/rest/v1/scenarios?select=id,version&id=eq.'+encodeURIComponent(id)+'&version=eq.'+Number(version),{method:'PATCH',headers:{Prefer:'return=representation'},body:{data}}),
 uploadMedia:(path,blob,type)=>call('/storage/v1/object/'+BUCKET+'/'+objectPath(path),{method:'POST',headers:{'Content-Type':type||blob.type||'application/octet-stream','x-upsert':'true','cache-control':'3600'},body:blob}),
 async signedUrl(path,download){const j=await call('/storage/v1/object/sign/'+BUCKET+'/'+objectPath(path),{method:'POST',body:{expiresIn:3600}});const url=BASE+'/storage/v1'+(j.signedURL||j.signedUrl);return download?url+'&download='+encodeURIComponent(download):url;},
 downloadMedia:path=>call('/storage/v1/object/authenticated/'+BUCKET+'/'+objectPath(path),{as:'blob'})
};
})();
