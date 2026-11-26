'use strict';
/* VBScout · stats-metrics */
// =========================================================
//  METRICHE STANDARD PER FONDAMENTALE (O8)
// =========================================================
const pct=(n,d)=>d?Math.round(n/d*100):null;
const fmtPct=(v,signed)=>v==null?'–':((signed&&v>0?'+':'')+v+'%');
const effColor=v=>v==null?'var(--mut2)':v>=0?'var(--acc2)':'var(--bad)';
// etichetta di colonna: l'id interno (es. 'Err', 'T.muro') resta fisso, il testo si traduce
const colLbl=id=>{const k='col.'+id;return I18N[k]?t(k):id;};
function countOutcomes(list){const c={'#':0,'+':0,'-':0,'v':0,'/':0,'=':0};for(const a of list)if(a.outcome in c)c[a.outcome]++;return c;}
// list = azioni tecniche di UN fondamentale; nSets = set giocati (per le medie per set)
function fundMetrics(fund,list,nSets){
  const n=list.length,c=countOutcomes(list),m={n,c,fund};
  if(fund==='battuta'){
    m.acePct=pct(c['#'],n);m.errPct=pct(c['='],n);
    m.eff=pct(c['#']-c['='],n);                                   // (ace − errori)/tot
    m.acePerSet=nSets?+(c['#']/nSets).toFixed(2):null;m.errPerSet=nSets?+(c['=']/nSets).toFixed(2):null;
    m.main=m.eff;m.mainTxt=fmtPct(m.eff,true);m.mainLbl='Eff%';
  }else if(fund==='ricezione'){
    m.prfPct=pct(c['#'],n);m.posPct=pct(c['#']+c['+'],n);m.errPct=pct(c['='],n);
    m.eff=n?Math.round((c['#']*2+c['+']-c['/']-c['=']*2)/(n*2)*100):null; // pesi 2/1/0/−1/−2 su tot×2
    m.main=m.posPct;m.mainTxt=fmtPct(m.posPct);m.mainLbl='Pos%';
  }else if(fund==='attacco'){
    // scout LIVE: si registrano solo gli attacchi che chiudono lo scambio → Kill%/Eff% non avrebbero senso
    m.closingOnly=n>0&&list.every(a=>a.mode!=='video');
    m.saldo=c['#']-c['=']-c['/'];
    if(m.closingOnly){
      m.killPct=null;m.errPct=null;m.blkPct=null;m.touchPct=null;m.eff=null;
      m.main=m.saldo;m.mainTxt=(m.saldo>0?'+':'')+m.saldo;m.mainLbl=colLbl('Saldo');
    }else{
    m.killPct=pct(c['#'],n);m.errPct=pct(c['='],n);m.blkPct=pct(c['/'],n);m.touchPct=pct(c['v'],n);
    m.eff=pct(c['#']-c['=']-c['/'],n);                            // (punti − errori − murati)/tot
    m.main=m.eff;m.mainTxt=fmtPct(m.eff,true);m.mainLbl='Eff%';
    }
  }else if(fund==='muro'){
    m.pts=c['#'];m.errPct=pct(c['='],n);m.perSet=nSets?+(c['#']/nSets).toFixed(2):null;
    m.favPct=pct(c['#']+c['+'],n);                                // punti + tocchi favorevoli / tot
    m.main=m.pts;m.mainTxt=String(m.pts);m.mainLbl=colLbl('Punti');
  }else if(fund==='difesa'){
    m.posPct=pct(c['#']+c['+'],n);m.prfPct=pct(c['#'],n);m.errPct=pct(c['='],n);
    m.errPerSet=nSets?+(c['=']/nSets).toFixed(2):null;
    m.main=m.posPct;m.mainTxt=fmtPct(m.posPct);m.mainLbl='Pos%';
  }else if(fund==='alzata'){
    m.posPct=pct(c['#']+c['+'],n);m.prfPct=pct(c['#'],n);m.errPct=pct(c['='],n);
    m.main=m.posPct;m.mainTxt=fmtPct(m.posPct);m.mainLbl='Pos%';
  }
  return m;
}
// set effettivamente giocati: set con almeno un punto; fallback = coppie (partita,set) presenti nelle azioni
function countPlayedSets(matches,acts){
  let n=0;for(const m of matches)n+=(m.sets||[]).filter(s=>(s.us||0)+(s.them||0)>0).length;
  if(!n)n=new Set(acts.map(a=>a.matchId+'|'+a.setNum)).size;
  return n;
}
// colonne di dettaglio per fondamentale: [etichetta, fn(metriche) → html]
const FUND_COLS={
  battuta:  [['Ace',m=>m.c['#']],['Err',m=>m.c['=']],['Ace%',m=>fmtPct(m.acePct)],['Err%',m=>fmtPct(m.errPct)],['Eff%',m=>fmtPct(m.eff,true),true]],
  ricezione:[['#',m=>m.c['#']],['+',m=>m.c['+']],['Fb',m=>m.c['/']],['Err',m=>m.c['=']],['Prf%',m=>fmtPct(m.prfPct)],['Pos%',m=>fmtPct(m.posPct)],['Eff%',m=>fmtPct(m.eff,true),true]],
  attacco:  [['Pt',m=>m.c['#']],['Err',m=>m.c['=']],['Mur',m=>m.c['/']],['T.muro',m=>m.closingOnly?'–':m.c['v']],['Kill%',m=>fmtPct(m.killPct)],['Err%',m=>fmtPct(m.errPct)],['Mur%',m=>fmtPct(m.blkPct)],['Saldo',m=>(m.saldo>0?'+':'')+m.saldo],['Eff%',m=>fmtPct(m.eff,true),true]],
  difesa:   [['#',m=>m.c['#']],['+',m=>m.c['+']],['−',m=>m.c['-']],['Err',m=>m.c['=']],['Err/set',m=>m.errPerSet??'–'],['Pos%',m=>fmtPct(m.posPct),true]],
  muro:     [['Pt',m=>m.c['#']],['T.fav',m=>m.c['+']],['T.sfav',m=>m.c['-']],['Err',m=>m.c['=']],['Fav%',m=>fmtPct(m.favPct)],['Pt/set',m=>m.perSet??'–',true]],
  alzata:   [['#',m=>m.c['#']],['+',m=>m.c['+']],['Err',m=>m.c['=']],['Prf%',m=>fmtPct(m.prfPct)],['Pos%',m=>fmtPct(m.posPct),true]],
};
// ---- side-out / break-point e bilancio punti (escluse le correzioni manuali) ----
const isCorr=isMeta; // correzioni e cambi non sono scambi
// K1 = scambi in cui riceviamo (side-out), K2 = scambi in cui battiamo (break-point)
function phaseStats(acts){
  const r=acts.filter(a=>!isCorr(a)&&actionPoint(a));
  const k=ph=>{const l=r.filter(a=>a.phase===ph),w=l.filter(a=>actionPoint(a)==='us').length;return {n:l.length,w,p:pct(w,l.length)};};
  return {so:k('K1'),bp:k('K2')};
}
const fmtSB=x=>x.n?`${x.p}%`:'–';
const fmtSBn=x=>x.n?`${x.p}% <small style="opacity:.6">${x.w}/${x.n}</small>`:'–';
// da dove arrivano i punti fatti e come perdiamo quelli subiti
function pointBalance(acts){
  const r=acts.filter(a=>!isCorr(a)&&actionPoint(a));
  const c=(pt,f)=>r.filter(a=>actionPoint(a)===pt&&f(a)).length;
  const tf=(fund,o)=>a=>!a.generic&&a.fund===fund&&(!o||o.includes(a.outcome)); // (non chiamarla "t": è la funzione di traduzione)
  const won=[[t('bal.ace'),c('us',tf('battuta'))],[t('bal.atkPt'),c('us',tf('attacco'))],[t('bal.blkPt'),c('us',tf('muro'))],
    [t('bal.oppErr'),c('us',a=>a.generic&&a.side==='opp')],[t('bal.usQuick'),c('us',a=>a.generic&&a.side==='us')]];
  const lost=[[t('bal.srvErr'),c('opp',tf('battuta'))],[t('bal.recErr'),c('opp',tf('ricezione'))],
    [t('bal.atkErr'),c('opp',tf('attacco',['=']))],[t('bal.atkBlk'),c('opp',tf('attacco',['/']))],
    [t('bal.otherErr'),c('opp',a=>!a.generic&&!['battuta','ricezione','attacco'].includes(a.fund))],
    [t('bal.genErr'),c('opp',a=>a.generic&&a.side==='us')],
    [t('bal.oppAtk'),c('opp',a=>a.generic&&a.side==='opp'&&a.gsub==='attacco')],
    [t('bal.oppBlk'),c('opp',a=>a.generic&&a.side==='opp'&&a.gsub==='muro')],
    [t('bal.oppOther'),c('opp',a=>a.generic&&a.side==='opp'&&!['attacco','muro'].includes(a.gsub))]];
  const sum=l=>l.reduce((x,y)=>x+y[1],0);
  return {won,lost,W:sum(won),L:sum(lost)};
}
// =========================================================
//  ANALISI PER SET (stats + report)
// =========================================================
const HAS_DIFESA=!!FUNDAMENTALS.difesa;   // colonna "Difese+" solo se il fondamentale esiste
// righe per set di una o più partite. pid = filtro giocatore opzionale (metriche tecniche)
function setBreakdown(matches,acts,pid){
  const rows=[];
  for(const m of matches){
    const sets=m.sets||[];
    const maxSet=Math.max(sets.length,...acts.filter(a=>a.matchId===m.id).map(a=>a.setNum||0),0);
    for(let i=0;i<maxSet;i++){
      const s=sets[i]||{us:0,them:0};
      const sa=acts.filter(a=>a.matchId===m.id&&a.setNum===i+1);
      if(!sa.length&&(s.us||0)+(s.them||0)===0)continue;
      let sk=sa.filter(a=>!a.generic);if(pid)sk=sk.filter(a=>a.playerId===pid);
      const byF=f=>sk.filter(a=>a.fund===f);
      const at=fundMetrics('attacco',byF('attacco'),1),rc=fundMetrics('ricezione',byF('ricezione'),1);
      const cnt=(f,o)=>sk.filter(a=>a.fund===f&&o.includes(a.outcome)).length;
      const genUsErr=pid?0:sa.filter(a=>a.generic&&a.side==='us'&&a.gtype==='error').length;
      const oppErr=sa.filter(a=>a.generic&&a.side==='opp'&&a.gtype==='error').length;
      rows.push({match:m,set:i+1,us:s.us||0,them:s.them||0,n:sk.length,
        ace:cnt('battuta',['#']),serr:cnt('battuta',['=']),atkPt:cnt('attacco',['#']),
        kill:at.n?at.killPct:null,atkN:at.n,recPos:rc.n?rc.posPct:null,recN:rc.n,
        blk:cnt('muro',['#']),dig:HAS_DIFESA?cnt('difesa',['#','+']):null,
        ourErr:sk.filter(a=>actionPoint(a)==='opp').length+genUsErr,oppErr,acts:sa,ph:phaseStats(sa)});
    }
  }
  return rows;
}
async function loadStatData(matchId){
  const matches=matchId==='all'?S.matches.filter(m=>m.teamId===S.currentTeam.id):S.matches.filter(m=>m.id===matchId);
  let acts=[];for(const m of matches)acts=acts.concat(await getByIndex('actions','match',m.id));
  return {matches,acts};
}
function kpi(v,l,color){return `<div class="kpi"><div class="v" style="${color?'color:'+color:''}">${v}</div><div class="l">${l}</div></div>`;}
