'use strict';
/* VBScout · video */
// ----- video -----
$('#loadVideoBtn').onclick=()=>$('#videoFile').click();
$('#videoFile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  const v=$('#vid');v.src=URL.createObjectURL(f);v.classList.remove('hidden');
  $('#vidBar').classList.remove('hidden');$('#loadVideoBtn').classList.add('hidden');
  v.onloadedmetadata=()=>{$('#vSeek').max=v.duration;updVTime();};
};
const vEl=()=>$('#vid');
$('#vPlay').onclick=()=>{const v=vEl();if(v.paused){v.play();$('#vPlay').textContent='⏸';}else{v.pause();$('#vPlay').textContent='▶';}};
$('#vBack').onclick=()=>{vEl().currentTime=Math.max(0,vEl().currentTime-3);};
$('#vFwd').onclick=()=>{vEl().currentTime+=3;};
$('#vSeek').oninput=e=>{vEl().currentTime=+e.target.value;};
function updVTime(){const v=vEl();$('#vTime').textContent=fmtTime(v.currentTime)+' / '+fmtTime(v.duration);$('#vSeek').value=v.currentTime;}
document.addEventListener('timeupdate',e=>{if(e.target.id==='vid')updVTime();},true);

// ----- video source toggle (file / youtube) -----
$$('#vsrcSeg button').forEach(b=>b.onclick=()=>{
  S.vsrc=b.dataset.vsrc;
  $$('#vsrcSeg button').forEach(x=>x.classList.toggle('on',x===b));
  $('#vsrcFile').classList.toggle('hidden',S.vsrc!=='file');
  $('#vsrcYt').classList.toggle('hidden',S.vsrc!=='yt');
  // pausa la sorgente non attiva
  if(S.vsrc==='yt'){const v=$('#vid');if(v&&!v.paused){v.pause();$('#vPlay').textContent='▶';}}
  if(S.vsrc==='file'&&ytPlayer&&ytPlayer.pauseVideo){ytPlayer.pauseVideo();$('#ytPlay').textContent='▶';}
  syncYtTimer(); // O13
});

// ----- YouTube (IFrame API, caricata solo al bisogno) -----
let ytApiReady=false, ytApiLoading=false, ytPlayer=null, ytPending=null, ytTimer=null;
window.onYouTubeIframeAPIReady=()=>{ytApiReady=true;if(ytPending){createYt(ytPending);ytPending=null;}};
function loadYtApi(){
  if(ytApiReady||ytApiLoading)return;
  ytApiLoading=true;
  const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';
  s.onerror=()=>{ytApiLoading=false;toast(t('vid.ytFail'));};
  document.head.appendChild(s);
}
function parseYt(u){
  u=(u||'').trim();
  const m=u.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  if(m)return m[1];
  if(/^[\w-]{11}$/.test(u))return u;
  return null;
}
function createYt(id){
  $('#ytWrap').classList.remove('hidden');
  if(ytPlayer&&ytPlayer.loadVideoById){ytPlayer.loadVideoById(id);return;}
  ytPlayer=new YT.Player('ytPlayer',{
    videoId:id,
    playerVars:{playsinline:1,rel:0,modestbranding:1},
    events:{onReady:()=>{$('#ytBar').classList.remove('hidden');startYtTimer();}}
  });
}
// O13: il timer del tempo YouTube gira solo se il pannello video è visibile (vista Scout + modalità video + sorgente YT)
function ytVisible(){return !!ytPlayer&&S.mode==='video'&&S.vsrc==='yt'&&!$('#v-scout').classList.contains('hidden')&&!$('#videoPanel').classList.contains('hidden');}
function syncYtTimer(){
  try{ // try: ytTimer (let) potrebbe non essere ancora inizializzato se chiamata al primo show()
    if(ytVisible()){if(!ytTimer)startYtTimer();}
    else if(ytTimer){clearInterval(ytTimer);ytTimer=null;}
  }catch(_){}
}
function startYtTimer(){
  clearInterval(ytTimer);
  if(!ytVisible()){ytTimer=null;return;}
  ytTimer=setInterval(()=>{
    if(ytPlayer&&ytPlayer.getCurrentTime){
      $('#ytTime').textContent=fmtTime(ytPlayer.getCurrentTime())+' / '+fmtTime(ytPlayer.getDuration());
    }
  },400);
}
$('#ytLoad').onclick=()=>{
  const id=parseYt($('#ytUrl').value);
  if(!id)return toast(t('vid.ytBad'));
  loadYtApi();
  if(ytApiReady)createYt(id);else ytPending=id;
};
$('#ytPlay').onclick=()=>{
  if(!ytPlayer)return;
  if(ytPlayer.getPlayerState&&ytPlayer.getPlayerState()===1){ytPlayer.pauseVideo();$('#ytPlay').textContent='▶';}
  else{ytPlayer.playVideo();$('#ytPlay').textContent='⏸';}
};
$('#ytBack').onclick=()=>ytPlayer&&ytPlayer.seekTo&&ytPlayer.seekTo(Math.max(0,ytPlayer.getCurrentTime()-3),true);
$('#ytFwd').onclick=()=>ytPlayer&&ytPlayer.seekTo&&ytPlayer.seekTo(ytPlayer.getCurrentTime()+3,true);

// =========================================================
//  VIDEO INTERATTIVO (O7) — seek dal log, clip e playlist
// =========================================================
const CLIP_PRE=5, CLIP_POST=2;       // secondi prima/dopo il tag (il tag arriva a fine azione)
const ACT_CACHE=new Map();           // id → azione, alimentata da log/statistiche/mappa
function cacheActions(list){for(const a of list)ACT_CACHE.set(a.id,a);}
function vlinkHtml(a){return `<button class="vlink" data-seek="${a.id}" aria-label="${t('vid.seekAria',{t:fmtTime(a.videoTime)})}">▶ ${fmtTime(a.videoTime)}</button>`;}
function actionLabel(a){
  if(a.generic)return esc(genericLabel(a)); // contiene nomi giocatori: va ripulito (finisce in innerHTML)
  const p=S.players.find(x=>x.id===a.playerId),f=FUNDAMENTALS[a.fund];
  const stp=subtypeOf(a);
  return `#${p?p.number:'?'} ${p?esc(p.name):''} · ${f?f.label:''} ${esc(a.outcome)}${stp?' ('+stp.lbl+')':''}`;
}
const videoReady={
  file:()=>{const v=$('#vid');return !!(v&&v.currentSrc&&!isNaN(v.duration));},
  yt:()=>!!(ytPlayer&&ytPlayer.seekTo&&ytPlayer.getDuration&&ytPlayer.getDuration()>0),
};
function vidNow(){return S.vsrc==='yt'?(ytPlayer&&ytPlayer.getCurrentTime?ytPlayer.getCurrentTime():0):vEl().currentTime;}
function vidSeekPlay(t){
  if(S.vsrc==='yt'){ytPlayer.seekTo(t,true);ytPlayer.playVideo();$('#ytPlay').textContent='⏸';}
  else{const v=vEl();v.currentTime=t;v.play().catch(()=>{});$('#vPlay').textContent='⏸';}
}
function vidPause(){
  if(S.vsrc==='yt'){ytPlayer&&ytPlayer.pauseVideo&&ytPlayer.pauseVideo();$('#ytPlay').textContent='▶';}
  else{vEl().pause();$('#vPlay').textContent='▶';}
}
const clip={ids:[],i:0,end:null,timer:null};
function stopClipWatch(){clearInterval(clip.timer);clip.timer=null;clip.end=null;}
// un comando manuale sul player annulla lo stop automatico della clip
['#vBack','#vFwd','#vSeek','#vPlay','#ytBack','#ytFwd','#ytPlay'].forEach(s=>$(s).addEventListener(s==='#vSeek'?'input':'click',stopClipWatch));

async function playAction(id){
  const a=ACT_CACHE.get(id);
  if(!a||!(a.videoTime>0))return toast(t('vid.noRef'));
  // l'azione appartiene a un'altra partita: la si attiva (il video caricato deve essere quello giusto)
  const switched=a.matchId!==S.currentMatch?.id;
  if(switched){
    const m=S.matches.find(x=>x.id===a.matchId);
    if(!m)return toast(t('vid.noMatch'));
    S.currentMatch=m;await saveState();renderCtx();toast(t('match.activated')+': vs '+m.opponent);
  }
  if(switched||$('#v-scout').classList.contains('hidden'))show('scout');
  await renderLog(); // attende il log per poter evidenziare la riga
  if(S.mode!=='video')$('#modeSeg [data-mode="video"]').click();
  // sorgente: quella attiva se pronta, altrimenti l'altra
  if(!videoReady[S.vsrc]()){
    const other=S.vsrc==='yt'?'file':'yt';
    if(videoReady[other]())$(`#vsrcSeg [data-vsrc="${other}"]`).click();
    else{
      $('#videoPanel').scrollIntoView({behavior:'smooth',block:'center'});
      return toast(t('vid.loadFirst'));
    }
  }
  const start=Math.max(0,a.videoTime-CLIP_PRE);
  stopClipWatch();
  vidSeekPlay(start);
  clip.end=a.videoTime+CLIP_POST;
  clip.timer=setInterval(()=>{
    if(clip.end==null||vidNow()<clip.end)return;
    stopClipWatch();
    if(clip.ids.length&&clip.i<clip.ids.length-1)setTimeout(()=>clipGo(clip.i+1),600); // playlist: avanza
    else vidPause();
  },250);
  renderClipBar(a);
  // evidenzia la riga nel log (se visibile tra le ultime azioni)
  $$('.logrow.hl').forEach(r=>r.classList.remove('hl'));
  const row=$(`#logList [data-seek="${id}"]`);row&&row.closest('.logrow').classList.add('hl');
  // scorre al player tenendo conto di header e barra punteggio sticky
  if(splitActive()){$('#scoutColVideo').scrollTo({top:0,behavior:'smooth'});return;}
  const off=(document.querySelector('.top')?.offsetHeight||0)+($('#scoreBar')?.offsetHeight||0)+8;
  window.scrollTo({top:$('#videoPanel').getBoundingClientRect().top+window.scrollY-off,behavior:'smooth'});
}
function renderClipBar(a){
  const on=clip.ids.length>1;
  $('#clipBar').classList.toggle('hidden',!on);
  if(!on)return;
  $('#clipInfo').innerHTML=`<b>Clip ${clip.i+1}/${clip.ids.length}</b><br><span style="color:var(--mut)">${actionLabel(a)} · ${fmtTime(a.videoTime)}</span>`;
  $('#clipPrev').disabled=clip.i===0;$('#clipNext').disabled=clip.i>=clip.ids.length-1;
}
function clipGo(i){if(i<0||i>=clip.ids.length)return;clip.i=i;playAction(clip.ids[i]);}
function startClips(ids){
  ids=ids.filter(id=>ACT_CACHE.get(id)?.videoTime>0);
  if(!ids.length)return toast(t('vid.noneVid'));
  clip.ids=ids;clip.i=0;playAction(ids[0]);
}
$('#clipPrev').onclick=()=>clipGo(clip.i-1);
$('#clipNext').onclick=()=>clipGo(clip.i+1);
$('#clipClose').onclick=()=>{clip.ids=[];clip.i=0;stopClipWatch();$('#clipBar').classList.add('hidden');};
// delega globale: ▶ singola azione (data-seek) o playlist (data-clips)
document.addEventListener('click',e=>{
  const s=e.target.closest('[data-seek]');
  if(s){e.preventDefault();clip.ids=[];playAction(s.dataset.seek);return;}
  const c=e.target.closest('[data-clips]');
  if(c){e.preventDefault();startClips(c.dataset.clips.split(','));}
});
