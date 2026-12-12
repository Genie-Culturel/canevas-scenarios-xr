// Brouillons serveur, présence d’édition et textes d’avertissement (fonctions pures).
// Utilisé par le canevas et par les tests verify-drafts-*.cjs.
(function(root){
'use strict';
const TZ='Europe/Zurich';
const INACTIVITY_MS=20*60*1000;
const AUTOSAVE_MS=60*1000;
const WARNING_TITLE='⚠️ Ne modifiez pas ce bloc pour l’instant';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function formatDate(iso){const d=new Date(iso);if(!iso||Number.isNaN(d.getTime()))return '';return d.toLocaleString('fr-CH',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}
function minutesAgo(iso,now=Date.now()){const t=new Date(iso).getTime();if(!iso||Number.isNaN(t))return null;return Math.max(0,Math.floor((now-t)/60000));}
function relativeAgo(iso,now=Date.now()){const m=minutesAgo(iso,now);if(m===null)return '';if(m<1)return 'il y a moins d’1 min';if(m===1)return 'il y a 1 min';if(m<60)return 'il y a '+m+' min';const h=Math.floor(m/60);if(h<48)return h===1?'il y a 1 h':'il y a '+h+' h';return formatDate(iso);}
function inactiveSince(iso,now=Date.now()){const m=minutesAgo(iso,now);if(m===null)return '';if(m<1)return 'aucune activité depuis moins d’1 min';return 'aucune activité depuis '+m+' min';}
function isInactive(iso,now=Date.now()){const t=new Date(iso).getTime();return !!iso&&!Number.isNaN(t)&&(now-t)>=INACTIVITY_MS;}
// Nom affiché = member_access.name (trim) ; e-mail seulement si le nom est vide.
function personDisplayName(source={}){
 const email=String(source.email||source.author_email||'').trim();
 const raw=String(source.name||source.author_name||'').trim();
 return raw||email||'Personne';
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function stripNoise(value){
 if(Array.isArray(value))return value.map(stripNoise);
 if(!value||typeof value!=='object')return value;
 const o={};
 for(const [k,v] of Object.entries(value)){
  if(k==='updatedAt')continue;
  o[k]=stripNoise(v);
 }
 return o;
}
function changedBlockIds(published,draft){
 const A=published?.blocks||[],B=draft?.blocks||[];
 const am=new Map(A.map(b=>[b.id,b])),bm=new Map(B.map(b=>[b.id,b]));
 const out=[];
 for(const [id,b] of bm){const prev=am.get(id);if(!prev||!same(stripNoise(prev),stripNoise(b)))out.push(id);}
 for(const [id] of am)if(!bm.has(id))out.push(id);
 return out;
}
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
function blockPhrase(titles){
 if(!titles?.length)return '';
 if(titles.length===1)return 'le bloc '+titles[0].title;
 return 'les blocs '+formatBlockList(titles);
}
function reminderText(iso){return 'Vous avez des modifications non publiées du '+formatDate(iso)+' : Publier ou Abandonner ?';}
function mailtoHref(email,name){const e=String(email||'').trim();if(!e||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))return '';return 'mailto:'+encodeURIComponent(e)+'?subject='+encodeURIComponent('Scénario XR — votre brouillon en cours')+'&body='+encodeURIComponent('Bonjour'+(name?' '+name:'')+',\n\n');}
function writeLink(email,name){
 const who=name||'cette personne';
 const mail=mailtoHref(email,who);
 const label='Écrire à '+who;
 if(!mail)return esc(label);
 return '<a class="presence-contact" href="'+esc(mail)+'">'+esc(label)+'</a>';
}
function presenceLiveBody(name){return name+' est en train de le modifier. Si vous travaillez en même temps, l’une des deux versions sera écrasée. Attendez que '+name+' ait publié, ou contactez '+name+' d’abord :';}
function presenceInactiveBody(name,iso,now=Date.now()){return name+' a ouvert ce bloc — '+inactiveSince(iso,now)+'. Contactez '+name+' avant de modifier ce bloc.';}
function offlineDraftBody(name,titles,iso,{now=Date.now(),self=false,focusBlock=false}={}){
 const when=relativeAgo(iso,now)||'récemment';
 if(self){
  const where=blockPhrase(titles);
  if(where)return 'Vous avez un brouillon non publié sur '+where+' (enregistré '+when+'). Pensez à publier.';
  return 'Vous avez un brouillon non publié (enregistré '+when+'). Pensez à publier.';
 }
 const who=name||'Une personne';
 if(focusBlock||(titles&&titles.length===1)){
  return who+' a un brouillon non publié sur ce bloc (dernière modification '+when+'). Ce travail n’est pas encore visible. Si vous modifiez ce bloc maintenant, vous risquez d’écraser son travail. Contactez '+who+' avant de commencer.';
 }
 const where=blockPhrase(titles);
 if(where)return who+' a un brouillon non publié sur '+where+' (dernière modification '+when+'). Ce travail n’est pas encore visible. Si vous modifiez maintenant, vous risquez d’écraser son travail. Contactez '+who+' avant de commencer.';
 return who+' a un brouillon non publié (dernière modification '+when+'). Ce travail n’est pas encore visible. Contactez '+who+' avant de commencer.';
}
function conflictConfirmText(name){return name+' travaille sur ce bloc. Voulez-vous vraiment le modifier maintenant ?';}
function bodyWithContactLink(plainBody,email,name){
 const who=name||'';
 if(!who)return esc(plainBody);
 const mail=mailtoHref(email,who);
 if(!mail)return esc(plainBody);
 const needle='contactez '+who;
 const i=plainBody.toLocaleLowerCase('fr').lastIndexOf(needle.toLocaleLowerCase('fr'));
 if(i<0)return esc(plainBody);
 const before=plainBody.slice(0,i),matched=plainBody.slice(i,i+needle.length),after=plainBody.slice(i+needle.length);
 const leadLen=matched.length-who.length;
 return esc(before)+esc(matched.slice(0,leadLen))+'<a class="presence-contact" href="'+esc(mail)+'">'+esc(who)+'</a>'+esc(after);
}
function warningShell({cls,userId,title,bodyHtml}){
 return '<aside class="presence-banner '+cls+'" role="alert" data-presence-user="'+esc(userId||'')+'"><p class="presence-title"><strong>'+esc(title)+'</strong></p><p class="presence-body">'+bodyHtml+'</p></aside>';
}
function presenceBannerHtml(person,{inactive=false,now=Date.now()}={}){
 const name=personDisplayName(person);
 if(!name||(name==='Personne'&&!person?.name&&!person?.email&&!person?.author_name))return '';
 const grey=inactive||isInactive(person.last_active,now);
 const plain=grey?presenceInactiveBody(name,person.last_active,now):presenceLiveBody(name);
 return warningShell({cls:(grey?'is-inactive':'is-live is-strong'),userId:person.user_id,title:WARNING_TITLE,bodyHtml:bodyWithContactLink(plain,person.email||person.author_email,name)});
}
// Bannière par bloc pour une autre personne uniquement (pas soi-même).
function offlineBannerHtml(meta,doc,{now=Date.now(),meId='',focusBlockId=null}={}){
 if(!meta)return '';
 if(meId&&meta.user_id===meId)return '';
 const name=personDisplayName(meta);
 let ids=meta.changed_block_ids||[];
 if(focusBlockId)ids=ids.includes(focusBlockId)?[focusBlockId]:[focusBlockId];
 const titles=blockTitles(doc,ids);
 const plain=offlineDraftBody(name,titles,meta.updated_at,{now,self:false,focusBlock:!!focusBlockId});
 return warningShell({cls:'is-offline is-strong',userId:meta.user_id,title:WARNING_TITLE,bodyHtml:bodyWithContactLink(plain,meta.author_email,name)});
}
function resolveChangedIds(meta,{meId='',ownChangedBlockIds=null}={}){
 if(meId&&meta?.user_id===meId&&Array.isArray(ownChangedBlockIds))return ownChangedBlockIds;
 return meta?.changed_block_ids||[];
}
function workInProgressHtml(metas,doc,{meId='',now=Date.now(),ownChangedBlockIds=null}={}){
 const rows=(metas||[]).filter(m=>m&&m.user_id);
 if(!rows.length)return '';
 const items=rows.map(m=>{
  const self=m.user_id===meId;
  const name=self?'Vous':personDisplayName(m);
  const titles=blockTitles(doc,resolveChangedIds(m,{meId,ownChangedBlockIds}));
  const where=titles.length?' · '+esc(blockPhrase(titles)):'';
  const when=relativeAgo(m.updated_at,now)||formatDate(m.updated_at);
  const contact=self?'':' · '+writeLink(m.author_email,personDisplayName(m));
  const hint=self?' — pensez à publier':'';
  return '<li><strong>'+esc(name)+'</strong> · brouillon non publié'+where+' · dernière modification '+esc(when)+contact+hint+'</li>';
 }).join('');
 return '<section class="work-in-progress" aria-label="Travail en cours"><h3>Travail en cours</h3><ul>'+items+'</ul></section>';
}
function presenceLiveText(name){return WARNING_TITLE+'. '+presenceLiveBody(name);}
function presenceInactiveText(name,iso,now=Date.now()){return WARNING_TITLE+'. '+presenceInactiveBody(name,iso,now);}
function offlineDraftText(name,titles,iso,opts={}){return (opts.self?'':WARNING_TITLE+'. ')+offlineDraftBody(name,titles,iso,opts);}
const api={TZ,INACTIVITY_MS,AUTOSAVE_MS,WARNING_TITLE,esc,formatDate,minutesAgo,relativeAgo,inactiveSince,isInactive,personDisplayName,changedBlockIds,blockTitles,formatBlockList,blockPhrase,reminderText,presenceLiveText,presenceInactiveText,presenceLiveBody,presenceInactiveBody,offlineDraftText,offlineDraftBody,conflictConfirmText,mailtoHref,writeLink,bodyWithContactLink,presenceBannerHtml,offlineBannerHtml,resolveChangedIds,workInProgressHtml};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.GCDrafts=api;
})(typeof globalThis!=='undefined'?globalThis:this);
