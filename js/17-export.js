'use strict';
/* VBScout · export */
// ----- export / import -----
$('#exportJson').onclick=async()=>{
  const data={app:'vbscout',version:1,exportedAt:new Date().toISOString(),
    teams:await getAll('teams'),players:await getAll('players'),matches:await getAll('matches'),actions:await getAll('actions')};
  download(JSON.stringify(data,null,2),'vbscout-backup-'+localISODate()+'.json','application/json');
  S.lastBackup=Date.now();await put('meta',{k:'bk',at:S.lastBackup});
  toast(t('bk.done'));if(curView==='match')renderMatchView();
};
$('#exportCsv').onclick=async()=>{
  let acts=await getAll('actions');
  acts=acts.filter(a=>a.teamId===S.currentTeam?.id);
  // intestazioni tradotte; i valori restano le chiavi salvate (battuta, '#', NOI Z3...) così i fogli restano confrontabili
  const head=t('csv.head').split('|');
  // B12: separatore ';' (Excel IT), ogni campo tra virgolette con "" per le virgolette interne
  const csvCell=v=>{let x=String(v??'');if(x.length>1&&/^[=+\-@\t\r]/.test(x)&&!/^-?\d+([.,]\d+)?$/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"';}; // anti "formula injection" in Excel
  const csvRow=cols=>cols.map(csvCell).join(';');
  const lines=[csvRow(head)];
  acts.sort((a,b)=>a.ts-b.ts);
  for(const a of acts){
    const p=S.players.find(x=>x.id===a.playerId),m=S.matches.find(x=>x.id===a.matchId);
    const rot=a.rotation?('P'+a.rotation):'';
    const vt=a.videoTime==null?'':String(a.videoTime).replace('.',',');
    if(a.generic){
      const lbl=withLang('it',()=>genericLabel(a)).toLowerCase();
      lines.push(csvRow([m?.date,m?.opponent,a.setNum,rot,'','',a.gtype==='correction'?'correzione':a.gtype==='sub'?'cambio':'generico',lbl,'','','',a.mode,vt]));
    }else{
      lines.push(csvRow([m?.date,m?.opponent,a.setNum,rot,p?.name,p?.number,a.fund,a.outcome,a.setCall,a.fromZone,a.toZone,a.mode,vt]));
    }
  }
  // BOM UTF-8 per gli accenti in Excel; nome file senza caratteri non validi
  const fname=(S.currentTeam?.name||'export').replace(/[\\/:*?"<>|]+/g,'_');
  download('\uFEFF'+lines.join('\r\n'),'vbscout-'+fname+'.csv','text/csv;charset=utf-8');
};
$('#reportBtn').onclick=async()=>{
  if(!S.currentTeam)return toast(t('team.selectFirst'));
  const id=$('#statMatch').value;
  const m=id==='all'?null:S.matches.find(x=>x.id===id);
  const html=await buildReportHtml(id);
  const base=[S.currentTeam.name,m?('vs '+m.opponent):t('rep.summary').toLowerCase(),m?.date||localISODate()].join('_').replace(/[\\/:*?"<>|]+/g,'_').replace(/\s+/g,'-');
  download(html,'vbscout-report-'+base+'.html','text/html;charset=utf-8');
  toast(t('rep.downloaded'));
};
// ----- report PDF (generato sul dispositivo, anche offline) -----
const _scripts={};
function loadScript(src){return _scripts[src]||(_scripts[src]=new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>{delete _scripts[src];rej(new Error('load '+src));};document.head.appendChild(s);}));}
async function buildReportPdf(matchId){
  await loadScript('vendor/html2canvas.min.js');await loadScript('vendor/jspdf.umd.min.js');
  const html=await buildReportHtml(matchId);
  const W=1123; // A4 orizzontale a 96 dpi
  const fr=document.createElement('iframe');
  fr.style.cssText=`position:fixed;left:-20000px;top:0;width:${W}px;height:800px;border:0;visibility:hidden`;
  document.body.appendChild(fr);
  try{
    await new Promise(r=>{fr.onload=r;fr.srcdoc=html;});
    const d=fr.contentDocument;
    d.querySelectorAll('.noprint').forEach(x=>x.remove());
    d.body.style.padding='16px';
    fr.style.height=d.documentElement.scrollHeight+'px';
    await new Promise(r=>setTimeout(r,60));
    const scale=2,canvas=await window.html2canvas(d.body,{scale,backgroundColor:'#ffffff',windowWidth:W,logging:false});
    const {jsPDF}=window.jspdf;
    const pdf=new jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
    const M=8,pw=297-2*M,phMM=210-2*M,cssW=canvas.width/scale,pageH=phMM*cssW/pw; // altezza pagina in px CSS
    // punti di taglio "puliti": inizio di titoli, righe di tabella e riquadri dei set
    const top0=d.body.getBoundingClientRect().top;
    const tops=sel=>[...new Set([...d.querySelectorAll(sel)].map(el=>Math.round(el.getBoundingClientRect().top-top0)))].sort((a,b)=>a-b);
    // punti di taglio ammessi: titoli, riquadri dei set, righe delle tabelle principali.
    // Mai dentro un riquadro set (le sue righe non sono candidate) → il riquadro resta intero.
    const big=tops('h2'),cuts=tops('h2,body > table tr,.two tr,.setbox,.two,.legend');
    const totalH=canvas.height/scale;let y=0,first=true;
    while(y<totalH-2){
      let end=Math.min(totalH,y+pageH);
      if(end<totalH){
        const b=big.filter(v=>v>y+pageH*0.6&&v<=y+pageH),c=cuts.filter(v=>v>y+pageH*0.35&&v<=y+pageH);
        if(b.length)end=b[b.length-1];else if(c.length)end=c[c.length-1];
      }
      const sh=Math.ceil((end-y)*scale),pc=document.createElement('canvas');
      pc.width=canvas.width;pc.height=sh;
      const g=pc.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,pc.width,sh);
      g.drawImage(canvas,0,Math.floor(y*scale),canvas.width,sh,0,0,canvas.width,sh);
      if(!first)pdf.addPage();first=false;
      pdf.addImage(pc.toDataURL('image/jpeg',0.92),'JPEG',M,M,pw,(end-y)*pw/cssW);
      y=end;
    }
    return pdf.output('blob');
  }finally{fr.remove();}
}
$('#pdfBtn').onclick=async()=>{
  const btn=$('#pdfBtn');if(btn.disabled)return;
  btn.disabled=true;const old=btn.textContent;btn.textContent=t('pdf.preparing');
  try{await sharePdf($('#statMatch').value);}finally{btn.disabled=false;btn.textContent=old;}
};
let _pdfBusy=false;
async function sharePdf(id){
  if(!S.currentTeam)return toast(t('team.selectFirst'));
  if(_pdfBusy)return;_pdfBusy=true;
  const m=id==='all'?null:S.matches.find(x=>x.id===id);
  toast(t('pdf.preparing'));
  try{
    const blob=await buildReportPdf(id);
    const name='vbscout-report-'+[S.currentTeam.name,m?('vs '+m.opponent):t('rep.summary').toLowerCase(),m?.date||localISODate()].join('_').replace(/[\\/:*?"<>|]+/g,'_').replace(/\s+/g,'-')+'.pdf';
    const file=new File([blob],name,{type:'application/pdf'});
    const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
    const kb=Math.round(blob.size/1024);
    // la condivisione richiede un nuovo tocco (il browser non la permette dopo un'attesa)
    modal(`<h2 style="margin:0 0 6px;font-size:22px">📄 ${t('pdf.ready')}</h2>
      <p style="color:var(--mut);margin:0 0 14px;font-size:13px">${esc(name)} · ${kb} KB</p>
      ${canShare?`<button class="btn pri full" id="pdfShare">📤 ${t('pdf.share')}</button>`:''}
      <button class="btn ${canShare?'gho':'pri'} full" id="pdfSave" style="margin-top:8px">⬇ ${t('pdf.download')}</button>`);
    if(canShare)$('#pdfShare').onclick=async()=>{try{await navigator.share({files:[file],title:name.replace(/\.pdf$/,'')});closeModal();}catch(err){if(err&&err.name!=='AbortError')toast(t('pdf.shareFail'));}};
    $('#pdfSave').onclick=()=>{download(blob,name,'application/pdf');closeModal();toast(t('pdf.downloaded'));};
  }catch(err){console.error(err);toast(t('pdf.error'));}
  finally{_pdfBusy=false;}
}
// Azione da backup esterno: i campi a valori fissi devono essere validi, altrimenti vengono azzerati
// (oppure l'azione viene scartata). Così un file modificato non può inserire HTML/script nell'app.
const ZONE_RE=/^(NOI|AVV) Z[1-6]$/;
function cleanImportedAction(a){
  if(!a||typeof a!=='object'||!a.id||!a.matchId)return null;
  const num=v=>v==null||v===''?null:(isFinite(+v)?+v:null);
  a.setNum=num(a.setNum)||1;a.rotation=num(a.rotation);a.playerZone=num(a.playerZone);a.videoTime=num(a.videoTime);a.ts=num(a.ts)||0;
  if(a.phase!=null&&a.phase!=='K1'&&a.phase!=='K2')a.phase=null;
  if(a.generic){
    if(!['us','opp'].includes(a.side)||!['point','error','correction','sub'].includes(a.gtype))return null;
    if(a.gsub!=null&&!['attacco','muro','altro'].includes(a.gsub))a.gsub=null;
    a.delta=num(a.delta);a.subZone=num(a.subZone);
    return a;
  }
  const f=FUNDAMENTALS[a.fund];if(!f||!f.outcomes.some(o=>o.k===a.outcome))return null;
  for(const k of ['fromZone','toZone'])if(a[k]!=null&&!ZONE_RE.test(a[k]))a[k]=null;
  if(a.setCall!=null&&!SET_CALLS.includes(a.setCall))a.setCall=null;
  for(const fk in SUBTYPES){const st=SUBTYPES[fk];if(a[st.field]!=null&&!st.list.some(x=>x.k===a[st.field]))a[st.field]=null;}
  return a;
}
$('#importBtn').onclick=()=>$('#importFile').click();
$('#importFile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  const rd=new FileReader();
  rd.onload=async()=>{
    try{
      const d=JSON.parse(rd.result);if(d.app!=='vbscout')throw 0;
      if(!LIC.unlocked){
        const ids=new Set([...S.teams.map(t=>t.id),...(d.teams||[]).map(t=>t.id)]);
        const mids=new Set([...S.matches.filter(m=>!m.sourceMatch).map(m=>m.id),...(d.matches||[]).filter(m=>!m.sourceMatch).map(m=>m.id)]);
        if(ids.size>DEMO_MAX_TEAMS||mids.size>DEMO_MAX_MATCHES){e.target.value='';return limitSheet(t('lic.backupLimit'));}
      }
      const one=d.kind==='match'&&Array.isArray(d.matches)&&d.matches.length===1?d.matches[0]:null;
      const oneTeam=one&&(d.teams||[]).find(x=>x&&x.id===one.teamId);
      if(!await confirmSheet(one?t('imp.matchQ'):t('imp.q'),
        one?t('imp.matchMsg',{opp:String(one.opponent||''),date:fmtMatchDate(one.date),team:String(oneTeam?.name||'')}):t('imp.msg'),t('imp.ok'),false))return;
      for(const t of d.teams||[])if(t&&t.id)await put('teams',t);
      for(const p of d.players||[]){if(!p||!p.id)continue;p.number=parseInt(p.number)||0;await put('players',p);} // numero sempre numerico (niente HTML da file esterni)
      for(const m of d.matches||[]){if(!m||!m.id)continue;if(m.format)m.format=matchFormat(m);m.finished=!!m.finished;await put('matches',m);}
      for(const a of d.actions||[]){const c=cleanImportedAction(a);if(c)await put('actions',c);}
      await loadAll();await loadLic();
      if(one){ // partita singola: la apre subito, con la sua squadra
        S.currentTeam=S.teams.find(x=>x.id===one.teamId)||S.currentTeam;S.currentMatch=S.matches.find(x=>x.id===one.id)||S.currentMatch;
        await saveState();show('match');toast(t('imp.matchDone',{opp:one.opponent||''}));
      }else{renderMatchView();renderCtx();toast(t('imp.done'));}
    }catch(_){toast(t('imp.invalid'));}
  };
  rd.readAsText(f);
};
async function exportMatch(m){
  const team=S.teams.find(x=>x.id===m.teamId);
  const data={app:'vbscout',version:1,kind:'match',exportedAt:new Date().toISOString(),
    teams:team?[team]:[],players:S.players.filter(p=>p.teamId===m.teamId),matches:[m],
    actions:await getByIndex('actions','match',m.id)};
  const name=('vbscout-partita-'+[team?.name||'',('vs '+m.opponent),m.date||''].join('_')).replace(/[\\/:*?"<>|]+/g,'_').replace(/\s+/g,'-')+'.json';
  const json=JSON.stringify(data,null,2);
  const file=new File([json],name,{type:'application/json'});
  const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
  // la condivisione richiede un tocco diretto: per questo un riquadro con i pulsanti
  modal(`<h2 style="margin:0 0 6px;font-size:22px">📤 ${t('exp.ready')}</h2>
    <p style="color:var(--mut);margin:0 0 6px;font-size:13px;word-break:break-all">${esc(name)} · ${Math.max(1,Math.round(json.length/1024))} KB</p>
    <p style="color:var(--mut2);margin:0 0 14px;font-size:12px;line-height:1.4">${t('exp.hint')}</p>
    ${canShare?`<button class="btn pri full" id="expShare">${t('exp.share')}</button>`:''}
    <button class="btn ${canShare?'gho':'pri'} full" id="expSave" style="margin-top:8px">${t('exp.download')}</button>`);
  if(canShare)$('#expShare').onclick=async()=>{try{await navigator.share({files:[file],title:name.replace(/\.json$/,'')});closeModal();}catch(err){if(err&&err.name!=='AbortError')toast(t('pdf.shareFail'));}};
  $('#expSave').onclick=()=>{download(json,name,'application/json');closeModal();};
}
function download(content,name,type){
  const b=new Blob([content],{type});const u=URL.createObjectURL(b);
  const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
