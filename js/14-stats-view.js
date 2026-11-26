'use strict';
/* VBScout · stats-view */
async function computeStats(){
  if(!S.currentTeam){$('#teamKpis').innerHTML='';$('#fundStatsBox').innerHTML='';$('#pxfBox').innerHTML='';$('#playerStatsBox').innerHTML=`<div class="empty">${t('ctx.noTeam')}</div>`;$('#rotStatsBox').innerHTML='';$('#callStatsBox').innerHTML='';$('#setStatsWrap').classList.add('hidden');$('#playerSetWrap').classList.add('hidden');return;}
  const seq=++statSeq; // B15: scarta i risultati di richieste superate
  const matchId=$('#statMatch').value;
  const {matches,acts}=await loadStatData(matchId);
  if(seq!==statSeq)return;
  cacheActions(acts); // O7: azioni disponibili per ▶ video
  const nSets=countPlayedSets(matches,acts);
  const allSkill=acts.filter(a=>!a.generic);
  // filtro giocatore (vale per KPI, tabella fondamentali, tabella giocatori, alzate)
  const skillP=statPlayer==='all'?allSkill:allSkill.filter(a=>a.playerId===statPlayer);
  let skill=statFund==='all'?skillP:skillP.filter(a=>a.fund===statFund);
  const generics=acts.filter(a=>a.generic&&!isMeta(a));
  const corrections=acts.filter(a=>a.generic&&a.gtype==='correction');
  const byFund=k=>skillP.filter(a=>a.fund===k);
  const FM={};for(const k of FUND_KEYS)FM[k]=fundMetrics(k,byFund(k),nSets);
  const pl=statPlayer==='all'?null:S.players.find(p=>p.id===statPlayer);
  $('#kpiTitle').textContent=pl?`${t('st.summary')} · #${pl.number} ${pl.name}`:t('st.summaryTeam');

  // ---- KPI con metriche riconosciute ----
  let k='';
  if(statFund==='all'&&!pl){
    const ph=phaseStats(acts);
    k+=kpi(fmtSB(ph.so),`${t('kpi.so')} · ${ph.so.w}/${ph.so.n}`,'var(--blue)');
    k+=kpi(fmtSB(ph.bp),`${t('kpi.bp')} · ${ph.bp.w}/${ph.bp.n}`,'var(--acc2)');
  }
  if(statFund==='all'){
    const b=FM.battuta,r=FM.ricezione,at=FM.attacco,mu=FM.muro;
    k+=kpi(b.acePerSet??'–',t('kpi.acePerSet'),'var(--good)');
    k+=kpi(b.errPerSet??'–',t('kpi.srvErrPerSet'),'var(--bad)');
    k+=kpi(fmtPct(b.eff,true),t('kpi.srvEff'),effColor(b.eff));
    k+=kpi(fmtPct(r.posPct),t('kpi.recPos'),'var(--good)');
    k+=kpi(fmtPct(r.eff,true),t('kpi.recEff'),effColor(r.eff));
    if(at.closingOnly){
      k+=kpi(at.c['#'],t('kpi.atkPts'),'var(--good)');
      k+=kpi((at.saldo>0?'+':'')+at.saldo,t('kpi.atkNet'),effColor(at.saldo));
    }else{
      k+=kpi(fmtPct(at.killPct),t('kpi.atkKill'),'var(--good)');
      k+=kpi(fmtPct(at.eff,true),t('kpi.atkEff'),effColor(at.eff));
    }
    k+=kpi(mu.perSet??'–',t('kpi.blkPerSet'),'var(--acc2)');
    k+=kpi(fmtPct(FM.difesa.posPct),t('kpi.digPos'),'var(--good)');
    k+=kpi(nSets,t('kpi.sets'));
  }else{
    const m=FM[statFund];
    k+=kpi(m.n,FUNDAMENTALS[statFund].label+' · tot');
    for(const [id,fn,isMain] of FUND_COLS[statFund]){const v=fn(m);k+=kpi(v,colLbl(id),isMain?effColor(typeof m.main==='number'?m.main:null):'');}
  }
  if(statFund==='all'&&!pl&&generics.length){
    const won=generics.filter(isUsGenericPoint).length,lost=generics.length-won;
    k+=`<div class="kpi" style="grid-column:1/-1"><div class="v" style="font-size:22px"><span style="color:var(--good)">+${won}</span> <span style="color:var(--mut)">/</span> <span style="color:var(--bad)">−${lost}</span></div><div class="l">${t('kpi.quick')}</div></div>`;
  }
  if(statFund==='all'&&!pl&&corrections.length){
    const net=side=>corrections.filter(a=>a.side===side).reduce((s,a)=>s+(a.delta||0),0);
    const fmt=n=>(n>0?'+':n<0?'−':'')+Math.abs(n);
    k+=`<div class="kpi" style="grid-column:1/-1"><div class="v" style="font-size:22px">${t('c.US')} ${fmt(net('us'))} <span style="color:var(--mut)">·</span> ${t('c.OPP')} ${fmt(net('opp'))}</div><div class="l">${t('kpi.corr',{n:corrections.length})}</div></div>`;
  }
  $('#teamKpis').innerHTML=k;

  // ---- bilancio punti (squadra) ----
  const showBal=statFund==='all'&&!pl&&acts.some(a=>!isCorr(a)&&actionPoint(a));
  $('#balWrap').classList.toggle('hidden',!showBal);
  if(showBal){
    const bal=pointBalance(acts);
    const list=(l,tot,col)=>l.filter(x=>x[1]).map(([lbl,n])=>`<div style="margin-bottom:7px"><div class="row" style="justify-content:space-between;font-size:13px"><span>${lbl}</span><b style="color:${col}">${n} <small style="color:var(--mut2);font-weight:600">${pct(n,tot)}%</small></b></div><div class="statbar"><i style="width:${pct(n,tot)}%;background:${col}"></i></div></div>`).join('')||'<div style="color:var(--mut2)">—</div>';
    $('#balBox').innerHTML=`<div class="row" style="gap:16px;align-items:flex-start;flex-wrap:wrap">
      <div class="grow" style="min-width:220px"><div style="font-weight:800;color:var(--good);margin-bottom:8px">${t('bal.won')} · ${bal.W}</div>${list(bal.won,bal.W,'var(--good)')}</div>
      <div class="grow" style="min-width:220px"><div style="font-weight:800;color:var(--bad);margin-bottom:8px">${t('bal.lost')} · ${bal.L}</div>${list(bal.lost,bal.L,'var(--bad)')}</div></div>
      <div style="font-size:11px;color:var(--mut2);margin-top:6px">${t('bal.note')}</div>`;
  }

  // ---- analisi per set (solo partita singola) ----
  const single=matchId!=='all'?matches[0]:null;
  const sRows=single?setBreakdown([single],acts,statPlayer==='all'?null:statPlayer).filter(r=>r.acts.length):[];
  $('#setStatsWrap').classList.toggle('hidden',!sRows.length);
  if(sRows.length){
    $('#setStatsTitle').textContent=`📊 ${t('ss.title')} · vs ${single.opponent}`+(pl?` · #${pl.number} ${pl.name}`:'');
    $('#setStatsBox').innerHTML=`<table class="settab"><thead><tr><th>Set</th><th>${t('ss.score')}</th>${pl?'':'<th>Side-out</th><th>Break</th>'}<th>Ace</th><th>${t('ss.srvErr')}</th><th>Kill%</th><th>${t('ss.recPos')}</th><th>${t('ss.blk')}</th>${HAS_DIFESA?`<th>${t('ss.dig')}</th>`:''}<th>${t('ss.ourErr')}</th></tr></thead><tbody>${sRows.map(r=>`
      <tr><td><b>${r.set}</b></td><td style="font-weight:800;color:${r.us>r.them?'var(--good)':r.us<r.them?'var(--bad)':'var(--txt)'}">${r.us}-${r.them}</td>
      ${pl?'':`<td style="color:var(--blue)">${fmtSBn(r.ph.so)}</td><td style="color:var(--acc2)">${fmtSBn(r.ph.bp)}</td>`}
      <td style="color:var(--good)">${r.ace}</td><td style="color:var(--bad)">${r.serr}</td>
      <td>${fmtPct(r.kill)}${r.atkN?`<small style="color:var(--mut2)"> /${r.atkN}</small>`:''}</td>
      <td>${fmtPct(r.recPos)}${r.recN?`<small style="color:var(--mut2)"> /${r.recN}</small>`:''}</td>
      <td style="color:var(--acc2)">${r.blk}</td>${HAS_DIFESA?`<td>${r.dig}</td>`:''}<td style="color:var(--bad)">${r.ourErr}</td></tr>`).join('')}</tbody></table>
      <div style="font-size:11px;color:var(--mut2);margin-top:8px">${t('ss.note')}${pl?'':' '+t('ss.noteGen')}</div>`;
  }

  // ---- tabella per fondamentale ----
  const fk=statFund==='all'?FUND_KEYS:[statFund];
  $('#fundStatsBox').innerHTML=fk.some(f=>FM[f].n)?fk.filter(f=>FM[f].n).map(f=>{
    const m=FM[f],cols=FUND_COLS[f];
    return `<div class="fundrow"><div class="fundhead"><b>${FUNDAMENTALS[f].label}</b><span>${t('c.nActions',{n:m.n})}</span></div>
      <table><thead><tr>${cols.map(c=>`<th>${colLbl(c[0])}</th>`).join('')}</tr></thead>
      <tbody><tr>${cols.map(c=>`<td style="${c[2]?'font-weight:800;color:'+effColor(typeof m.main==='number'?m.main:null):''}">${c[1](m)}</td>`).join('')}</tr></tbody></table></div>`;
  }).join(''):`<div class="empty" style="padding:20px">${t('st.noneFilter')}</div>`;

  // ---- griglia Giocatore × Fondamentale (tutti i giocatori, filtro partita) ----
  const pls=teamPlayers();
  const pxRows=pls.map(p=>{
    const pa=allSkill.filter(a=>a.playerId===p.id);
    if(!pa.length)return '';
    return `<tr><td class="pl">#${p.number} ${esc(p.name)}</td>${FUND_KEYS.map(f=>{
      const fa=pa.filter(a=>a.fund===f);
      if(!fa.length)return '<td class="pxf empty-c">–</td>';
      const m=fundMetrics(f,fa,nSets);
      const on=statPlayer===p.id&&statFund===f;
      const col=f==='muro'?'var(--acc2)':effColor(m.main);
      return `<td class="pxf${on?' on':''}" data-pxp="${p.id}" data-pxf="${f}"><b style="color:${col}">${m.mainTxt}</b><small>${m.n}</small></td>`;
    }).join('')}</tr>`;
  }).join('');
  $('#pxfBox').innerHTML=pxRows?`<table class="pxftab"><thead><tr><th class="pl">${t('st.player')}</th>${FUND_KEYS.map(f=>`<th>${FUNDAMENTALS[f].label}<br><span style="color:var(--mut2)">${fundMetrics(f,[],0).mainLbl}</span></th>`).join('')}</tr></thead><tbody>${pxRows}</tbody></table>
    <div style="font-size:11px;color:var(--mut2);margin-top:8px">${t('pxf.note')}</div>`
    :`<div class="empty" style="padding:20px">${t('st.noneAtAll')}</div>`;
  $$('#pxfBox [data-pxp]').forEach(td=>td.onclick=()=>{
    const same=statPlayer===td.dataset.pxp&&statFund===td.dataset.pxf;
    statPlayer=same?'all':td.dataset.pxp;statFund=same?'all':td.dataset.pxf;
    $('#statPlayer').value=statPlayer;renderStatFundChips();computeStats();
    if(!same){$('#statFilterCard').scrollIntoView({behavior:'smooth',block:'start'});toast(t('pxf.filter')+': '+td.closest('tr').firstElementChild.textContent+' · '+FUNDAMENTALS[td.dataset.pxf].label);}
  });

  // ---- per rotazione (squadra, tutte le azioni con rotazione, indipendente dai filtri giocatore/fondamentale) ----
  const rotRows=[];
  for(let z=1;z<=6;z++){
    const ra=acts.filter(a=>a.rotation===z);
    if(!ra.length)continue;
    const won=ra.filter(a=>actionPoint(a)==='us').length;
    const lost=ra.filter(a=>actionPoint(a)==='opp').length;
    const sk=ra.filter(a=>!a.generic);
    const posP=pct(sk.filter(a=>['#','+'].includes(a.outcome)).length,sk.length);
    const atk=fundMetrics('attacco',sk.filter(a=>a.fund==='attacco'),0);
    // O3: rally conclusi per fase → Side-out% (K1, in ricezione) e Break% (K2, in battuta)
    const rally=ph=>ra.filter(a=>a.phase===ph&&actionPoint(a));
    const k1=rally('K1'),k2=rally('K2');
    const so=pct(k1.filter(a=>actionPoint(a)==='us').length,k1.length),bp=pct(k2.filter(a=>actionPoint(a)==='us').length,k2.length);
    rotRows.push({z,n:ra.length,won,lost,diff:won-lost,posP,atkEff:atk.n?atk.eff:null,so,bp});
  }
  $('#rotStatsBox').innerHTML=rotRows.length?
    `<table><thead><tr><th class="pl">Rot.</th><th>${t('rot.acts')}</th><th>${colLbl('Punti')}</th><th>${t('rot.lost')}</th><th>${colLbl('Saldo')}</th><th>Pos%</th><th>${t('rot.atkEff')}</th><th title="${t('rot.soTitle')}">Side-out</th><th title="${t('rot.bpTitle')}">Break</th></tr></thead><tbody>${rotRows.map(r=>`
      <tr><td class="pl" style="color:var(--blue)">P${r.z}</td><td>${r.n}</td><td style="color:var(--good)">${r.won}</td><td style="color:var(--bad)">${r.lost}</td>
      <td style="font-weight:800;color:${r.diff>=0?'var(--good)':'var(--bad)'}">${r.diff>0?'+':''}${r.diff}</td>
      <td>${fmtPct(r.posP)}</td><td style="color:${effColor(r.atkEff)}">${fmtPct(r.atkEff,true)}</td><td>${fmtPct(r.so)}</td><td>${fmtPct(r.bp)}</td></tr>`).join('')}</tbody></table>`
    :`<div class="empty" style="padding:20px">${t('rot.empty')}</div>`;

  // ---- distribuzione alzate (solo se filtro = alzata) ----
  const showCall=statFund==='alzata';
  $('#callStatsTitle').classList.toggle('hidden',!showCall);
  $('#callStatsBox').classList.toggle('hidden',!showCall);
  if(showCall){
    const al=skill.filter(a=>a.setCall);
    const maxN=Math.max(1,...SET_CALLS.map(c=>al.filter(a=>a.setCall===c).length));
    $('#callStatsBox').innerHTML=al.length?SET_CALLS.map(c=>{
      const ca=al.filter(a=>a.setCall===c);if(!ca.length)return'';
      const posPct=Math.round(ca.filter(a=>['#','+'].includes(a.outcome)).length/ca.length*100);
      return `<div style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><b>${esc(setCallLabel(c))}</b><span style="color:var(--mut)">${ca.length} · ${posPct}% pos.</span></div>
        <div class="statbar"><i style="width:${Math.round(ca.length/maxN*100)}%;background:var(--teal)"></i></div></div>`;
    }).join(''):`<div class="empty" style="padding:16px">${t('call.none')}</div>`;
  }

  // ---- distribuzione tipo servizio / tipo attacco (solo se filtro = battuta o attacco) ----
  const subSt=SUBTYPES[statFund];
  $('#subStatsTitle').classList.toggle('hidden',!subSt);
  $('#subStatsBox').classList.toggle('hidden',!subSt);
  if(subSt){
    $('#subStatsTitle').textContent=statFund==='battuta'?t('stype.distSrv'):t('stype.distAtk');
    const isB=statFund==='battuta';
    const rows=[...subSt.list.map(t=>({lbl:t.ico+' '+t.lbl,list:skill.filter(a=>a[subSt.field]===t.k)})),
      {lbl:`<span style="color:var(--mut2)">${t('stype.none')}</span>`,list:skill.filter(a=>!a[subSt.field])}].filter(r=>r.list.length);
    const tot=skill.length;
    $('#subStatsBox').innerHTML=tot?`<table><thead><tr><th class="pl">${t('stype.type')}</th><th>Tot</th><th>%</th><th>${isB?'Ace':colLbl('Pt')}</th><th>${colLbl('Err')}</th><th>${isB?'Ace%':'Kill%'}</th><th>Eff%</th></tr></thead><tbody>${rows.map(r=>{
      const m=fundMetrics(statFund,r.list,nSets);
      return `<tr><td class="pl">${r.lbl}</td><td>${m.n}</td><td>${fmtPct(pct(m.n,tot))}</td><td style="color:var(--good)">${m.c['#']}</td><td style="color:var(--bad)">${m.c['=']}</td><td>${fmtPct(isB?m.acePct:m.killPct)}</td><td style="font-weight:800;color:${effColor(m.eff)}">${fmtPct(m.eff,true)}</td></tr>`;
    }).join('')}</tbody></table>`:`<div class="empty" style="padding:16px">${isB?t('stype.noSrv'):t('stype.noAtk')}</div>`;
  }

  // ---- andamento per set del giocatore/squadra sul fondamentale selezionato ----
  renderPlayerSetTrend(single,skill,pl);

  // ---- per giocatore ----
  if(!skill.length){$('#playerStatsBox').innerHTML=`<div class="empty"><div class="big">📊</div>${t('st.noneFilter')}</div>`;return;}
  const rowPls=pl?[pl]:pls;
  if(statFund==='all'){
    // vista generale: Err conta le azioni che danno punto all'avversario (errori e murati)
    const rows=rowPls.map(p=>{
      const pa=skill.filter(a=>a.playerId===p.id);if(!pa.length)return null;
      const pP=pa.filter(a=>actionPoint(a)==='us').length;
      const pE=pa.filter(a=>actionPoint(a)==='opp').length; // errori che danno punto all'avversario (=, murato)
      const vids=pa.filter(a=>a.videoTime>0).sort((a,b)=>a.ts-b.ts).map(a=>a.id);
      return {p,t:pa.length,pP,pE,saldo:pP-pE,vids};
    }).filter(Boolean).sort((a,b)=>b.saldo-a.saldo||b.pP-a.pP);
    $('#playerStatsBox').innerHTML=`<table><thead><tr><th class="pl">${t('st.player')}</th><th>Tot</th><th>${colLbl('Punti')}</th><th>${colLbl('Err')}</th><th>${colLbl('Saldo')}</th><th title="${t('ps.vidTitle')}">▶</th></tr></thead><tbody>${rows.map(r=>`
      <tr><td class="pl">#${r.p.number} ${esc(r.p.name)}</td><td>${r.t}</td><td style="color:var(--good)">${r.pP}</td><td style="color:var(--bad)">${r.pE}</td>
      <td style="font-weight:800;color:${r.saldo>=0?'var(--good)':'var(--bad)'}">${r.saldo>0?'+':''}${r.saldo}</td>
      <td>${r.vids.length?`<button class="vlink" data-clips="${r.vids.join(',')}" aria-label="${t('ps.vidAria',{n:r.vids.length})}">▶ ${r.vids.length}</button>`:'<span style="color:var(--mut2)">—</span>'}</td></tr>`).join('')}</tbody></table>
      <div style="font-size:11px;color:var(--mut2);margin-top:8px">${t('ps.note')}</div>`;
  }else{
    const cols=FUND_COLS[statFund];
    const rows=rowPls.map(p=>{const pa=skill.filter(a=>a.playerId===p.id);return pa.length?{p,m:fundMetrics(statFund,pa,nSets),vids:pa.filter(a=>a.videoTime>0).sort((a,b)=>a.ts-b.ts).map(a=>a.id)}:null;})
      .filter(Boolean).sort((a,b)=>(b.m.main??-999)-(a.m.main??-999)||b.m.n-a.m.n);
    $('#playerStatsBox').innerHTML=`<table><thead><tr><th class="pl">${t('st.player')}</th><th>Tot</th>${cols.map(c=>`<th>${colLbl(c[0])}</th>`).join('')}<th title="${t('ps.vidTitle')}">▶</th></tr></thead><tbody>${rows.map(r=>`
      <tr><td class="pl">#${r.p.number} ${esc(r.p.name)}</td><td>${r.m.n}</td>${cols.map(c=>`<td style="${c[2]?'font-weight:800;color:'+effColor(typeof r.m.main==='number'?r.m.main:null):''}">${c[1](r.m)}</td>`).join('')}<td>${r.vids.length?`<button class="vlink" data-clips="${r.vids.join(',')}" aria-label="${t('ps.vidAria',{n:r.vids.length})}">▶ ${r.vids.length}</button>`:'<span style="color:var(--mut2)">—</span>'}</td></tr>`).join('')}</tbody></table>`;
  }
}

// tabella "Andamento per set" per un singolo fondamentale (giocatore selezionato o squadra)
function renderPlayerSetTrend(single,skill,pl){
  const show=statFund!=='all'&&skill.length>0;
  $('#playerSetWrap').classList.toggle('hidden',!show);
  if(!show)return;
  // partita singola → set della partita; tutte le partite → set N aggregato su tutte
  const keys=[...new Set(skill.map(a=>a.setNum||1))].sort((a,b)=>a-b);
  const cols=FUND_COLS[statFund];
  const who=pl?`#${pl.number} ${pl.name}`:t('c.team');
  $('#playerSetTitle').textContent=`${t('trend.title')} · ${FUNDAMENTALS[statFund].label} · ${who}`;
  const rows=keys.map(n=>{
    const sa=skill.filter(a=>(a.setNum||1)===n);
    const m=fundMetrics(statFund,sa,single?1:new Set(sa.map(a=>a.matchId)).size);
    const sc=single&&single.sets&&single.sets[n-1]?`${single.sets[n-1].us}-${single.sets[n-1].them}`:'';
    return `<tr><td class="pl">${t('set.n',{n})}${sc?` <small style="color:var(--mut2)">${sc}</small>`:''}</td><td>${m.n}</td>${cols.map(c=>`<td style="${c[2]?'font-weight:800;color:'+effColor(typeof m.main==='number'?m.main:null):''}">${c[1](m)}</td>`).join('')}</tr>`;
  }).join('');
  $('#playerSetBox').innerHTML=`<table><thead><tr><th class="pl">Set</th><th>Tot</th>${cols.map(c=>`<th>${colLbl(c[0])}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    ${single?'':`<div style="font-size:11px;color:var(--mut2);margin-top:8px">${t('trend.note')}</div>`}`;
}
