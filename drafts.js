// Brouillons serveur, présence d’édition et textes d’avertissement (fonctions pures).
// Utilisé par le canevas et par les tests verify-drafts-*.cjs.
(function(root){
'use strict';
const TZ='Europe/Zurich';
const INACTIVITY_MS=20*60*1000;
const AUTOSAVE_MS=60*1000;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function formatDate(iso){const d=new Date(iso);if(!iso||Number.isNaN(d.getTime()))return '';return d.toLocaleString('fr-CH',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}
function minutesAgo(iso,now=Date.now()){const t=new Date(iso).getTime();if(!iso||Number.isNaN(t))return null;return Math.max(0,Math.floor((now-t)/60000));}
function relativeAgo(iso,now=Date.now()){const m=minutesAgo(iso,now);if(m===null)return '';if(m<1)return 'à l’instant';if(m===1)return 'il y a 1 min';if(m<60)return 'il y a '+m+' min';const h=Math.floor(m/60);if(h<48)return h===1?'il y a 1 h':'il y a '+h+' h';return formatDate(iso);}
function inactiveSince(iso,now=Date.now()){const m=minutesAgo(iso,now);if(m===null)return '';if(m<1)return 'inactive depuis moins d’1 min';return 'inactive depuis '+m+' min';}
function isInactive(iso,now=Date.now()){const t=new Date(iso).getTime();return !!iso&&!Number.isNaN(t)&&(now-t)>=INACTIVITY_MS;}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Identifiants de blocs modifiés par rapport à la version publiée (ignore updatedAt / version).
function changedBlockIds(published,draft){
 const A=published?.blocks||[],B=draft?.blocks||[];
 const am=new Map(A.map(b=>[b.id,b])),bm=new Map(B.map(b=>[b.id,b]));
 const out=[];
 for(const [id,b] of bm){const prev=am.get(id);if(!prev||!same(stripNoise(prev),stripNoise(b)))out.push(id);}
 for(const [id] of am)if(!bm.has(id))out.push(id);
 return out;
}
function stripNoise(block){if(!block||typeof block!=='object')return block;const o={...block};delete o.updatedAt;return o;}
function blockTitles(doc,ids){
 const map=new Map((doc?.blocks||[]).map(b=>[b.id,b.title||'Bloc']));
 return (ids||[]).map(id=>({id,title:map.get(id)||'Bloc retiré'}));
}
function formatBlockList(titles){
 if(!titles?.length)return '';
 const names=titles.map(t=>t.title||'Bloc');
 if(names.length===1)return names[0];
 if(names.length===2)return names[0]+' et '+names[1];
 return names.slice(0,-1).join(', ')+' et '+names.at(-1);
}
function reminderText(iso){return 'Vous avez des modifications non publiées du '+formatDate(iso)+' : Publier ou Abandonner ?';}
function presenceLiveText(name){return '✏️ '+name+' modifie ce bloc en ce moment. Attendez qu’elle/il publie son travail pour ne pas écraser sa version, ou contactez-la/le.';}
function presenceInactiveText(name,iso,now=Date.now()){return name+' a ouvert ce bloc, '+inactiveSince(iso,now);}
function offlineDraftText(name,titles,iso,now=Date.now()){
 const blocks=formatBlockList(titles);
 const when=relativeAgo(iso,now)||'récemment';
 if(blocks)return name+' a des modifications non publiées sur les blocs '+blocks+' — dernière sauvegarde '+when;
 return name+' a des modifications non publiées — dernière sauvegarde '+when;
}
function mailtoHref(email,name){const e=String(email||'').trim();if(!e||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))return '';return 'mailto:'+encodeURIComponent(e)+'?subject='+encodeURIComponent('Scénario XR — votre brouillon en cours')+'&body='+encodeURIComponent('Bonjour'+(name?' '+name:'')+',\n\n');}
function presenceBannerHtml(person,{inactive=false,now=Date.now()}={}){
 if(!person?.name)return '';
 const grey=inactive||isInactive(person.last_active,now);
 const cls=grey?'presence-banner is-inactive':'presence-banner is-live';
 let body;
 if(grey)body=esc(presenceInactiveText(person.name,person.last_active,now));
 else{
  const mail=mailtoHref(person.email,person.name);
  const contact=mail?'<a class="presence-contact" href="'+esc(mail)+'">contactez-la/le</a>':'contactez-la/le';
  body=esc('✏️ '+person.name+' modifie ce bloc en ce moment. Attendez qu’elle/il publie son travail pour ne pas écraser sa version, ou ')+contact+'.';
 }
 return '<div class="'+cls+'" role="status" data-presence-user="'+esc(person.user_id||'')+'"><p>'+body+'</p></div>';
}
function offlineBannerHtml(meta,doc,{now=Date.now()}={}){
 if(!meta?.author_name)return '';
 const titles=blockTitles(doc,meta.changed_block_ids||[]);
 return '<div class="presence-banner is-offline" role="status" data-draft-user="'+esc(meta.user_id||'')+'"><p>'+esc(offlineDraftText(meta.author_name,titles,meta.updated_at,now))+'</p></div>';
}
function workInProgressHtml(metas,doc,{meId='',now=Date.now()}={}){
 const others=(metas||[]).filter(m=>m&&m.user_id&&m.user_id!==meId);
 if(!others.length)return '';
 const items=others.map(m=>{
  const titles=blockTitles(doc,m.changed_block_ids||[]);
  const blocks=titles.length?' · blocs : '+esc(formatBlockList(titles)):'';
  const mail=mailtoHref(m.author_email,m.author_name);
  const contact=mail?' · <a href="'+esc(mail)+'">écrire</a>':'';
  return '<li><strong>'+esc(m.author_name||'Personne')+'</strong>'+blocks+' · depuis '+esc(formatDate(m.updated_at))+contact+'</li>';
 }).join('');
 return '<section class="work-in-progress" aria-label="Travail en cours"><h3>Travail en cours</h3><ul>'+items+'</ul></section>';
}
const api={TZ,INACTIVITY_MS,AUTOSAVE_MS,esc,formatDate,minutesAgo,relativeAgo,inactiveSince,isInactive,changedBlockIds,blockTitles,formatBlockList,reminderText,presenceLiveText,presenceInactiveText,offlineDraftText,mailtoHref,presenceBannerHtml,offlineBannerHtml,workInProgressHtml};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.GCDrafts=api;
})(typeof globalThis!=='undefined'?globalThis:this);
