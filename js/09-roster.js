'use strict';
/* VBScout · roster */
// =========================================================
//  ROSTER
// =========================================================
// nessun limite sul numero di liberi: tutti i giocatori della squadra (anche 2 liberi) compaiono in rosa, scout e statistiche
function teamPlayers(){return S.players.filter(p=>p.teamId===S.currentTeam?.id).sort((a,b)=>a.number-b.number);}
const isLibero=p=>/^libero/i.test(p?.role||'');
function renderRoster(){
  $('#rosterTeamName').textContent=S.currentTeam?.name||'—';
  const pls=teamPlayers();
  const g=$('#rosterGrid');
  $('#rosterEmpty').classList.toggle('hidden',pls.length>0);
  g.innerHTML=pls.map(p=>`<div class="pcell" data-del="${p.id}">${isLibero(p)?'<span class="zb">L</span>':''}<div class="num">${p.number}</div><div class="nm">${esc(p.name)}</div><div class="rl">${esc(roleLabel(p.role).slice(0,4))}</div></div>`).join('');
  $$('#rosterGrid .pcell').forEach(c=>c.onclick=()=>{
    const p=S.players.find(x=>x.id===c.dataset.del);
    modal(`<h2 style="margin:0 0 6px;font-size:22px">#${p.number} ${esc(p.name)}</h2><p style="color:var(--mut);margin:0 0 16px">${esc(roleLabel(p.role))}</p>
      <button class="btn danger gho full" id="delP">${t('roster.remove')}</button>`);
    $('#delP').onclick=async()=>{
      if(!await confirmSheet(t('roster.removeQ',{n:p.number,name:p.name}),t('roster.removeMsg'),t('roster.removeBtn')))return;
      await del('players',p.id);S.players=S.players.filter(x=>x.id!==p.id);closeModal();renderRoster();};
  });
}
$('#addPlayerBtn').onclick=async()=>{
  if(!S.currentTeam)return toast(t('team.selectFirst'));
  const num=parseInt($('#pNum').value),name=$('#pName').value.trim();
  if(isNaN(num))return toast(t('roster.enterNum'));
  if(!name)return toast(t('roster.enterName'));
  if(teamPlayers().some(p=>p.number===num))return toast(t('roster.numUsed'));
  const p={id:uid(),teamId:S.currentTeam.id,number:num,name,role:$('#pRole').value};
  await put('players',p);S.players.push(p);
  $('#pNum').value='';$('#pName').value='';renderRoster();toast(t('roster.added',{n:num}));
};
