'use strict';
/* VBScout · pagina Scout più pulita (va caricato DOPO 19-extras.js)
   - barra punteggio: SET · chi batte · ROT · annulla · ⋯  (il resto sta nel menu ⋯)
   - evidenzia il passaggio da fare adesso (giocatore → traiettoria → esito)
   - "Punto rapido" richiudibile, "Azioni registrate" chiuse di default */
(function(){

const add=o=>{for(const k in o)I18N[k]=o[k];};
add({'menu.more':["Altro","More","Mehr","Más","Plus"]});

// ---------------------------------------------------------------- menu ⋯
const ITEMS=[
  ['subBtn','🔄',()=>t('sb.sub')],
  ['lineupBtn','⚙️',()=>t('sb.lineup')],
  ['rotBackBtn','↺',()=>t('sb.rotBack')],
  ['newSetBtn','🏁',()=>t('sb.closeSet').replace(/\s*▸$/,'')],
  ['fastBtn','⚡',()=>t('sb.fast')],
];
const menu=document.createElement('div');
menu.id='scoutMenu';menu.className='modal hidden';
menu.setAttribute('role','dialog');menu.setAttribute('aria-modal','true');
menu.innerHTML=`<div class="sheet"><div class="grab"></div>
  <h2 id="smTitle" style="margin:0 0 14px;font-size:22px"></h2>
  <div class="smenu-grid">${ITEMS.map(i=>`<button type="button" class="btn" data-sm="${i[0]}"></button>`).join('')}</div>
  <div id="smLibero" style="margin-top:14px"><label class="fld" id="smLibLbl"></label></div>
  <button type="button" class="btn gho full" id="smClose" style="margin-top:14px"></button></div>`;
document.body.insertBefore(menu,document.getElementById('modalRoot'));
const lib=document.getElementById('liberoBar');
if(lib)document.getElementById('smLibero').appendChild(lib);   // il libero si gestisce da qui

function closeMenu(){menu.classList.add('hidden');}
function openMenu(){
  document.getElementById('smTitle').textContent=t('menu.more');
  document.getElementById('smLibLbl').textContent=t('sb.liberoBar');
  document.getElementById('smClose').textContent=t('c.close');
  ITEMS.forEach(([id,ico,lbl])=>{
    const b=menu.querySelector(`[data-sm="${id}"]`);
    b.innerHTML=`<span style="font-size:20px">${ico}</span><span>${esc(lbl())}</span>`;
  });
  menu.querySelector('[data-sm="fastBtn"]').classList.toggle('on',!!S.fast);
  menu.classList.remove('hidden');
}
menu.addEventListener('click',e=>{
  if(e.target===menu||e.target.id==='smClose'){closeMenu();return;}
  const b=e.target.closest('[data-sm]');
  if(b){closeMenu();document.getElementById(b.dataset.sm).click();}   // usa i pulsanti originali
});

const anchor=document.getElementById('undoCfgBtn')||document.getElementById('rotBtn');
const mb=document.createElement('button');
mb.type='button';mb.id='scoutMenuBtn';mb.className='chip sm';mb.textContent='⋯';
mb.setAttribute('aria-label',t('menu.more'));
mb.onclick=openMenu;
if(anchor)anchor.after(mb);

// ---------------------------------------------------------------- punto rapido richiudibile
const qp=document.getElementById('quickPanel');
if(qp){
  const head=qp.firstElementChild;
  const KEY='vbscout.quick';
  const sync=()=>head.setAttribute('aria-expanded',String(!qp.classList.contains('qcol')));
  try{if(localStorage.getItem(KEY)==='0')qp.classList.add('qcol');}catch(_){}
  head.setAttribute('role','button');head.tabIndex=0;sync();
  const toggle=()=>{
    qp.classList.toggle('qcol');sync();
    try{localStorage.setItem(KEY,qp.classList.contains('qcol')?'0':'1');}catch(_){}
  };
  head.addEventListener('click',toggle);
  head.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}});
}

// ---------------------------------------------------------------- azioni registrate richiudibili
const lc=document.getElementById('logCount'),ll=document.getElementById('logList');
if(lc&&ll){
  const title=lc.parentElement;
  title.classList.add('logtoggle');title.setAttribute('role','button');title.tabIndex=0;
  const toggle=()=>{const o=!ll.classList.contains('open');ll.classList.toggle('open',o);title.classList.toggle('open',o);title.setAttribute('aria-expanded',String(o));};
  title.setAttribute('aria-expanded','false');
  title.addEventListener('click',toggle);
  title.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}});
}

// ---------------------------------------------------------------- passaggio da fare adesso
function tidy(){
  if(!S.currentMatch)return;
  let now='stepOutcome';
  if(!S.selPlayer)now='stepPlayer';
  else if(trajRequired()&&!(S.from&&S.to))now='stepCourt';
  ['stepPlayer','stepFund','stepCourt','stepOutcome'].forEach(id=>{
    const el=document.getElementById(id);if(el)el.classList.toggle('step-now',id===now);
  });
  const b=document.getElementById('scoutMenuBtn');
  if(b){b.classList.toggle('fast',!!S.fast);b.setAttribute('aria-label',t('menu.more'));}
}
const _renderScout=renderScout;
renderScout=function(){_renderScout();tidy();};
const court=document.getElementById('court');
if(court){
  court.addEventListener('pointerdown',()=>setTimeout(tidy,0));          // dopo i due tocchi sul campo
  document.getElementById('resetCourt').addEventListener('click',()=>setTimeout(tidy,0));
}

})();
