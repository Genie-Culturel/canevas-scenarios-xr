'use strict';
/**
 * Validation URL en direct + erreurs de publication structurées (bloc / action / champ)
 * et focus automatique sur le champ fautif.
 */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=__dirname;
const appRoot=fs.existsSync(path.join(root,'dist/app.js'))?path.join(root,'dist'):root;
const samples=JSON.parse(fs.readFileSync(path.join(root,'tests-fixtures/example-scenarios.fixture.json'),'utf8'));
const ltt=samples.find(d=>d.scenarioInfo?.reference==='LTT-SCN-001')||samples[0];
const copy=x=>JSON.parse(JSON.stringify(x));

const registry=new Map();
const pathIndex=new Map();
function makeEl(extra={}){
 const node={
  textContent:'',value:'',innerHTML:'',hidden:true,open:false,disabled:false,inert:false,
  id:'',type:'',tagName:'DIV',focused:false,scrolled:false,ariaInvalid:null,
  dataset:Object.assign({},extra.dataset||{}),
  attributes:Object.assign({},extra.attrs||{}),
  children:[],parentElement:null,
  classList:{
   _set:new Set(String(extra.className||'').split(/\s+/).filter(Boolean)),
   toggle(name,force){if(force===true)this._set.add(name);else if(force===false)this._set.delete(name);else if(this._set.has(name))this._set.delete(name);else this._set.add(name);},
   contains(name){return this._set.has(name);},
   add(name){this._set.add(name);},
   remove(name){this._set.delete(name);}
  },
  style:{},options:[],
  setAttribute(k,v){this.attributes[k]=String(v);if(k==='aria-invalid')this.ariaInvalid=String(v);},
  getAttribute(k){return this.attributes[k]??null;},
  removeAttribute(k){delete this.attributes[k];},
  hasAttribute(k){return Object.prototype.hasOwnProperty.call(this.attributes,k);},
  addEventListener(){},removeEventListener(){},
  appendChild(c){c.parentElement=this;this.children.push(c);return c;},
  replaceChildren(){this.children.length=0;},
  querySelector(sel){return find(this,sel);},
  querySelectorAll(sel){return findAll(this,sel);},
  closest(sel){
   let cur=this;
   while(cur){
    if(sel==='.field'&&cur.classList.contains('field'))return cur;
    if(sel==='label'&&cur.tagName==='LABEL')return cur;
    if(sel.startsWith('.')&&cur.classList.contains(sel.slice(1)))return cur;
    cur=cur.parentElement;
   }
   return null;
  },
  scrollIntoView(){this.scrolled=true;},
  focus(){this.focused=true;},
  showModal(){},close(){},
  matches(){return false;}
 };
 Object.assign(node,extra.props||{});
 return node;
}
function findAll(root,sel){
 const out=[];
 const walk=n=>{
  if(!n)return;
  if(match(n,sel))out.push(n);
  for(const c of n.children||[])walk(c);
 };
 walk(root);
 return out;
}
function find(root,sel){return findAll(root,sel)[0]||null;}
function match(n,sel){
 if(!sel)return false;
 if(sel.startsWith('#'))return n.id===sel.slice(1);
 if(sel.startsWith('[data-path=')){const m=/\[data-path="([^"]*)"\]/.exec(sel);return !!m&&n.dataset.path===m[1];}
 if(sel.startsWith('[data-panel-key=')){const m=/\[data-panel-key="([^"]*)"\]/.exec(sel);return !!m&&n.dataset.panelKey===m[1];}
 if(sel==='details[open]')return n.tagName==='DETAILS'&&n.open;
 if(sel==='details[data-panel-key]')return n.tagName==='DETAILS'&&!!n.dataset.panelKey;
 if(sel==='#view details[open]')return n.tagName==='DETAILS'&&n.open;
 if(sel.startsWith('.'))return n.classList.contains(sel.slice(1));
 if(sel==='.field-url-error')return n.classList.contains('field-url-error');
 return false;
}
const defaultEl=makeEl();
const document={
 body:makeEl({props:{tagName:'BODY'}}),
 querySelector(sel){
  if(sel.startsWith('#')){
   if(!registry.has(sel.slice(1)))registry.set(sel.slice(1),makeEl({props:{id:sel.slice(1)}}));
   return registry.get(sel.slice(1));
  }
  if(sel.startsWith('[data-path=')){
   const m=/\[data-path="([^"]*)"\]/.exec(sel);
   if(m&&pathIndex.has(m[1]))return pathIndex.get(m[1]);
  }
  return find(document.body,sel)||defaultEl;
 },
 querySelectorAll(sel){
  if(sel==='[data-view]'||sel==='[data-summary-path]'||sel==='[data-order-label]'||sel==='[data-path]')return [];
  const all=findAll(document.body,sel);
  return all.length?all:[];
 },
 getElementById(id){
  if(!registry.has(id))registry.set(id,makeEl({props:{id}}));
  return registry.get(id);
 },
 addEventListener(){},
 createElement(tag){return makeEl({props:{tagName:String(tag).toUpperCase()}});}
};
['toast','view','save-status','publish-bar','publish-indicator','publish-detail','publish-open','discard-draft','history-open','selected-scenario-card','scenario-picker','undo-edit','redo-edit','collapse-all','create-block-form','new-block-title','scenario-form','scenario-name','scenario-dialog','scenario-modality','variant-level','publish-form','publish-comment','publish-dialog','conflict-dialog','conflict-text','media-dialog','media-content','help-dialog','help-title','help-text','conversion-dialog','conversion-title','conversion-description','conversion-options','conversion-preview','parent-institution-filter','institution-filter'].forEach(id=>registry.set(id,makeEl({props:{id}})));

const ctx={
 crypto:require('node:crypto').webcrypto,
 TextEncoder,TextDecoder,Blob,URL,Uint8Array,DataView,atob,btoa,
 setTimeout,clearTimeout,console,
 requestAnimationFrame:fn=>fn(),
 document,
 window:{addEventListener(){},document},
 GCFeatures:require(path.join(appRoot,'features.js')),
 GCLTTContent:require(path.join(appRoot,'ltt-content.js'))
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root,'i18n/fr.js'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(root,'i18n/de.js'),'utf8'),ctx);
vm.runInContext(fs.readFileSync(path.join(root,'i18n.js'),'utf8'),ctx);
ctx.GCI18n.init();
vm.runInContext(fs.readFileSync(path.join(appRoot,'app.js'),'utf8').replace(/openDB\(\);\s*$/,''),ctx);

const api=vm.runInContext(`({
 safeUrl,urlFieldInvalid,validate,field,responseEditor,focusValidationTarget,syncUrlFieldValidation,
 normalizeOrderRules
})`,ctx);

// 1. safeUrl / urlFieldInvalid
assert.equal(api.safeUrl('DOC_05'),null);
assert.equal(api.urlFieldInvalid('DOC_05'),true);
assert.equal(api.urlFieldInvalid(''),false);
assert.equal(api.urlFieldInvalid('https://example.com/a.mp3'),false);
assert.ok(api.safeUrl('https://example.com/a.mp3'));
assert.equal(api.safeUrl('javascript:alert(1)'),null);
assert.equal(api.urlFieldInvalid('http://example.com/x'),false);

// 2. Inline field markup
ctx.fixture=copy(ltt);
vm.runInContext('data=normalizeOrderRules(fixture);',ctx);
const bi=vm.runInContext('data.blocks.findIndex(b=>b.actions.some(a=>a.responseOptions))',ctx);
assert.ok(bi>=0,'LTT block with responseOptions required');
const ai=vm.runInContext(`data.blocks[${bi}].actions.findIndex(a=>a.responseOptions)`,ctx);
vm.runInContext(`data.blocks[${bi}].actions[${ai}].responseOptions[0].audioUrl='DOC_05'`,ctx);
const pathPrefix=`blocks.${bi}.actions.${ai}`;
const html=vm.runInContext(`responseEditor(data.blocks[${bi}].actions[${ai}],${JSON.stringify(pathPrefix)})`,ctx);
assert.match(html,/data-url-field="1"/);
assert.match(html,/aria-invalid="true"/);
assert.match(html,/is-invalid/);
assert.match(html,/field-url-error/);
assert.match(html,/https:\/\//);
assert.match(html,/Saisissez une adresse web commençant par https:\/\//);

vm.runInContext(`data.blocks[${bi}].actions[${ai}].responseOptions[0].audioUrl=''`,ctx);
const htmlEmpty=vm.runInContext(`responseEditor(data.blocks[${bi}].actions[${ai}],${JSON.stringify(pathPrefix)})`,ctx);
assert.match(htmlEmpty,/aria-invalid="false"/);
assert.doesNotMatch(htmlEmpty,/is-invalid/);

vm.runInContext(`data.blocks[${bi}].actions[${ai}].responseOptions[0].audioUrl='https://example.com/a.mp3'`,ctx);
const htmlOk=vm.runInContext(`responseEditor(data.blocks[${bi}].actions[${ai}],${JSON.stringify(pathPrefix)})`,ctx);
assert.match(htmlOk,/aria-invalid="false"/);
assert.doesNotMatch(htmlOk,/is-invalid/);

const badField=api.field('Audio','blocks.0.actions.0.responseOptions.0.audioUrl','DOC_05',ctx.GCI18n.t('field.url_ph'),'url');
assert.match(badField,/aria-invalid="true"/);
assert.match(api.field('Audio','x.audioUrl','https://example.com/a.mp3',ctx.GCI18n.t('field.url_ph'),'url'),/aria-invalid="false"/);
assert.match(api.field('Audio','x.audioUrl','',ctx.GCI18n.t('field.url_ph'),'url'),/aria-invalid="false"/);

// 3. Structured publish validation error
const bad=copy(ltt);
const block=bad.blocks.find(b=>b.actions.some(a=>a.responseOptions));
const act=block.actions.find(a=>a.responseOptions);
act.responseOptions[0].audioUrl='DOC_05';
let err;
try{api.validate(bad);}catch(e){err=e;}
assert.ok(err,'validate must throw');
assert.match(err.message,/Bloc «/);
assert.match(err.message,new RegExp(block.title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
assert.match(err.message,new RegExp(act.title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
assert.match(err.message,/Lien audio invalide/);
assert.match(err.message,/https:\/\//);
assert.equal(err.validationTarget.blockId,block.id);
assert.equal(err.validationTarget.actionId,act.id);
assert.equal(err.validationTarget.responseId,act.responseOptions[0].id);
assert.equal(err.validationTarget.field,'audioUrl');
assert.match(err.validationTarget.path,/responseOptions\.0\.audioUrl$/);

act.responseOptions[0].audioUrl='';
assert.doesNotThrow(()=>api.validate(copy(bad)));
act.responseOptions[0].audioUrl='https://example.com/a.mp3';
assert.doesNotThrow(()=>api.validate(copy(bad)));

const mediaDoc=copy(ltt);
const mb=mediaDoc.blocks[0],ma=mb.actions[0];
ma.media=[{id:'m1',name:'x',caption:'',type:'link',url:'DOC_05',section:'gesture'}];
let mediaErr;
try{api.validate(mediaDoc);}catch(e){mediaErr=e;}
assert.ok(mediaErr);
assert.match(mediaErr.message,/Lien média invalide/);
assert.equal(mediaErr.validationTarget.field,'url');
assert.equal(mediaErr.validationTarget.blockId,mb.id);

// 4. Auto-expand / focus
const focusPath=err.validationTarget.path;
const blockKey='block-'+err.validationTarget.blockId;
const itemKey='item-'+err.validationTarget.actionId;
const responseKey='response-'+err.validationTarget.responseId;
const view=registry.get('view');
document.body.appendChild(view);
const blockDetails=makeEl({props:{tagName:'DETAILS'},dataset:{panelKey:blockKey}});
const itemDetails=makeEl({props:{tagName:'DETAILS'},dataset:{panelKey:itemKey}});
const responseDetails=makeEl({props:{tagName:'DETAILS'},dataset:{panelKey:responseKey}});
const fieldWrap=makeEl({className:'field',props:{tagName:'DIV'}});
const input=makeEl({
 props:{tagName:'INPUT',type:'url',id:'field-'+focusPath.replace(/[^a-zA-Z0-9-]/g,'-'),value:'DOC_05'},
 dataset:{path:focusPath,urlField:'1'},
 attrs:{'data-url-field':'1','data-path':focusPath}
});
const errMsg=makeEl({className:'field-url-error',props:{tagName:'P',id:input.id+'-url-error',hidden:true}});
fieldWrap.appendChild(input);fieldWrap.appendChild(errMsg);
responseDetails.appendChild(fieldWrap);itemDetails.appendChild(responseDetails);blockDetails.appendChild(itemDetails);view.appendChild(blockDetails);
pathIndex.set(focusPath,input);registry.set(input.id,input);

vm.runInContext('view="profile";openedPanels=[];',ctx);
vm.runInContext(`
 render=function(){
  document.querySelectorAll('details[data-panel-key]').forEach(el=>{if(openedPanels.includes(el.dataset.panelKey))el.open=true;});
 };
`,ctx);
api.focusValidationTarget(err);
assert.equal(vm.runInContext('view',ctx),'blocks');
const panels=vm.runInContext('openedPanels.slice()',ctx);
assert.ok(panels.includes(blockKey),'block panel opened');
assert.ok(panels.includes(itemKey),'action panel opened');
assert.ok(panels.includes(responseKey),'response panel opened');
assert.equal(blockDetails.open,true);
assert.equal(itemDetails.open,true);
assert.equal(responseDetails.open,true);
assert.equal(input.focused,true);
assert.equal(input.scrolled,true);
assert.equal(input.getAttribute('aria-invalid'),'true');
assert.equal(fieldWrap.classList.contains('is-invalid'),true);
assert.equal(errMsg.hidden,false);
assert.match(errMsg.textContent,/https:\/\//);

input.value='';
api.syncUrlFieldValidation(input);
assert.equal(input.getAttribute('aria-invalid'),'false');
input.value='https://example.com/a.mp3';
api.syncUrlFieldValidation(input);
assert.equal(input.getAttribute('aria-invalid'),'false');
input.value='DOC_05';
api.syncUrlFieldValidation(input);
assert.equal(input.getAttribute('aria-invalid'),'true');

const publishSrc=fs.readFileSync(path.join(appRoot,'app.js'),'utf8');
assert.match(publishSrc,/focusValidationTarget\(e\)/);
assert.match(publishSrc,/data-url-field/);
assert.match(publishSrc,/validate\.url_inline/);
assert.match(fs.readFileSync(path.join(root,'style.css'),'utf8'),/\.field\.is-invalid/);

console.log('PASS : validation URL live (DOC_05 rejeté, vide/https acceptés), erreur structurée bloc/action/champ, focus et ouverture des panneaux à la publication.');
