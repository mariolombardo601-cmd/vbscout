'use strict';
/* VBScout · extras
   1) Annulla per rotazione / formazione / chi batte / libero / cambio set
   2) Copie automatiche (IndexedDB) + ripristino dalle Impostazioni
   3) Grafici nelle Statistiche (per set, per rotazione, punti, attacco avversario)
   4) Zona di attacco avversario (opzionale) dopo "Attacco avv."
   5) Vibrazione leggera sui tasti di scouting (dove supportata)
   Si aggancia al codice esistente: va caricato DOPO 18-app.js. */
(function(){

// ------------------------------------------------------------ testi
const addI18n=o=>{for(const k in o)I18N[k]=o[k];};
addI18n({
'undo.btn':["↶ Annulla","↶ Undo","↶ Zurück","↶ Deshacer","↶ Annuler"],
'undo.done':["Annullato: {l}","Undone: {l}","Rückgängig: {l}","Deshecho: {l}","Annulé : {l}"],
'undo.rot':["rotazione","rotation","Rotation","rotación","rotation"],
'undo.lineup':["formazione","lineup","Aufstellung","alineación","composition"],
'undo.srv':["chi batte","who serves","Aufschläger","quién saca","qui sert"],
'undo.lib':["libero","libero","Libero","líbero","libéro"],
'undo.set':["cambio set","set change","Satzwechsel","cambio de set","changement de set"],
'undo.noSet':["Non posso annullare: nel nuovo set ci sono già punti","Can't undo: the new set already has points","Nicht möglich: der neue Satz hat schon Punkte","No se puede deshacer: el nuevo set ya tiene puntos","Impossible : le nouveau set a déjà des points"],
'bk.autoTitle':["Copie automatiche","Automatic copies","Automatische Kopien","Copias automáticas","Copies automatiques"],
'bk.autoNote':["Salvate su questo dispositivo mentre scoutizzi (ultime 3). Proteggono da errori e cancellazioni, non se perdi il telefono: fai anche il backup JSON.","Saved on this device while you scout (last 3). They protect against mistakes and deletions, not if you lose the phone: also make the JSON backup.","Auf diesem Gerät gespeichert, während du scoutest (letzte 3). Schützen vor Fehlern und Löschungen, nicht vor Geräteverlust: mache auch das JSON-Backup.","Guardadas en este dispositivo mientras haces scouting (las últimas 3). Protegen de errores y borrados, no si pierdes el teléfono: haz también la copia JSON.","Enregistrées sur cet appareil pendant le scouting (les 3 dernières). Elles protègent des erreurs et suppressions, pas de la perte du téléphone : fais aussi la sauvegarde JSON."],
'bk.now':["Crea copia ora","Back up now","Jetzt Kopie erstellen","Crear copia ahora","Créer une copie maintenant"],
'bk.none':["Nessuna copia ancora","No copies yet","Noch keine Kopien","Aún no hay copias","Aucune copie pour l'instant"],
'bk.restore':["Ripristina","Restore","Wiederherstellen","Restaurar","Restaurer"],
'bk.restoreQ':["Ripristinare questa copia?","Restore this copy?","Diese Kopie wiederherstellen?","¿Restaurar esta copia?","Restaurer cette copie ?"],
'bk.restoreMsg':["Copia del {d}. I dati vengono uniti a quelli attuali (stesso ID = sovrascritto). Prima salvo una copia dello stato attuale.","Copy from {d}. Data is merged with the current data (same ID = overwritten). I save a copy of the current state first.","Kopie vom {d}. Die Daten werden mit den aktuellen zusammengeführt (gleiche ID = überschrieben). Vorher sichere ich den aktuellen Stand.","Copia del {d}. Los datos se unen a los actuales (mismo ID = sobrescrito). Antes guardo una copia del estado actual.","Copie du {d}. Les données sont fusionnées avec les actuelles (même ID = écrasé). Je sauvegarde d'abord l'état actuel."],
'bk.restored':["Copia ripristinata","Copy restored","Kopie wiederhergestellt","Copia restaurada","Copie restaurée"],
'bk.saved':["Copia salvata","Copy saved","Kopie gespeichert","Copia guardada","Copie enregistrée"],
'opp.title':["Attacco avversario: da che zona?","Opponent attack: from which zone?","Gegnerangriff: aus welcher Zone?","Ataque rival: ¿desde qué zona?","Attaque adverse : de quelle zone ?"],
'opp.saved':["Zona attacco avv.: {z}","Opp. attack zone: {z}","Angriffszone Geg.: {z}","Zona ataque riv.: {z}","Zone attaque adv. : {z}"],
'ch.title':["Grafici","Charts","Diagramme","Gráficos","Graphiques"],
'ch.setPhase':["Side-out e Break per set","Side-out and Break by set","Side-out und Break pro Satz","Side-out y Break por set","Side-out et Break par set"],
'ch.rot':["Side-out e Break per rotazione","Side-out and Break by rotation","Side-out und Break pro Rotation","Side-out y Break por rotación","Side-out et Break par rotation"],
'ch.score':["Punti per set","Points per set","Punkte pro Satz","Puntos por set","Points par set"],
'ch.oppZones':["Attacco avversario · da dove","Opponent attack · from where","Gegnerangriff · woher","Ataque rival · desde dónde","Attaque adverse · d'où"],
'ch.oppNote':["{n} punti avversari in attacco, {k} con zona indicata","{n} opponent attack points, {k} with a zone","{n} Gegnerpunkte durch Angriff, {k} mit Zone","{n} puntos rivales de ataque, {k} con zona","{n} points adverses en attaque, {k} avec zone"],
});

// ------------------------------------------------------------ 1) ANNULLA CONFIGURAZIONE
// Copre ciò che il log azioni non annulla. Si svuota appena si registra/elimina un'azione
// (così non può mai riportare indietro rotazioni avvenute dopo).
const undoStack=[];
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
function stateOf(m){
  return {mid:m.id,curSet:m.curSet,finished:!!m.finished,reopened:!!m.reopened,n:m.sets.length,
    per:m.sets.map(s=>({lu:clone(s.lu),serve:s.serve,firstServe:s.firstServe}))};
}
function snap(label){
  const m=S.currentMatch;if(!m||!m.sets)return;
  const st=stateOf(m),key=JSON.stringify(st);
  const top=undoStack[undoStack.length-1];
  if(top&&top.key===key)return;
  undoStack.push(Object.assign(st,{label,key}));
  if(undoStack.length>20)undoStack.shift();
  refreshUndo();
}
function refreshUndo(){
  const b=document.getElementById('undoCfgBtn');if(!b)return;
  const m=S.currentMatch,top=m&&[...undoStack].reverse().find(e=>e.mid===m.id);
  b.classList.toggle('hidden',!top);
  if(top){b.textContent=t('undo.btn');b.title=top.label;b.setAttribute('aria-label',t('undo.btn')+' · '+top.label);}
}
async function undoCfg(){
  const m=S.currentMatch;
  while(undoStack.length){
    const e=undoStack.pop();
    if(!m||e.mid!==m.id)continue;
    if(JSON.stringify(stateOf(m))===e.key)continue;          // quel tocco non aveva cambiato nulla
    if(m.sets.length>e.n){
      const extra=m.sets.slice(e.n);
      if(extra.some(s=>(s.us||0)+(s.them||0)>0)){toast(t('undo.noSet'));refreshUndo();return;}
      m.sets.length=e.n;
    }
    e.per.forEach((p,i)=>{
      const s=m.sets[i];if(!s)return;
      if(p.lu)s.lu=clone(p.lu);else delete s.lu;
      if(p.serve===undefined)delete s.serve;else s.serve=p.serve;
      if(p.firstServe===undefined)delete s.firstServe;else s.firstServe=p.firstServe;
    });
    m.curSet=e.curSet;m.finished=e.finished;m.reopened=e.reopened;
    await _put('matches',m);
    const s=m.sets[m.curSet];
    if(s)_setEndKey=m.id+'|'+m.curSet+'|'+s.us+'-'+s.them;   // non riproporre subito "chiudi set"
    await resyncAuto();renderScout();
    toast(t('undo.done',{l:e.label}));
    return;
  }
  refreshUndo();
}
const UNDO_TARGETS=[
  ['#rotBtn,#rotBackBtn','undo.rot'],
  ['#luSave,#luReset','undo.lineup'],
  ['[data-srv]','undo.srv'],
  ['[data-lib],[data-libauto]','undo.lib'],
  ['#newSetBtn,#endSetOk,#setNumBtn','undo.set'],
];
// fase di cattura: lo stato viene salvato PRIMA che il gestore originale lo cambi
document.addEventListener('click',e=>{
  for(const [sel,k] of UNDO_TARGETS)if(e.target.closest&&e.target.closest(sel)){snap(t(k));return;}
},true);
(function addUndoBtn(){
  const rot=document.getElementById('rotBtn');if(!rot)return;
  const b=document.createElement('button');
  b.type='button';b.id='undoCfgBtn';b.className='chip sm hidden';
  b.onclick=undoCfg;rot.after(b);
})();

// ------------------------------------------------------------ 2) COPIE AUTOMATICHE
const BK_KEEP=3,BK_EVERY=2*60*1000;
let bkDirty=false,bkTimer=null;
const _put=put,_del=del;
function bkSchedule(){bkDirty=true;if(!bkTimer)bkTimer=setTimeout(()=>{bkTimer=null;bkNow();},BK_EVERY);}
async function bkNow(force){
  if(!db||(!bkDirty&&!force))return false;
  bkDirty=false;
  try{
    const data={app:'vbscout',version:1,auto:true,exportedAt:new Date().toISOString(),
      teams:await getAll('teams'),players:await getAll('players'),matches:await getAll('matches'),actions:await getAll('actions')};
    if(!data.teams.length)return false;
    const rec=(await getOne('meta','autobk'))||{k:'autobk',list:[]};
    rec.list.unshift({at:Date.now(),json:JSON.stringify(data)});
    rec.list.length=Math.min(rec.list.length,BK_KEEP);
    await _put('meta',rec);
    return true;
  }catch(_){bkDirty=true;return false;}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&bkDirty)bkNow();});
async function bkRestore(i){
  const rec=await getOne('meta','autobk'),it=rec&&rec.list[i];if(!it)return;
  const when=new Date(it.at).toLocaleString(LOCALES[LANG]);
  if(!await confirmSheet(t('bk.restoreQ'),t('bk.restoreMsg',{d:when}),t('bk.restore'),false))return;
  try{
    bkDirty=true;await bkNow(true);                          // prima salva lo stato attuale
    const d=JSON.parse(it.json);
    for(const x of d.teams||[])if(x&&x.id)await _put('teams',x);
    for(const p of d.players||[]){if(!p||!p.id)continue;p.number=parseInt(p.number)||0;await _put('players',p);}
    for(const m of d.matches||[]){if(!m||!m.id)continue;if(m.format)m.format=matchFormat(m);m.finished=!!m.finished;await _put('matches',m);}
    for(const a of d.actions||[]){const c=cleanImportedAction(a);if(c)await _put('actions',c);}
    await loadAll();await loadLic();renderMatchView();renderCtx();
    toast(t('bk.restored'));
  }catch(_){toast(t('imp.invalid'));}
}
async function bkRenderGroup(){
  const g=document.getElementById('autoBkGrp');if(!g)return;
  const rec=await getOne('meta','autobk'),list=(rec&&rec.list)||[];
  g.innerHTML=`<label class="fld">${t('bk.autoTitle')}</label>
    <p style="color:var(--mut2);font-size:12px;margin:0 2px 8px;line-height:1.4">${t('bk.autoNote')}</p>
    ${list.length?list.map((x,i)=>`<div class="logrow" style="padding:10px"><div class="grow" style="font-size:13px"><b>${esc(new Date(x.at).toLocaleString(LOCALES[LANG]))}</b>
      <span style="color:var(--mut2);font-size:11px"> · ${Math.max(1,Math.round(x.json.length/1024))} KB</span></div>
      <button class="btn sm gho" data-bkr="${i}">${t('bk.restore')}</button></div>`).join(''):`<div style="color:var(--mut2);font-size:13px;margin-bottom:8px">${t('bk.none')}</div>`}
    <button class="btn gho full" id="bkAutoNow" style="margin-top:6px">${t('bk.now')}</button>`;
  g.querySelectorAll('[data-bkr]').forEach(b=>b.onclick=()=>bkRestore(+b.dataset.bkr));
  g.querySelector('#bkAutoNow').onclick=async()=>{bkDirty=true;await bkNow(true);toast(t('bk.saved'));bkRenderGroup();};
}
const _settingsSheet=settingsSheet;
settingsSheet=function(again){
  _settingsSheet(again);
  const close=document.getElementById('setClose');if(!close)return;
  const g=document.createElement('div');g.className='setgrp';g.id='autoBkGrp';close.before(g);
  bkRenderGroup();
};
document.getElementById('settingsBtn').onclick=()=>settingsSheet();

// ------------------------------------------------------------ 4) ZONA ATTACCO AVVERSARIO
const OPP_ZONES=['Z4','Z3','Z2','Z6','Z5','Z1'];
function oppPrompt(a){
  let c=document.getElementById('oppZoneCard');
  if(!c){c=document.createElement('div');c.id='oppZoneCard';c.className='card';const q=document.getElementById('quickPanel');if(!q)return;q.after(c);}
  c.innerHTML=`<div class="row" style="justify-content:space-between;margin-bottom:8px"><b style="font-size:13px">${t('opp.title')}</b><span style="font-size:11px;color:var(--mut2)">${t('c.optional')}</span></div>
    <div class="chips">${OPP_ZONES.map(z=>`<button type="button" class="chip teal" data-oz="${z}">${z==='Z6'?'Z6 · Pipe':z}</button>`).join('')}<button type="button" class="chip" data-oz="" aria-label="${t('sub.closeAria')}">✕</button></div>`;
  c.classList.remove('hidden');
  c.querySelectorAll('[data-oz]').forEach(b=>b.onclick=async()=>{
    c.classList.add('hidden');
    if(!b.dataset.oz)return;
    a.oppZone=b.dataset.oz;
    await _put('actions',a);
    renderLog();toast(t('opp.saved',{z:a.oppZone}));
  });
}
const _genericLabel=genericLabel;
genericLabel=function(a){return _genericLabel(a)+(a&&a.oppZone?' · '+a.oppZone:'');};
const _clean=cleanImportedAction;
cleanImportedAction=function(a){
  const c=_clean(a);
  if(c&&c.oppZone!=null&&!OPP_ZONES.includes(c.oppZone))c.oppZone=null;   // file esterni: solo valori ammessi
  return c;
};

// put/del agganciati: backup automatico, svuota "Annulla", propone la zona avversaria
put=function(store,val){
  if(store!=='meta')bkSchedule();
  if(store==='actions'){
    undoStack.length=0;refreshUndo();
    const c=document.getElementById('oppZoneCard');if(c)c.classList.add('hidden');
    if(val&&val.generic&&val.side==='opp'&&val.gtype==='point'&&val.gsub==='attacco'&&val.oppZone===undefined&&Date.now()-(val.ts||0)<3000)oppPrompt(val);
  }
  return _put(store,val);
};
del=function(store,key){
  if(store!=='meta')bkSchedule();
  if(store==='actions'){undoStack.length=0;refreshUndo();}
  return _del(store,key);
};
const _renderScout=renderScout;
renderScout=function(){_renderScout();refreshUndo();};

// ------------------------------------------------------------ 3) GRAFICI
function barSvg(labels,series,o){
  o=o||{};
  const W=320,H=172,L=30,R=6,T=14,B=26,iw=W-L-R,ih=H-T-B;
  const vals=series.flatMap(s=>s.values).filter(v=>v!=null);
  const max=o.max||Math.max(1,...vals);
  const gw=iw/labels.length,bw=Math.min(24,(gw-6)/series.length);
  let g='';
  for(const f of [0,.5,1]){
    const y=T+ih*(1-f);
    g+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" style="stroke:var(--line2)" stroke-dasharray="3 3"/><text x="${L-4}" y="${y+3}" text-anchor="end" style="fill:var(--mut2);font-size:9px">${Math.round(max*f)}${o.unit||''}</text>`;
  }
  labels.forEach((lb,i)=>{
    const gx=L+gw*i+(gw-bw*series.length)/2;
    series.forEach((s,j)=>{
      const v=s.values[i];if(v==null)return;
      const h=ih*v/max,x=gx+bw*j,y=T+ih-h;
      g+=`<rect x="${x}" y="${y}" width="${bw-1}" height="${Math.max(h,1)}" rx="2" style="fill:${s.color}"/><text x="${x+(bw-1)/2}" y="${y-3}" text-anchor="middle" style="fill:var(--txt);font-size:9px;font-weight:700">${v}</text>`;
    });
    g+=`<text x="${L+gw*(i+.5)}" y="${H-9}" text-anchor="middle" style="fill:var(--mut);font-size:10px">${esc(lb)}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${g}</svg>`;
}
function chartCard(title,labels,series,o){
  o=o||{};
  return `<div class="card chartcard"><h3 class="disp">${esc(title)}</h3>${barSvg(labels,series,o)}
    <div class="chartleg">${series.map(s=>`<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>
    ${o.note?`<div class="chartnote">${esc(o.note)}</div>`:''}</div>`;
}
(function addChartsWrap(){
  const anchor=document.querySelector('[data-i18n="st.byFund"]');
  if(!anchor)return;
  const w=document.createElement('div');w.id='chartsWrap';anchor.before(w);
})();
let chartSeq=0;
async function renderCharts(){
  const wrap=document.getElementById('chartsWrap');if(!wrap)return;
  if(!S.currentTeam){wrap.innerHTML='';return;}
  const seq=++chartSeq;
  const sel=document.getElementById('statMatch');
  const {matches,acts}=await loadStatData(sel.value);
  if(seq!==chartSeq)return;
  const single=sel.value!=='all'?matches[0]:null;
  const cards=[];
  const SO='var(--blue)',BP='var(--acc2)';
  // punti per set (solo partita singola)
  if(single){
    const sets=(single.sets||[]).map((s,i)=>({s,i})).filter(x=>(x.s.us||0)+(x.s.them||0)>0);
    if(sets.length)cards.push(chartCard(t('ch.score'),sets.map(x=>'S'+(x.i+1)),
      [{name:S.currentTeam.name,color:'var(--acc2)',values:sets.map(x=>x.s.us)},
       {name:single.opponent,color:'var(--blue)',values:sets.map(x=>x.s.them)}]));
  }
  // side-out / break per set
  const nums=[...new Set(acts.map(a=>a.setNum||1))].sort((a,b)=>a-b);
  const perSet=nums.map(n=>phaseStats(acts.filter(a=>(a.setNum||1)===n)));
  if(perSet.some(p=>p.so.n||p.bp.n))cards.push(chartCard(t('ch.setPhase'),nums.map(n=>'S'+n),
    [{name:'Side-out',color:SO,values:perSet.map(p=>p.so.n?p.so.p:null)},
     {name:'Break',color:BP,values:perSet.map(p=>p.bp.n?p.bp.p:null)}],{max:100,unit:'%'}));
  // side-out / break per rotazione
  const rots=[1,2,3,4,5,6].map(z=>({z,p:phaseStats(acts.filter(a=>a.rotation===z))}));
  if(rots.some(r=>r.p.so.n||r.p.bp.n))cards.push(chartCard(t('ch.rot'),rots.map(r=>'P'+r.z),
    [{name:'Side-out',color:SO,values:rots.map(r=>r.p.so.n?r.p.so.p:null)},
     {name:'Break',color:BP,values:rots.map(r=>r.p.bp.n?r.p.bp.p:null)}],{max:100,unit:'%'}));
  // attacco avversario per zona
  const oa=acts.filter(a=>a.generic&&a.side==='opp'&&a.gtype==='point'&&a.gsub==='attacco');
  const withZ=oa.filter(a=>OPP_ZONES.includes(a.oppZone));
  if(withZ.length)cards.push(chartCard(t('ch.oppZones'),OPP_ZONES.map(z=>z==='Z6'?'Z6 pipe':z),
    [{name:t('c.opponent'),color:'var(--bad)',values:OPP_ZONES.map(z=>withZ.filter(a=>a.oppZone===z).length)}],
    {note:t('ch.oppNote',{n:oa.length,k:withZ.length})}));
  wrap.innerHTML=cards.length?`<div class="sec-title">${t('ch.title')}</div>`+cards.join(''):'';
}
const _computeStats=computeStats;
computeStats=async function(){
  await _computeStats.apply(this,arguments);
  try{await renderCharts();}catch(_){}
};

// ------------------------------------------------------------ 5) VIBRAZIONE
document.addEventListener('click',e=>{
  if(e.target.closest&&e.target.closest('.out,.pcell,[data-pt],#stdBtn')){try{navigator.vibrate&&navigator.vibrate(10);}catch(_){}}
},true);

})();
