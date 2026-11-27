'use strict';
/* VBScout · strumenti partita (va caricato DOPO 21-welcome-drawer.js)
   1) Time-out: 2 per squadra per set, con timer da 30"
   2) Serie di punti: ultimi 5 punti, serie in corso e massima del set, avviso a 4 punti di fila
   3) Note: sulla partita e sui giocatori, incluse nel report HTML/PDF */
(function(){

const TO_MAX=2,TO_SEC=30,ALERT=4;

const add=o=>{for(const k in o)I18N[k]=o[k];};
add({
'to.aria':["Time-out: {n} su {max}","Time-outs: {n} of {max}","Auszeiten: {n} von {max}","Tiempos muertos: {n} de {max}","Temps morts : {n} sur {max}"],
'to.reset':["Time-out azzerati","Time-outs reset","Auszeiten zurückgesetzt","Tiempos muertos reiniciados","Temps morts réinitialisés"],
'to.run':["Time-out {s} · {t}","Time-out {s} · {t}","Auszeit {s} · {t}","Tiempo muerto {s} · {t}","Temps mort {s} · {t}"],
'to.end':["Time-out finito","Time-out over","Auszeit beendet","Tiempo muerto terminado","Temps mort terminé"],
'sr.run':["Serie","Run","Serie","Racha","Série"],
'sr.max':["Max","Max","Max","Máx","Max"],
'sr.alert':["⚠ Serie {s} di {n} punti: time-out?","⚠ {s} run of {n} points: time-out?","⚠ {s}-Serie von {n} Punkten: Auszeit?","⚠ Racha de {n} puntos de {s}: ¿tiempo muerto?","⚠ Série de {n} points pour {s} : temps mort ?"],
'nt.title':["Note","Notes","Notizen","Notas","Notes"],
'nt.match':["Note sulla partita","Match notes","Spielnotizen","Notas del partido","Notes du match"],
'nt.player':["Note su un giocatore","Player notes","Spielernotizen","Notas de un jugador","Notes sur un joueur"],
'nt.matchPh':["Es. Battono molto float sul 5…","E.g. They serve a lot of float to zone 5…","z. B. Sie schlagen oft Float auf 5 auf…","Ej. Sacan mucho flotante a la zona 5…","Ex. Ils servent beaucoup en flottant sur le 5…"],
'nt.plPh':["Es. Gioca sempre sulla riga","E.g. Always hits the line","z. B. Spielt immer die Linie","Ej. Ataca siempre a la línea","Ex. Joue toujours la ligne"],
'nt.saved':["Note salvate","Notes saved","Notizen gespeichert","Notas guardadas","Notes enregistrées"],
});

// ================================================================ 1) TIME-OUT
function toOf(s){if(!s.to)s.to={us:0,opp:0};return s.to;}
function renderTO(){
  const s=curSetObj();if(!s)return;
  const to=toOf(s);
  document.querySelectorAll('.to-btn').forEach(b=>{
    const side=b.dataset.to,n=to[side]||0;
    b.textContent='⏱ '+n+'/'+TO_MAX;
    b.classList.toggle('full',n>=TO_MAX);
    b.setAttribute('aria-label',t('to.aria',{n,max:TO_MAX}));
  });
}
let tmr=null;
function timerEl(){
  let el=document.getElementById('toTimer');
  if(!el){
    el=document.createElement('div');el.id='toTimer';el.className='hidden';
    el.innerHTML='<span></span><button type="button" class="iconbtn" aria-label="'+t('c.close')+'">✕</button>';
    document.body.appendChild(el);
    el.querySelector('button').onclick=()=>{clearInterval(tmr);tmr=null;el.classList.add('hidden');};
  }
  return el;
}
function startTimer(side){
  const el=timerEl(),txt=el.querySelector('span'),end=Date.now()+TO_SEC*1000;
  const who=side==='us'?t('c.US'):t('c.OPP');
  clearInterval(tmr);el.classList.remove('hidden');
  const tick=()=>{
    const l=Math.max(0,Math.ceil((end-Date.now())/1000));
    txt.textContent=t('to.run',{s:who,t:'0:'+String(l).padStart(2,'0')});
    if(l<=0){
      clearInterval(tmr);tmr=null;txt.textContent=t('to.end');
      try{navigator.vibrate&&navigator.vibrate([200,100,200]);}catch(_){}
      setTimeout(()=>{if(!tmr)el.classList.add('hidden');},2500);
    }
  };
  tick();tmr=setInterval(tick,250);
}
(function addTOButtons(){
  const boxes=document.querySelectorAll('#scoreBar .sb-box');
  ['us','opp'].forEach((side,i)=>{
    const box=boxes[i];if(!box)return;
    const b=document.createElement('button');
    b.type='button';b.className='to-btn';b.dataset.to=side;
    b.onclick=async()=>{
      const m=S.currentMatch,s=curSetObj();if(!m||!s)return;
      const to=toOf(s);
      if(to[side]>=TO_MAX){to[side]=0;await put('matches',m);renderTO();toast(t('to.reset'));return;}   // terzo tocco = azzera
      to[side]++;await put('matches',m);renderTO();startTimer(side);
    };
    box.appendChild(b);
  });
})();

// ================================================================ 2) SERIE DI PUNTI
(function addSerieBar(){
  const main=document.querySelector('#scoreBar .sb-main');if(!main)return;
  const el=document.createElement('div');el.id='serieBar';el.className='serie';
  el.innerHTML='<span class="sdots"></span><span class="stxt"></span>';
  main.after(el);
})();
let rTok=0,alertSt=null,rTimer=null;
const dropLast=(seq,side)=>{const i=seq.lastIndexOf(side);if(i>=0)seq.splice(i,1);};
async function refreshSeries(){
  const m=S.currentMatch,bar=document.getElementById('serieBar');if(!m||!bar||!m.sets)return;
  const tk=++rTok,set=m.curSet+1;
  const acts=(await getByIndex('actions','match',m.id))
    .filter(a=>a.setNum===set&&!(S.pendingDel&&a.id===S.pendingDel.id)&&!(a.generic&&a.gtype==='sub'))
    .sort((a,b)=>a.ts-b.ts);
  if(tk!==rTok)return;
  const seq=[];
  for(const a of acts){
    const d=actionScoreDelta(a);
    if(d.us>0)seq.push('us');else if(d.us<0)dropLast(seq,'us');
    if(d.them>0)seq.push('opp');else if(d.them<0)dropLast(seq,'opp');
  }
  // serie in corso e massime
  let len=0,side=null,maxUs=0,maxOpp=0,run=0,prev=null;
  for(const p of seq){
    run=p===prev?run+1:1;prev=p;
    if(p==='us')maxUs=Math.max(maxUs,run);else maxOpp=Math.max(maxOpp,run);
  }
  if(seq.length){side=seq[seq.length-1];len=run;}
  // ultimi 5 punti
  const last=seq.slice(-5);
  const dots=[...Array(5-last.length).fill(null),...last].map(p=>`<i class="${p?'d-'+p:''}"></i>`).join('');
  const warn=side==='opp'&&len>=ALERT;
  bar.classList.toggle('warn',warn);
  bar.querySelector('.sdots').innerHTML=dots;
  bar.querySelector('.stxt').innerHTML=
    (seq.length?`${t('sr.run')}: <b>${side==='us'?t('c.US'):t('c.OPP')} ×${len}</b> · `:'')+
    `${t('sr.max')}: ${t('c.US')} <b>${maxUs}</b> · ${t('c.OPP')} <b>${maxOpp}</b>`;
  const to=curSetObj()?toOf(curSetObj()):{us:0};
  const usBtn=document.querySelector('.to-btn[data-to="us"]');
  if(usBtn)usBtn.classList.toggle('pulse',warn&&to.us<TO_MAX);
  // avviso: una volta sola, quando la serie avversaria arriva a ALERT (mai al primo calcolo del set)
  const key=m.id+'|'+set;
  if(!alertSt||alertSt.key!==key)alertSt={key,side,len};
  else{
    if(side==='opp'&&len===ALERT&&!(alertSt.side==='opp'&&alertSt.len>=ALERT)&&to.us<TO_MAX){
      toast(t('sr.alert',{s:t('c.OPP'),n:len}));
      try{navigator.vibrate&&navigator.vibrate([120,60,120]);}catch(_){}
    }
    alertSt={key,side,len};
  }
}
function scheduleSeries(){clearTimeout(rTimer);rTimer=setTimeout(()=>{refreshSeries().catch(()=>{});},60);}

// ================================================================ 3) NOTE
function notesSheet(){
  const m=S.currentMatch;if(!m)return toast(t('match.none'));
  const pls=teamPlayers(),edits={};
  modal(`<h2 style="margin:0 0 12px;font-size:22px">📝 ${t('nt.title')}</h2>
    <label class="fld">${t('nt.match')} · vs ${esc(m.opponent)}</label>
    <textarea class="inp" id="ntMatch" rows="4" maxlength="2000" placeholder="${esc(t('nt.matchPh'))}"></textarea>
    <label class="fld" style="margin-top:14px">${t('nt.player')}</label>
    <select class="inp" id="ntPl"><option value="">—</option>${pls.map(p=>`<option value="${p.id}">#${p.number} ${esc(p.name)}${p.note?' ✎':''}</option>`).join('')}</select>
    <textarea class="inp" id="ntPlTxt" rows="3" maxlength="1000" style="margin-top:8px" placeholder="${esc(t('nt.plPh'))}" disabled></textarea>
    <button class="btn pri full" id="ntSave" style="margin-top:16px">${t('c.save')}</button>`);
  const mt=document.getElementById('ntMatch'),sel=document.getElementById('ntPl'),pt=document.getElementById('ntPlTxt');
  mt.value=m.notes||'';
  const cur=()=>sel.value;
  sel.onchange=()=>{
    const id=cur(),p=pls.find(x=>x.id===id);
    pt.disabled=!p;pt.value=p?(edits[id]!==undefined?edits[id]:(p.note||'')):'';
  };
  pt.oninput=()=>{if(cur())edits[cur()]=pt.value;};
  document.getElementById('ntSave').onclick=async()=>{
    m.notes=mt.value.trim().slice(0,2000);
    await put('matches',m);
    for(const id in edits){
      const p=S.players.find(x=>x.id===id);if(!p)continue;
      p.note=edits[id].trim().slice(0,1000);
      await put('players',p);
    }
    closeModal();renderMatchView();toast(t('nt.saved'));
  };
}
// pulsante nel menu ⋯ della pagina Scout (se presente)
(function addMenuBtn(){
  const grid=document.querySelector('#scoutMenu .smenu-grid'),mb=document.getElementById('scoutMenuBtn');
  if(!grid)return;
  const b=document.createElement('button');
  b.type='button';b.className='btn';b.dataset.mt='notes';grid.appendChild(b);
  const label=()=>{b.innerHTML=`<span style="font-size:20px">📝</span><span>${esc(t('nt.title'))}</span>`;};
  label();if(mb)mb.addEventListener('click',label);
  document.getElementById('scoutMenu').addEventListener('click',e=>{
    if(e.target.closest('[data-mt="notes"]')){document.getElementById('scoutMenu').classList.add('hidden');notesSheet();}
  });
})();

// note nel report HTML/PDF, prima della legenda
const _buildReportHtml=buildReportHtml;
buildReportHtml=async function(matchId){
  const html=await _buildReportHtml(matchId);
  try{
    const {matches}=await loadStatData(matchId);
    const box='<div style="white-space:pre-wrap;font-size:12px;line-height:1.5;border:1px solid #ccc;padding:6px 9px;margin:4px 0">';
    const mParts=matches.filter(x=>x.notes).map(x=>`<div style="margin:6px 0"><b>${matchId==='all'?'vs '+esc(x.opponent)+' · '+esc(x.date||''):''}</b>${box}${esc(x.notes)}</div></div>`);
    const pParts=teamPlayers().filter(p=>p.note).map(p=>`<div style="margin:6px 0"><b>#${p.number} ${esc(p.name)}</b>${box}${esc(p.note)}</div></div>`);
    if(!mParts.length&&!pParts.length)return html;
    const marker='<h2>'+t('rep.legend')+'</h2>';
    const sect=`<h2>${esc(t('nt.title'))}</h2>${mParts.join('')}${pParts.join('')}`;
    return html.includes(marker)?html.replace(marker,sect+marker):html;
  }catch(_){return html;}
};

// ================================================================ aggancio al resto dell'app
const _put=put,_del=del;
put=function(store,val){
  const r=_put(store,val);
  if(store==='actions'||store==='matches')r.then(scheduleSeries,()=>{});
  return r;
};
del=function(store,key){
  const r=_del(store,key);
  if(store==='actions')r.then(scheduleSeries,()=>{});
  return r;
};
const _renderScout=renderScout;
renderScout=function(){_renderScout();renderTO();scheduleSeries();};
const _renderMatchView=renderMatchView;
renderMatchView=function(){
  _renderMatchView();
  const mc=document.getElementById('matchCard');
  if(mc&&S.currentMatch){
    mc.insertAdjacentHTML('beforeend',`<button type="button" class="btn gho full" id="ntBtn" style="margin-top:8px">📝 ${esc(t('nt.title'))}${S.currentMatch.notes?' ✎':''}</button>`);
    document.getElementById('ntBtn').onclick=notesSheet;
  }
};

})();
