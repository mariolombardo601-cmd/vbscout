'use strict';
/* VBScout · map */
// =========================================================
//  MAPPA (O6) — densità ricezioni + traiettorie per fondamentale
// =========================================================
let statTab='num', mapFund='attacco';
const mapHits={mapRec:[],mapTraj:[]};   // punti cliccabili (coordinate normalizzate) → id azione
$$('#statTabSeg button').forEach(b=>b.onclick=()=>{
  statTab=b.dataset.st;
  $$('#statTabSeg button').forEach(x=>x.classList.toggle('on',x===b));
  $('#statTabNum').classList.toggle('hidden',statTab!=='num');
  $('#statTabMap').classList.toggle('hidden',statTab!=='map');
  if(statTab==='map')renderMap();
});
function mapCtx(id){
  const c=$('#'+id),dpr=Math.min(3,window.devicePixelRatio||1);
  c.width=COURT.W*dpr;c.height=COURT.H*dpr;
  const ctx=c.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);return ctx;
}
function outcomeColor(a){const f=FUNDAMENTALS[a.fund];const o=f&&f.outcomes.find(x=>x.k===a.outcome);return OUTCOME_COLOR[o?.cls]||'#888';}
// punto di ricezione: l'estremo della traiettoria nella nostra metà (preferendo "partenza" = contatto)
function recPoint(a){
  if(a.from&&a.from.y>=.5)return a.from;
  if(a.to&&a.to.y>=.5)return a.to;
  return null;
}
async function renderMap(){
  if(!S.currentTeam){$('#mapVidList').innerHTML=`<div class="empty">${t('ctx.noTeam')}</div>`;return;}
  // filtri (mantengono la selezione corrente)
  const ms=S.matches.filter(m=>m.teamId===S.currentTeam.id).sort((a,b)=>b.createdAt-a.createdAt);
  const mSel=$('#mapMatch'),pSel=$('#mapPlayer');
  const mVal=mSel.value||'all',pVal=pSel.value||'all';
  mSel.innerHTML=`<option value="all">${t('st.allMatches')}</option>`+ms.map(m=>`<option value="${m.id}">vs ${esc(m.opponent)} · ${esc(m.date)}</option>`).join('');
  mSel.value=[...mSel.options].some(o=>o.value===mVal)?mVal:'all';
  pSel.innerHTML=`<option value="all">${t('st.allPlayers')}</option>`+teamPlayers().map(p=>`<option value="${p.id}">#${p.number} ${esc(p.name)}</option>`).join('');
  pSel.value=[...pSel.options].some(o=>o.value===pVal)?pVal:'all';
  mSel.onchange=pSel.onchange=renderMap;
  const trajFunds=FUND_KEYS.filter(k=>k!=='ricezione'&&k!=='difesa'); // difesa = solo punto d'impatto, niente traiettoria
  if(!trajFunds.includes(mapFund))mapFund='attacco';
  $('#mapFundChips').innerHTML=trajFunds.map(k=>`<button class="chip teal ${mapFund===k?'on':''}" data-mf="${k}">${FUNDAMENTALS[k].label}</button>`).join('');
  $$('#mapFundChips .chip').forEach(c=>c.onclick=()=>{mapFund=c.dataset.mf;renderMap();});
  // dati
  let acts=[];
  if(mSel.value==='all'){for(const m of ms)acts=acts.concat(await getByIndex('actions','match',m.id));}
  else acts=await getByIndex('actions','match',mSel.value);
  cacheActions(acts);
  let skill=acts.filter(a=>!a.generic&&a.from&&a.to);
  if(pSel.value!=='all')skill=skill.filter(a=>a.playerId===pSel.value);
  const rec=skill.filter(a=>a.fund==='ricezione'&&recPoint(a));
  const traj=skill.filter(a=>a.fund===mapFund).sort((a,b)=>a.ts-b.ts).slice(-300);
  drawRecMap(rec);drawTrajMap(traj);
  $('#mapRecCount').textContent=t('c.nActions',{n:rec.length});
  $('#mapTrajCount').textContent=t('c.nActions',{n:traj.length});
  $('#mapTrajTitle').textContent=t('map.traj')+' · '+FUNDAMENTALS[mapFund].label;
  // legenda: esiti del fondamentale selezionato + scala densità
  $('#mapLegend').innerHTML=FUNDAMENTALS[mapFund].outcomes.map(o=>`<span><i style="background:${OUTCOME_COLOR[o.cls]}"></i>${o.k} ${o.lbl}</span>`).join('')+
    `<span><i style="background:linear-gradient(90deg,#2b6cff,#ffd23f,#ff4d5e)"></i>${t('map.density')}</span><span>${t('map.whiteBorder')}</span>`;
  // elenco azioni con video (ricezioni + fondamentale selezionato)
  const vids=rec.concat(traj).filter(a=>a.videoTime>0).sort((a,b)=>a.ts-b.ts);
  $('#mapVidCount').textContent=vids.length;
  $('#mapVidList').innerHTML=vids.length?
    `<button class="btn pri full" data-clips="${vids.map(a=>a.id).join(',')}" style="margin-bottom:8px">▶ ${t('map.playAll',{n:vids.length})}</button>`+
    vids.slice(-60).reverse().map(a=>`<div class="logrow"><span class="dot" style="background:${outcomeColor(a)}"></span>
      ${actionLabel(a)} <span style="color:var(--mut2);font-size:11px">${esc(zoneLabel(a.fromZone))}→${esc(zoneLabel(a.toZone))}</span>
      <span class="meta">${vlinkHtml(a)}</span></div>`).join('')
    :`<div class="empty" style="padding:18px">${t('map.noVid')}</div>`;
}
function drawRecMap(list){
  const ctx=mapCtx('mapRec'),W=COURT.W,H=COURT.H;
  drawCourtBase(ctx);
  // oscura la metà avversaria: la mappa riguarda la nostra ricezione
  ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(0,0,W,H/2);
  const pts=list.map(a=>({a,p:recPoint(a)}));
  mapHits.mapRec=pts.map(o=>({x:o.p.x,y:o.p.y,id:o.a.id,v:o.a.videoTime>0}));
  if(pts.length){
    // densità: somma di kernel gaussiani su griglia 3px, colorata blu→giallo→rosso
    const cs=3,gw=Math.ceil(W/cs),gh=Math.ceil(H/cs),g=new Float32Array(gw*gh),R=26,sig2=2*(R/2)**2;
    let max=0;
    for(const {p} of pts){
      const cx=p.x*W,cy=p.y*H;
      for(let j=Math.max(0,Math.floor((cy-R)/cs));j<Math.min(gh,Math.ceil((cy+R)/cs));j++)
        for(let i=Math.max(0,Math.floor((cx-R)/cs));i<Math.min(gw,Math.ceil((cx+R)/cs));i++){
          const dx=i*cs-cx,dy=j*cs-cy,v=Math.exp(-(dx*dx+dy*dy)/sig2);
          const k=j*gw+i;g[k]+=v;if(g[k]>max)max=g[k];
        }
    }
    const heat=t=>t<.5?[43+(255-43)*t*2,108+(210-108)*t*2,255-(255-63)*t*2]:[255,210-(210-77)*(t-.5)*2,63+(94-63)*(t-.5)*2];
    for(let j=0;j<gh;j++)for(let i=0;i<gw;i++){
      const t=g[j*gw+i]/max;if(t<.06)continue;
      const [r,gg,b]=heat(t);ctx.fillStyle=`rgba(${r|0},${gg|0},${b|0},${(.18+.55*t).toFixed(2)})`;ctx.fillRect(i*cs,j*cs,cs,cs);
    }
    // punti colorati per esito
    for(const {a,p} of pts){
      ctx.fillStyle=outcomeColor(a);ctx.beginPath();ctx.arc(p.x*W,p.y*H,a.videoTime>0?4:3,0,7);ctx.fill();
      if(a.videoTime>0){ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.stroke();}
    }
  }
  // per zona (nostra metà): numero ricezioni e % positive (# +)
  const byZ={};for(const {a,p} of pts){const z=zoneOf(p);(byZ[z]=byZ[z]||[]).push(a);}
  const colX=c=>COURT.M+(W-2*COURT.M)*(c+.5)/3;
  const rows=[{zs:[4,3,2],y:(H/2+COURT.line3Bot)/2},{zs:[5,6,1],y:(COURT.line3Bot+H-COURT.M)/2}];
  ctx.textAlign='center';
  for(const r of rows)r.zs.forEach((z,c)=>{
    const l=byZ['NOI Z'+z]||[];
    ctx.fillStyle='rgba(255,255,255,.8)';ctx.font='800 13px Manrope';ctx.fillText('Z'+z,colX(c),r.y-8);
    ctx.font='700 11px Manrope';
    ctx.fillText(l.length?`${l.length} · ${Math.round(l.filter(a=>['#','+'].includes(a.outcome)).length/l.length*100)}% pos.`:'—',colX(c),r.y+8);
  });
  if(!pts.length){ctx.fillStyle='rgba(255,255,255,.85)';ctx.font='700 12px Manrope';ctx.fillText(t('map.noRec'),W/2,H/4);}
}
function drawTrajMap(list){
  const ctx=mapCtx('mapTraj'),W=COURT.W,H=COURT.H;
  drawCourtBase(ctx);
  mapHits.mapTraj=list.map(a=>({x:a.to.x,y:a.to.y,id:a.id,v:a.videoTime>0}));
  ctx.globalAlpha=list.length>60?.55:.85;
  for(const a of list)drawArrow(ctx,a.from,a.to,outcomeColor(a),1.8,7);
  ctx.globalAlpha=1;
  for(const a of list){
    ctx.fillStyle=outcomeColor(a);ctx.beginPath();ctx.arc(a.to.x*W,a.to.y*H,a.videoTime>0?4:3,0,7);ctx.fill();
    if(a.videoTime>0){ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.stroke();}
  }
  if(!list.length){ctx.fillStyle='rgba(255,255,255,.85)';ctx.font='700 12px Manrope';ctx.textAlign='center';ctx.fillText(t('map.noTraj'),W/2,H/2-12);}
}
// tocco su un punto della mappa → riproduce l'azione più vicina con video (raggio 14px)
['mapRec','mapTraj'].forEach(id=>$('#'+id).addEventListener('click',e=>{
  const r=e.target.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  let best=null,bd=14;
  for(const h of mapHits[id]){if(!h.v)continue;const d=Math.hypot((h.x-x)*r.width,(h.y-y)*r.height);if(d<bd){bd=d;best=h;}}
  if(best){clip.ids=[];playAction(best.id);}
}));
