'use strict';
(function(root){
 function interpolate(template,params){
  if(!params)return template;
  return String(template).replace(/\{(\w+)\}/g,(_,k)=>params[k]==null?'':String(params[k]));
 }
 function frDict(){
  try{
   if(root.GCI18N_DICTS?.fr)return root.GCI18N_DICTS.fr;
   if(typeof require!=='undefined'){
    const d=require('./i18n/fr.js');
    return root.GCI18N_DICTS?.fr||d;
   }
  }catch{}
  return null;
 }
 function t(key,params){
  if(root.GCI18n&&typeof root.GCI18n.t==='function')return root.GCI18n.t(key,params);
  const d=frDict();
  const raw=d?d[key]:null;
  const text=typeof raw==='string'?raw:(raw&&raw.text)||key;
  return interpolate(text,params);
 }
 function frText(key){
  if(root.GCI18n&&typeof root.GCI18n.textOf==='function'){
   const v=root.GCI18n.textOf('fr',key);
   if(v!=null)return v;
  }
  const d=frDict();
  const raw=d?d[key]:null;
  return typeof raw==='string'?raw:(raw&&raw.text)||'';
 }
 const POLICY_ID='gc-canevas-confidentialite';
 const POLICY_VERSION='2026-12-04-v2';
 // Fingerprint always on FR canonical legal text so locale switch does not invalidate consent.
 function policyCanonicalFr(){return frText('nda.policy_text');}
 function fingerprint(){return JSON.stringify([POLICY_ID,POLICY_VERSION,policyCanonicalFr()]);}
 const policy={
  id:POLICY_ID,
  version:POLICY_VERSION,
  get title(){return t('nda.title');},
  get text(){return t('nda.policy_text');}
 };
 // The wording is based on the existing GC Mockup checkbox and applies to GC content.
 // This browser receipt is neither a server-side access control nor a bilateral signed agreement.
 function hasConsent(record,profile){return !!profile?.active&&record?.profileId===profile.id&&record.policyId===POLICY_ID&&record.version===POLICY_VERSION&&record.fingerprint===fingerprint()&&record.accepted===true&&typeof record.acceptedAt==='string'&&Number.isFinite(Date.parse(record.acceptedAt));}
 function receipt(profile,checked,now=new Date().toISOString()){if(!profile?.active||!checked)throw Error(t('nda.must_check'));if(!Number.isFinite(Date.parse(now)))throw Error(t('nda.invalid_date'));return {profileId:profile.id,policyId:POLICY_ID,version:POLICY_VERSION,fingerprint:fingerprint(),accepted:true,acceptedAt:now,storage:'browser'};}
 const core={policy,hasConsent,receipt,t};root.GCNDACore=core;if(typeof module!=='undefined')module.exports=core;if(typeof document==='undefined')return;
 const key='gc-xr-nda-acceptances-v1',esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function records(){try{const data=JSON.parse(localStorage.getItem(key)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{};}catch{return {};}}
 const recordKey=p=>p.id+':'+POLICY_VERSION;
 function get(p){return records()[recordKey(p)]||null;}
 function accepted(p){return hasConsent(get(p),p);}
 const modal=document.createElement('dialog');modal.id='nda-dialog';modal.setAttribute('aria-labelledby','nda-title');modal.setAttribute('aria-describedby','nda-intro');document.body.append(modal);
 modal.addEventListener('cancel',e=>e.preventDefault());
 function requireConsent(profile,onAccept,onDecline){
  modal.innerHTML=`<p class="nda-kicker">${esc(t('nda.kicker'))}</p><h2 id="nda-title">${esc(policy.title)}</h2><p id="nda-intro">${esc(t('nda.intro'))}</p><div class="nda-terms"><p>${esc(policy.text)}</p></div><p class="hint">${esc(t('nda.hint_scope'))}</p><form id="nda-form"><label class="nda-check"><input type="checkbox" id="nda-checked" required><span>${esc(t('nda.checkbox'))}</span></label><p id="nda-error" role="alert"></p><div class="toolbar"><button type="submit" id="nda-accept" class="primary" disabled>${esc(t('nda.accept'))}</button><button type="button" id="nda-decline">${esc(t('nda.decline'))}</button></div></form><p class="hint">${esc(t('nda.version_hint',{version:POLICY_VERSION}))}</p>`;
  const checkbox=modal.querySelector('#nda-checked'),button=modal.querySelector('#nda-accept');checkbox.checked=false;button.disabled=true;checkbox.onchange=()=>button.disabled=!checkbox.checked;
  modal.querySelector('#nda-decline').onclick=()=>{modal.close();onDecline?.();};modal.querySelector('#nda-form').onsubmit=e=>{e.preventDefault();try{const record=receipt(profile,checkbox.checked),all=records();all[recordKey(profile)]=record;localStorage.setItem(key,JSON.stringify(all));if(!accepted(profile))throw Error(t('nda.save_failed'));modal.close();onAccept();}catch(err){modal.querySelector('#nda-error').textContent=err.message;}};
  if(!modal.open)modal.showModal();checkbox.focus();
 }
 function status(p){
  const r=get(p);
  if(hasConsent(r,p)){
   const when=(root.GCI18n&&root.GCI18n.formatDateOnly)?root.GCI18n.formatDateOnly(r.acceptedAt):new Date(r.acceptedAt).toLocaleDateString('fr-CH');
   return t('nda.status_accepted',{when});
  }
  return t('nda.status_pending');
 }
 root.GCNDA={policy,accepted,require:requireConsent,status,t};
})(globalThis);
