'use strict';
/* VBScout · report */
// =========================================================
//  REPORT PARTITA (HTML stampabile · tabellino tecnico)
// =========================================================
async function buildReportHtml(matchId){
  const {matches,acts}=await loadStatData(matchId);
  const team=S.currentTeam,nSets=countPlayedSets(matches,acts);
  const skill=acts.filter(a=>!a.generic);
  const pls=teamPlayers();
  const e=esc;
  const single=matchId!=='all'?matches[0]:null;
  const f1=v=>v==null?'–':v;
  const PH=phaseStats(acts),BAL=pointBalance(acts);
  const phHead=(PH.so.n||PH.bp.n)?`<div class="kp"><span>Side-out <b>${fmtSB(PH.so)}</b> <small>${PH.so.w}/${PH.so.n}</small></span><span>Break-point <b>${fmtSB(PH.bp)}</b> <small>${PH.bp.w}/${PH.bp.n}</small></span><span>${t('bal.won')} <b>${BAL.W}</b></span><span>${t('bal.lost')} <b>${BAL.L}</b></span></div>`:'';
  let head;
  if(single){
    const sets=(single.sets||[]).filter(s=>s.us+s.them>0);
    const won=sets.filter(s=>s.us>s.them).length,lost=sets.filter(s=>s.them>s.us).length;
    head=`<h1>${e(team.name)} <span class="vs">vs</span> ${e(single.opponent)}</h1>
      <div class="sub">${e(single.date||'')} · ${single.homeAway==='away'?t('match.awayB'):t('match.homeB')}${team.cat?' · '+e(team.cat):''}</div>
      <div class="res"><b>${won} – ${lost}</b> <span>${sets.map(s=>`${s.us}-${s.them}`).join(' · ')||'—'}</span></div>${phHead}`;
  }else{
    head=`<h1>${e(team.name)} · ${t('rep.summary')}</h1><div class="sub">${t('rep.nMatches',{n:matches.length})} · ${nSets} set${team.cat?' · '+e(team.cat):''}</div>${phHead}`;
  }
  // sintesi per fondamentale
  const FM={};for(const k of FUND_KEYS)FM[k]=fundMetrics(k,skill.filter(a=>a.fund===k),nSets);
  const fundTable=FUND_KEYS.filter(k=>FM[k].n).map(k=>{
    const m=FM[k],cols=FUND_COLS[k];
    return `<tr><td class="l"><b>${FUNDAMENTALS[k].label}</b></td><td>${m.n}</td><td>${m.c['#']}</td><td>${m.c['+']}</td><td>${m.c['-']}</td><td>${m.c['/']}</td><td>${m.c['=']}</td>
      <td class="l">${cols.filter(c=>!['Ace','Err','Pt','#','+','−','Fb','T.fav','T.sfav','Mur'].includes(c[0])&&String(c[1](m))!=='–').map(c=>`${colLbl(c[0])} <b>${c[1](m)}</b>`).join(' · ')}${k==='attacco'&&m.closingOnly?` <span style="color:#666">(${t('rep.closingOnly')})</span>`:''}</td></tr>`;
  }).join('');
  // tabellino giocatori
  const ATK_CLOSING=fundMetrics('attacco',skill.filter(a=>a.fund==='attacco'),nSets).closingOnly;
  const GROUPS=[
    {k:'battuta',h:['Tot','Ace','Err','Eff%'],f:m=>[m.n,m.c['#'],m.c['='],fmtPct(m.eff,true)]},
    {k:'ricezione',h:['Tot','Err','Pos%','Prf%','Eff%'],f:m=>[m.n,m.c['='],fmtPct(m.posPct),fmtPct(m.prfPct),fmtPct(m.eff,true)]},
    ATK_CLOSING?{k:'attacco',lbl:FUNDAMENTALS.attacco.label+' ('+t('rep.closingShort')+')',h:['Pt','Err','Mur','Saldo'],f:m=>[m.c['#'],m.c['='],m.c['/'],(m.saldo>0?'+':'')+m.saldo]}
      :{k:'attacco',h:['Tot','Pt','Err','Mur','Kill%','Eff%'],f:m=>[m.n,m.c['#'],m.c['='],m.c['/'],fmtPct(m.killPct),fmtPct(m.eff,true)]},
    {k:'difesa',h:['Tot','Pos%'],f:m=>[m.n,fmtPct(m.posPct)]},
    {k:'muro',h:['Pt'],f:m=>[m.c['#']]},
    {k:'alzata',h:['Tot','Pos%'],f:m=>[m.n,fmtPct(m.posPct)]},
  ].filter(g=>skill.some(a=>a.fund===g.k)); // solo i fondamentali effettivamente registrati
  const pRow=(label,pa)=>{
    const pts=pa.filter(a=>actionPoint(a)==='us').length;
    const cells=GROUPS.map(g=>{const fa=pa.filter(a=>a.fund===g.k);const v=fa.length?g.f(fundMetrics(g.k,fa,nSets)):g.h.map(()=>'');
      return v.map((x,i)=>`<td${i===0?' class="sep"':''}>${x}</td>`).join('');}).join('');
    return `<tr>${label}<td class="pts">${pts}</td>${cells}</tr>`;
  };
  const pRows=pls.map(p=>{const pa=skill.filter(a=>a.playerId===p.id);return pa.length?pRow(`<td class="n">${p.number}</td><td class="l">${e(p.name)}</td>`,pa):'';}).join('');
  const totRow=skill.length?pRow(`<td class="n"></td><td class="l"><b>${t('c.team').toUpperCase()}</b></td>`,skill).replace('<tr>','<tr class="tot">'):'';
  // per set: punteggio + metriche tecniche del set
  const sb=setBreakdown(matches,acts,null);
  const setRows=sb.map(r=>`<tr>${single?'':`<td class="l">vs ${e(r.match.opponent)}</td>`}<td>${r.set}</td><td><b>${r.us}-${r.them}</b></td><td>${fmtSBn(r.ph.so)}</td><td>${fmtSBn(r.ph.bp)}</td><td>${r.ace}</td><td>${r.serr}</td><td>${r.atkPt}</td><td>${fmtPct(r.kill)}</td><td>${fmtPct(r.recPos)}</td><td>${r.blk}</td>${HAS_DIFESA?`<td>${r.dig}</td>`:''}<td>${r.oppErr}</td><td>${r.ourErr}</td></tr>`);
  // dettaglio giocatori per set: N°, nome, fondamentale, tot, punti, errori
  const setDetail=sb.map(r=>{
    const sk=r.acts.filter(a=>!a.generic);if(!sk.length)return '';
    const body=pls.map(p=>{
      const pa=sk.filter(a=>a.playerId===p.id);if(!pa.length)return '';
      const by=f=>pa.filter(a=>a.fund===f);
      const pts=pa.filter(a=>actionPoint(a)==='us').length,err=pa.filter(a=>actionPoint(a)==='opp').length;
      const rc=by('ricezione'),at=by('attacco');
      const rcP=rc.length?fmtPct(fundMetrics('ricezione',rc,1).posPct):'';
      const atK=at.length?(ATK_CLOSING?String(at.filter(a=>a.outcome==='#').length):`${at.filter(a=>a.outcome==='#').length}/${at.length}`):'';
      return `<tr><td class="n">${p.number}</td><td class="l">${e(p.name)}</td><td class="pts">${pts||''}</td><td>${err||''}</td><td>${by('battuta').length||''}</td><td>${rc.length?rc.length+' · '+rcP:''}</td><td>${atK}</td></tr>`;
    }).join('');
    if(!body)return '';
    const subsTxt=r.acts.filter(a=>a.generic&&a.gtype==='sub').sort((x,y)=>x.ts-y.ts).map(a=>{const pi=S.players.find(p=>p.id===a.subIn),po=S.players.find(p=>p.id===a.subOut);return t('rep.subFor',{in:pi?pi.number:'?',out:po?po.number:'?'});}).join(' · ');
    return `<div class="setbox"><h3>${single?'':`vs ${e(r.match.opponent)} · `}${t('set.n',{n:r.set})} <span>${r.us}-${r.them}</span> <small>SO ${fmtSB(r.ph.so)} · BP ${fmtSB(r.ph.bp)}</small></h3>
      <table><thead><tr><th>${t('roster.num')}</th><th>${t('st.player')}</th><th>${colLbl('Pt')}</th><th>${colLbl('Err')}</th><th>${t('rep.srvShort')}</th><th>${t('rep.recPos')}</th><th>${ATK_CLOSING?t('rep.atkPt'):t('rep.atkPtTot')}</th></tr></thead><tbody>${body}</tbody></table>${subsTxt?`<div class="subs">🔄 ${subsTxt}</div>`:''}</div>`;
  }).join('');
  // rotazioni
  const rot=[];for(let z=1;z<=6;z++){const ra=acts.filter(a=>a.rotation===z);if(!ra.length)continue;
    const w=ra.filter(a=>actionPoint(a)==='us').length,l=ra.filter(a=>actionPoint(a)==='opp').length,ph=phaseStats(ra);
    rot.push(`<tr><td>P${z}</td><td>${w}</td><td>${l}</td><td><b>${w-l>0?'+':''}${w-l}</b></td><td>${fmtSBn(ph.so)}</td><td>${fmtSBn(ph.bp)}</td></tr>`);}
  // bilancio punti
  const balList=(l,tot)=>l.filter(x=>x[1]).map(([lbl,n])=>`<tr><td class="l">${lbl}</td><td><b>${n}</b></td><td>${pct(n,tot)}%</td></tr>`).join('')||'<tr><td colspan="3">—</td></tr>';
  const balHtml=(BAL.W||BAL.L)?`<h2>${t('rep.balance')}</h2><div class="two">
    <table><thead><tr><th class="l">${t('bal.won')}</th><th>${BAL.W}</th><th>%</th></tr></thead><tbody>${balList(BAL.won,BAL.W)}</tbody></table>
    <table><thead><tr><th class="l">${t('bal.lost')}</th><th>${BAL.L}</th><th>%</th></tr></thead><tbody>${balList(BAL.lost,BAL.L)}</tbody></table></div>`:'';
  const title=single?`${t('rep.title')} · ${team.name} vs ${single.opponent}`:`${t('rep.title')} · ${team.name}`;
  return `<!DOCTYPE html><html lang="${LANG}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(title)}</title><style>
@page{size:A4 landscape;margin:12mm}
*{box-sizing:border-box}body{font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#111;margin:0;padding:24px;font-size:12px;background:#fff}
h1{font-size:24px;margin:0}h1 .vs{color:#888;font-weight:400}h2{font-size:13px;letter-spacing:1.5px;text-transform:uppercase;margin:22px 0 8px;border-bottom:2px solid #ff6a2b;padding-bottom:4px}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.brand{font-weight:800;color:#ff6a2b;letter-spacing:1px;text-align:right}.brand small{display:block;color:#888;font-weight:500}
.sub{color:#555;margin-top:4px}.res{margin-top:8px;font-size:15px}.res b{font-size:22px;margin-right:10px}.res span{color:#444}
table{width:100%;border-collapse:collapse;margin-top:4px}th,td{border:1px solid #ccc;padding:4px 5px;text-align:center}th{background:#f2f2f2;font-size:10px;text-transform:uppercase}
td.l{text-align:left}td.n{font-weight:800;width:30px}td.pts{font-weight:800;background:#fff4ec}.sep{border-left:2px solid #555}tr.tot td{font-weight:800;background:#f7f7f7;border-top:2px solid #555}
.grp th{background:#222;color:#fff}.setgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}
.setbox{break-inside:avoid;page-break-inside:avoid}.setbox h3{font-size:12px;margin:6px 0 4px}.setbox h3 span{color:#ff6a2b;margin-left:6px}tr.pfirst td{border-top:2px solid #999}.two{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}.legend{color:#555;font-size:10.5px;line-height:1.5}
.kp{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:8px;font-size:13px}.kp b{font-size:16px;color:#ff6a2b}.kp small{color:#888}.setbox h3 small{color:#555;font-weight:500;margin-left:6px}.subs{font-size:10.5px;color:#444;margin-top:3px}
@media screen{.top{padding-right:170px}}
.noprint{position:fixed;top:14px;right:14px;background:#ff6a2b;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:700;cursor:pointer}
@media print{.noprint{display:none}body{padding:0}}
</style></head><body>
<button class="noprint" onclick="window.print()">🖨 ${t('rep.print')}</button>
<div class="top"><div>${head}</div><div class="brand">VBSCOUT<small>${t('rep.title')} · ${fmtDate(new Date())}</small></div></div>
<h2>${t('rep.boxscore')}</h2>
${pRows?`<table><thead><tr class="grp"><th colspan="3"></th>${GROUPS.map(g=>`<th colspan="${g.h.length}" class="sep">${g.lbl||FUNDAMENTALS[g.k].label}</th>`).join('')}</tr>
<tr><th>${t('roster.num')}</th><th>${t('st.player')}</th><th>${colLbl('Pt')}</th>${GROUPS.map(g=>g.h.map((h,i)=>`<th${i===0?' class="sep"':''}>${colLbl(h)}</th>`).join('')).join('')}</tr></thead>
<tbody>${pRows}${totRow}</tbody></table>`:`<p>${t('st.noneAtAll')}.</p>`}
${balHtml}
<h2>${t('rep.byFund')}</h2>
${fundTable?`<table><thead><tr><th>${t('st.fund')}</th><th>Tot</th><th>#</th><th>+</th><th>−</th><th>/</th><th>=</th><th>${t('rep.metrics')}</th></tr></thead><tbody>${fundTable}</tbody></table>`:'<p>—</p>'}
<h2>${t('trend.title')}</h2>
${setRows.length?`<table><thead><tr>${single?'':`<th>${t('st.match')}</th>`}<th>Set</th><th>${t('ss.score')}</th><th>Side-out</th><th>Break</th><th>Ace</th><th>${t('ss.srvErr')}</th><th>${t('rep.atkPoint')}</th><th>Kill%</th><th>${t('ss.recPos')}</th><th>${t('rep.blkPt')}</th>${HAS_DIFESA?`<th>${t('ss.dig')}</th>`:''}<th>${t('rep.oppErr')}</th><th>${t('ss.ourErr')}</th></tr></thead><tbody>${setRows.join('')}</tbody></table>`:'<p>—</p>'}
${setDetail?`<h2>${t('rep.setDetail')}</h2><div class="setgrid">${setDetail}</div>`:''}
<h2>${t('rep.rotations')}</h2>${rot.length?`<table><thead><tr><th>Rot.</th><th>${colLbl('Punti')}</th><th>${t('rot.lost')}</th><th>${colLbl('Saldo')}</th><th>Side-out</th><th>Break</th></tr></thead><tbody>${rot.join('')}</tbody></table>`:`<p>${t('rep.noLineup')}</p>`}
<h2>${t('rep.legend')}</h2><div class="legend">${t('rep.legend1')}
${ATK_CLOSING?t('rep.legendLive'):''} ${t('rep.legend2')}${HAS_DIFESA?' · '+t('rep.legendDig'):''} · ${t('rep.legend3')}
</div></body></html>`;
}
