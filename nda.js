'use strict';
(function(root){
 const policy={id:'gc-canevas-confidentialite',version:'2026-12-04-v1',title:'Engagement de confidentialité (NDA)',text:'Je reconnais que les propositions et contenus de Génie Culturel accessibles via ce canevas sont confidentiels, propriété de Génie Culturel et protégés par le droit d’auteur. Toute reproduction, diffusion, adaptation ou exploitation de ces contenus, totale ou partielle, sans accord écrit préalable de Génie Culturel est interdite.'};
 // The wording is based on the existing GC Mockup checkbox and applies to GC content.
 // This browser receipt is neither a server-side access control nor a bilateral signed agreement.
 const fingerprint=JSON.stringify([policy.id,policy.version,policy.text]);
 function hasConsent(record,profile){return !!profile?.active&&record?.profileId===profile.id&&record.policyId===policy.id&&record.version===policy.version&&record.fingerprint===fingerprint&&record.accepted===true&&typeof record.acceptedAt==='string'&&Number.isFinite(Date.parse(record.acceptedAt));}
 function receipt(profile,checked,now=new Date().toISOString()){if(!profile?.active||!checked)throw Error('Cochez l’engagement de confidentialité pour accéder au canevas.');if(!Number.isFinite(Date.parse(now)))throw Error('Date d’acceptation invalide.');return {profileId:profile.id,policyId:policy.id,version:policy.version,fingerprint,accepted:true,acceptedAt:now,storage:'browser'};}
 const core={policy,hasConsent,receipt};root.GCNDACore=core;if(typeof module!=='undefined')module.exports=core;if(typeof document==='undefined')return;
 const key='gc-xr-nda-acceptances-v1',esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function records(){try{const data=JSON.parse(localStorage.getItem(key)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{};}catch{return {};}}
 const recordKey=p=>p.id+':'+policy.version;
 function get(p){return records()[recordKey(p)]||null;}
 function accepted(p){return hasConsent(get(p),p);}
 const modal=document.createElement('dialog');modal.id='nda-dialog';modal.setAttribute('aria-labelledby','nda-title');modal.setAttribute('aria-describedby','nda-intro');document.body.append(modal);
 modal.addEventListener('cancel',e=>e.preventDefault());
 function requireConsent(profile,onAccept,onDecline){modal.innerHTML=`<p class="nda-kicker">Avant votre première ouverture</p><h2 id="nda-title">${esc(policy.title)}</h2><p id="nda-intro">Merci de prendre connaissance de cet engagement avant d’accéder au canevas et aux propositions de Génie Culturel.</p><div class="nda-terms"><p>${esc(policy.text)}</p></div><p class="hint">Cet engagement concerne les contenus de Génie Culturel. Les contenus pédagogiques et cliniques que votre institution fournit restent les siens.</p><form id="nda-form"><label class="nda-check"><input type="checkbox" id="nda-checked" required><span>J’ai lu et j’accepte cet engagement de confidentialité.</span></label><p id="nda-error" role="alert"></p><div class="toolbar"><button type="submit" id="nda-accept" class="primary" disabled>Accepter et ouvrir le canevas</button><button type="button" id="nda-decline">Quitter</button></div></form><p class="hint">Version ${esc(policy.version)} · Acceptation enregistrée pour votre accès sur ce navigateur.</p>`;
 const checkbox=modal.querySelector('#nda-checked'),button=modal.querySelector('#nda-accept');checkbox.checked=false;button.disabled=true;checkbox.onchange=()=>button.disabled=!checkbox.checked;
 modal.querySelector('#nda-decline').onclick=()=>{modal.close();onDecline?.();};modal.querySelector('#nda-form').onsubmit=e=>{e.preventDefault();try{const record=receipt(profile,checkbox.checked),all=records();all[recordKey(profile)]=record;localStorage.setItem(key,JSON.stringify(all));if(!accepted(profile))throw Error('L’acceptation n’a pas pu être enregistrée.');modal.close();onAccept();}catch(err){modal.querySelector('#nda-error').textContent=err.message;}};
 if(!modal.open)modal.showModal();checkbox.focus();}
 function status(p){const r=get(p);return hasConsent(r,p)?'Confidentialité acceptée sur cet appareil le '+new Date(r.acceptedAt).toLocaleDateString('fr-CH'):'Confidentialité : à accepter sur cet appareil';}
 root.GCNDA={policy,accepted,require:requireConsent,status};
})(globalThis);
