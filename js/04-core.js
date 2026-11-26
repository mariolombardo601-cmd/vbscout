'use strict';
/* VBScout · core */
// ---------- app state ----------
const S={teams:[],players:[],matches:[],
  currentTeam:null, currentMatch:null,
  // scout selection
  selPlayer:null, selFund:'battuta', from:null, to:null, mode:'live', vsrc:'file', setCall:null,
  // O2: modalità veloce (persistita), ultimo giocatore usato; O13: eliminazione azione in attesa di conferma
  fast:false, lastPlayer:null, pendingDel:null,
};
S.auto=true;S.autoPause=false;S.rate=1;S.resumeAfter=false;
try{S.fast=localStorage.getItem('vbscout.fast')==='1';S.auto=localStorage.getItem('vbscout.auto')!=='0';S.autoPause=localStorage.getItem('vbscout.ap')==='1';}catch(_){}
// sequenza automatica completa (fondamentale e giocatore successivi) solo nello scout da video;
// in LIVE si propone solo l'inizio scambio: battuta con il giocatore in zona 1, oppure ricezione
const seqOn=()=>S.auto&&S.mode==='video';

// ---------- helpers ----------
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
function toast(msg){$('#toastAct').classList.remove('show');const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),1600);}
// O13: toast con pulsante di azione (es. "Annulla"); onTimeout parte se l'utente non tocca il pulsante
function toastAction(msg,label,onAction,onTimeout,ms=3000){
  const t=$('#toastAct'),b=$('#toastActBtn');
  $('#toast').classList.remove('show');
  $('#toastActMsg').textContent=msg;b.textContent=label;
  clearTimeout(t._t);t.classList.add('show');
  const done=()=>{clearTimeout(t._t);t.classList.remove('show');b.onclick=null;};
  b.onclick=()=>{done();onAction&&onAction();};
  t._t=setTimeout(()=>{done();onTimeout&&onTimeout();},ms);
}
// O13: bottom-sheet di conferma al posto di confirm() → Promise<boolean>
function confirmSheet(title,msg,okLabel,danger=true){
  okLabel=okLabel||t('c.delete');
  return new Promise(res=>{
    modal(`<h2 style="margin:0 0 8px;font-size:22px">${esc(title)}</h2>
      <p style="color:var(--mut);margin:0 0 16px;font-size:14px;line-height:1.4">${esc(msg)}</p>
      <button class="btn ${danger?'danger':'pri'} full" id="cfOk">${esc(okLabel)}</button>
      <button class="btn gho full" id="cfNo" style="margin-top:8px">${t('c.cancel')}</button>`,()=>res(false));
    $('#cfOk').onclick=()=>{closeModal(true);res(true);};
    $('#cfNo').onclick=()=>{closeModal();};
  });
}
function esc(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
// B8: data YYYY-MM-DD nel fuso orario locale (toISOString usa UTC)
function localISODate(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function fmtTime(s){if(isNaN(s))return'0:00';const m=Math.floor(s/60),x=Math.floor(s%60);return m+':'+String(x).padStart(2,'0');}

// =========================================================
//  NAVIGATION
// =========================================================
function show(v){
  curView=v;
  $$('.view').forEach(el=>el.classList.add('hidden'));
  $('#v-'+v).classList.remove('hidden');
  $$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
  if(v==='match')  renderMatchView();
  if(v==='roster') renderRoster();
  if(v==='scout')  renderScout();
  if(v==='stats')  renderStats();
  applyVideoLayout();
  syncYtTimer();
  window.scrollTo(0,0);
}
$('#nav').addEventListener('click',e=>{const b=e.target.closest('button');if(b)show(b.dataset.v);});

// =========================================================
//  MODAL helper
// =========================================================
let modalOnClose=null;
function modal(html,onClose){
  if(modalOnClose){const f=modalOnClose;modalOnClose=null;f();} // un nuovo sheet chiude il precedente
  const root=$('#modalRoot');
  root.innerHTML=`<div class="modal" role="dialog" aria-modal="true"><div class="sheet"><div class="grab"></div>${html}</div></div>`;
  modalOnClose=onClose||null;
  root.querySelector('.modal').addEventListener('click',e=>{if(e.target.classList.contains('modal'))closeModal();});
}
// silent=true: chiude senza invocare la callback onClose (es. conferma avvenuta)
function closeModal(silent){
  const f=modalOnClose;modalOnClose=null;
  $('#modalRoot').innerHTML='';
  if(f&&!silent)f();
}
