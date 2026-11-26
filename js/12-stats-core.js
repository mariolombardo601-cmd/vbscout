'use strict';
/* VBScout · stats-core */
// =========================================================
//  STATS
// =========================================================
let statFund='all', statPlayer='all', statSeq=0;
function renderStats(){
  // match filter
  const ms=S.matches.filter(m=>m.teamId===S.currentTeam?.id).sort((a,b)=>b.createdAt-a.createdAt);
  const sel=$('#statMatch');
  const prevMatch=sel.value;
  sel.innerHTML=`<option value="all">${t('st.allMatchesTeam')}</option>`+ms.map(m=>`<option value="${m.id}">vs ${esc(m.opponent)} · ${esc(m.date)}</option>`).join('');
  if(!sel.dataset.init){sel.dataset.init='1';if(S.currentMatch&&ms.some(m=>m.id===S.currentMatch.id))sel.value=S.currentMatch.id;} // prima apertura: partita attiva
  else if([...sel.options].some(o=>o.value===prevMatch))sel.value=prevMatch;
  // player filter
  const pls=teamPlayers();
  if(statPlayer!=='all'&&!pls.some(p=>p.id===statPlayer))statPlayer='all';
  const ps=$('#statPlayer');
  ps.innerHTML=`<option value="all">${t('st.wholeTeam')}</option>`+pls.map(p=>`<option value="${p.id}">#${p.number} ${esc(p.name)}</option>`).join('');
  ps.value=statPlayer;
  ps.onchange=()=>{statPlayer=ps.value;computeStats();};
  renderStatFundChips();
  sel.onchange=()=>{computeStats();if(statTab==='map')renderMap();};
  computeStats();
  if(statTab==='map')renderMap();
}
function renderStatFundChips(){
  $('#statFundChips').innerHTML=`<button class="chip teal ${statFund==='all'?'on':''}" data-sf="all">${t('st.all')}</button>`+FUND_KEYS.map(k=>`<button class="chip teal ${statFund===k?'on':''}" data-sf="${k}">${FUNDAMENTALS[k].label}</button>`).join('');
  $$('#statFundChips .chip').forEach(c=>c.onclick=()=>{
    statFund=c.dataset.sf;
    // B2: evidenzia il chip attivo
    $$('#statFundChips .chip').forEach(x=>x.classList.toggle('on',x===c));
    computeStats();
  });
}
// a chi è andato il punto per questa azione: 'us' | 'opp' | null
function actionPoint(a){
  // correzione manuale: conta come punto solo se aggiunge (+1); un −1 annulla, non assegna
  if(a.generic&&a.gtype==='correction')return a.delta>0?a.side:null;
  if(a.generic&&a.gtype==='sub')return null;
  if(a.generic)return isUsGenericPoint(a)?'us':'opp';
  const f=FUNDAMENTALS[a.fund];const o=f&&f.outcomes.find(x=>x.k===a.outcome);return o?o.pt:null;
}
