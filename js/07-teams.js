'use strict';
/* VBScout · teams */
$('#addTeamBtn').onclick=()=>{if(!canNewTeam())return limitSheet(t('lic.oneTeam'));teamSheet();};
function teamSheet(team){
  const ed=!!team;
  modal(`<h2 style="margin:0 0 14px;font-size:22px">${ed?t('team.edit'):t('team.new')}</h2>
    <label class="fld">${t('team.name')}</label><input class="inp" id="tName" value="${esc(team?.name||'')}" placeholder="${t('team.namePh')}">
    <label class="fld" style="margin-top:12px">${t('team.cat')}</label><input class="inp" id="tCat" value="${esc(team?.cat||'')}" placeholder="${t('team.catPh')}">
    <button class="btn pri full" id="tSave" style="margin-top:16px">${ed?t('c.save'):t('team.create')}</button>
    ${ed?`<button class="btn danger full gho" id="tDel" style="margin-top:8px">${t('team.del')}</button>`:''}`);
  $('#tSave').onclick=async()=>{
    const name=$('#tName').value.trim();if(!name)return toast(t('team.enterName'));
    const obj=team||{id:uid(),createdAt:Date.now()};
    obj.name=name;obj.cat=$('#tCat').value.trim();
    await put('teams',obj);
    if(!team){S.teams.push(obj);S.currentTeam=obj;}else{const i=S.teams.findIndex(t=>t.id===obj.id);S.teams[i]=obj;}
    await saveState();closeModal();renderMatchView();renderCtx();toast(t('team.saved'));
  };
  if(ed)$('#tDel').onclick=async()=>{
    if(!await confirmSheet(t('team.delQ'),t('team.delMsg'),t('team.del')))return;
    const pls=await getByIndex('players','team',team.id);for(const p of pls)await del('players',p.id);
    const mts=await getByIndex('matches','team',team.id);
    for(const m of mts){const acts=await getByIndex('actions','match',m.id);for(const a of acts)await del('actions',a.id);await del('matches',m.id);}
    await del('teams',team.id);
    await loadAll();await saveState();closeModal();renderMatchView();renderCtx();
  };
}
