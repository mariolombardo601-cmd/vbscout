'use strict';
/* VBScout · match */
// =========================================================
//  MATCH VIEW
// =========================================================
function renderCtx(){
  $('#ctxTeam').textContent=S.currentTeam?S.currentTeam.name:t('ctx.noTeam');
  $('#ctxMatch').textContent=S.currentMatch?('vs '+S.currentMatch.opponent):t('ctx.noMatch');
}
// stato della partita per la home: 'ready' (da giocare) | 'live' (in corso) | 'won' | 'lost' | 'ended' (set fissi)
function playedSets(m){return (m.sets||[]).filter(s=>(s.us||0)+(s.them||0)>0);}
function matchState(m){
  if(!playedSets(m).length)return 'ready';
  if(!m.finished)return 'live';
  if(matchFormat(m).type==='fixed')return 'ended';
  const w=setsWon(m,m.sets.length-1);return w.us>w.opp?'won':'lost';
}
// data della partita leggibile (es. "sab 21 nov 2026"); la data salvata resta YYYY-MM-DD
function fmtMatchDate(d){
  const x=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d||'');if(!x)return d||'';
  return new Date(+x[1],+x[2]-1,+x[3]).toLocaleDateString(LOCALES[LANG],{weekday:'short',day:'numeric',month:'short',year:'numeric'});
}
function guideStep(n,title,desc,btn,id){
  const dots=[1,2,3].map(i=>`<span style="width:28px;height:6px;border-radius:3px;background:${i<=+n?'var(--acc)':'var(--line2)'}"></span>`).join('');
  return `<div class="row" style="gap:6px;margin-bottom:12px">${dots}</div>
    <div class="disp" style="font-size:22px;font-weight:800">${title}</div>
    <p style="color:var(--mut);font-size:14px;line-height:1.4;margin:6px 0 14px">${desc}</p>
    <button class="btn pri full" id="${id}">${btn}</button>`;
}
// promemoria backup: se ci sono partite giocate e l'ultimo backup è assente o più vecchio di 7 giorni
function renderBackupBanner(){
  const b=$('#bkBanner');if(!b)return;
  const played=S.matches.some(m=>playedSets(m).length);
  const age=S.lastBackup?Math.floor((Date.now()-S.lastBackup)/DAY):null;
  if(!played||(age!=null&&age<7)){b.innerHTML='';return;}
  b.innerHTML=`<div class="card" style="margin:12px 0 4px;border-color:var(--acc);display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <div class="grow" style="min-width:180px"><b style="font-size:14px">${age==null?t('bk.never'):t('bk.days',{n:age})}</b>
      <div style="font-size:12px;color:var(--mut);margin-top:3px">${t('bk.msg')}</div></div>
    <button class="btn sm pri" id="bkNow">${t('bk.btn')}</button></div>`;
  $('#bkNow').onclick=()=>$('#exportJson').click();
}
function renderMatchView(){
  renderCtx();
  // current match card
  const mc=$('#matchCard');
  renderBackupBanner();
  if(S.currentMatch){
    const m=S.currentMatch,st=matchState(m);
    const sets=playedSets(m).map(s=>`<b style="color:var(--acc2)">${s.us}</b>-${s.them}`).join(' · ')||'—';
    const s=m.sets[m.curSet]||{us:0,them:0};
    const head=st==='won'?t('home.won',{r:matchResultText(m)}):st==='lost'?t('home.lost',{r:matchResultText(m)}):st==='ended'?t('home.ended',{r:matchResultText(m)}):'';
    const headCol=st==='won'?'var(--good)':st==='lost'?'var(--bad)':'var(--acc2)';
    const btns=st==='won'||st==='lost'||st==='ended'
      ?`<div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap">
          <button class="btn pri grow" id="homePdf">📄 ${t('rep.pdfShort')}</button>
          <button class="btn gho grow" id="homeBk">⬇ Backup</button></div>
        <div class="row" style="margin-top:8px;gap:8px"><button class="btn gho grow" id="newMatch">${t('match.new')}</button>
          <button class="btn gho" id="editMatch" aria-label="${t('match.edit')}">✎</button></div>`
      :`<div class="row" style="margin-top:14px">
          <button class="btn pri grow" id="goScout">${st==='live'?t('home.resume',{n:m.curSet+1,sc:s.us+'-'+s.them}):t('home.start')}</button>
          <button class="btn gho" id="editMatch" aria-label="${t('match.edit')}">✎</button></div>`;
    mc.innerHTML=`<div class="row" style="align-items:center">
        <div class="grow"><div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--mut);font-weight:700">${m.homeAway==='home'?t('match.home'):t('match.away')} · ${esc(fmtMatchDate(m.date))}</div>
        ${head?`<div style="font-size:15px;font-weight:800;color:${headCol};margin-top:4px">${head}</div>`:''}
        <div class="disp" style="font-size:24px;font-weight:800;margin-top:2px">${esc(S.currentTeam?.name||t('c.us'))} <span style="color:var(--mut)">vs</span> ${esc(m.opponent)}</div>
        <div style="color:var(--mut);font-size:14px;margin-top:4px">${st==='ready'?t('home.toPlay'):t('match.sets')+': '+sets}</div></div></div>${btns}`;
    const go=$('#goScout');if(go)go.onclick=()=>show('scout');
    $('#editMatch').onclick=()=>matchSheet(m);
    const hp=$('#homePdf');if(hp)hp.onclick=()=>sharePdf(m.id);
    const hb=$('#homeBk');if(hb)hb.onclick=()=>$('#exportJson').click();
    const nm=$('#newMatch');if(nm)nm.onclick=()=>matchSheet();
  }else if(!S.currentTeam){
    // primo avvio guidato: 1 squadra → 2 giocatori → 3 partita
    mc.innerHTML=guideStep('1',t('home.step1'),t('home.step1d'),t('team.add'),'guideGo');
    $('#guideGo').onclick=()=>$('#addTeamBtn').click();
  }else if(teamPlayers().length<6){
    mc.innerHTML=guideStep('2',t('home.step2'),t('home.step2d'),t('home.goRoster'),'guideGo');
    $('#guideGo').onclick=()=>show('roster');
  }else{
    mc.innerHTML=guideStep('3',t('home.step3'),t('home.step3d'),t('match.new'),'newMatch');
    $('#newMatch').onclick=()=>matchSheet();
  }
  // teams
  $('#teamList').innerHTML=S.teams.length?S.teams.map(tm=>`
    <div class="card" style="margin-bottom:8px;padding:13px 14px"><div class="row" style="align-items:center">
      <label class="chip ${tm.id===S.currentTeam?.id?'on':''}" style="cursor:pointer">
        <input type="radio" name="curteam" ${tm.id===S.currentTeam?.id?'checked':''} style="display:none" data-team="${tm.id}">
        ${esc(tm.name)}</label>
      <span style="color:var(--mut);font-size:12px">${esc(tm.cat||'')}</span>
      <button class="iconbtn" style="margin-left:auto" data-editteam="${tm.id}" aria-label="${t('team.editAria',{name:esc(tm.name)})}">✎</button>
    </div></div>`).join(''):`<div class="empty" style="padding:18px">${t('team.first')}</div>`;
  $$('[data-team]').forEach(r=>r.onchange=async()=>{
    S.currentTeam=S.teams.find(t=>t.id===r.dataset.team);S.currentMatch=null;
    S.selPlayer=null;S.from=null;S.to=null;S.setCall=null; // B16: niente selezioni della squadra precedente
    await saveState();renderMatchView();renderCtx();
  });
  $$('[data-editteam]').forEach(b=>b.onclick=()=>teamSheet(S.teams.find(t=>t.id===b.dataset.editteam)));
  // new match button under current team
  if(S.currentMatch){
    // nothing
  }
  // archive
  // archivio: partite più recenti prima (per data della partita), raggruppate per mese
  const arc=S.matches.filter(m=>m.teamId===S.currentTeam?.id).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||b.createdAt-a.createdAt);
  let lastMonth='';
  $('#matchArchive').innerHTML=(arc.length?arc.map(m=>{
    const st=matchState(m),r=matchResultText(m);
    const badge=st==='won'?`<span class="arcb" style="background:var(--good)">${t('arc.W')} ${r}</span>`
      :st==='lost'?`<span class="arcb" style="background:var(--bad)">${t('arc.L')} ${r}</span>`
      :st==='ended'?`<span class="arcb" style="background:var(--acc2)">🏁 ${r}</span>`
      :st==='live'?`<span style="color:var(--acc2);font-weight:800;font-size:11px">${t('home.live',{r})}</span>`
      :`<span style="color:var(--mut2);font-size:11px">${t('home.toPlay')}</span>`;
    const sets=playedSets(m).map(s=>`${s.us}-${s.them}`).join(' · ');
    const x=/^(\d{4})-(\d{2})/.exec(m.date||''),mk=x?x[1]+x[2]:'';
    const month=mk&&mk!==lastMonth?`<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--mut);font-weight:700;margin:12px 2px 6px">${esc(new Date(+x[1],+x[2]-1,1).toLocaleDateString(LOCALES[LANG],{month:'long',year:'numeric'}))}</div>`:'';
    if(mk)lastMonth=mk;
    const act=m.id===S.currentMatch?.id;
    return `${month}<div class="logrow" style="padding:12px;${act?'border-color:var(--acc)':''}"><div class="grow"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><b>vs ${esc(m.opponent)}</b>${badge}</div>
      <div style="color:var(--mut2);font-size:11px;margin-top:3px">${esc(fmtMatchDate(m.date))}${sets?` · <span style="color:var(--mut)">${sets}</span>`:''}</div></div>
      <button class="btn sm ${act?'pri':'gho'}" data-setcur="${m.id}">${act?t('match.active'):t('match.open')}</button></div>`;
  }).join(''):'')+(S.currentTeam&&!$('#newMatch')?`<button class="btn gho full" id="newMatch2" style="margin-top:6px">${t('match.new')}</button>`:''); // sempre disponibile se non è già nel riquadro in alto
  $$('[data-setcur]').forEach(b=>b.onclick=async()=>{S.currentMatch=S.matches.find(m=>m.id===b.dataset.setcur);await saveState();renderMatchView();renderCtx();toast(t('match.activated'));});
  const nm2=$('#newMatch2');if(nm2)nm2.onclick=()=>matchSheet();
  $('#licBox').innerHTML=licBadgeHtml();
  const ub=$('#unlockBtn');if(ub)ub.onclick=()=>limitSheet(t('lic.using'));
  const bb=$('#buyBtn');if(bb)bb.onclick=()=>buySheet();
  const ab=$('#accBtn');if(ab)ab.onclick=()=>accountSheet();
}

function matchSheet(m){
  const ed=!!m;
  if(!S.currentTeam)return toast(t('team.createFirst'));
  if(!ed&&!canNewMatch())return limitSheet(t('lic.maxMatches',{n:DEMO_MAX_MATCHES}));
  modal(`<h2 style="margin:0 0 14px;font-size:22px">${ed?t('match.editT'):t('match.newT')}</h2>
    <label class="fld">${t('match.opp')}</label><input class="inp" id="mOpp" value="${esc(m?.opponent||'')}" placeholder="${t('match.oppPh')}">
    <div class="row" style="margin-top:12px">
      <div class="grow"><label class="fld">${t('match.date')}</label><input class="inp" id="mDate" type="date" value="${m?.date||localISODate()}"></div>
    </div>
    <label class="fld" style="margin-top:12px">${t('match.venue')}</label>
    <div class="seg" id="haSeg"><button data-ha="home" class="${!m||m.homeAway==='home'?'on':''}">${t('match.homeB')}</button><button data-ha="away" class="${m?.homeAway==='away'?'on':''}">${t('match.awayB')}</button></div>
    <label class="fld" style="margin-top:12px">${t('fmt.label')}</label>
    <div class="seg" id="fmtSeg"><button data-fmt="bo5">${t('fmt.bo5')}</button><button data-fmt="bo3">${t('fmt.bo3')}</button><button data-fmt="fixed">${t('fmt.fixed')}</button></div>
    <div id="fmtFixedRow" class="row" style="margin-top:8px;align-items:center;gap:10px"><label class="fld" style="margin:0">${t('fmt.nSets')}</label>
      <select class="inp" id="fmtN" style="width:90px">${[2,3,4,5].map(n=>`<option value="${n}">${n}</option>`).join('')}</select></div>
    <div id="fmtHint" style="font-size:12px;color:var(--mut2);margin-top:6px"></div>
    <button class="btn pri full" id="mSave" style="margin-top:16px">${ed?t('c.save'):t('match.createAct')}</button>
    ${ed?`<button class="btn gho full" id="mExp" style="margin-top:8px">${t('exp.btn')}</button>`:''}
    ${ed?`<button class="btn gho full" id="mDup" style="margin-top:8px">${t('match.dup')}</button>`:''}
    ${ed?`<button class="btn danger gho full" id="mDel" style="margin-top:8px">${t('match.del')}</button>`:''}`);
  let ha=m?.homeAway||'home';
  const f0=matchFormat(m);let fmt=f0.type;
  $('#fmtN').value=String(f0.type==='fixed'?f0.n:3);
  const syncFmt=()=>{$$('#fmtSeg button').forEach(x=>x.classList.toggle('on',x.dataset.fmt===fmt));
    $('#fmtFixedRow').style.display=fmt==='fixed'?'flex':'none';
    $('#fmtHint').textContent=fmt==='fixed'?t('fmt.hintFixed'):t('fmt.hintWin',{n:fmt==='bo3'?2:3});};
  $$('#fmtSeg button').forEach(b=>b.onclick=()=>{fmt=b.dataset.fmt;syncFmt();});syncFmt();
  $$('#haSeg button').forEach(b=>b.onclick=()=>{ha=b.dataset.ha;$$('#haSeg button').forEach(x=>x.classList.toggle('on',x===b));});
  $('#mSave').onclick=async()=>{
    const opp=$('#mOpp').value.trim();if(!opp)return toast(t('match.enterOpp'));
    const obj=m||{id:uid(),teamId:S.currentTeam.id,createdAt:Date.now(),sets:[{us:0,them:0}],curSet:0};
    // demo: una copia "per scout da video" non si può rinominare (altrimenti diventerebbe una partita in più)
    if(!LIC.unlocked&&m&&m.sourceMatch&&opp!==m.opponent)return toast(t('lic.noRename'));
    obj.opponent=opp;obj.date=$('#mDate').value;obj.homeAway=ha;
    obj.format=fmt==='fixed'?{type:'fixed',n:+$('#fmtN').value||3}:{type:fmt};
    await put('matches',obj);
    if(!m){S.matches.push(obj);S.currentMatch=obj;LIC.made++;await saveLic();}else{const i=S.matches.findIndex(x=>x.id===obj.id);S.matches[i]=obj;}
    await saveState();closeModal();renderMatchView();renderCtx();toast(t('match.saved'));
  };
  // nuova partita vuota con le stesse formazioni per set: lo scout da video non si somma a quello dal vivo
  if(ed)$('#mExp').onclick=()=>exportMatch(m);
  if(ed)$('#mDup').onclick=async()=>{
    // demo: una sola copia video per partita, e niente copie di copie
    if(!LIC.unlocked&&(m.sourceMatch||S.matches.some(x=>x.sourceMatch===m.id)))return limitSheet(t('lic.oneCopy'));
    const tpl=(m.sets||[]).map(s=>{const l=s.lu;if(!l)return null;const c=JSON.parse(JSON.stringify(l));
      if(c.startLineup){c.lineup=c.startLineup;c.setterId=c.startSetterId||c.setterId;if(c.startLibFor)c.libFor=c.startLibFor;delete c.startLineup;delete c.startSetterId;delete c.startLibFor;}c.rotStep=0;c.libIn=null;c.firstServe=s.firstServe||null;
      const sz=+Object.keys(c.lineup).find(z=>c.lineup[z]===c.setterId);if(sz)c.setterZone=sz;return c;});
    const nm={id:uid(),teamId:m.teamId,createdAt:Date.now(),opponent:m.opponent+' (video)',date:m.date,homeAway:m.homeAway,format:m.format,
      sets:[{us:0,them:0}],curSet:0,luTemplate:tpl,sourceMatch:m.id};
    await put('matches',nm);S.matches.push(nm);S.currentMatch=nm;
    await saveState();closeModal();renderMatchView();renderCtx();
    toast(t('match.dupDone'));
  };
  if(ed)$('#mDel').onclick=async()=>{
    if(!await confirmSheet(t('match.delQ'),t('match.delMsg'),t('match.del')))return;
    const acts=await getByIndex('actions','match',m.id);for(const a of acts)await del('actions',a.id);
    await del('matches',m.id);S.matches=S.matches.filter(x=>x.id!==m.id);
    if(S.currentMatch?.id===m.id)S.currentMatch=null;
    await saveState();closeModal();renderMatchView();renderCtx();
  };
}
