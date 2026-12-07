// Historique des versions d'un scénario : date en heure de Zurich, liste des versions et différences lisibles.
// Fonctions pures (sans accès au réseau ni à la page), utilisables par le canevas et par les tests.
(function(root){
'use strict';
const KEEP=30,TZ='Europe/Zurich';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function formatDate(iso){const d=new Date(iso);if(!iso||Number.isNaN(d.getTime()))return '';return d.toLocaleString('fr-CH',{timeZone:TZ,day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});}
const SECTIONS={scenarioInfo:'Fiche scénario',situation:'Scène et personnages',characters:'Scène et personnages',blocks:'Objectifs et actions',betweenDialogues:'Objectifs et actions',blocksChronological:'Objectifs et actions',requireAllActiveBlocks:'Objectifs et actions',states:'États cliniques',transitions:'États cliniques',review:'Relecture et validation'};
const SECTION_ORDER=['Fiche scénario','Scène et personnages','Objectifs et actions','États cliniques','Relecture et validation','Autres'];
const LABELS={physicalMaterials:'Matériel physique',careService:'Service de soins',scenarioInfo:'Fiche',reference:'ID scénario',scenarioId:'ID du scénario',trainingLevel:'Niveau visé',scenarioTitle:'Nom du scénario',modality:'Modalité',institution:'Site',siteId:'Site (identifiant)',objectives:'Objectifs',objectiveItems:'Objectifs pédagogiques',competencies:'Compétences',summary:'Résumé',clinicalContacts:'Référents cliniques',pedagogicalContacts:'Référents pédagogiques',variantLabel:'Variante',variantNumber:'Numéro de variante',service:'Service de soins',audience:'Public visé',
 situation:'Situation',title:'Titre',patient:'Patient',room:'Lieu',initial:'Situation initiale',time:'Moment',equipment:'Matériel',briefing:'Briefing',prescriptions:'Prescriptions',media:'Médias',startPosition:'Position de départ',
 characters:'Personnages',role:'Rôle',appearance:'Apparence',voice:'Voix',behaviors:'Comportements',description:'Description',dialogue:'Dialogue',initialBehaviorId:'Comportement initial',
 blocks:'Blocs',actions:'Actions',gesture:'Geste attendu',choices:'Choix',expected:'Attendu',info:'Informations',feedback:'Retour à l’apprenant',trigger:'Déclencheur',delay:'Délai',reaction:'Réaction',criteria:'Critères',references:'Références',order:'Ordre',parallel:'Parallèle',status:'Statut',prerequisites:'Prérequis',source:'Source',kind:'Type',enabled:'Actif',speaker:'Interlocuteur',triggerMode:'Mode de déclenchement',repeat:'Répétition',continuation:'Suite',objectiveIds:'Objectifs associés',
 states:'États cliniques',fr:'Fréquence respiratoire',spo2:'SpO₂',pulse:'Pouls',bp:'Tension',temp:'Température',signs:'Signes',transitions:'Transitions',from:'De',to:'Vers',effects:'Effets',
 review:'Relecture',clinical:'Validation clinique',pedagogical:'Validation pédagogique',notes:'Notes',betweenDialogues:'Dialogues entre blocs',name:'Nom',caption:'Légende',type:'Type',url:'Lien',storagePath:'Fichier',size:'Taille',lastName:'Nom',firstName:'Prénom',email:'E-mail',function:'Fonction',blocksChronological:'Blocs dans l’ordre chronologique',requireAllActiveBlocks:'Tous les blocs actifs requis',requireAllActiveActions:'Toutes les actions actives requises'};
const IGNORED=new Set(['updatedAt','version','format','executionPlan','lttChoicePrefillVersion','id','data']);
const humanize=k=>String(k).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase());
const label=k=>LABELS[k]||humanize(k);
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
function itemName(o,i){if(!isObj(o))return null;const n=o.title||o.name||o.label||((o.firstName||o.lastName)&&[o.firstName,o.lastName].filter(Boolean).join(' '))||o.reference||'';return n?String(n):'élément n° '+(i+1);}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function show(v){if(v===undefined||v===null||v==='')return '(vide)';if(typeof v==='boolean')return v?'oui':'non';if(typeof v==='object')return JSON.stringify(v);const s=String(v).replace(/\s+/g,' ').trim();return s.length>160?s.slice(0,157)+'…':s;}
// Différences lisibles entre deux documents de scénario : [{section,path:[...],kind:'modifié'|'ajouté'|'retiré',before,after,name}]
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
    for(const [id,[x,i]] of am)if(!bm.has(id))push(section,path,'retiré',itemName(x,i),undefined,itemName(x,i));
    for(const [id,[x,i]] of bm)if(!am.has(id))push(section,path,'ajouté',undefined,itemName(x,i),itemName(x,i));
    for(const [id,[x,i]] of bm)if(am.has(id)){const [y,j]=am.get(id);if(!same(y,x))walk(y,x,section,[...path,'« '+(itemName(x,i)||itemName(y,j))+' »']);}
    const order=a.filter(x=>bm.has(x.id)).map(x=>x.id),order2=b.filter(x=>am.has(x.id)).map(x=>x.id);
    if(!same(order,order2))push(section,path,'modifié','ordre précédent','nouvel ordre','ordre');
    return;
   }
   if(a.every(x=>!isObj(x)&&!Array.isArray(x))&&b.every(x=>!isObj(x)&&!Array.isArray(x))){
    for(const x of a)if(!b.includes(x))push(section,path,'retiré',show(x),undefined,show(x));
    for(const x of b)if(!a.includes(x))push(section,path,'ajouté',undefined,show(x),show(x));
    return;
   }
   const n=Math.max(a.length,b.length);
   for(let i=0;i<n;i++){if(i>=a.length)push(section,path,'ajouté',undefined,itemName(b[i],i)||show(b[i]),itemName(b[i],i)||show(b[i]));else if(i>=b.length)push(section,path,'retiré',itemName(a[i],i)||show(a[i]),undefined,itemName(a[i],i)||show(a[i]));else if(!same(a[i],b[i]))walk(a[i],b[i],section,[...path,'n° '+(i+1)]);}
   return;
  }
  if(same(a,b))return;
  if(a===undefined||a===null||a==='')return push(section,path,'ajouté',undefined,show(b),show(b));
  if(b===undefined||b===null||b==='')return push(section,path,'retiré',show(a),undefined,show(a));
  push(section,path,'modifié',show(a),show(b));
 }
 const A=before||{},B=after||{};
 for(const k of [...new Set([...Object.keys(A),...Object.keys(B)])]){if(IGNORED.has(k))continue;walk(A[k],B[k],SECTIONS[k]||'Autres',[label(k)]);}
 return out;
}
function groupBySection(changes){const g=new Map();for(const c of changes){if(!g.has(c.section))g.set(c.section,[]);g.get(c.section).push(c);}return SECTION_ORDER.filter(s=>g.has(s)).map(s=>({section:s,changes:g.get(s)}));}
function summarize(changes){const n=changes.length;if(!n)return 'Aucune différence.';const c=k=>changes.filter(x=>x.kind===k).length;return n+' différence'+(n>1?'s':'')+' : '+[c('modifié')&&c('modifié')+' modifiée'+(c('modifié')>1?'s':''),c('ajouté')&&c('ajouté')+' ajoutée'+(c('ajouté')>1?'s':''),c('retiré')&&c('retiré')+' retirée'+(c('retiré')>1?'s':'')].filter(Boolean).join(', ')+'.';}
function renderDiff(changes,{limit=150}={}){
 if(!changes.length)return '<p class="history-same">Aucune différence avec la version affichée dans le canevas.</p>';
 let shown=0,html='<p class="history-diff-summary">'+esc(summarize(changes))+'</p>';
 for(const g of groupBySection(changes)){
  const items=[];
  for(const c of g.changes){if(shown>=limit)break;shown++;
   const where=esc(c.path.join(' › '));
   items.push('<li class="diff-'+(c.kind==='modifié'?'changed':c.kind==='ajouté'?'added':'removed')+'"><span class="diff-where">'+where+'</span> '+(c.kind==='modifié'?'<span class="diff-before">'+esc(c.before)+'</span> <span class="diff-arrow" aria-hidden="true">→</span> <span class="diff-after">'+esc(c.after)+'</span>':c.kind==='ajouté'?'<span class="diff-tag">ajouté</span> '+esc(c.name||c.after):'<span class="diff-tag">retiré</span> '+esc(c.name||c.before))+'</li>');}
  if(items.length)html+='<h4>'+esc(g.section)+'</h4><ul class="history-diff">'+items.join('')+'</ul>';
 }
 if(changes.length>shown)html+='<p class="hint">… et '+(changes.length-shown)+' autre'+(changes.length-shown>1?'s':'')+' différence'+(changes.length-shown>1?'s':'')+'.</p>';
 return html;
}
// Liste des versions : { version_no, created_at, author_name, comment, is_restore, restored_from }
function versionLine(v){return 'Version n° '+v.version_no+(v.is_restore?' · restauration de la n° '+v.restored_from:'');}
function renderVersionList(versions,{selected=null,esc:e=esc}={}){
 if(!versions.length)return '<p class="hint">Aucune version publiée pour ce scénario.</p>';
 return '<ol class="history-list" aria-label="Versions publiées">'+versions.map((v,i)=>'<li><button type="button" class="history-item'+(v.version_no===selected?' active':'')+'" data-history-version="'+Number(v.version_no)+'"'+(v.version_no===selected?' aria-current="true"':'')+'><span class="history-item-head"><strong>'+e(versionLine(v))+'</strong>'+(i===0?'<span class="history-badge">Version actuelle</span>':'')+'</span><span class="history-item-meta">'+e(formatDate(v.created_at))+' · '+e(v.author_name||'Auteur inconnu')+'</span>'+(v.comment?'<span class="history-item-comment">'+e(v.comment)+'</span>':'<span class="history-item-comment muted">Sans commentaire</span>')+'</button></li>').join('')+'</ol>';
}
// Résultat d'une publication : 'ok' | 'conflict'
function outcome(res){return res&&res.ok===true?'ok':res&&res.conflict===true?'conflict':'error';}
function conflictText(res){const who=res?.current_author?' par '+res.current_author:'',when=res?.current_at?' le '+formatDate(res.current_at):'';return 'Une autre personne a publié ce scénario'+who+when+(res?.current_version_no?' (version n° '+res.current_version_no+')':'')+' depuis le début de votre brouillon.'+(res?.current_comment?' Commentaire : « '+res.current_comment+' ».':'');}
const api={KEEP,TZ,formatDate,diffScenarios,groupBySection,summarize,renderDiff,renderVersionList,versionLine,outcome,conflictText,label};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.GCHistory=api;
})(typeof globalThis!=='undefined'?globalThis:this);
