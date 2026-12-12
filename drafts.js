// Brouillons serveur, présence d’édition et textes d’avertissement (fonctions pures).
// Utilisé par le canevas et par les tests verify-drafts-*.cjs.
(function(root){
'use strict';
const TZ='Europe/Zurich';
const INACTIVITY_MS=20*60*1000;
const AUTOSAVE_MS=60*1000;
const t=(key,params)=>{
 if(root.GCI18n?.t)return root.GCI18n.t(key,params);
 try{if(!root.GCI18N_DICTS?.fr&&typeof require!=='undefined')require('./i18n/fr.js');}catch{}
 const fr=root.GCI18N_DICTS?.fr?.[key];
 const text=typeof fr==='string'?fr:fr?.text;
 if(text==null)return key;
 return String(text).replace(/\{(\w+)\}/g,(_,k)=>params&&params[k]!=null?String(params[k]):'');
};
const warningTitle=()=>t('draft.warning_title');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function formatDate(iso){
 if(root.GCI18n?.formatDate)return root.GCI18n.formatDate(iso);
 const d=new Date(iso);if(!iso||Number.isNaN(d.getTime()))return '';
 return d.toLocaleString(root.GCI18n?.bcp47?.()||'fr-CH',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
function minutesAgo(iso,now=Date.now()){const t0=new Date(iso).getTime();if(!iso||Number.isNaN(t0))return null;return Math.max(0,Math.floor((now-t0)/60000));}
function relativeAgo(iso,now=Date.now()){
 const m=minutesAgo(iso,now);if(m===null)return '';
 if(m<1)return t('presence.ago_lt1');
 if(m===1)return t('presence.ago_1min');
 if(m<60)return t('presence.ago_mins',{n:m});
 const h=Math.floor(m/60);
 if(h<48)return h===1?t('presence.ago_1h'):t('presence.ago_hours',{n:h});
 return formatDate(iso);
}
function inactiveSince(iso,now=Date.now()){
 const m=minutesAgo(iso,now);if(m===null)return '';
 if(m<1)return t('presence.inactive_lt1');
 return t('presence.inactive_mins',{n:m});
}
function isInactive(iso,now=Date.now()){const t0=new Date(iso).getTime();return !!iso&&!Number.isNaN(t0)&&(now-t0)>=INACTIVITY_MS;}
function personDisplayName(source={}){
 const email=String(source.email||source.author_email||'').trim();
 const raw=String(source.name||source.author_name||'').trim();
 return raw||email||t('common.person');
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function stripNoise(value){
 if(Array.isArray(value))return value.map(stripNoise);
 if(!value||typeof value!=='object')return value;
 const o={};
 for(const [k,v] of Object.entries(value)){if(k==='updatedAt')continue;o[k]=stripNoise(v);}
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
 const map=new Map((doc?.blocks||[]).map(b=>[b.id,b.title||t('draft.block_fallback')]));
 return (ids||[]).map(id=>({id,title:map.get(id)||t('draft.block_removed')}));
}
function formatBlockList(titles){
 if(!titles?.length)return '';
 const names=titles.map(x=>x.title||t('draft.block_fallback'));
 const and=t('draft.and');
 if(names.length===1)return names[0];
 if(names.length===2)return names[0]+' '+and+' '+names[1];
 return names.slice(0,-1).join(', ')+' '+and+' '+names.at(-1);
}
function blockPhrase(titles){
 if(!titles?.length)return '';
 if(titles.length===1)return t('draft.block_phrase.one',{title:titles[0].title});
 return t('draft.block_phrase.other',{list:formatBlockList(titles)});
}
function reminderText(iso){return t('draft.reminder',{when:formatDate(iso)});}
function mailtoHref(email,name){
 const e=String(email||'').trim();
 if(!e||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))return '';
 const hello=t('draft.mailto_hello')+(name?' '+name:'');
 return 'mailto:'+encodeURIComponent(e)+'?subject='+encodeURIComponent(t('draft.mailto_subject'))+'&body='+encodeURIComponent(hello+',\n\n');
}
function writeLink(email,name){
 const who=name||t('common.this_person');
 const mail=mailtoHref(email,who);
 const label=t('draft.write_to',{name:who});
 if(!mail)return esc(label);
 return '<a class="presence-contact" href="'+esc(mail)+'">'+esc(label)+'</a>';
}
function presenceLiveBody(name){return t('presence.live_body',{name});}
function presenceInactiveBody(name,iso,now=Date.now()){return t('presence.inactive_body',{name,inactive:inactiveSince(iso,now)});}
function offlineDraftBody(name,titles,iso,{now=Date.now(),self=false,focusBlock=false}={}){
 const when=relativeAgo(iso,now)||t('draft.recently');
 if(self){
  const where=blockPhrase(titles);
  if(where)return t('presence.offline_self_where',{where,when});
  return t('presence.offline_self',{when});
 }
 const who=name||t('common.a_person');
 if(focusBlock||(titles&&titles.length===1))return t('presence.offline_focus',{who,when});
 const where=blockPhrase(titles);
 if(where)return t('presence.offline_where',{who,where,when});
 return t('presence.offline_generic',{who,when});
}
function conflictConfirmText(name){return t('draft.conflict_confirm',{name});}
function bodyWithContactLink(plainBody,email,name){
 const who=name||'';
 if(!who)return esc(plainBody);
 const mail=mailtoHref(email,who);
 if(!mail)return esc(plainBody);
 const lower=plainBody.toLocaleLowerCase('fr');
 const needles=[
  t('draft.contact_needle',{name:who}).toLocaleLowerCase('fr'),
  ('contactez '+who).toLocaleLowerCase('fr'),
  ('kontaktieren sie '+who).toLocaleLowerCase('fr')
 ];
 let i=-1,needleLen=0;
 for(const n of needles){const at=lower.lastIndexOf(n);if(at>=0){i=at;needleLen=n.length;break;}}
 if(i<0){
  const at=plainBody.lastIndexOf(who);
  if(at<0)return esc(plainBody);
  return esc(plainBody.slice(0,at))+'<a class="presence-contact" href="'+esc(mail)+'">'+esc(who)+'</a>'+esc(plainBody.slice(at+who.length));
 }
 const before=plainBody.slice(0,i),matched=plainBody.slice(i,i+needleLen),after=plainBody.slice(i+needleLen);
 const leadLen=matched.length-who.length;
 return esc(before)+esc(matched.slice(0,Math.max(0,leadLen)))+'<a class="presence-contact" href="'+esc(mail)+'">'+esc(who)+'</a>'+esc(after);
}
function warningShell({cls,userId,title,bodyHtml}){
 return '<aside class="presence-banner '+cls+'" role="alert" data-presence-user="'+esc(userId||'')+'"><p class="presence-title"><strong>'+esc(title)+'</strong></p><p class="presence-body">'+bodyHtml+'</p></aside>';
}
function presenceBannerHtml(person,{inactive=false,now=Date.now()}={}){
 const name=personDisplayName(person);
 if(!name||(name===t('common.person')&&!person?.name&&!person?.email&&!person?.author_name))return '';
 const grey=inactive||isInactive(person.last_active,now);
 const plain=grey?presenceInactiveBody(name,person.last_active,now):presenceLiveBody(name);
 return warningShell({cls:(grey?'is-inactive':'is-live is-strong'),userId:person.user_id,title:warningTitle(),bodyHtml:bodyWithContactLink(plain,person.email||person.author_email,name)});
}
function offlineBannerHtml(meta,doc,{now=Date.now(),meId='',focusBlockId=null}={}){
 if(!meta)return '';
 if(meId&&meta.user_id===meId)return '';
 const name=personDisplayName(meta);
 let ids=meta.changed_block_ids||[];
 if(focusBlockId)ids=ids.includes(focusBlockId)?[focusBlockId]:[focusBlockId];
 const titles=blockTitles(doc,ids);
 const plain=offlineDraftBody(name,titles,meta.updated_at,{now,self:false,focusBlock:!!focusBlockId});
 return warningShell({cls:'is-offline is-strong',userId:meta.user_id,title:warningTitle(),bodyHtml:bodyWithContactLink(plain,meta.author_email,name)});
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
  const name=self?t('draft.you'):personDisplayName(m);
  const titles=blockTitles(doc,resolveChangedIds(m,{meId,ownChangedBlockIds}));
  const where=titles.length?' · '+esc(blockPhrase(titles)):'';
  const when=relativeAgo(m.updated_at,now)||formatDate(m.updated_at);
  const contact=self?'':' · '+writeLink(m.author_email,personDisplayName(m));
  const hint=self?t('draft.wip_publish_hint'):'';
  return '<li><strong>'+esc(name)+'</strong> · '+esc(t('draft.wip_unpublished'))+where+' · '+esc(t('draft.wip_last_mod'))+' '+esc(when)+contact+esc(hint)+'</li>';
 }).join('');
 return '<section class="work-in-progress" aria-label="'+esc(t('draft.wip_aria'))+'"><h3>'+esc(t('draft.wip_title'))+'</h3><ul>'+items+'</ul></section>';
}
function presenceLiveText(name){return warningTitle()+'. '+presenceLiveBody(name);}
function presenceInactiveText(name,iso,now=Date.now()){return warningTitle()+'. '+presenceInactiveBody(name,iso,now);}
function offlineDraftText(name,titles,iso,opts={}){return (opts.self?'':warningTitle()+'. ')+offlineDraftBody(name,titles,iso,opts);}
const api={
 TZ,INACTIVITY_MS,AUTOSAVE_MS,esc,formatDate,minutesAgo,relativeAgo,inactiveSince,isInactive,personDisplayName,changedBlockIds,blockTitles,formatBlockList,blockPhrase,reminderText,presenceLiveText,presenceInactiveText,presenceLiveBody,presenceInactiveBody,offlineDraftText,offlineDraftBody,conflictConfirmText,mailtoHref,writeLink,bodyWithContactLink,presenceBannerHtml,offlineBannerHtml,resolveChangedIds,workInProgressHtml,
 get WARNING_TITLE(){return warningTitle();}
};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.GCDrafts=api;
})(typeof globalThis!=='undefined'?globalThis:this);
