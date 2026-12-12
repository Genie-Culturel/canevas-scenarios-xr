// Historique des versions d'un scénario : date en heure de Zurich, liste des versions et différences lisibles.
// Fonctions pures (sans accès au réseau ni à la page), utilisables par le canevas et par les tests.
(function(root){
'use strict';
const KEEP=30,TZ='Europe/Zurich';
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
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function formatDate(iso){
 if(root.GCI18n&&typeof root.GCI18n.formatDate==='function')return root.GCI18n.formatDate(iso);
 const d=new Date(iso);if(!iso||Number.isNaN(d.getTime()))return '';
 return d.toLocaleString('fr-CH',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}
// Kind identifiers stay FR (structural API / tests). Display uses t().
const KIND_CHANGED=t('history.diff_changed'),KIND_ADDED='ajouté',KIND_REMOVED='retiré';
function sectionName(key){
 const map={
  scenarioInfo:()=>t('nav.profile'),
  situation:()=>t('nav.situation'),
  characters:()=>t('nav.situation'),
  blocks:()=>t('nav.blocks'),
  betweenDialogues:()=>t('nav.blocks'),
  blocksChronological:()=>t('nav.blocks'),
  requireAllActiveBlocks:()=>t('nav.blocks'),
  states:()=>t('nav.states'),
  transitions:()=>t('nav.states'),
  review:()=>t('nav.delivery')
 };
 return (map[key]?map[key]():null)||t('history.section.other');
}
function sectionOrder(){
 return [t('nav.profile'),t('nav.situation'),t('nav.blocks'),t('nav.states'),t('nav.delivery'),t('history.section.other')];
}
const LABEL_KEYS={
 physicalMaterials:'history.label.physicalMaterials',careService:'history.label.careService',scenarioInfo:'history.label.scenarioInfo',
 reference:'history.label.reference',scenarioId:'history.label.scenarioId',trainingLevel:'history.label.trainingLevel',
 scenarioTitle:'history.label.scenarioTitle',modality:'history.label.modality',institution:'history.label.institution',
 siteId:'history.label.siteId',objectives:'history.label.objectives',objectiveItems:'history.label.objectiveItems',
 competencies:'history.label.competencies',summary:'history.label.summary',clinicalContacts:'history.label.clinicalContacts',
 pedagogicalContacts:'history.label.pedagogicalContacts',variantLabel:'history.label.variantLabel',variantNumber:'history.label.variantNumber',
 service:'history.label.service',audience:'history.label.audience',situation:'history.label.situation',title:'history.label.title',
 patient:'history.label.patient',room:'history.label.room',initial:'history.label.initial',time:'history.label.time',
 equipment:'history.label.equipment',briefing:'history.label.briefing',prescriptions:'history.label.prescriptions',
 media:'history.label.media',startPosition:'history.label.startPosition',characters:'history.label.characters',
 role:'history.label.role',appearance:'history.label.appearance',voice:'history.label.voice',behaviors:'history.label.behaviors',
 description:'history.label.description',dialogue:'history.label.dialogue',initialBehaviorId:'history.label.initialBehaviorId',
 blocks:'history.label.blocks',actions:'history.label.actions',gesture:'history.label.gesture',choices:'history.label.choices',
 expected:'history.label.expected',info:'history.label.info',feedback:'history.label.feedback',trigger:'history.label.trigger',
 delay:'history.label.delay',reaction:'history.label.reaction',criteria:'history.label.criteria',references:'history.label.references',
 order:'history.label.order',parallel:'history.label.parallel',status:'history.label.status',prerequisites:'history.label.prerequisites',
 source:'history.label.source',kind:'history.label.kind',enabled:'history.label.enabled',speaker:'history.label.speaker',
 triggerMode:'history.label.triggerMode',repeat:'history.label.repeat',continuation:'history.label.continuation',
 objectiveIds:'history.label.objectiveIds',states:'history.label.states',fr:'history.label.fr',spo2:'history.label.spo2',
 pulse:'history.label.pulse',bp:'history.label.bp',temp:'history.label.temp',signs:'history.label.signs',
 transitions:'history.label.transitions',from:'history.label.from',to:'history.label.to',effects:'history.label.effects',
 review:'history.label.review',clinical:'history.label.clinical',pedagogical:'history.label.pedagogical',notes:'history.label.notes',
 betweenDialogues:'history.label.betweenDialogues',name:'history.label.name',caption:'history.label.caption',type:'history.label.type',
 url:'history.label.url',storagePath:'history.label.storagePath',size:'history.label.size',lastName:'history.label.lastName',
 firstName:'history.label.firstName',email:'history.label.email',function:'history.label.function',
 blocksChronological:'history.label.blocksChronological',requireAllActiveBlocks:'history.label.requireAllActiveBlocks',
 requireAllActiveActions:'history.label.requireAllActiveActions'
};
const IGNORED=new Set(['updatedAt','version','format','executionPlan','lttChoicePrefillVersion','id','data']);
const humanize=k=>String(k).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const label=k=>LABEL_KEYS[k]?t(LABEL_KEYS[k]):humanize(k);
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
function itemName(o,i){if(!isObj(o))return null;const n=o.title||o.name||o.label||((o.firstName||o.lastName)&&[o.firstName,o.lastName].filter(Boolean).join(' '))||o.reference||'';return n?String(n):t('history.item_n',{n:i+1});}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function show(v){if(v===undefined||v===null||v==='')return t('common.empty');if(typeof v==='boolean')return v?t('common.yes'):t('common.no');if(typeof v==='object')return JSON.stringify(v);const s=String(v).replace(/\s+/g,' ').trim();return s.length>160?s.slice(0,157)+'…':s;}
// Différences lisibles entre deux documents de scénario : [{section,path:[...],kind:t('history.diff_changed')|'ajouté'|'retiré',before,after,name}]
const isEmpty=v=>v===undefined||v===null||v===''||(Array.isArray(v)&&!v.length)||(isObj(v)&&!Object.keys(v).length);
function diffScenarios(before,after){
 const out=[];
 const push=(section,path,kind,b,a,name)=>out.push({section,path,kind,before:b,after:a,name});
 function walk(a,b,section,path){
  if(isEmpty(a)&&isEmpty(b))return;
  if(isObj(a)&&isObj(b)){for(const k of [...new Set([...Object.keys(a),...Object.keys(b)])]){if(IGNORED.has(k)&&path.length)continue;if(IGNORED.has(k)&&!path.length)continue;walk(a[k],b[k],section,[...path,label(k)]);}return;}
  if(Array.isArray(a)&&Array.isArray(b)){
   const keyed=[...a,...b].every(x=>isObj(x)&&x.id!==undefined);
   if(keyed&&(a.length||b.length)){
    const am=new Map(a.map((x,i)=>[x.id,[x,i]])),bm=new Map(b.map((x,i)=>[x.id,[x,i]]));
    for(const [id,[x,i]] of am)if(!bm.has(id))push(section,path,KIND_REMOVED,itemName(x,i),undefined,itemName(x,i));
    for(const [id,[x,i]] of bm)if(!am.has(id))push(section,path,KIND_ADDED,undefined,itemName(x,i),itemName(x,i));
    for(const [id,[x,i]] of bm)if(am.has(id)){const [y,j]=am.get(id);if(!same(y,x))walk(y,x,section,[...path,'« '+(itemName(x,i)||itemName(y,j))+' »']);}
    const order=a.filter(x=>bm.has(x.id)).map(x=>x.id),order2=b.filter(x=>am.has(x.id)).map(x=>x.id);
    if(!same(order,order2))push(section,path,KIND_CHANGED,t('history.order_before'),t('history.order_after'),t('history.order'));
    return;
   }
   if(a.every(x=>!isObj(x)&&!Array.isArray(x))&&b.every(x=>!isObj(x)&&!Array.isArray(x))){
    for(const x of a)if(!b.includes(x))push(section,path,KIND_REMOVED,show(x),undefined,show(x));
    for(const x of b)if(!a.includes(x))push(section,path,KIND_ADDED,undefined,show(x),show(x));
    return;
   }
   const n=Math.max(a.length,b.length);
   for(let i=0;i<n;i++){if(i>=a.length)push(section,path,KIND_ADDED,undefined,itemName(b[i],i)||show(b[i]),itemName(b[i],i)||show(b[i]));else if(i>=b.length)push(section,path,KIND_REMOVED,itemName(a[i],i)||show(a[i]),undefined,itemName(a[i],i)||show(a[i]));else if(!same(a[i],b[i]))walk(a[i],b[i],section,[...path,t('history.path_n',{n:i+1})]);}
   return;
  }
  if(same(a,b))return;
  if(a===undefined||a===null||a==='')return push(section,path,KIND_ADDED,undefined,show(b),show(b));
  if(b===undefined||b===null||b==='')return push(section,path,KIND_REMOVED,show(a),undefined,show(a));
  push(section,path,KIND_CHANGED,show(a),show(b));
 }
 const A=before||{},B=after||{};
 for(const k of [...new Set([...Object.keys(A),...Object.keys(B)])]){if(IGNORED.has(k))continue;walk(A[k],B[k],sectionName(k),[label(k)]);}
 return out;
}
function groupBySection(changes){const g=new Map();for(const c of changes){if(!g.has(c.section))g.set(c.section,[]);g.get(c.section).push(c);}return sectionOrder().filter(s=>g.has(s)).map(s=>({section:s,changes:g.get(s)}));}
function summarize(changes){
 const n=changes.length;if(!n)return t('history.no_diff');
 const c=k=>changes.filter(x=>x.kind===k).length;
 const parts=[
  c(KIND_CHANGED)&&t(c(KIND_CHANGED)===1?'history.diff_changed.one':'history.diff_changed.other',{n:c(KIND_CHANGED)}),
  c(KIND_ADDED)&&t(c(KIND_ADDED)===1?'history.diff_added.one':'history.diff_added.other',{n:c(KIND_ADDED)}),
  c(KIND_REMOVED)&&t(c(KIND_REMOVED)===1?'history.diff_removed.one':'history.diff_removed.other',{n:c(KIND_REMOVED)})
 ].filter(Boolean).join(', ');
 // Prefer plural form via pipe in history.diff_summary
 const forms=t('history.diff_summary',{n,parts});
 if(forms.includes('|')){
  const [one,other]=forms.split('|');
  return (Math.abs(n)===1?one:other)||forms;
 }
 return forms;
}
function renderDiff(changes,{limit=150}={}){
 if(!changes.length)return '<p class="history-same">'+esc(t('history.same'))+'</p>';
 let shown=0,html='<p class="history-diff-summary">'+esc(summarize(changes))+'</p>';
 for(const g of groupBySection(changes)){
  const items=[];
  for(const c of g.changes){if(shown>=limit)break;shown++;
   const where=esc(c.path.join(' › '));
   items.push('<li class="diff-'+(c.kind===KIND_CHANGED?'changed':c.kind===KIND_ADDED?'added':'removed')+'"><span class="diff-where">'+where+'</span> '+(c.kind===KIND_CHANGED?'<span class="diff-before">'+esc(c.before)+'</span> <span class="diff-arrow" aria-hidden="true">→</span> <span class="diff-after">'+esc(c.after)+'</span>':c.kind===KIND_ADDED?'<span class="diff-tag">'+esc(t('history.tag.added'))+'</span> '+esc(c.name||c.after):'<span class="diff-tag">'+esc(t('history.tag.removed'))+'</span> '+esc(c.name||c.before))+'</li>');}
  if(items.length)html+='<h4>'+esc(g.section)+'</h4><ul class="history-diff">'+items.join('')+'</ul>';
 }
 if(changes.length>shown){
  const left=changes.length-shown;
  const more=t('history.more_diffs',{n:left});
  const text=more.includes('|')?(left===1?more.split('|')[0]:more.split('|')[1]):more;
  html+='<p class="hint">'+esc(text)+'</p>';
 }
 return html;
}
// Liste des versions : { version_no, created_at, author_name, comment, is_restore, restored_from }
function versionLine(v){
 if(v.is_restore)return t('history.version_restore',{n:v.version_no,from:v.restored_from});
 return t('history.version_line',{n:v.version_no});
}
function renderVersionList(versions,{selected=null,esc:e=esc}={}){
 if(!versions.length)return '<p class="hint">'+e(t('history.none'))+'</p>';
 return '<ol class="history-list" aria-label="'+e(t('history.list_aria'))+'">'+versions.map((v,i)=>'<li><button type="button" class="history-item'+(v.version_no===selected?' active':'')+'" data-history-version="'+Number(v.version_no)+'"'+(v.version_no===selected?' aria-current="true"':'')+'><span class="history-item-head"><strong>'+e(versionLine(v))+'</strong>'+(i===0?'<span class="history-badge">'+e(t('history.current_badge'))+'</span>':'')+'</span><span class="history-item-meta">'+e(formatDate(v.created_at))+' · '+e(v.author_name||t('common.unknown_author'))+'</span>'+(v.comment?'<span class="history-item-comment">'+e(v.comment)+'</span>':'<span class="history-item-comment muted">'+e(t('history.no_comment'))+'</span>')+'</button></li>').join('')+'</ol>';
}
// Résultat d'une publication : 'ok' | 'conflict'
function outcome(res){return res&&res.ok===true?'ok':res&&res.conflict===true?'conflict':'error';}
function conflictText(res){
 const who=res?.current_author?t('history.conflict_by',{name:res.current_author}):'';
 const when=res?.current_at?t('history.conflict_on',{when:formatDate(res.current_at)}):'';
 const ver=res?.current_version_no?t('history.conflict_ver',{n:res.current_version_no}):'';
 const comment=res?.current_comment?t('history.conflict_comment',{comment:res.current_comment}):'';
 return t('history.conflict',{who,when,ver,comment});
}
const api={KEEP,TZ,formatDate,diffScenarios,groupBySection,summarize,renderDiff,renderVersionList,versionLine,outcome,conflictText,label,t};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.GCHistory=api;
})(typeof globalThis!=='undefined'?globalThis:this);
