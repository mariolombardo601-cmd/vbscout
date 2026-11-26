'use strict';
/* VBScout · scout */
// =========================================================
//  SCOUT
// =========================================================
let courtCtx;
function renderScout(){
  const has=!!S.currentMatch;
  $('#scoutNoMatch').classList.toggle('hidden',has);
  $('#scoutLive').classList.toggle('hidden',!has);
  if(!has)return;
  // names
  $('#usName').textContent=(S.currentTeam?.name||t('c.US')).toUpperCase().slice(0,12);
  $('#oppName').textContent=(S.currentMatch.opponent||t('c.OPP')).toUpperCase().slice(0,12);
  // set/score
  if(!S.currentMatch.sets)S.currentMatch.sets=[{us:0,them:0}];
  if(S.currentMatch.curSet==null)S.currentMatch.curSet=S.currentMatch.sets.length-1;
  renderScore();
  // players
  const pls=teamPlayers();
  const cell=(p,cls='',badge='')=>`<button type="button" class="pcell ${cls} ${S.selPlayer===p.id?'on':''}" data-p="${p.id}" aria-pressed="${S.selPlayer===p.id}" aria-label="#${p.number} ${esc(p.name)}${badge?' · '+badge:''}">${badge?`<span class="zb">${badge}</span>`:''}<div class="num">${p.number}</div><div class="nm">${esc(p.name)}</div></button>`;
  let grid;
  const onField=fieldPlayerMap();
  if(!pls.length)grid=`<div class="empty" style="grid-column:1/-1;padding:14px">${t('scout.addPlayers')}</div>`;
  else if(onField.size&&!S.fast){
    // modalità standard: ordine per numero, ma i 6 in campo evidenziati e la panchina attenuata
    grid=pls.map(p=>{const f=onField.get(p.id);return f&&!f.out?cell(p,'field',f.lbl):cell(p,'bench',f?f.lbl:'');}).join('');
  }else if(onField.size){
    // O2: giocatori in campo per primi (ordine zone 4-3-2-5-6-1, poi libero), poi la panchina
    const field=pls.filter(p=>onField.has(p.id)&&!onField.get(p.id).out).sort((a,b)=>onField.get(a.id).ord-onField.get(b.id).ord);
    const bench=pls.filter(p=>!field.includes(p)).sort((a,b)=>(onField.get(a.id)?.ord??99)-(onField.get(b.id)?.ord??99)||a.number-b.number);
    grid=`<div class="pdiv">${t('scout.onCourt')}</div>`+field.map(p=>cell(p,'field',onField.get(p.id).lbl)).join('')
      +(bench.length?`<div class="pdiv">${t('scout.bench')}</div>`+bench.map(p=>cell(p,'bench',onField.get(p.id)?.lbl||'')).join(''):'');
  }else grid=pls.map(p=>cell(p)).join('');
  $('#scoutPlayers').innerHTML=grid;
  $$('#scoutPlayers .pcell').forEach(c=>c.onclick=()=>{S.selPlayer=c.dataset.p;renderScout();if(S.fast)scrollToStep($('#stepFund'));});
  // O2: toggle veloce + "Stesso giocatore"
  $('#fastBtn').classList.toggle('on',S.fast);$('#fastBtn').setAttribute('aria-pressed',S.fast);
  const lp=S.fast&&S.lastPlayer&&pls.find(p=>p.id===S.lastPlayer);
  $('#samePlayerBtn').classList.toggle('hidden',!lp);
  if(lp)$('#samePlayerBtn').textContent=t('scout.samePlayer',{n:lp.number,name:lp.name});
  const req=trajRequired();
  $('#courtTag').textContent=S.selFund==='difesa'?t('court.tag1'):req?t('court.tag2'):t('court.tagOpt');
  if(!S.from)$('#courtHint').textContent=courtHintIdle();
  // fundamentals
  // LIVE: l'alzata non si registra (si valuta sul posto)
  if(S.mode==='live'&&S.selFund==='alzata')S.selFund='attacco';
  const fks=S.mode==='live'?FUND_KEYS.filter(k=>k!=='alzata'):FUND_KEYS;
  $('#fundChips').innerHTML=fks.map(k=>`<button class="chip ${S.selFund===k?'on':''}" data-f="${k}" aria-pressed="${S.selFund===k}">${FUNDAMENTALS[k].label}</button>`).join('');
  $$('#fundChips .chip').forEach(c=>c.onclick=()=>{
    // la difesa usa un solo punto d'impatto: entrando/uscendo dalla difesa azzera il campo
    if((S.selFund==='difesa')!==(c.dataset.f==='difesa')){S.from=null;S.to=null;}
    S.selFund=c.dataset.f;renderScout();
    // O2: avanza allo step successivo (alzata: resta per scegliere la destinazione)
    if(S.fast&&S.selFund!=='alzata')scrollToStep(trajRequired()&&!(S.from&&S.to)?$('#stepCourt'):$('#stepOutcome'));
  });
  // set destination (alzata only)
  const isAlz=S.selFund==='alzata';
  $('#setCallTitle').classList.toggle('hidden',!isAlz);
  $('#setCallCard').classList.toggle('hidden',!isAlz);
  if(isAlz){
    $('#setCallChips').innerHTML=SET_CALLS.map(c=>`<button class="chip teal ${S.setCall===c?'on':''}" data-sc="${c}">${setCallLabel(c)}</button>`).join('');
    $$('#setCallChips .chip').forEach(b=>b.onclick=()=>{S.setCall=S.setCall===b.dataset.sc?null:b.dataset.sc;renderScout();});
  }
  // outcomes
  // LIVE: dell'attacco si segnano solo gli esiti che chiudono lo scambio (punto, errore, murato)
  const liveAtk=S.mode==='live'&&S.selFund==='attacco';
  const outs=FUNDAMENTALS[S.selFund].outcomes.filter(o=>!liveAtk||['#','=','/'].includes(o.k));
  $('#outcomeGrid').innerHTML=outs.map(o=>`<button class="out ${o.cls}" data-o="${o.k}"><span class="badge">${o.k}</span><span class="lbl">${o.lbl}</span></button>`).join('');
  $$('#outcomeGrid .out').forEach(b=>b.onclick=()=>recordAction(b.dataset.o));
  renderSubType();renderAssist();
  // court
  if(!courtCtx)initCourt();
  drawCourt();
  renderLog();
}

// ----- rotazione / formazione -----
// rotazione oraria: dopo ogni cambio palla guadagnato il giocatore in zona 2 va in 1, 1→6, 6→5, 5→4, 4→3, 3→2
function rotZone(startZone,step){return ((startZone-1-(step||0))%6+6)%6+1;}
// Formazione per set: s.lu = {lineup:{1..6:playerId}, setterId, setterZone, libero, libero2, rotStep, libIn, libAuto, libSplit}.
// Le partite create prima di questa versione hanno la formazione a livello partita (m.lineup…): usata come fallback.
function curLU(){
  const m=S.currentMatch,s=curSetObj();if(!m)return null;
  if(s&&s.lu)return s.lu;
  return m.lineup?m:null;
}
function curSetterZone(){const lu=curLU();if(!lu||!lu.setterZone)return null;return rotZone(lu.setterZone,lu.rotStep);}
function rotLabelText(){const z=curSetterZone();return z?('P'+z):'—';}
// zona attuale → playerId dei 6 titolari (formazione fissa del set + rotazioni avvenute)
function curZonePlayers(){
  const lu=curLU();if(!lu||!lu.lineup)return null;
  const out={};for(let z=1;z<=6;z++)out[rotZone(z,lu.rotStep)]=lu.lineup[z];
  return out;
}
const isRole=(p,r)=>!!p&&String(p.role||'').toLowerCase()===r;
function luLiberos(lu){lu=lu||curLU();return lu?[lu.libero,lu.libero2].filter(Boolean):[];}
// Libero automatico (default): entra al posto del centrale in seconda linea (zone 5, 6, 1),
// tranne quando quel centrale è in zona 1 e battiamo noi (K2): batte lui.
// Con due liberi e "libSplit": L1 in ricezione (K1), L2 in difesa (K2).
// Manuale (lu.libAuto===false): decide il toggle lu.libIn.
function libAuto(lu){return !!lu&&lu.libAuto!==false;}
function libSplit(lu){return !!(lu&&lu.libSplit&&lu.libero&&lu.libero2);}
// libero che dovrebbe essere in campo nella fase corrente (prima di guardare le zone)
function wantedLibero(lu){
  if(!libAuto(lu))return lu.libIn&&luLiberos(lu).includes(lu.libIn)?lu.libIn:null;
  if(libSplit(lu))return phaseNow()==='K2'?lu.libero2:lu.libero;
  return lu.libero||lu.libero2||null;
}
// Chi c'è DAVVERO in campo: come curZonePlayers ma con il libero al posto del centrale
// in seconda linea. Ritorna {zones:{z:playerId}, libZone, replaced, lib, mbServes}.
// giocatori che il libero sostituisce: scelti in formazione (lu.libFor); formazioni vecchie = i centrali
function libTargets(lu,zp){
  if(lu&&Array.isArray(lu.libFor))return lu.libFor;
  return Object.values(zp||{}).filter(id=>isRole(S.players.find(p=>p.id===id),'centrale'));
}
function curOnCourt(){
  const zp=curZonePlayers();if(!zp)return null;
  const lu=curLU(),zones={...zp};let libZone=null,replaced=null,lib=wantedLibero(lu),mbServes=false;
  const tg=libTargets(lu,zp);
  const z=[5,6,1].find(z=>zp[z]&&tg.includes(zp[z]));
  if(lib&&z===1&&libAuto(lu)&&phaseNow()==='K2'){lib=null;mbServes=true;} // il centrale va a battere
  if(lib&&z){replaced=zp[z];zones[z]=lib;libZone=z;}
  return {zones,libZone,replaced,lib:libZone?lib:null,mbServes};
}
// nome del titolare in zona 1 (chi batte al posto del libero)
function libName(oc){const zp=curZonePlayers()||{},p=S.players.find(x=>x.id===zp[1]);return p?('#'+p.number+' '+shortName(p)):'';}
// testo breve per il toast quando il libero entra/esce/cambia da solo
function libChangeText(before,after){
  if(before===after)return '';
  const oc=curOnCourt();
  if(oc&&oc.lib){const p=S.players.find(x=>x.id===oc.lib);return t('lib.in',{n:p?p.number:'?',z:oc.libZone});}
  return oc&&oc.mbServes?t('lib.outMb',{name:libName(oc)}):t('lib.out');
}
function libKey(){const oc=curOnCourt();return oc&&oc.lib?oc.lib+'|'+oc.libZone:'';}
// O2: mappa playerId → {ord, lbl} dei giocatori in campo nella rotazione corrente (+ liberi in panchina)
function fieldPlayerMap(){
  const oc=curOnCourt(),map=new Map();if(!oc)return map;
  [4,3,2,5,6,1].forEach((z,i)=>{const id=oc.zones[z];if(id)map.set(id,{ord:i,lbl:(z===oc.libZone?'L·':'')+'Z'+z});});
  const libs=luLiberos(),two=libs.length>1; // fino a 2 liberi (L1 / L2)
  libs.forEach((lib,i)=>{if(!map.has(lib))map.set(lib,{ord:6+i,lbl:two?'L'+(i+1):'L',out:true});});
  return map;
}
// zona attuale di un giocatore (null se non in campo)
function playerZoneNow(pid){
  const oc=curOnCourt();if(!oc||!pid)return null;
  const z=Object.keys(oc.zones).find(z=>oc.zones[z]===pid);return z?+z:null;
}
function formationSnapshot(){
  const oc=curOnCourt();if(!oc)return null;
  return [1,2,3,4,5,6].map(z=>({zone:z,playerId:oc.zones[z]||null}));
}
// colori dei badge sul campo per ruolo
const ROLE_COLOR={palleggiatore:'#ffd23f',opposto:'#ff8c2b',schiacciatore:'#4fc3ff',centrale:'#5bd16b',libero:'#ffffff',universale:'#a0a6b0'};
function roleColor(p){return ROLE_COLOR[String(p?.role||'').toLowerCase()]||'#a0a6b0';}
function shortName(p){if(!p)return'';const n=String(p.name||'').trim().split(/\s+/);return (n[n.length-1]||'').slice(0,8);}
// toggle "Libero in campo" (uno per libero; mutuamente esclusivi)
function renderLiberoBar(){
  const bar=$('#liberoBar');if(!bar)return;
  const lu=curLU(),libs=luLiberos(lu);
  bar.classList.toggle('hidden',!libs.length);
  if(!libs.length){bar.innerHTML='';return;}
  const auto=libAuto(lu),split=libSplit(lu),oc=curOnCourt(),cur=oc?oc.lib:null;
  const autoBtn=`<button type="button" class="chip sm ${auto?'on':''}" data-libauto aria-pressed="${auto}" title="${t('lib.autoTitle')}">🤖 Auto</button>`;
  bar.innerHTML=autoBtn+libs.map((id,i)=>{
    const p=S.players.find(x=>x.id===id),on=cur===id;
    const lbl=split?(id===lu.libero?t('lib.rec'):t('lib.dig')):libs.length>1?('L'+(i+1)):t('role.libero');
    return `<button type="button" class="chip sm ${on?'on':''}" data-lib="${id}" aria-pressed="${on}">${on?'● ':'○ '}${lbl}${p?' · #'+p.number:''}${on&&oc.libZone?' · Z'+oc.libZone:''}</button>`;
  }).join('')+(auto&&oc&&oc.mbServes?`<span style="font-size:11px;color:var(--mut2);align-self:center">${t('lib.mbServes',{name:libName(oc)})}</span>`:'');
  $('#liberoBar [data-libauto]').onclick=async()=>{
    lu.libAuto=!auto;if(!lu.libAuto)lu.libIn=cur; // passando a manuale resta in campo chi c'è ora
    await put('matches',S.currentMatch);renderScout();
    toast(lu.libAuto?t('lib.autoOn'):t('lib.autoOff'));
  };
  $$('#liberoBar [data-lib]').forEach(b=>b.onclick=async()=>{
    // un tocco su un libero passa al controllo manuale
    const id=b.dataset.lib;lu.libAuto=false;lu.libIn=cur===id?null:id;
    await put('matches',S.currentMatch);renderScout();
    const o=curOnCourt();
    toast((lu.libIn?(o&&o.libZone?t('lib.inZ',{z:o.libZone,name:(()=>{const p=S.players.find(x=>x.id===o.replaced);return p?('#'+p.number+' '+shortName(p)):'';})()}):t('lib.inNoMb')):t('lib.outBack'))+' '+t('lib.manual'));
  });
}
// O2: in modalità veloce la traiettoria è obbligatoria solo per battuta e attacco; la difesa usa solo un punto opzionale
function trajRequired(){if(S.mode==='live')return false;return S.selFund==='battuta'||S.selFund==='attacco'||S.selFund==='alzata';} // traiettoria obbligatoria solo per battuta, attacco, alzata; ricezione, difesa e muro la hanno facoltativa
// ----- sottotipo opzionale (tipo battuta / tipo attacco) dell'ultima azione registrata -----
// In modalità standard la card sta sotto gli esiti; in modalità veloce sopra la griglia giocatori (dove si torna dopo l'esito).
function renderSubType(){
  const card=$('#subTypeCard'),sp=S.subPending;
  const st=sp&&S.currentMatch&&sp.a.matchId===S.currentMatch.id?SUBTYPES[sp.a.fund]:null;
  if(!st){card.classList.add('hidden');return;}
  const anchor=S.fast?$('#stepPlayer'):$('#outcomeGrid').parentElement;
  if(card.previousElementSibling!==anchor)anchor.after(card);
  const p=S.players.find(x=>x.id===sp.a.playerId),cur=sp.a[st.field]||null;
  $('#subTypeTitle').textContent=st.title+' '+t('c.optional');
  $('#subTypeInfo').textContent=`${t('sub.last')} · #${p?p.number:'?'} ${FUNDAMENTALS[sp.a.fund].label} ${sp.a.outcome}`;
  $('#subTypeChips').innerHTML=st.list.map(x=>`<button class="chip teal ${cur===x.k?'on':''}" data-st="${x.k}" aria-pressed="${cur===x.k}">${x.ico} ${x.lbl}</button>`).join('')
    +`<button class="chip" data-st="" aria-label="${t('sub.closeAria')}">✕</button>`;
  $$('#subTypeChips .chip').forEach(b=>b.onclick=async()=>{
    const k=b.dataset.st;
    if(!k){S.subPending=null;renderSubType();return;}
    sp.a[st.field]=cur===k?null:k; // ritocco = deseleziona
    await put('actions',sp.a);
    renderSubType();renderLog();
    if(sp.a[st.field])toast(st.title+': '+st.list.find(x=>x.k===k).lbl+' ✓');
  });
  card.classList.remove('hidden');
}
// scroll a uno step tenendo conto di top bar + scorebar sticky
function scrollToStep(el){
  if(!el)return;
  // split-screen: scorre la colonna scout invece della pagina
  const col=splitActive()&&el.closest('.scol');
  if(col){col.scrollTo({top:el.getBoundingClientRect().top-col.getBoundingClientRect().top+col.scrollTop-8,behavior:'smooth'});return;}
  const off=(document.querySelector('.top')?.offsetHeight||0)+($('#scoreBar')?.offsetHeight||0)+12;
  window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-off,behavior:'smooth'});
}
// ----- O3: battuta / ricezione -----
function curSetObj(){const m=S.currentMatch;return m&&m.sets?m.sets[m.curSet]:null;}
// fase della prossima azione: K1 = stiamo ricevendo (side-out), K2 = stiamo battendo (break)
function phaseNow(){const s=curSetObj();return s&&s.serve?(s.serve==='us'?'K2':'K1'):null;}
// aggiorna chi batte dopo un punto; su side-out nostro avanza la rotazione. Salva sull'azione i dati per l'annullamento.
function applyServeAfterPoint(a,winner){
  const m=S.currentMatch,s=curSetObj();
  if(!winner||!s||!s.serve||winner===s.serve)return '';
  const lu=curLU(),lb=libKey();
  a.prevServe=s.serve;a.prevRotStep=lu?(lu.rotStep??null):null;
  s.serve=winner;
  if(winner==='us'&&lu&&lu.setterZone){lu.rotStep=((lu.rotStep||0)+1)%6;a.autoRot=true;return ' · '+t('srv.sideout')+' → '+rotLabelText()+libChangeText(lb,libKey());}
  return (winner==='us'?' · '+t('srv.sideout'):' · '+t('srv.oppServe'))+libChangeText(lb,libKey());
}
function serveSheet(title){
  const s=curSetObj();if(!s)return;
  modal(`<h2 style="margin:0 0 6px;font-size:22px">${esc(title||t('srv.who'))}</h2>
    <p style="color:var(--mut);margin:0 0 14px;font-size:13px">${t('srv.why')}</p>
    <div class="row"><button class="btn pri grow" data-srv="us">🏐 ${t('c.us')}</button><button class="btn grow" data-srv="opp">🏐 ${t('c.opponent')}</button></div>`);
  $$('[data-srv]').forEach(b=>b.onclick=async()=>{
    s.serve=b.dataset.srv;if(!s.firstServe)s.firstServe=s.serve;
    await put('matches',S.currentMatch);closeModal();
    await resyncAuto();renderScout(); // propone battuta (con il giocatore in zona 1) o ricezione
    toast(s.serve==='us'?t('srv.usK2'):t('srv.oppK1'));
  });
}
function fixNavPad(){const n=$('#nav');if(n)document.documentElement.style.setProperty('--nav-h',n.offsetHeight+'px');}
window.addEventListener('resize',fixNavPad);window.addEventListener('orientationchange',()=>setTimeout(fixNavPad,300));
function fixStickyTop(){const t=document.querySelector('.top'),sb=$('#scoreBar');if(t&&sb)sb.style.top=t.offsetHeight+'px';}
window.addEventListener('resize',fixStickyTop);

function renderScore(){
  const m=S.currentMatch,s=m.sets[m.curSet];
  $('#setNum').textContent=m.curSet+1;
  $('#usScore').textContent=s.us;$('#oppScore').textContent=s.them;
  const lbl=rotLabelText();
  $('#rotLabel').textContent=lbl;
  $('#rotBtn').classList.toggle('set',lbl!=='—');
  const sv=s.serve,sb=$('#serveBtn');
  sb.textContent=sv==='us'?'🏐 '+t('sb.srv'):sv==='opp'?'📥 '+t('sb.rec'):'❔ '+t('sb.srv')+'?';
  sb.classList.toggle('us',sv==='us');sb.classList.toggle('opp',sv==='opp');
  sb.setAttribute('aria-label',sv==='us'?t('sb.srvAria'):sv==='opp'?t('sb.recAria'):t('sb.whoAria'));
  renderLiberoBar();
  if(courtCtx)drawCourt(); // la rotazione (e chi batte) si riflette subito sul campo
  fixStickyTop();
  renderEndBanner();
  setTimeout(checkSetEnd,250); // dopo toast/ridisegno: propone la chiusura del set se è vinto
}
// avviso "partita conclusa" nello scout
function renderEndBanner(){
  const m=S.currentMatch;let b=$('#endBanner');
  if(!m||!m.finished){if(b)b.remove();return;}
  if(!b){b=document.createElement('div');b.id='endBanner';b.className='card';b.style.cssText='margin:10px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap';
    $('#scoreBar').after(b);}
  b.innerHTML=`<b class="grow" style="font-size:15px">${t('end.banner',{r:matchResultText(m)})}</b>
    <button class="btn sm pri" id="endBanPdf">📄 PDF</button><button class="btn sm gho" id="endBanReopen">${t('end.reopen')}</button>`;
  $('#endBanPdf').onclick=()=>sharePdf(m.id);$('#endBanReopen').onclick=()=>reopenMatch();
}
$$('[data-pt]').forEach(b=>b.onclick=async()=>{
  const m=S.currentMatch,s=m.sets[m.curSet];const[w,sign]=[b.dataset.pt.slice(0,-1),b.dataset.pt.slice(-1)];
  const d=sign==='+'?1:-1;
  const key=w==='us'?'us':'them';
  if(s[key]+d<0)return; // niente da correggere sotto lo zero
  s[key]+=d;
  await put('matches',m);renderScore();
  // B5: registra la correzione manuale come azione, così log e statistiche restano coerenti
  const a={id:uid(),matchId:m.id,teamId:S.currentTeam.id,generic:true,side:w,gtype:'correction',delta:d,phase:phaseNow(),
    setNum:m.curSet+1,rotation:curSetterZone(),mode:S.mode,videoTime:currentVideoTime(),ts:Date.now()};
  await put('actions',a);renderLog();
});

// ----- helper punteggio (condivisi da log, delete e statistiche) -----
// azioni che non sono scambi: correzioni manuali del punteggio e cambi giocatore
const isMeta=a=>!!a&&a.generic&&(a.gtype==='correction'||a.gtype==='sub');
function isUsGenericPoint(a){return (a.side==='us'&&a.gtype==='point')||(a.side==='opp'&&a.gtype==='error');}
// variazione di punteggio {us,them} prodotta da un'azione
function actionScoreDelta(a){
  if(a.generic&&a.gtype==='correction')return a.side==='us'?{us:a.delta||0,them:0}:{us:0,them:a.delta||0};
  const pt=actionPoint(a);
  return {us:pt==='us'?1:0,them:pt==='opp'?1:0};
}
const GENERIC_LABELS={'us|point':'q.usPoint','opp|error':'q.oppError','us|error':'q.usError','opp|point':'gen.oppPoint'}; // chiavi di traduzione
function genericLabel(a){
  if(a.gtype==='correction')return t('gen.corr')+' '+(a.side==='us'?t('c.US'):t('c.OPP'))+' '+(a.delta>0?'+1':'−1');
  if(a.gtype==='sub'){const pi=S.players.find(p=>p.id===a.subIn),po=S.players.find(p=>p.id===a.subOut);return t('gen.sub',{in:(pi?pi.number:'?')+(pi?' '+pi.name:''),out:po?po.number:'?'});}
  const k=GENERIC_LABELS[a.side+'|'+a.gtype],base=k?t(k):t('gen.action');
  return a.gsub&&a.side==='opp'&&a.gtype==='point'?base+' · '+(['attacco','muro','altro'].includes(a.gsub)?t('gen.gsub.'+a.gsub):a.gsub):base;
}
// ---------- formato partita, fine set e fine partita ----------
// m.format = {type:'bo5'|'bo3'|'fixed', n}. Partite vecchie senza formato = meglio dei 5.
function matchFormat(m){const f=m&&m.format;if(f&&f.type==='fixed')return {type:'fixed',n:Math.min(7,Math.max(1,+f.n||3))};if(f&&f.type==='bo3')return {type:'bo3',n:3};return {type:'bo5',n:5};}
const winsNeeded=f=>f.type==='bo3'?2:3;
// punti per vincere il set i (0-based): tie-break a 15 solo nell'ultimo set possibile (non con i set fissi)
function setTarget(m,i){const f=matchFormat(m);return f.type!=='fixed'&&i===f.n-1?15:25;}
function setWinner(m,i){const s=m.sets&&m.sets[i];if(!s)return null;const T=setTarget(m,i);
  if((s.us>=T||s.them>=T)&&Math.abs(s.us-s.them)>=2)return s.us>s.them?'us':'opp';return null;}
// set vinti fino al set i compreso
function setsWon(m,upTo){let us=0,opp=0;for(let i=0;i<=upTo&&i<(m.sets||[]).length;i++){const w=setWinner(m,i);if(w==='us')us++;else if(w==='opp')opp++;}return {us,opp};}
// la partita è finita dopo aver chiuso il set i?
function matchOverAfter(m,i){const f=matchFormat(m);
  if(f.type==='fixed')return i+1>=f.n;
  const w=setsWon(m,i),need=winsNeeded(f);return w.us>=need||w.opp>=need;}
function matchResultText(m){const w=setsWon(m,(m.sets||[]).length-1);return `${w.us}-${w.opp}`;}
// dopo ogni punto: se il set corrente è vinto, propone di chiuderlo (una volta per punteggio)
let _setEndKey=null;
function checkSetEnd(){
  const m=S.currentMatch;if(!m||m.finished||$('#modalRoot').innerHTML)return;
  const i=m.curSet,s=m.sets[i],w=setWinner(m,i);if(!w)return;
  const key=m.id+'|'+i+'|'+s.us+'-'+s.them;if(_setEndKey===key)return;_setEndKey=key;
  const sc=`${s.us}-${s.them}`;
  modal(`<h2 style="margin:0 0 8px;font-size:22px">${w==='us'?'✅ '+t('end.setWon',{sc}):'❌ '+t('end.setLost',{sc})}</h2>
    <p style="color:var(--mut);margin:0 0 16px;font-size:14px;line-height:1.4">${t('end.setMsg',{n:i+1})}</p>
    <button class="btn pri full" id="endSetOk">${t('end.closeSet')}</button>
    <button class="btn gho full" id="endSetNo" style="margin-top:8px">${t('end.continue')}</button>`);
  $('#endSetNo').onclick=()=>closeModal();
  $('#endSetOk').onclick=()=>{closeModal(true);closeSet();};
}
async function finishMatch(m){
  m.finished=true;m.reopened=false;await put('matches',m);
  renderScout();renderCtx();showMatchEnd(m);
}
function showMatchEnd(m){
  const r=matchResultText(m),w=setsWon(m,m.sets.length-1),f=matchFormat(m);
  const icon=f.type==='fixed'?'🏁':w.us>w.opp?'🏆':'🏁';
  const sets=m.sets.filter(s=>s.us+s.them>0).map(s=>`${s.us}-${s.them}`).join(' · ');
  modal(`<h2 style="margin:0 0 4px;font-size:24px">${icon} ${t('end.matchT',{r})}</h2>
    <p style="color:var(--mut);margin:0 0 6px;font-size:14px">vs ${esc(m.opponent)} · ${esc(sets)}</p>
    <p style="color:var(--mut);margin:0 0 16px;font-size:13px;line-height:1.4">${t('end.matchMsg')}</p>
    <button class="btn pri full" id="endPdf">${t('st.pdf')}</button>
    <button class="btn gho full" id="endBackup" style="margin-top:8px">${t('end.backup')}</button>
    <button class="btn gho full" id="endClose" style="margin-top:8px">${t('c.close')}</button>`);
  $('#endClose').onclick=()=>closeModal();
  $('#endBackup').onclick=()=>{closeModal();$('#exportJson').click();};
  $('#endPdf').onclick=()=>{closeModal();sharePdf(m.id);};
}
async function reopenMatch(){
  const m=S.currentMatch;if(!m)return;m.finished=false;m.reopened=true;await put('matches',m);
  const s=m.sets[m.curSet];_setEndKey=m.id+'|'+m.curSet+'|'+s.us+'-'+s.them; // non riproporre subito "chiudi set": si sta correggendo
  renderScout();toast(t('end.reopened'));
}
// chiude il set corrente: se la partita è finita la conclude, altrimenti apre il set successivo
async function closeSet(){
  const m=S.currentMatch;if(!m)return;
  if(m.finished)return toast(t('end.already'));
  const i=m.curSet,s=m.sets[i];
  if(s.us+s.them>0&&matchOverAfter(m,i))return finishMatch(m);
  m.sets.push({us:0,them:0});m.curSet=m.sets.length-1;S.subPending=null;
  await put('matches',m);renderScout();toast(t('set.new',{n:m.curSet+1}));
  // formazione del nuovo set (precompilata con quella del set precedente) + chi batte per primo
  if(teamPlayers().length>=6)lineupSheet();else serveSheet(t('set.whoFirst',{n:m.curSet+1})); // O3
}
$('#newSetBtn').onclick=()=>closeSet();

// timestamp del video attivo (file o youtube), null se non in modalità video
function currentVideoTime(){
  if(S.mode!=='video')return null;
  if(S.vsrc==='yt'&&ytPlayer&&ytPlayer.getCurrentTime)return +ytPlayer.getCurrentTime().toFixed(1);
  const v=$('#vid');return v&&!isNaN(v.currentTime)?+v.currentTime.toFixed(1):null;
}

// ---------- assistenti di velocità: sequenza auto, esito standard, video veloce ----------
const STD_OUT={battuta:'-',ricezione:'+',alzata:'+',attacco:'-',difesa:'+',muro:'-'};   // esito "normale" di ogni fondamentale
const NEXT_FUND={battuta:'difesa',ricezione:'alzata',alzata:'attacco',attacco:'difesa',difesa:'alzata',muro:'difesa'}; // dopo azione che non chiude lo scambio
function autoPlayer(f){
  const oc=curOnCourt();if(!oc)return null;
  if(f==='battuta'){const zp=curZonePlayers();return (zp&&zp[1])||null;} // chi è in zona 1 per rotazione (anche il centrale: il libero non batte)
  if(f==='alzata')return Object.values(oc.zones).find(id=>isRole(S.players.find(p=>p.id===id),'palleggiatore'))||null;
  return null;
}
function rallyStart(){S.selFund=phaseNow()==='K2'?'battuta':'ricezione';S.selPlayer=autoPlayer(S.selFund);S.setCall=null;S.from=null;S.to=null;}
function applyAuto(a,oc){
  if(oc&&oc.pt){rallyStart();return;}          // fine scambio: battuta (con battitore) o ricezione, in LIVE e in video
  if(!seqOn())return;                           // LIVE: durante lo scambio nessuna proposta
  S.selFund=NEXT_FUND[a.fund]||'ricezione';
  S.selPlayer=autoPlayer(S.selFund);S.setCall=null;
}
// riallinea la proposta automatica all'ultima azione del set corrente (dopo annulla, punto rapido, inizio set)
function autoFromLast(last){
  const ends=!last||last.generic||!!actionPoint(last);
  if(ends){rallyStart();return;}
  if(!seqOn())return;
  S.selFund=NEXT_FUND[last.fund]||'ricezione';
  S.selPlayer=autoPlayer(S.selFund);S.setCall=null;S.from=null;S.to=null;
}
async function resyncAuto(){
  const m=S.currentMatch;if(!m)return;
  const acts=(await getByIndex('actions','match',m.id))
    .filter(a=>a.setNum===m.curSet+1&&a.id!==S.pendingDel?.id&&!isMeta(a))
    .sort((a,b)=>a.ts-b.ts);
  autoFromLast(acts[acts.length-1]);
}
function renderAssist(){
  $('#autoBtn').classList.toggle('on',S.auto);$('#autoBtn').setAttribute('aria-pressed',S.auto);
  const o=FUNDAMENTALS[S.selFund].outcomes.find(x=>x.k===STD_OUT[S.selFund]);
  $('#stdBtn').textContent='✓ '+t('scout.std')+' · '+(o?o.lbl:'');
  $('#stdBtn').classList.toggle('hidden',S.mode==='live'&&S.selFund==='attacco');
  const live=S.mode==='live';
  $('#autoBtn').classList.toggle('hidden',live);
  $('#nextHint').textContent=live?t('scout.hintLive'):S.auto?t('scout.hintAuto'):'';
  // LIVE: niente campo/traiettorie, l'esito diventa lo step 3
  $('#stepCourt').classList.toggle('hidden',live);$('#courtCard').classList.toggle('hidden',live);
  $('#stepOutcome').textContent=(live?'3':'4')+' · '+t('step.outcome');
  if(live){S.from=null;S.to=null;}
}
$('#stdBtn').onclick=()=>recordAction(STD_OUT[S.selFund]);
$('#autoBtn').onclick=()=>{S.auto=!S.auto;try{localStorage.setItem('vbscout.auto',S.auto?'1':'0');}catch(_){}renderScout();toast(S.auto?t('scout.autoOn'):t('scout.autoOff'));};

// video: auto-pausa mentre tagghi, ripresa dopo l'esito
function vidPlaying(){return S.vsrc==='yt'?!!(ytPlayer&&ytPlayer.getPlayerState&&ytPlayer.getPlayerState()===1):!!(vEl().src&&!vEl().paused&&!vEl().ended);}
function autoPauseTrigger(){if(!S.autoPause||S.mode!=='video'||S.resumeAfter||!vidPlaying())return;vidPause();S.resumeAfter=true;}
function resumeVideoIfNeeded(){
  if(!S.resumeAfter)return;S.resumeAfter=false;
  if(S.vsrc==='yt'){if(ytPlayer&&ytPlayer.playVideo){ytPlayer.playVideo();$('#ytPlay').textContent='⏸';}}
  else{vEl().play().catch(()=>{});$('#vPlay').textContent='⏸';}
}
['#scoutPlayers','#fundChips','#court','#stdBtn','#outcomeGrid'].forEach(q=>{const e=$(q);if(e)e.addEventListener('pointerdown',autoPauseTrigger,true);});
function syncAp(){$('#apBtn').classList.toggle('on',S.autoPause);$('#apBtn').setAttribute('aria-pressed',S.autoPause);}
$('#apBtn').onclick=()=>{S.autoPause=!S.autoPause;try{localStorage.setItem('vbscout.ap',S.autoPause?'1':'0');}catch(_){}syncAp();toast(S.autoPause?t('vid.apOn'):t('vid.apOff'));};
syncAp();

// video: velocità e salto tra scambi (usa i tempi delle battute/ricezioni già taggate)
const RATES=[1,1.5,2,0.5];
function applyRate(){try{vEl().playbackRate=S.rate;}catch(_){}try{ytPlayer&&ytPlayer.setPlaybackRate&&ytPlayer.setPlaybackRate(S.rate);}catch(_){}$('#spdBtn').textContent='⏩ '+S.rate+'×';}
$('#spdBtn').onclick=()=>{S.rate=RATES[(RATES.indexOf(S.rate)+1)%RATES.length];applyRate();};
document.addEventListener('loadedmetadata',e=>{if(e.target.id==='vid')applyRate();},true);
async function jumpRally(dir){
  if(!S.currentMatch)return;stopClipWatch();
  const list=await getByIndex('actions','match',S.currentMatch.id),L=3;
  const st=[...new Set(list.filter(a=>!a.generic&&(a.fund==='battuta'||a.fund==='ricezione')&&a.videoTime!=null).map(a=>a.videoTime))]
    .sort((x,y)=>x-y).filter((v,i,r)=>i===0||v-r[i-1]>=4); // battuta+ricezione dello stesso scambio contano una volta
  const now=vidNow(),tgt=dir>0?st.find(v=>v-L>now+0.5):[...st].reverse().find(v=>v-L<now-1.5);
  if(tgt==null)return toast(dir>0?t('vid.noNext'):t('vid.noPrev'));
  vidSeekPlay(Math.max(0,tgt-L));
}
$('#rlPrev').onclick=()=>jumpRally(-1);$('#rlNext').onclick=()=>jumpRally(1);

// ----- punto rapido / azioni generiche -----
let quickBusy=false;
$$('[data-q]').forEach(b=>b.onclick=async()=>{
  if(!S.currentMatch)return toast(t('match.none'));
  if(quickBusy)return;quickBusy=true;setTimeout(()=>{quickBusy=false;},400);
  const [side,gtype,gsub]=b.dataset.q.split('|');
  const m=S.currentMatch,s=m.sets[m.curSet];
  const usPoint=(side==='us'&&gtype==='point')||(side==='opp'&&gtype==='error');
  if(usPoint)s.us++;else s.them++;
  const a={id:uid(),matchId:m.id,teamId:S.currentTeam.id,generic:true,side,gtype,gsub:gsub||null,
    setNum:m.curSet+1,rotation:curSetterZone(),phase:phaseNow(),mode:S.mode,videoTime:currentVideoTime(),ts:Date.now()};
  const so=applyServeAfterPoint(a,usPoint?'us':'opp'); // O3
  await put('matches',m);
  await put('actions',a);
  S.subPending=null; // la scheda "tipo battuta/attacco" si riferiva a un'azione dello scambio precedente
  autoFromLast(a);renderScout(); // nuovo scambio: battitore/ricezione proposti, campo e libero aggiornati // rotazione → aggiorna anche giocatori in campo
  toast((usPoint?t('q.ptUs'):t('q.ptOpp'))+so);
});

// ----- rotazione & formazione -----
$('#rotBtn').onclick=async()=>{
  const m=S.currentMatch;if(!m)return;
  const lu=curLU();
  if(!lu||!lu.setterZone)return lineupSheet();
  lu.rotStep=((lu.rotStep||0)+1)%6;
  await put('matches',m);await resyncAuto();renderScout();toast(t('sb.rotFwd')+' → '+rotLabelText());
};
$('#rotBackBtn').onclick=async()=>{
  const m=S.currentMatch;if(!m)return;
  const lu=curLU();
  if(!lu||!lu.setterZone)return lineupSheet();
  lu.rotStep=((lu.rotStep||0)+5)%6;
  await put('matches',m);await resyncAuto();renderScout();toast(t('sb.rotBack')+' → '+rotLabelText());
};
$('#setNumBtn').onclick=async()=>{
  const m=S.currentMatch;if(!m||m.sets.length<2)return;
  m.curSet=(m.curSet+1)%m.sets.length;await put('matches',m);await resyncAuto();renderScout();toast(t('set.n',{n:m.curSet+1})); // ogni set ha la sua formazione
};
$('#lineupBtn').onclick=()=>lineupSheet();
$('#serveBtn').onclick=()=>serveSheet(); // O3
$('#fastBtn').onclick=()=>{ // O2
  S.fast=!S.fast;try{localStorage.setItem('vbscout.fast',S.fast?'1':'0');}catch(_){}
  renderScout();toast(S.fast?t('scout.fastOn'):t('scout.fastOff'));
};
$('#samePlayerBtn').onclick=()=>{ // O2
  if(!S.lastPlayer)return;S.selPlayer=S.lastPlayer;renderScout();
  scrollToStep(trajRequired()&&!(S.from&&S.to)?$('#stepCourt'):$('#stepOutcome'));
};

// ----- cambio giocatore: chi esce prende il posto (zona di partenza) di chi entra nella formazione del set -----
$('#subBtn').onclick=()=>{
  const m=S.currentMatch;if(!m)return toast(t('match.none'));
  const lu=curLU();if(!lu||!lu.lineup)return lineupSheet();
  const zp=curZonePlayers(),libs=luLiberos(lu),onIds=Object.values(lu.lineup);
  const bench=teamPlayers().filter(p=>!onIds.includes(p.id)&&!libs.includes(p.id));
  if(!bench.length)return toast(t('sub.noBench'));
  const pl=id=>S.players.find(p=>p.id===id);
  let outId=null,inId=null;
  modal(`<h2 style="margin:0 0 6px;font-size:22px">🔄 ${t('sb.sub')}</h2>
    <label class="fld">${t('sub.out')}</label><div class="chips" id="subOut">${[4,3,2,5,6,1].map(z=>{const p=pl(zp[z]);return p?`<button class="chip" data-so="${p.id}">Z${z} · #${p.number} ${esc(p.name)}</button>`:'';}).join('')}</div>
    <label class="fld" style="margin-top:12px">${t('sub.in')}</label><div class="chips" id="subIn">${bench.map(p=>`<button class="chip teal" data-si="${p.id}">#${p.number} ${esc(p.name)} <small style="opacity:.7">${esc(roleLabel(p.role).slice(0,4))}</small></button>`).join('')}</div>
    <button class="btn pri full" id="subOk" style="margin-top:16px" disabled>${t('sub.confirm')}</button>`);
  const upd=()=>{$$('#subOut .chip').forEach(c=>c.classList.toggle('on',c.dataset.so===outId));$$('#subIn .chip').forEach(c=>c.classList.toggle('on',c.dataset.si===inId));$('#subOk').disabled=!(outId&&inId);};
  $$('#subOut .chip').forEach(c=>c.onclick=()=>{outId=c.dataset.so;upd();});
  $$('#subIn .chip').forEach(c=>c.onclick=()=>{inId=c.dataset.si;upd();});
  $('#subOk').onclick=async()=>{
    if(!outId||!inId)return;
    const z0=+Object.keys(lu.lineup).find(k=>lu.lineup[k]===outId);if(!z0)return;
    if(!lu.startLineup){lu.startLineup={...lu.lineup};lu.startSetterId=lu.setterId;if(Array.isArray(lu.libFor))lu.startLibFor=[...lu.libFor];} // formazione di partenza del set (per il set successivo / video)
    lu.lineup[z0]=inId;if(lu.setterId===outId)lu.setterId=inId;
    if(Array.isArray(lu.libFor)&&lu.libFor.includes(outId))lu.libFor=lu.libFor.map(x=>x===outId?inId:x); // il libero sostituisce chi entra
    const a={id:uid(),matchId:m.id,teamId:S.currentTeam.id,generic:true,side:'us',gtype:'sub',subOut:outId,subIn:inId,subZone:z0,
      setNum:m.curSet+1,rotation:curSetterZone(),phase:phaseNow(),mode:S.mode,videoTime:currentVideoTime(),ts:Date.now()};
    await put('matches',m);await put('actions',a);closeModal();
    await resyncAuto();renderScout(); // battitore e giocatori in campo aggiornati
    const pi=pl(inId),po=pl(outId);toast('🔄 '+t('sub.done',{in:pi.number+' '+pi.name,out:po.number}));
  };
};

function lastMatchLineup(m){
  const ids=new Set(teamPlayers().map(p=>p.id));
  const prevM=S.matches.filter(x=>x.teamId===m.teamId&&x.id!==m.id&&x.sets&&x.sets[0]&&x.sets[0].lu)
    .sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||b.createdAt-a.createdAt)[0];
  if(!prevM)return null;
  const l=prevM.sets[0].lu,lineup={...(l.startLineup||l.lineup||{})};
  for(const z in lineup)if(!ids.has(lineup[z]))lineup[z]=null; // giocatori tolti dalla rosa
  const keep=id=>id&&ids.has(id)?id:null;
  const lf=l.startLibFor||l.libFor;
  return {lineup,setterId:keep(l.startSetterId||l.setterId),libero:keep(l.libero),libero2:keep(l.libero2),libSplit:l.libSplit,libAuto:l.libAuto,libFor:Array.isArray(lf)?lf.filter(id=>ids.has(id)):undefined};
}
function lineupSheet(){
  const m=S.currentMatch;if(!m)return toast(t('match.none'));
  const pls=teamPlayers();
  if(pls.length<6)return toast(t('lu.need6'));
  const set=curSetObj();if(!set)return;
  // default: formazione già salvata per questo set → set precedente → formazione legacy a livello partita
  const prev=m.sets.slice(0,m.curSet).reverse().find(x=>x.lu)?.lu;
  const tpl=m.luTemplate&&m.luTemplate[m.curSet];
  // nuova partita: formazione di partenza dell'ultima partita della squadra (solo se i giocatori sono ancora in rosa)
  const lastLu=(!set.lu&&!tpl&&!prev)?lastMatchLineup(m):null;
  const src=set.lu||tpl||prev||lastLu||(m.lineup?m:null)||{};
  const lu=(!set.lu&&src.startLineup)||src.lineup||{};
  const setterSrc=(!set.lu&&src.startSetterId)||src.setterId; // palleggiatore di partenza (non il sostituto)
  const started=(set.us+set.them)>0;
  // libFirst: nei select dei liberi i giocatori con ruolo Libero compaiono per primi
  const opt=(sel,libFirst)=>{const list=libFirst?[...pls.filter(isLibero),...pls.filter(p=>!isLibero(p))]:pls;
    return `<option value="">—</option>`+list.map(p=>`<option value="${p.id}" ${sel===p.id?'selected':''}>#${p.number} ${esc(p.name)} · ${esc(roleLabel(p.role).slice(0,4))}</option>`).join('');};
  const cell=z=>`<div class="lucell ${[4,3,2].includes(z)?'net':''}"><div class="z">${t('lu.zone',{z})}${[4,3,2].includes(z)?' · '+t('lu.netShort'):''}</div><select data-z="${z}" aria-label="${t('lu.zoneAria',{z})}">${opt(lu[z])}</select></div>`;
  const srv=started?(set.firstServe||''):(set.serve||set.firstServe||(tpl&&tpl.firstServe)||'');
  modal(`<h2 style="margin:0 0 4px;font-size:22px">${t('sb.lineup')} · ${t('set.n',{n:m.curSet+1})}</h2>
    <p style="color:var(--mut);margin:0 0 12px;font-size:13px">${t('lu.intro')}</p>
    ${lastLu?`<p style="color:var(--teal);font-size:12px;margin:0 0 8px">${t('lu.fromLast')}</p>`:''}${tpl&&!set.lu?`<p style="color:var(--teal);font-size:12px;margin:0 0 8px">${t('lu.fromLive')}</p>`:prev&&!set.lu?`<p style="color:var(--teal);font-size:12px;margin:0 0 8px">${t('lu.fromPrev')}</p>`:''}
    <div class="lupv" id="luPrev" data-net="${t('lu.net')}" aria-label="${t('lu.preview')}"></div>
    <div class="row" style="gap:8px;margin:8px 0">
      <button type="button" class="btn sm gho grow" id="luRotBack">↺ ${t('lu.rotBack')}</button>
      <button type="button" class="btn sm gho grow" id="luRotFwd">${t('lu.rotFwd')} ↻</button>
    </div>
    <div class="lugrid">${[4,3,2].map(cell).join('')}</div>
    <div class="lugrid" style="margin-top:8px">${[5,6,1].map(cell).join('')}</div>
    <label class="fld" style="margin-top:14px">${t('role.palleggiatore')}</label>
    <select class="inp" id="luSetter">${opt(setterSrc)}</select>
    <div class="row" style="gap:8px;margin-top:12px">
      <div class="grow"><label class="fld">${t('lu.lib1')}</label><select class="inp" id="luLibero">${opt(src.libero,true)}</select></div>
      <div class="grow"><label class="fld">${t('lu.lib2')}</label><select class="inp" id="luLibero2">${opt(src.libero2,true)}</select></div>
    </div>
    <label id="luSplitRow" style="display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px;min-height:44px">
      <input type="checkbox" id="luSplit" style="width:22px;height:22px" ${src.libSplit!==false?'checked':''}> ${t('lu.split')}</label>
    <div id="luLibForWrap" style="margin-top:10px">
      <label class="fld">${t('lu.libFor')}</label>
      <div class="chips" id="luLibFor"></div>
      <p id="luLibForHint" style="color:var(--mut2);font-size:12px;margin:6px 0 0">${t('lu.libForHint')}</p>
    </div>
    <p style="color:var(--mut2);font-size:12px;margin:6px 0 0">${t('lu.libNote')}</p>
    <label class="fld" style="margin-top:12px">${started?t('lu.whoServedFirst'):t('lu.whoServesFirst')}</label>
    <div class="srvrad" role="radiogroup">
      <label><input type="radio" name="luSrv" value="us" ${srv==='us'?'checked':''}> 🏐 ${t('c.us')} <small style="color:var(--mut2)">K2</small></label>
      <label><input type="radio" name="luSrv" value="opp" ${srv==='opp'?'checked':''}> 📥 ${t('c.them')} <small style="color:var(--mut2)">K1</small></label>
    </div>
    ${started&&set.lu?`<p style="color:var(--mut2);font-size:12px;margin:8px 0 0">${t('lu.inProgress',{rot:rotLabelText()})}</p>`:''}
    <button class="btn pri full" id="luSave" style="margin-top:16px">✓ ${t('lu.confirm')}</button>
    ${set.lu&&set.lu.setterZone?`<button class="btn gho full" id="luReset" style="margin-top:8px">↺ ${t('lu.resetRot',{z:set.lu.setterZone})}</button>`:''}`);
  const byId=id=>pls.find(p=>p.id===id);
  let setterTouched=!!setterSrc;
  const readLineup=()=>{const l={};$$('[data-z]').forEach(x=>{l[+x.dataset.z]=x.value||null;});return l;};
  const preview=()=>{
    const l=readLineup();
    // palleggiatore suggerito automaticamente se non scelto a mano
    if(!setterTouched){const st=Object.values(l).map(byId).find(p=>isRole(p,'palleggiatore'));$('#luSetter').value=st?st.id:'';}
    const dup=new Set(Object.values(l).filter((v,i,a)=>v&&a.indexOf(v)!==i));
    $('#luPrev').innerHTML=[4,3,2,5,6,1].map(z=>{const p=byId(l[z]);
      return `<div class="pv ${z>4||z===1?'r2':''}" style="--rc:${p?roleColor(p):'transparent'}">${p?`<b>${p.number}</b>${esc(shortName(p))}${dup.has(p.id)?' ⚠':''}`:'<span style="font-size:16px;opacity:.6">Z'+z+'</span>'}</div>`;}).join('');
  };
  $$('[data-z]').forEach(x=>x.onchange=preview);
  // ruota tutta la formazione di una posizione (avanti = come a un cambio palla: 2→1, 1→6, 6→5…)
  const shiftLineup=dir=>{
    const l=readLineup(),n={};
    for(let z=1;z<=6;z++)n[rotZone(z,dir)]=l[z];
    $$('[data-z]').forEach(x=>{x.value=n[+x.dataset.z]||'';});
    preview();
    const st=$('#luSetter').value,zs=st&&Object.keys(n).find(z=>n[z]===st);
    toast(zs?t('lu.setterIn',{z:zs}):t('lu.rotated'));
  };
  $('#luRotFwd').onclick=()=>{shiftLineup(1);renderLibFor();};$('#luRotBack').onclick=()=>{shiftLineup(-1);renderLibFor();};
  // chi sostituisce il libero: scelta salvata (filtrata sui 6 in formazione) oppure, di default, i centrali
  const srcLibFor=(!set.lu&&src.startLibFor)||src.libFor;
  let libFor=new Set(Array.isArray(srcLibFor)?srcLibFor:[]),libForTouched=Array.isArray(srcLibFor);
  const renderLibFor=()=>{
    const l=readLineup(),six=[4,3,2,5,6,1].map(z=>l[z]).filter(Boolean);
    if(!libForTouched)libFor=new Set(six.filter(id=>isRole(byId(id),'centrale')));
    libFor=new Set([...libFor].filter(id=>six.includes(id)));
    const hasLib=!!($('#luLibero').value||$('#luLibero2').value);
    $('#luLibForWrap').style.display=hasLib?'block':'none';
    $('#luLibFor').innerHTML=six.map(id=>{const p=byId(id),on=libFor.has(id);
      return `<button type="button" class="chip ${on?'on':''}" data-lf="${id}" aria-pressed="${on}">#${p.number} ${esc(shortName(p))} <small style="opacity:.7">${esc(roleLabel(p.role).slice(0,4))}</small></button>`;}).join('');
    $('#luLibForHint').textContent=libFor.size?t('lu.libForHint'):t('lu.libForNone');
    $$('#luLibFor [data-lf]').forEach(b=>b.onclick=()=>{libForTouched=true;const id=b.dataset.lf;libFor.has(id)?libFor.delete(id):libFor.add(id);renderLibFor();});
  };
  const splitVis=()=>{$('#luSplitRow').style.display=$('#luLibero').value&&$('#luLibero2').value?'flex':'none';renderLibFor();};
  $('#luLibero').onchange=splitVis;$('#luLibero2').onchange=splitVis;splitVis();
  $$('[data-z]').forEach(x=>x.addEventListener('change',renderLibFor));
  $('#luSetter').onchange=()=>{setterTouched=!!$('#luSetter').value;};
  preview();
  $('#luSave').onclick=async()=>{
    const lineup=readLineup();
    const filled=Object.values(lineup).filter(Boolean);
    if(filled.length<6)return toast(t('lu.err6'));
    if(new Set(filled).size<6)return toast(t('lu.errDup'));
    const setterId=$('#luSetter').value||null;
    if(!setterId)return toast(t('lu.errSetter'));
    const setterZone=+Object.keys(lineup).find(z=>lineup[z]===setterId);
    if(!setterZone)return toast(t('lu.errSetterIn'));
    const libero=$('#luLibero').value||null,libero2=$('#luLibero2').value||null;
    if(libero&&libero===libero2)return toast(t('lu.errLibSame'));
    if([libero,libero2].some(l=>l&&filled.includes(l)))return toast(t('lu.errLibIn'));
    const sv=document.querySelector('input[name="luSrv"]:checked')?.value;
    if(!sv)return toast(t('lu.errServe'));
    const old=set.lu||(m.lineup&&!prev?m:{}); // partite legacy: eredita rotazione dalla formazione a livello partita
    const keepRot=started&&old.lineup;
    set.lu={lineup,setterId,setterZone,libero,libero2,
      ...(keepRot&&old.startLineup?{startLineup:old.startLineup,startSetterId:old.startSetterId,...(old.startLibFor?{startLibFor:old.startLibFor}:{})}:{}),
      libFor:[...libFor],
      rotStep:keepRot?(old.rotStep||0):0,
      libIn:[libero,libero2].includes(old.libIn)?old.libIn:null,
      libAuto:old.libAuto!==false,libSplit:!!(libero&&libero2&&$('#luSplit').checked)};
    set.firstServe=sv;
    if(!started)set.serve=sv; // a set iniziato la fase corrente la decide il punteggio
    await put('matches',m);closeModal();
    await resyncAuto();renderScout(); // inizio set: battitore in zona 1 già selezionato
    toast(t('lu.saved',{n:m.curSet+1})+' · '+rotLabelText()+' · '+(set.serve==='us'?t('lu.usServe'):t('lu.weReceive')));
  };
  const lr=$('#luReset');if(lr)lr.onclick=async()=>{set.lu.rotStep=0;await put('matches',m);closeModal();renderScout();toast(t('lu.rotReset'));};
}

// ----- mode toggle -----
$$('#modeSeg button').forEach(b=>b.onclick=()=>{
  S.mode=b.dataset.mode;
  $$('#modeSeg button').forEach(x=>x.classList.toggle('on',x===b));
  $('#videoPanel').classList.toggle('hidden',S.mode!=='video');
  applyVideoLayout();
  syncYtTimer(); // O13
  if(S.currentMatch)renderScout();
});

// ----- layout video affiancato (split-screen) -----
// preferenza persistente: 'split' | 'normal'. Sotto i 600px lo split è disattivato via CSS.
const SPLIT_MIN_W=600;
function getVideoLayout(){try{return localStorage.getItem('vbs_videoLayout')==='split'?'split':'normal';}catch(_){return 'normal';}}
function applyVideoLayout(){
  const split=getVideoLayout()==='split';
  const sc=$('#v-scout');
  sc.classList.toggle('layout-split',split);
  sc.classList.toggle('video-on',S.mode==='video');
  const active=split&&S.mode==='video'&&!sc.classList.contains('hidden')&&window.innerWidth>=SPLIT_MIN_W;
  document.body.classList.toggle('scout-split',active);
  const b=$('#splitBtn');
  if(b){b.textContent=split?'↕ '+t('split.col'):'⧉ '+t('split.side');b.setAttribute('aria-pressed',String(split));
    const lbl=split?t('split.colAria'):t('split.sideAria');b.setAttribute('aria-label',lbl);b.title=lbl;}
  if(active){
    // altezza disponibile per le colonne: viewport − header − barra punteggio − selettore modalità − nav
    const top=(document.querySelector('.top')?.offsetHeight||0);
    const above=top+($('#scoreBar')?.offsetHeight||0)+($('#modeSeg')?.offsetHeight||0)+24;
    const nav=$('#nav')?.offsetHeight||0;
    sc.style.setProperty('--split-h',Math.max(260,window.innerHeight-above-nav-16)+'px');
    sc.style.setProperty('--split-top',top+'px');
  }
}
function splitActive(){return document.body.classList.contains('scout-split');}
$('#splitBtn').onclick=()=>{
  const next=getVideoLayout()==='split'?'normal':'split';
  try{localStorage.setItem('vbs_videoLayout',next);}catch(_){}
  applyVideoLayout();
  if(next==='split'&&window.innerWidth<SPLIT_MIN_W)toast(t('split.narrow'));
  else toast(next==='split'?t('split.onToast'):t('split.offToast'));
};
let _splitRz;window.addEventListener('resize',()=>{clearTimeout(_splitRz);_splitRz=setTimeout(applyVideoLayout,120);});

// ----- court -----
function initCourt(){
  const c=$('#court');courtCtx=c.getContext('2d');
  c.addEventListener('pointerdown',e=>{
    const r=c.getBoundingClientRect();
    const x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
    if(S.selFund==='difesa'){
      // difesa: un solo punto d'impatto, solo nella nostra metà campo
      if(y<0.5){toast(t('court.digHalf'));return;}
      S.from={x,y};S.to={x,y};
      $('#courtHint').textContent=t('court.digSet');
      if(S.fast)scrollToStep($('#stepOutcome'));
      drawCourt();return;
    }
    if(!S.from){S.from={x,y};$('#courtHint').textContent=t('court.tapEnd');}
    else if(!S.to){S.to={x,y};$('#courtHint').textContent=t('court.ready');if(S.fast)scrollToStep($('#stepOutcome'));}
    else {S.from={x,y};S.to=null;$('#courtHint').textContent=t('court.tapEnd');}
    drawCourt();
  });
}
function courtHintIdle(){if(S.selFund==='difesa')return t('court.digIdle');return trajRequired()?t('court.tapStart'):t('court.optIdle');}
$('#resetCourt').onclick=()=>{S.from=null;S.to=null;$('#courtHint').textContent=courtHintIdle();drawCourt();};
// court drawing: vertical court, net in middle. our half = bottom.
// Geometria condivisa tra disegno e calcolo zone (B4): canvas W×H, margine esterno M (zona "fuori")
const COURT={W:270,H:480,M:18};
COURT.line3Top=COURT.M+(COURT.H/2-COURT.M)*(2/3);      // linea 3 m avversaria (px)
COURT.line3Bot=COURT.H/2+(COURT.H/2-COURT.M)*(1/3);    // linea 3 m nostra (px)
function drawCourt(){
  const ctx=courtCtx,W=COURT.W,H=COURT.H;
  drawCourtBase(ctx);
  drawFieldPlayers(ctx);
  // points
  const dot=(p,col)=>{const X=p.x*W,Y=p.y*H;ctx.fillStyle=col;ctx.beginPath();ctx.arc(X,Y,7,0,7);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();};
  if(S.selFund==='difesa'){
    // difesa: oscura la metà avversaria, mostra solo il punto d'impatto
    ctx.fillStyle='rgba(0,0,0,.45)';ctx.fillRect(0,0,W,H/2);
    if(S.from)dot(S.from,'#23d3b3');
    return;
  }
  if(S.from&&S.to)drawArrow(ctx,S.from,S.to,'#ffd23f',3,10);
  if(S.from)dot(S.from,'#23d3b3');
  if(S.to)dot(S.to,'#ff6a2b');
}
// centro (px) di una zona della nostra metà campo (metà in basso, rete in alto): 4-3-2 prima linea, 5-6-1 seconda
function ourZoneCenter(z){
  const {W,H,M}=COURT,col={4:0,3:1,2:2,5:0,6:1,1:2}[z],front=[4,3,2].includes(z);
  return {x:M+(W-2*M)*(col+.5)/3, y:front?(H/2+COURT.line3Bot)/2:(COURT.line3Bot+H-M)/2};
}
// layer giocatori: i 6 in campo nelle zone attuali (rotazione inclusa), colorati per ruolo
function drawFieldPlayers(ctx){
  const oc=curOnCourt();if(!oc)return;
  const s=curSetObj(),R=15;
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
  for(let z=1;z<=6;z++){
    const p=S.players.find(x=>x.id===oc.zones[z]);if(!p)continue;
    const {x,y}=ourZoneCenter(z),col=roleColor(p);
    ctx.globalAlpha=.92;
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,R,0,Math.PI*2);ctx.fill();
    ctx.lineWidth=2;ctx.strokeStyle=z===oc.libZone?'#111':'rgba(0,0,0,.55)';ctx.stroke();
    ctx.globalAlpha=1;
    ctx.fillStyle='#111';ctx.font="800 15px 'Saira Condensed', Manrope, sans-serif";ctx.fillText(String(p.number),x,y+1);
    ctx.font='700 9px Manrope, sans-serif';ctx.fillStyle='rgba(255,255,255,.95)';
    ctx.fillText(shortName(p),x,y+R+8);
    ctx.font='700 8px Manrope, sans-serif';ctx.fillStyle='rgba(255,255,255,.6)';ctx.fillText('Z'+z,x,y-R-6);
    if(z===1&&s&&s.serve==='us'){ctx.font='12px sans-serif';ctx.fillText('🏐',x+R+5,y-R+3);} // chi batte
  }
  ctx.restore();
}
// freccia in coordinate normalizzate (0..1) sul campo COURT.W×COURT.H
function drawArrow(ctx,a,b,col,lw,head){
  const W=COURT.W,H=COURT.H;
  ctx.strokeStyle=col;ctx.fillStyle=col;ctx.lineWidth=lw;ctx.setLineDash([]);
  ctx.beginPath();ctx.moveTo(a.x*W,a.y*H);ctx.lineTo(b.x*W,b.y*H);ctx.stroke();
  const ang=Math.atan2((b.y-a.y)*H,(b.x-a.x)*W),ax=b.x*W,ay=b.y*H;
  ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(ax-head*Math.cos(ang-.4),ay-head*Math.sin(ang-.4));ctx.lineTo(ax-head*Math.cos(ang+.4),ay-head*Math.sin(ang+.4));ctx.closePath();ctx.fill();
}
// campo di base (condiviso da scout e mappe O6)
function drawCourtBase(ctx){
  const W=COURT.W,H=COURT.H;ctx.clearRect(0,0,W,H);
  // sand/court base
  ctx.fillStyle='#1b5e2a';ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#c9762e';ctx.fillRect(18,18,W-36,H-36); // playing area
  // lines
  ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=2;
  ctx.strokeRect(18,18,W-36,H-36);
  // net (middle)
  ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(18,H/2);ctx.lineTo(W-18,H/2);ctx.stroke();
  ctx.setLineDash([4,4]);ctx.lineWidth=1.4;ctx.strokeStyle='rgba(255,255,255,.7)';
  // 3m attack lines
  const top3=COURT.line3Top, bot3=COURT.line3Bot;
  ctx.beginPath();ctx.moveTo(18,top3);ctx.lineTo(W-18,top3);ctx.stroke();
  ctx.beginPath();ctx.moveTo(18,bot3);ctx.lineTo(W-18,bot3);ctx.stroke();
  ctx.setLineDash([]);
  // labels
  ctx.fillStyle='rgba(255,255,255,.55)';ctx.font='bold 11px Manrope';ctx.textAlign='center';
  ctx.fillText(t('court.oppLbl'),W/2,38);ctx.fillText(t('c.US'),W/2,H-26);
}
// zone from normalized point (1-6 volleyball rotation per half)
function zoneOf(p){
  if(!p)return null;
  const half=p.y<0.5?'AVV':'NOI';
  // colonna calcolata sull'area di gioco (esclusi i margini), 0 = sinistra, 2 = destra di chi guarda
  const xin=(p.x*COURT.W-COURT.M)/(COURT.W-2*COURT.M);
  let col=Math.max(0,Math.min(2,Math.floor(xin*3)));
  // B3: l'avversario guarda verso di noi → la sua sinistra è la nostra destra: colonne specchiate
  if(half==='AVV')col=2-col;
  // B4: prima linea = tra rete e linea dei 3 m, con le stesse proporzioni usate in drawCourt
  const y=p.y*COURT.H;
  const front=half==='NOI'?y<COURT.line3Bot:y>COURT.line3Top;
  // zone: prima linea 4,3,2 ; seconda linea 5,6,1 (dal punto di vista di ogni squadra)
  const frontZ=[4,3,2], backZ=[5,6,1];
  const z=front?frontZ[col]:backZ[col];
  return half+' Z'+z;
}

// ----- record -----
let recBusy=false; // evita doppie registrazioni con il doppio tocco
async function recordAction(outcomeKey){
  if(recBusy)return;
  recBusy=true;
  try{await recordActionInner(outcomeKey);}finally{setTimeout(()=>{recBusy=false;},250);}
}
async function recordActionInner(outcomeKey){
  if(!S.selPlayer)return toast(t('rec.selPlayer'));
  // O2: in modalità veloce la traiettoria è facoltativa (tranne battuta/attacco); se iniziata va completata
  const hasTraj=!!(S.from&&S.to);
  if(!hasTraj&&(trajRequired()||S.from))return toast(S.from?t('rec.finishTraj'):t('rec.drawTraj'));
  const videoTime=currentVideoTime();
  const oc=FUNDAMENTALS[S.selFund].outcomes.find(x=>x.k===outcomeKey);
  const m=S.currentMatch;
  const a={
    id:uid(), matchId:m.id, teamId:S.currentTeam.id,
    playerId:S.selPlayer, fund:S.selFund, outcome:outcomeKey,
    from:hasTraj?S.from:null, to:hasTraj?S.to:null,
    fromZone:hasTraj?zoneOf(S.from):null, toZone:hasTraj?zoneOf(S.to):null,
    setCall:S.selFund==='alzata'?(S.setCall||null):null,
    serveType:null, attackType:null, // opzionali, impostabili subito dopo l'esito
    rotation:curSetterZone(), phase:phaseNow(), // O3: K1 ricezione / K2 battuta
    playerZone:playerZoneNow(S.selPlayer), formationSnapshot:formationSnapshot(), // zona del giocatore e 6 in campo al momento dell'azione
    setNum:m.curSet+1, mode:S.mode, videoTime,
    ts:Date.now()
  };
  // auto-punteggio: solo se l'esito è terminale (punto o errore)
  let so='';
  if(oc&&oc.pt){
    const s=m.sets[m.curSet];
    if(oc.pt==='us')s.us++;else s.them++;
    so=applyServeAfterPoint(a,oc.pt); // O3: cambio palla + rotazione automatica
  }
  await put('actions',a);
  if(oc&&oc.pt){await put('matches',m);renderScore();if(so&&!S.fast)renderScout();}
  // battuta/attacco: propone il sottotipo opzionale per questa azione (resta null se non scelto)
  S.subPending=SUBTYPES[a.fund]?{a}:null;
  // reset traiettoria; O2: ricorda il giocatore per "Stesso giocatore"
  S.lastPlayer=S.selPlayer;
  S.from=null;S.to=null;
  const fundLbl=FUNDAMENTALS[S.selFund].label;
  applyAuto(a,oc); // fine scambio → battuta/ricezione; in video con sequenza auto anche il fondamentale successivo
  resumeVideoIfNeeded();
  if(S.fast){
    // O2: pronto per la prossima azione → deseleziona e torna alla scelta del giocatore
    if(!seqOn()&&!(oc&&oc.pt))S.selPlayer=null;renderScout();scrollToStep(S.selPlayer?(trajRequired()?$('#stepCourt'):$('#stepOutcome')):$('#stepPlayer'));
  }else{
    $('#courtHint').textContent=courtHintIdle();
    renderScout();
  }
  const ptTxt=oc&&oc.pt?(oc.pt==='us'?' · +1 '+t('c.US'):' · +1 '+t('c.OPP')):'';
  toast(`${fundLbl}: ${oc?oc.lbl:outcomeKey}${ptTxt}${so} ✓`);
}

async function renderLog(){
  if(!S.currentMatch)return;
  // O13: l'azione in attesa di eliminazione è nascosta finché non scade l'"Annulla"
  const acts=(await getByIndex('actions','match',S.currentMatch.id)).filter(a=>a.id!==S.pendingDel?.id).sort((a,b)=>b.ts-a.ts);
  cacheActions(acts);
  $('#logCount').textContent=acts.length;
  const rowHtml=a=>{
    const tm=a.videoTime>0?vlinkHtml(a):t('set.n',{n:a.setNum}); // O7: timestamp cliccabile → seek
    const delBtn=`<button class="iconbtn sm" data-da="${a.id}" aria-label="${t('log.delAria')}" style="width:32px;height:32px;font-size:13px;margin-left:6px;display:inline-flex">✕</button>`;
    const ph=a.phase?` <span style="color:var(--mut2);font-size:10px">${a.phase}</span>`:'';
    const rot=(a.rotation?` <span style="color:var(--blue);font-size:10px">P${a.rotation}</span>`:'')+ph;
    if(a.generic){
      if(a.gtype==='sub'){
        return `<div class="logrow"><span class="dot" style="background:var(--blue)"></span>
          <b style="color:var(--blue)">🔄</b> ${esc(genericLabel(a))}${rot}
          <span class="meta">${tm}${delBtn}</span></div>`;
      }
      if(a.gtype==='correction'){
        const sc=(a.delta>0?'+1 ':'−1 ')+(a.side==='us'?t('c.US'):t('c.OPP'));
        return `<div class="logrow"><span class="dot" style="background:var(--mut)"></span>
          <b style="color:var(--mut)">${sc}</b> ${t('gen.corr')}${rot}
          <span class="meta">${tm}${delBtn}</span></div>`;
      }
      const usPoint=isUsGenericPoint(a);
      const col=usPoint?'var(--good)':'var(--bad)';
      return `<div class="logrow"><span class="dot" style="background:${col}"></span>
        <b style="color:${col}">${usPoint?'+1 '+t('c.US'):'+1 '+t('c.OPP')}</b> ${esc(genericLabel(a))}${rot}
        <span class="meta">${tm}${delBtn}</span></div>`;
    }
    const p=S.players.find(x=>x.id===a.playerId);
    const fund=FUNDAMENTALS[a.fund];
    const o=fund?fund.outcomes.find(x=>x.k===a.outcome):null;
    const col=OUTCOME_VAR[o?.cls]||'var(--mut)';
    const sc=a.setCall?` <span style="color:var(--teal);font-size:10px">${esc(setCallLabel(a.setCall))}</span>`:'';
    const zn=a.fund==='difesa'&&a.toZone?` <span style="color:var(--mut2);font-size:11px">${esc(zoneLabel(a.toZone))}</span>`
      :a.fromZone||a.toZone?` <span style="color:var(--mut2);font-size:11px">${esc(zoneLabel(a.fromZone))}→${esc(zoneLabel(a.toZone))}</span>`:'';
    const pz=a.playerZone?` <span style="color:var(--teal);font-size:10px;font-weight:700" title="${t('log.zoneTitle')}">Z${a.playerZone}·${esc(shortName(p))}</span>`:'';
    const stp=subtypeOf(a),stTxt=stp?` <span style="color:var(--mut);font-size:10px">(${stp.lbl})</span>`:'';
    return `<div class="logrow"><span class="dot" style="background:${col}"></span>
      <b>#${p?p.number:'?'}</b> ${fund?fund.label:''} <span style="color:${col};font-weight:800">${esc(a.outcome)}</span>${stTxt}${sc}${rot}${pz}${zn}
      <span class="meta">${tm}${delBtn}</span></div>`;
  };
  $('#logList').innerHTML=acts.slice(0,14).map(rowHtml).join('')||`<div class="empty" style="padding:20px">${t('log.empty')}</div>`;
  const lb=$('#lastBar');
  if(lb){lb.innerHTML=acts.length?`<div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;color:var(--mut2);font-weight:700;margin-bottom:2px">${t('log.last')}</div>`+rowHtml(acts[0]):'';lb.classList.toggle('hidden',!acts.length);}
  $$('[data-da]').forEach(b=>b.onclick=async()=>{
    const a=acts.find(x=>x.id===b.dataset.da);if(!a)return;
    await commitPendingDelete(); // una sola eliminazione in sospeso alla volta
    S.pendingDel=a;renderLog();
    toastAction(t('log.deleted'),t('c.undo'),
      ()=>{if(S.pendingDel===a){S.pendingDel=null;renderLog();}},
      ()=>{if(S.pendingDel===a)commitPendingDelete();});
  });
}
// O13: esegue davvero l'eliminazione in sospeso (dopo il timeout dell'"Annulla")
async function commitPendingDelete(){
  const a=S.pendingDel;if(!a)return;
  S.pendingDel=null;
  if(S.subPending&&S.subPending.a.id===a.id)S.subPending=null;
  const later=(await getByIndex('actions','match',a.matchId)).some(x=>x.ts>a.ts&&x.id!==a.id);
  await del('actions',a.id);
  // B1: annulla l'effetto dell'azione sul punteggio del suo set
  const m=S.matches.find(x=>x.id===a.matchId)||S.currentMatch,s=m&&m.sets&&m.sets[a.setNum-1];
  let changed=false;
  if(s){
    const d=actionScoreDelta(a);
    if(d.us||d.them){s.us=Math.max(0,s.us-d.us);s.them=Math.max(0,s.them-d.them);changed=true;}
    // cambio annullato: rientra il giocatore uscito (se nel frattempo non ci sono stati altri cambi in quella zona)
    if(a.generic&&a.gtype==='sub'){const lu=s.lu||m;if(lu.lineup&&lu.lineup[a.subZone]===a.subIn){lu.lineup[a.subZone]=a.subOut;if(lu.setterId===a.subIn)lu.setterId=a.subOut;changed=true;}}
    // O3: se era l'ultima azione, ripristina anche battuta e rotazione precedenti
    if(!later&&a.prevServe){s.serve=a.prevServe;if(a.autoRot){const lu=s.lu||m;lu.rotStep=a.prevRotStep;}changed=true;}
  }
  if(changed)await put('matches',m);
  if(S.currentMatch?.id===a.matchId){
    if(!later){await resyncAuto();renderScout();} // l'azione annullata era l'ultima: riallinea la proposta (battitore ecc.)
    else changed?renderScout():renderLog(); // renderScout aggiorna anche griglia in campo
  }
}
