// Base partagée de l'équipe (Supabase, hébergée à Zurich) : compte e-mail et mot de passe, rôles, scénarios et fichiers.
// Sans bibliothèque externe. La clé publique « anon » peut figurer ici : les droits sont contrôlés
// côté base (RLS) selon le rôle attribué à l'adresse e-mail confirmée.
// Le mot de passe n'est jamais conservé ni journalisé : il est envoyé une seule fois à Supabase Auth (stockage bcrypt).
(()=>{
const root=globalThis;
const t=(k,p)=>{if(root.GCI18n&&typeof root.GCI18n.t==='function')return root.GCI18n.t(k,p);if(!root.GCI18N_DICTS||!root.GCI18N_DICTS.fr){try{if(typeof require==='function')require('./i18n/fr.js');}catch(e){}}const fr=root.GCI18N_DICTS&&root.GCI18N_DICTS.fr&&root.GCI18N_DICTS.fr[k];let text=typeof fr==='string'?fr:(fr&&fr.text);if(text==null)return k;if(p)text=String(text).replace(/\{(\w+)\}/g,(_,x)=>p[x]==null?'':String(p[x]));return text;};
const BASE='https://sgotxbhscddbzfxbspez.supabase.co';
const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNnb3R4YmhzY2RkYnpmeGJzcGV6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTY0NTU5OTUsImV4cCI6MjA3MjAzMTk5NX0.UIGhuB8kmupa7HXzutlKfET14fWE4PkALRwSatlvA1s';
const BUCKET='scenario-media',SESSION_KEY='gc-canevas-equipe-session',MAX_FILE=200*1024*1024;
let session=null,refreshing=null;
try{session=JSON.parse(localStorage.getItem(SESSION_KEY)||'null');}catch{session=null;}
const listeners=new Set();
function keepSession(next){session=next;try{if(next)localStorage.setItem(SESSION_KEY,JSON.stringify(next));else localStorage.removeItem(SESSION_KEY);}catch{}for(const f of listeners)try{f(next);}catch{}}
function authMessage(j,status){const code=j.error_code||j.code||'';if(code==='invalid_credentials'||j.error==='invalid_grant')return t('cloud.err.invalid_credentials');if(code==='email_not_confirmed')return t('cloud.err.email_not_confirmed');if(code==='otp_expired'||/expired|invalid/i.test(j.msg||'')&&status===403)return t('cloud.err.otp_expired');if(code==='weak_password')return t('cloud.err.weak_password');if(code==='user_already_exists'||code==='email_exists')return t('cloud.err.user_exists');if(code==='same_password')return t('cloud.err.same_password');if(code==='signup_disabled')return t('cloud.err.signup_disabled');if(/rate_limit/.test(code)||status===429)return t('cloud.err.rate_limit');return j.msg||j.error_description||j.message||t('cloud.err.login_failed');}
async function auth(path,body,{method='POST',bearer}={}){let r;try{r=await fetch(BASE+'/auth/v1/'+path,{method,headers:{apikey:KEY,'Content-Type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{})},body:JSON.stringify(body)});}catch{const e=Error(t('cloud.err.offline'));e.offline=true;throw e;}const j=await r.json().catch(()=>({}));if(!r.ok){const e=Error(authMessage(j,r.status));e.status=r.status;e.code=j.error_code||j.code||'';throw e;}return j;}
const mail=email=>String(email||'').trim().toLowerCase();
function passwordProblem(password){if(typeof password!=='string'||password.length<10)return t('cloud.pwd.min');if(password.length>72)return t('cloud.pwd.max');if(!/[A-Za-zÀ-ÿ]/.test(password)||!/\d/.test(password))return t('cloud.pwd.letters_digits');return '';}
function fromAuth(j){keepSession({access_token:j.access_token,refresh_token:j.refresh_token,expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),user:{id:j.user?.id||session?.user?.id,email:j.user?.email||session?.user?.email}});}
async function token(){if(!session)throw Error(t('cloud.err.session_required'));if(session.expires_at-60>Date.now()/1000)return session.access_token;refreshing||=auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token}).then(fromAuth).catch(e=>{if(e.offline)throw e;keepSession(null);throw Error(t('cloud.err.session_expired'));}).finally(()=>{refreshing=null;});await refreshing;return session.access_token;}
function isMutatingRequest(path,method){const m=String(method||'GET').toUpperCase();if(m==='GET'||m==='HEAD')return false;if(/\/storage\/v1\/object\/(list|sign|authenticated)\//.test(path))return false;if(/\/rpc\/list_scenario_draft_meta/.test(path))return false;if(m==='DELETE')return true;if(/\/rpc\/(publish_scenario|restore_scenario_version|upsert_scenario_draft|delete_scenario_draft)/.test(path))return true;if(/\/rest\/v1\//.test(path))return ['POST','PATCH','PUT','DELETE'].includes(m);if(/\/storage\/v1\/object\//.test(path))return ['POST','PUT','PATCH','DELETE'].includes(m);return false;}
 // true = migration archives appliquée ; false = repli sans p_reason ; null = pas encore sondé
 let draftArchiveOn=null;
async function call(path,{method='GET',body,headers={},as='json'}={}){
 if(globalThis.GCAccess?.writesBlocked?.()&&isMutatingRequest(path,method)){const e=Error(t('cloud.err.preview_readonly'));e.code='PREVIEW_READONLY';throw e;}
 const file=typeof Blob!=='undefined'&&body instanceof Blob;
 let r;try{r=await fetch(BASE+path,{method,headers:{apikey:KEY,Authorization:'Bearer '+await token(),...(body!==undefined&&!file?{'Content-Type':'application/json'}:{}),...headers},body:body===undefined?undefined:file?body:JSON.stringify(body)});}catch{const e=Error(t('cloud.err.offline'));e.offline=true;throw e;}
 if(!r.ok){const j=await r.json().catch(()=>({}));const e=Error(j.message||j.msg||j.error||t('cloud.error_prefix',{status:r.status}));e.status=Number(j.statusCode)||r.status;e.code=j.code||j.error;if(r.status===401&&/jwt|expired/i.test(e.message))keepSession(null);throw e;}
 if(as==='blob')return r.blob();const text=await r.text();return text?JSON.parse(text):null;}
const objectPath=path=>path.split('/').map(encodeURIComponent).join('/');
const inList=ids=>'('+ids.map(id=>'"'+String(id).replace(/["\\]/g,'')+'"').join(',')+')';
// Client Realtime Presence minimal (protocole Phoenix), sans bibliothèque externe.
function createPresence(scenarioId,{onSync,token:getToken,KEY:apiKey,BASE:base}={}){
 const topic='realtime:gc-edit:'+String(scenarioId||'').replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,120);
 let ws=null,ref=0,joinRef=null,heartbeat=null,closed=false,payload=null,state={};
 const nextRef=()=>String(++ref);
 const send=(event,body,r=nextRef())=>{if(ws?.readyState===1)ws.send(JSON.stringify({topic,event,payload:body,ref:r,join_ref:joinRef}));return r;};
 const flatten=()=>{const out=[];for(const [key,metas] of Object.entries(state)){const list=Array.isArray(metas)?metas:metas?.metas||[];for(const m of list)out.push({key,...(m?.payload||m||{})});}return out;};
 const emit=()=>{try{onSync?.(flatten());}catch{}};
 const applyState=msg=>{state=msg||{};emit();};
 const applyDiff=diff=>{
  for(const [k,v] of Object.entries(diff?.leaves||{}))delete state[k];
  for(const [k,v] of Object.entries(diff?.joins||{}))state[k]=v;
  emit();
 };
 async function connect(){
  if(closed||typeof WebSocket==='undefined')return;
  let access;try{access=await getToken();}catch{return;}
  const url=base.replace(/^http/,'ws')+'/realtime/v1/websocket?apikey='+encodeURIComponent(apiKey)+'&vsn=1.0.0';
  try{ws=new WebSocket(url);}catch{return;}
  ws.onopen=()=>{
   joinRef=nextRef();
   send('phx_join',{config:{broadcast:{ack:false,self:false},presence:{key:'',enabled:true},postgres_changes:[],private:false},access_token:access},joinRef);
   clearInterval(heartbeat);heartbeat=setInterval(()=>{if(ws?.readyState===1)ws.send(JSON.stringify({topic:'phoenix',event:'heartbeat',payload:{},ref:nextRef()}));},25000);
  };
  ws.onmessage=ev=>{
   let msg;try{msg=JSON.parse(ev.data);}catch{return;}
   if(msg.event==='phx_reply'&&msg.ref===joinRef&&msg.payload?.status==='ok'&&payload)track(payload);
   if(msg.topic!==topic)return;
   if(msg.event==='presence_state')applyState(msg.payload);
   else if(msg.event==='presence_diff')applyDiff(msg.payload);
  };
  ws.onclose=()=>{clearInterval(heartbeat);heartbeat=null;if(!closed)setTimeout(connect,4000);};
  ws.onerror=()=>{};
 }
 function track(next){payload=next||payload;if(!payload||ws?.readyState!==1)return;send('presence',{type:'track',event:'track',payload});}
 function untrack(){if(ws?.readyState===1)send('presence',{type:'untrack',event:'untrack'});payload=null;}
 function leave(){closed=true;untrack();try{if(ws?.readyState===1)send('phx_leave',{});}catch{}clearInterval(heartbeat);try{ws?.close();}catch{}ws=null;state={};}
 connect();
 return {track,untrack,leave,list:flatten};
}
globalThis.Cloud={
 MAX_FILE,
 isMutatingRequest,
 user:()=>session?.user||null,
 onChange(f){listeners.add(f);},
 passwordProblem,
 async signIn(email,password){fromAuth(await auth('token?grant_type=password',{email:mail(email),password}));return session.user;},
 async signUp(email,password,name){const problem=passwordProblem(password);if(problem)throw Error(problem);const fullName=String(name||'').trim().slice(0,80);const j=await auth('signup',{email:mail(email),password,data:{full_name:fullName}});if(j.access_token)fromAuth(j);return j;},
 async verifyCode(email,code,type='signup'){const token=String(code||'').replace(/\s/g,'');if(!/^\d{6,10}$/.test(token))throw Error(t('cloud.err.otp_format'));fromAuth(await auth('verify',{type,email:mail(email),token}));return session.user;},
 resendCode:email=>auth('resend',{type:'signup',email:mail(email)}),
 sendResetCode:email=>auth('recover',{email:mail(email)}),
 async setPassword(password){const problem=passwordProblem(password);if(problem)throw Error(problem);await auth('user',{password},{method:'PUT',bearer:await token()});},
 rest:call,
 myAccess:()=>call('/rest/v1/member_access?select=*&email=eq.'+encodeURIComponent(session?.user?.email||'')),
 listMembers:()=>call('/rest/v1/member_access?select=*&order=role.asc.nullsfirst,email.asc'),
 deleteMember:async id=>{const rows=await call('/rest/v1/member_access?select=id&id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{Prefer:'return=representation'}});if(!rows?.length)throw Error(t('cloud.err.delete_access'));return rows;},
 saveMember:(id,row)=>id?call('/rest/v1/member_access?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:{Prefer:'return=representation'},body:row}):call('/rest/v1/member_access',{method:'POST',headers:{Prefer:'return=representation'},body:row}),
 getDirectory:()=>call('/rest/v1/access_directory?select=data&id=eq.1').then(r=>r?.[0]?.data||null),
 saveDirectory:data=>call('/rest/v1/access_directory?id=eq.1',{method:'PATCH',headers:{Prefer:'return=representation'},body:{data}}),
 async signOut(){const t=session?.access_token;keepSession(null);if(t)await fetch(BASE+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+t}}).catch(()=>{});},
 listScenarios:()=>call('/rest/v1/scenarios?select=id,version,updated_at,reference,variant_number&order=updated_at.desc'),
 fetchScenarios:ids=>ids.length?call('/rest/v1/scenarios?select=id,version,data&id=in.'+encodeURIComponent(inList(ids))):Promise.resolve([]),
 insertScenario:(id,data)=>call('/rest/v1/scenarios?select=id,version',{method:'POST',headers:{Prefer:'return=representation'},body:{id,data}}),
 updateScenario:(id,data,version)=>call('/rest/v1/scenarios?select=id,version&id=eq.'+encodeURIComponent(id)+'&version=eq.'+Number(version),{method:'PATCH',headers:{Prefer:'return=representation'},body:{data}}),
 // Publication et historique (migration « historique_publication ») : sondés au démarrage ; absents = enregistrement immédiat comme avant.
 async historyAvailable(){try{await call('/rest/v1/scenario_versions?select=id&limit=1');return true;}catch(e){if(e.offline)throw e;return false;}},
 publishScenario:(id,data,baseVersion,comment)=>call('/rest/v1/rpc/publish_scenario',{method:'POST',body:{p_id:id,p_data:data,p_base_version:baseVersion??null,p_comment:comment||''}}),
 restoreVersion:(id,versionNo,baseVersion,comment)=>call('/rest/v1/rpc/restore_scenario_version',{method:'POST',body:{p_id:id,p_version_no:Number(versionNo),p_base_version:baseVersion,p_comment:comment||''}}),
 listVersions:id=>call('/rest/v1/scenario_versions?select=id,version_no,scenario_version,comment,author_id,author_name,is_restore,restored_from,created_at&order=version_no.desc&scenario_id=eq.'+encodeURIComponent(id)),
 async fetchVersion(id,versionNo){const rows=await call('/rest/v1/scenario_versions?select=*&scenario_id=eq.'+encodeURIComponent(id)+'&version_no=eq.'+Number(versionNo));return rows?.[0]||null;},
 // Brouillons serveur (migration scenario_drafts) : sondés au démarrage ; absents = pas d’autosauvegarde distante.
 async draftsAvailable(){try{await call('/rest/v1/scenario_drafts?select=scenario_id&limit=1');return true;}catch(e){if(e.offline)throw e;return false;}},
 async draftArchivesAvailable(){if(draftArchiveOn!=null)return draftArchiveOn;try{await call('/rest/v1/scenario_draft_archives?select=id&limit=1');draftArchiveOn=true;return true;}catch(e){if(e.offline)throw e;draftArchiveOn=false;return false;}},
 upsertDraft:(id,data,baseVersion,changedBlockIds)=>call('/rest/v1/rpc/upsert_scenario_draft',{method:'POST',body:{p_scenario_id:id,p_data:data,p_base_version:baseVersion,p_changed_block_ids:changedBlockIds||[]}}),
 // removeDraft : envoie p_reason si la table d’archives existe ; sinon repli sur l’ancienne RPC (1 arg).
 async removeDraft(id,reason='discard'){
  const body={p_scenario_id:id};
  const useReason=draftArchiveOn!==false;
  if(useReason)body.p_reason=reason||'discard';
  try{
   const res=await call('/rest/v1/rpc/delete_scenario_draft',{method:'POST',body});
   if(useReason&&body.p_reason)draftArchiveOn=true;
   return res;
  }catch(e){
   // Migration archives pas encore appliquée : PostgREST refuse p_reason ou la table manque.
   if(body.p_reason&&(e.status===404||e.status===400||e.code==='PGRST202'||/p_reason|Could not find the function|no function matches/i.test(e.message||''))){
    draftArchiveOn=false;
    return call('/rest/v1/rpc/delete_scenario_draft',{method:'POST',body:{p_scenario_id:id}});
   }
   throw e;
  }
 },
 async fetchMyDraft(id){const uid=session?.user?.id;if(!uid||!id)return null;const rows=await call('/rest/v1/scenario_drafts?select=scenario_id,user_id,author_name,author_email,data,base_version,changed_block_ids,updated_at&scenario_id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(uid));return rows?.[0]||null;},
 listDraftMeta:id=>call('/rest/v1/rpc/list_scenario_draft_meta',{method:'POST',body:{p_scenario_id:id||null}}),
 // Présence Realtime (WebSocket Phoenix) : qui édite quel bloc, sans table.
 presenceChannel(scenarioId,{onSync}={}){return createPresence(scenarioId,{onSync,token,KEY,BASE});},
 async mediaPaths(id){const rows=await call('/rest/v1/scenario_media?select=storage_path&storage_path=not.is.null&scenario_id=eq.'+encodeURIComponent(id));return (rows||[]).map(r=>r.storage_path);},
 async folderFiles(folder){const out=[];for(let offset=0;;offset+=1000){const page=await call('/storage/v1/object/list/'+BUCKET,{method:'POST',body:{prefix:folder,limit:1000,offset,sortBy:{column:'name',order:'asc'}}})||[];for(const f of page)if(f.id)out.push(folder+'/'+f.name);if(page.length<1000)break;}return out;},
 async removeFiles(paths){for(let i=0;i<paths.length;i+=100)await call('/storage/v1/object/'+BUCKET,{method:'DELETE',body:{prefixes:paths.slice(i,i+100)}});},
 // Supprime d'abord les fichiers (API Storage), puis le scénario (ses lignes de médias partent en cascade). Les droits sont contrôlés par la base.
 async deleteScenario(id,folder){const paths=[...new Set([...await globalThis.Cloud.mediaPaths(id),...await globalThis.Cloud.folderFiles(folder)])];await globalThis.Cloud.removeFiles(paths);const rows=await call('/rest/v1/scenarios?select=id&id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{Prefer:'return=representation'}});if(!rows?.length){const still=await call('/rest/v1/scenarios?select=id&id=eq.'+encodeURIComponent(id));if(still?.length)throw Error(t('cloud.err.delete_scenario'));}return paths.length;},
 uploadMedia:(path,blob,type)=>call('/storage/v1/object/'+BUCKET+'/'+objectPath(path),{method:'POST',headers:{'Content-Type':type||blob.type||'application/octet-stream','x-upsert':'true','cache-control':'3600'},body:blob}),
 async signedUrl(path,download){const j=await call('/storage/v1/object/sign/'+BUCKET+'/'+objectPath(path),{method:'POST',body:{expiresIn:600}});const url=BASE+'/storage/v1'+(j.signedURL||j.signedUrl);return download?url+'&download='+encodeURIComponent(download):url;},
 downloadMedia:path=>call('/storage/v1/object/authenticated/'+BUCKET+'/'+objectPath(path),{as:'blob'})
};
})();
