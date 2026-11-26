'use strict';
/* VBScout · license */
// =========================================================
//  DEMO / SBLOCCO (senza login)
//  Demo: 1 squadra e 2 partite (le copie "per scout da video" non contano).
//  Sblocco con codice. Nel codice ci sono solo le impronte (SHA-256), non i codici in chiaro.
//  - UNLOCK_HASHES: codici validi su qualsiasi dispositivo  → SHA-256('vbscout:'+CODICE)
//  - DEVICE_HASHES: codici validi su UN solo dispositivo    → SHA-256('vbscout-dev:'+IDDISPOSITIVO+':'+CODICE)
//    (ID e codice normalizzati: maiuscole, senza trattini). L'ID dispositivo si vede nella schermata di sblocco.
//  Per revocare togli l'impronta dalla lista.
// =========================================================
const DEMO_MAX_TEAMS=1, DEMO_MAX_MATCHES=2;
const CONTACT_URL='https://instagram.com/joel86volley';
const CONTACT_EMAIL='vbscout.coach@gmail.com';
const mailBtn=(mt='8px')=>`<a class="btn gho full" href="mailto:${CONTACT_EMAIL}?subject=VBScout" style="margin-top:${mt};text-align:center;text-decoration:none">📧 ${CONTACT_EMAIL}</a>`;
// Acquisto: Payment Link di Stripe LIVE (pubblico: nessun segreto). Per le prove usare il link della sandbox.
const BUY_URL='https://buy.stripe.com/9B67sK3HY9sg9WvbK91Jm00';
const BUY_PRICE='14,90 €', BUY_UNTIL=new Date(2027,5,30); // pass stagione: valido fino al 30 giugno
const UNLOCK_HASHES=[
  '87c63ba23eb9caa1b18d281e0d8d1f92da7f2bf34505fbb3372f99dfb583396a', // codice 1
  '690444d4e5e3b64034c1ed77116f2cf7c11b470162052a85dd5704fb8f547935', // codice 2
  'b2df836067879518d25f6f149985fd599aa4e09ebd04c191e26e7026404ba326', // codice 3
  'dff59761f47dcc66190270dbf302a9768e7dd6c5e3e6ffb8a007487a5aeb15d1', // codice 4
  '347a192ff3ec20de4a8874451f7df80d745569a547c3dcaa6ab40e8894451e71', // codice 5
];
// codici personali legati a un dispositivo (vedi sopra); commento = a chi è stato dato
const DEVICE_HASHES=[
];
const LIC={unlocked:false,code:null,made:0};
// ID dispositivo: generato a caso una volta e salvato sul dispositivo (cambia se si cancellano i dati dell'app)
let DEVICE_ID=null;
const DEV_ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // senza O/0 e I/1, facili da confondere
async function loadDeviceId(){
  const r=await getOne('meta','dev');
  if(r&&/^[A-Z0-9]{8}$/.test(r.id)){DEVICE_ID=r.id;return;}
  const b=crypto.getRandomValues(new Uint8Array(8));
  DEVICE_ID=[...b].map(x=>DEV_ALPHA[x%DEV_ALPHA.length]).join('');
  await put('meta',{k:'dev',id:DEVICE_ID});
}
const fmtDevId=id=>id?id.slice(0,4)+'-'+id.slice(4):'—';
async function sha256hex(str){
  const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
// codice valido? (universale oppure legato a questo dispositivo)
async function isValidCode(c){
  if(UNLOCK_HASHES.includes(await hashCode(c)))return true;
  return !!DEVICE_ID&&DEVICE_HASHES.includes(await sha256hex('vbscout-dev:'+DEVICE_ID+':'+normCode(c)));
}
const normCode=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
async function hashCode(c){
  const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('vbscout:'+normCode(c)));
  return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
const realMatches=()=>S.matches.filter(m=>!m.sourceMatch).length;
async function loadLic(){
  const r=await getOne('meta','lic')||{};
  LIC.code=r.code||null;LIC.made=Math.max(r.made||0,realMatches());
  LIC.byCode=false;
  if(LIC.code){try{LIC.byCode=await isValidCode(LIC.code);}catch(_){}}
  applyLicState();
  await saveLic();
}
async function saveLic(){await put('meta',{k:'lic',code:LIC.code,made:LIC.made});}
// =========================================================
//  ACCOUNT (Firebase Authentication + licenza in Firestore), via fetch, senza SDK.
//  La config web è pubblica per natura: la sicurezza la fanno le regole Firestore (firestore.rules).
//  Licenza: documento licenze/{UID} con 'piano' (string) e 'scadenza' (timestamp, facoltativa).
//  Offline: l'ultima verifica vale LIC_OFFLINE_DAYS giorni.
// =========================================================
const FB={apiKey:'AIzaSyBxhw53i8WjwRMHiRy8c6AeKfz0wZFgKco',projectId:'vbscout-2c7fb'};
const LIC_OFFLINE_DAYS=14, DAY=86400000;
let ACCT=null; // {email,uid,refreshToken,idToken,idExp,lic:{plan,exp}|null,checkedAt}
async function loadAcct(){const r=await getOne('meta','acct');ACCT=r&&r.uid?r:null;}
async function saveAcct(){if(ACCT)await put('meta',{k:'acct',...ACCT});else await del('meta','acct');}
class FbError extends Error{constructor(code){super(code);this.code=code;}}
async function fbPost(url,body){
  let r;try{r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}
  catch(_){throw new FbError('net');}
  const d=await r.json().catch(()=>({}));
  if(!r.ok){const m=String(d.error&&d.error.message||'generic').split(/[ :]/)[0];throw new FbError(m);}
  return d;
}
const fbAuthUrl=m=>`https://identitytoolkit.googleapis.com/v1/accounts:${m}?key=${FB.apiKey}`;
function fbErrText(e){const k='acc.e.'+(e&&e.code);return I18N[k]?t(k):(e&&e.code==='EMAIL_NOT_FOUND'?t('acc.e.INVALID_LOGIN_CREDENTIALS'):t('acc.e.generic'));}
function acctFromAuth(d){return {email:d.email,uid:d.localId,refreshToken:d.refreshToken,idToken:d.idToken,idExp:Date.now()+(+d.expiresIn||3600)*1000,lic:null,checkedAt:0};}
async function fbSignIn(email,password){
  const d=await fbPost(fbAuthUrl('signInWithPassword'),{email,password,returnSecureToken:true});
  ACCT=acctFromAuth(d);await saveAcct();
}
async function fbSignUp(email,password){
  const d=await fbPost(fbAuthUrl('signUp'),{email,password,returnSecureToken:true});
  ACCT=acctFromAuth(d);await saveAcct();
}
async function fbResetPassword(email){await fbPost(fbAuthUrl('sendOobCode'),{requestType:'PASSWORD_RESET',email});}
// token valido per Firestore (si rinnova con il refresh token, durata 1 ora)
async function fbIdToken(){
  if(!ACCT)throw new FbError('NO_ACCOUNT');
  if(ACCT.idToken&&ACCT.idExp>Date.now()+60000)return ACCT.idToken;
  let r;try{r=await fetch(`https://securetoken.googleapis.com/v1/token?key=${FB.apiKey}`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(ACCT.refreshToken)});}catch(_){throw new FbError('net');}
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new FbError(String(d.error&&d.error.message||'generic'));
  ACCT.idToken=d.id_token;ACCT.refreshToken=d.refresh_token;ACCT.idExp=Date.now()+(+d.expires_in||3600)*1000;
  return ACCT.idToken;
}
// legge licenze/{UID}; aggiorna ACCT.lic e checkedAt. Errori di rete: lascia la licenza in memoria.
// Una licenza (tranne il piano 'gold') vale su UN dispositivo: dispositivi/{UID} = {id: ID dispositivo, at: data}.
// Spostarla su un altro dispositivo è consentito dalle regole Firestore al massimo ogni DEV_MOVE_DAYS giorni.
const DEV_MOVE_DAYS=7;
const isGold=l=>!!l&&String(l.plan).toLowerCase()==='gold';
const fsBase=()=>`projects/${FB.projectId}/databases/(default)/documents`;
async function fsBatchGet(paths){
  const tok=await fbIdToken(),base=fsBase();
  let r;try{r=await fetch(`https://firestore.googleapis.com/v1/${base}:batchGet`,{method:'POST',
    headers:{Authorization:'Bearer '+tok,'Content-Type':'application/json'},
    body:JSON.stringify({documents:paths.map(x=>`${base}/${x}`)})});}
  catch(_){throw new FbError('net');}
  if(!r.ok)throw new FbError('HTTP_'+r.status);
  const items=await r.json().catch(()=>[]),out={};
  // batchGet: documento assente = "missing" con 200 (niente errore 404 in console)
  for(const it of Array.isArray(items)?items:[]){const name=(it.found&&it.found.name)||it.missing;if(!name)continue;
    out[name.slice(name.indexOf('/documents/')+11)]=it.found?(it.found.fields||{}):null;}
  return out;
}
// registra (create) o sposta (update) il dispositivo dell'account; 'at' = ora del server
async function fsSetDevice(exists){
  const tok=await fbIdToken(),base=fsBase();
  const body={writes:[{update:{name:`${base}/dispositivi/${ACCT.uid}`,fields:{id:{stringValue:DEVICE_ID}}},
    updateTransforms:[{fieldPath:'at',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:!!exists}}]};
  let r;try{r=await fetch(`https://firestore.googleapis.com/v1/${base}:commit`,{method:'POST',
    headers:{Authorization:'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify(body)});}
  catch(_){throw new FbError('net');}
  if(!r.ok)throw new FbError(r.status===403?'MOVE_DENIED':'HTTP_'+r.status);
}
async function fbCheckLicense(){
  if(!ACCT)return;
  const lp=`licenze/${ACCT.uid}`,dp=`dispositivi/${ACCT.uid}`;
  const docs=await fsBatchGet([lp,dp]);
  const f=docs[lp];
  if(!f)ACCT.lic=null;
  else{const plan=String(f.piano&&f.piano.stringValue||'').slice(0,30)||'coach';
    const exp=f.scadenza&&f.scadenza.timestampValue?Date.parse(f.scadenza.timestampValue):null;
    ACCT.lic={plan,exp:isFinite(exp)?exp:null};}
  // dispositivo: solo per licenze attive non gold
  ACCT.dev=null;
  if(ACCT.lic&&!isGold(ACCT.lic)&&!(ACCT.lic.exp&&ACCT.lic.exp<Date.now())){
    const d=docs[dp];
    if(!d){await fsSetDevice(false);ACCT.dev={ok:true,at:Date.now()};}  // primo dispositivo: lo registra
    else{const id=d.id&&d.id.stringValue,at=d.at&&d.at.timestampValue?Date.parse(d.at.timestampValue):0;
      ACCT.dev={ok:id===DEVICE_ID,at};}
  }
  ACCT.checkedAt=Date.now();await saveAcct();
}
async function moveLicenseHere(){
  await fsSetDevice(true);await fbCheckLicense();
}
// licenza dell'account valida adesso? (non scaduta e verificata negli ultimi 14 giorni)
function acctLicValid(){
  if(!ACCT||!ACCT.lic)return false;
  if(ACCT.lic.exp&&ACCT.lic.exp<Date.now())return false;
  if(!isGold(ACCT.lic)&&!(ACCT.dev&&ACCT.dev.ok))return false; // licenza legata a un altro dispositivo
  return Date.now()-(ACCT.checkedAt||0)<LIC_OFFLINE_DAYS*DAY;
}
function applyLicState(){LIC.unlocked=!!LIC.byCode||acctLicValid();}
// verifica in background (avvio, ritorno online): non blocca mai l'app
let _licChecking=false;
async function refreshAcctLicense(force){
  if(!ACCT||_licChecking)return;
  // licenza valida: ricontrollo al massimo ogni 6 ore; senza licenza valida a ogni apertura
  // (così una licenza attivata dal pannello viene vista subito)
  if(!force&&acctLicValid()&&Date.now()-(ACCT.checkedAt||0)<6*3600000)return;
  _licChecking=true;const before=LIC.unlocked;
  try{await fbCheckLicense();}catch(e){
    // refresh token revocato / account eliminato: esci dall'account (i dati locali restano)
    if(/TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN/.test(e.code)){ACCT=null;await saveAcct();}
  }finally{_licChecking=false;}
  applyLicState();
  if(before!==LIC.unlocked||force){renderMatchView();}
}
window.addEventListener('online',()=>refreshAcctLicense(true));
const fmtDay=ms=>new Date(ms).toLocaleDateString(LOCALES[LANG]);
function acctStatusText(){
  if(!ACCT)return '';
  if(!ACCT.lic)return t('acc.noLic');
  if(ACCT.lic.exp&&ACCT.lic.exp<Date.now())return t('acc.licExpired',{d:fmtDay(ACCT.lic.exp)});
  if(!isGold(ACCT.lic)&&ACCT.dev&&!ACCT.dev.ok)return t('acc.otherDev');
  if(!acctLicValid())return t('acc.needOnline');
  const age=Date.now()-(ACCT.checkedAt||0);
  if(age>7*DAY)return t('acc.offlineOld',{n:Math.max(1,Math.ceil((LIC_OFFLINE_DAYS*DAY-age)/DAY))});
  return ACCT.lic.exp?t('acc.licOk',{plan:ACCT.lic.plan,d:fmtDay(ACCT.lic.exp)}):t('acc.licOkNoExp',{plan:ACCT.lic.plan});
}
// schermata accesso / registrazione
function accountSheet(mode){
  mode=mode||'login';
  if(ACCT)return accountInfoSheet();
  const su=mode==='signup';
  modal(`<h2 style="margin:0 0 12px;font-size:22px">👤 ${su?t('acc.signup'):t('acc.login')}</h2>
    <form id="accForm" autocomplete="on" novalidate>
      <label class="fld" for="accEmail">${t('acc.email')}</label>
      <input class="inp" id="accEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required>
      <label class="fld" for="accPass" style="margin-top:12px">${t('acc.pass')}</label>
      <input class="inp" id="accPass" type="password" autocomplete="${su?'new-password':'current-password'}" minlength="8" required>
      ${su?`<div style="font-size:12px;color:var(--mut2);margin-top:4px">${t('acc.passHint')}</div>`:''}
      <button class="btn pri full" id="accGo" type="submit" style="margin-top:16px">${su?t('acc.signup'):t('acc.login')}</button>
    </form>
    ${su?'':`<button class="btn gho full" id="accForgot" style="margin-top:8px">${t('acc.forgot')}</button>`}
    <button class="btn gho full" id="accSwitch" style="margin-top:8px">${su?t('acc.haveAcc'):t('acc.noAcc')}</button>
    <p style="color:var(--mut2);font-size:12px;line-height:1.4;margin:14px 0 0">${t('acc.privacy')} <a href="#" id="accPriv" style="color:var(--acc)">${t('acc.privacyLink')}</a></p>`);
  $('#accSwitch').onclick=()=>accountSheet(su?'login':'signup');
  $('#accPriv').onclick=e=>{e.preventDefault();modal(`<h2 style="margin:0 0 10px;font-size:20px">${t('acc.privacyLink')}</h2><p style="color:var(--mut);font-size:13px;line-height:1.5;margin:0 0 16px">${t('acc.privacyText')}</p><button class="btn pri full" id="privBack">${t('c.close')}</button>`);$('#privBack').onclick=()=>accountSheet(mode);};
  if(!su)$('#accForgot').onclick=async()=>{
    const em=$('#accEmail').value.trim();if(!/^\S+@\S+\.\S+$/.test(em))return toast(t('acc.e.INVALID_EMAIL'));
    const sent=()=>{toast(t('acc.resetSent'));const f=$('#accForgot');if(f&&!$('#accSpam'))f.insertAdjacentHTML('afterend',`<p id="accSpam" style="font-size:12px;color:var(--acc);margin:8px 2px 0">${t('acc.spam')}</p>`);};
    try{await fbResetPassword(em);sent();}catch(e){if(e.code==='EMAIL_NOT_FOUND')sent();else toast(fbErrText(e));} // non rivela se l'email esiste
  };
  $('#accForm').onsubmit=async ev=>{
    ev.preventDefault();
    const em=$('#accEmail').value.trim(),pw=$('#accPass').value,btn=$('#accGo');
    if(!/^\S+@\S+\.\S+$/.test(em))return toast(t('acc.e.INVALID_EMAIL'));
    if(su&&pw.length<8)return toast(t('acc.e.WEAK_PASSWORD'));
    if(!pw)return toast(t('acc.e.INVALID_LOGIN_CREDENTIALS'));
    btn.disabled=true;btn.textContent=t('acc.checking');
    try{
      if(su)await fbSignUp(em,pw);else await fbSignIn(em,pw);
      try{await fbCheckLicense();}catch(_){}
      applyLicState();closeModal(true);renderMatchView();
      toast(LIC.unlocked?t('lic.activated'):t('acc.signedIn'));
      if(su||!acctLicValid())accountInfoSheet();
    }catch(e){btn.disabled=false;btn.textContent=su?t('acc.signup'):t('acc.login');toast(fbErrText(e));}
  };
  setTimeout(()=>{const i=$('#accEmail');if(i)i.focus();},150);
}
const otherDev=()=>!!(ACCT&&ACCT.lic&&!isGold(ACCT.lic)&&ACCT.dev&&!ACCT.dev.ok&&!(ACCT.lic.exp&&ACCT.lic.exp<Date.now()));
function devBlockHtml(){
  if(!ACCT||!ACCT.lic)return '';
  if(otherDev()){
    const when=(ACCT.dev.at||0)+DEV_MOVE_DAYS*DAY;
    return when<=Date.now()
      ?`<button class="btn pri full" id="accMove" style="margin-bottom:8px">${t('acc.moveHere')}</button>`
      :`<p style="margin:0 0 14px;font-size:13px;color:var(--mut)">${t('acc.moveWait',{d:fmtDay(when)})}</p>`;
  }
  return `<p style="margin:0 0 14px;font-size:12px;color:var(--mut2);line-height:1.4">${isGold(ACCT.lic)?t('acc.goldNote'):t('acc.devNote')}</p>`;
}
function accountInfoSheet(){
  if(!ACCT)return accountSheet();
  const ok=acctLicValid();
  modal(`<h2 style="margin:0 0 6px;font-size:22px">👤 ${t('acc.title')}</h2>
    <p style="margin:0 0 4px;font-weight:700;word-break:break-all">${esc(ACCT.email)}</p>
    <p style="margin:0 0 6px;font-size:14px;color:${ok?'var(--good)':'var(--mut)'}">${esc(acctStatusText())}</p>
    ${ACCT.checkedAt?`<p style="margin:0 0 14px;font-size:12px;color:var(--mut2)">${t('acc.lastCheck',{d:fmtDay(ACCT.checkedAt)})}</p>`:''}
    ${ok||(ACCT.lic&&!(ACCT.lic.exp&&ACCT.lic.exp<Date.now()))?'':`<p style="margin:0 0 14px;font-size:13px;color:var(--mut)">${t('acc.created')}</p>
      <button class="btn pri full" id="accBuy" style="margin-bottom:8px">${t('buy.btn',{price:BUY_PRICE})}</button>${mailBtn('0')}<div style="height:8px"></div>`}
    ${devBlockHtml()}
    <button class="btn ${otherDev()?'gho':'pri'} full" id="accCheck">${t('acc.check')}</button>
    <button class="btn gho full" id="accOut" style="margin-top:8px">${t('acc.logout')}</button>
    <button class="btn gho full" id="accClose" style="margin-top:8px">${t('c.close')}</button>`);
  $('#accClose').onclick=()=>closeModal();
  const ab2=$('#accBuy');if(ab2)ab2.onclick=()=>buySheet();
  const mv=$('#accMove');if(mv)mv.onclick=async()=>{
    if(!await confirmSheet(t('acc.moveQ'),t('acc.moveMsg',{n:DEV_MOVE_DAYS}),t('acc.moveBtn'),false))return accountInfoSheet();
    try{await moveLicenseHere();toast(t('acc.moved'));}
    catch(e){toast(e.code==='MOVE_DENIED'?t('acc.moveWait',{d:fmtDay(((ACCT.dev&&ACCT.dev.at)||Date.now())+DEV_MOVE_DAYS*DAY)}):fbErrText(e));}
    applyLicState();renderMatchView();accountInfoSheet();
  };
  $('#accCheck').onclick=async()=>{const b=$('#accCheck');b.disabled=true;b.textContent=t('acc.checking');
    try{await fbCheckLicense();}catch(e){toast(fbErrText(e));}
    applyLicState();renderMatchView();accountInfoSheet();};
  $('#accOut').onclick=async()=>{
    if(!await confirmSheet(t('acc.logoutQ'),t('acc.logoutMsg'),t('acc.logout'),false))return accountInfoSheet();
    ACCT=null;await saveAcct();applyLicState();renderMatchView();toast(t('acc.logout')+' ✓');
  };
}
const canNewTeam=()=>LIC.unlocked||S.teams.length<DEMO_MAX_TEAMS;
const canNewMatch=()=>LIC.unlocked||LIC.made<DEMO_MAX_MATCHES;
// link di pagamento con email e UID dell'account: nel pannello Stripe il pagamento mostra chi attivare
function buyUrl(){
  const q=new URLSearchParams();
  if(ACCT){q.set('prefilled_email',ACCT.email);q.set('client_reference_id',ACCT.uid);}
  q.set('locale',LANG);
  return BUY_URL+'?'+q.toString();
}
function buySheet(){
  const step=(n,txt,done)=>`<div style="display:flex;flex-wrap:nowrap;gap:10px;align-items:flex-start;margin:0 0 10px">
    <span style="flex:none;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;background:${done?'var(--good)':'var(--acc)'};color:#fff">${done?'✓':n}</span>
    <span style="flex:1;min-width:0;font-size:14px;line-height:1.4;padding-top:3px;${done?'color:var(--mut)':''}">${txt}</span></div>`;
  modal(`<h2 style="margin:0 0 6px;font-size:22px">🛒 ${t('buy.title')} · ${BUY_PRICE}</h2>
    <p style="color:var(--mut);margin:0 0 14px;font-size:14px;line-height:1.4">${t('buy.what',{d:fmtDay(BUY_UNTIL)})}</p>
    ${step(1,ACCT?esc(ACCT.email):t('buy.s1'),!!ACCT)}
    ${step(2,t('buy.s2',{price:BUY_PRICE}),false)}
    ${step(3,t('buy.s3'),false)}
    ${ACCT?`<button class="btn pri full" id="buyPay" style="margin-top:6px">${t('buy.pay',{price:BUY_PRICE})}</button>
      <p style="color:var(--mut2);font-size:12px;margin:8px 2px 0">${t('buy.note')}</p>`
      :`<button class="btn pri full" id="buyAcc" style="margin-top:6px">${t('buy.createAcc')}</button>`}
    <a class="btn gho full" href="${CONTACT_URL}" target="_blank" rel="noopener" style="margin-top:8px;text-align:center;text-decoration:none">${t('lic.contact')}</a>
    ${mailBtn()}
    <button class="btn gho full" id="buyClose" style="margin-top:8px">${t('c.close')}</button>`);
  $('#buyClose').onclick=()=>closeModal();
  const ba=$('#buyAcc');if(ba)ba.onclick=()=>accountSheet('signup');
  const bp=$('#buyPay');if(bp)bp.onclick=()=>{
    const w=window.open(buyUrl(),'_blank','noopener');
    if(!w)location.href=buyUrl(); // finestra bloccata: apre nella stessa scheda
    else toast(t('buy.opened'));
  };
}
function licBadgeHtml(){
  const accBtn=`<button class="btn gho full" id="accBtn" style="margin-top:8px">${ACCT?'👤 '+esc(ACCT.email):t('acc.loginBtn')}</button>`;
  if(LIC.unlocked)return `<div style="text-align:center;color:var(--mut2);font-size:12px;margin:18px 0 4px">${acctLicValid()?esc(acctStatusText()):t('lic.full')}</div>${ACCT?accBtn:''}`;
  const left=Math.max(0,DEMO_MAX_MATCHES-LIC.made);
  return `<div class="card" style="margin-top:18px;text-align:center">
    <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--mut);font-weight:700">${t('lic.demo')}</div>
    <div style="margin:6px 0 12px;font-size:14px">${t('lic.left',{n:`<b>${left}</b>`,max:DEMO_MAX_MATCHES})}</div>
    <button class="btn pri full" id="buyBtn" style="margin-bottom:8px">${t('buy.btn',{price:BUY_PRICE})}</button>
    <button class="btn gho full" id="unlockBtn">${t('lic.unlockFull')}</button>${accBtn}
    ${ACCT?`<div style="font-size:12px;color:var(--mut2);margin-top:6px">${esc(acctStatusText())}</div>`:''}</div>`;
}
function limitSheet(why){
  modal(`<h2 style="margin:0 0 8px;font-size:22px">${t('lic.demo')}</h2>
    <p style="color:var(--mut);margin:0 0 14px;font-size:14px;line-height:1.4">${esc(why)} ${t('lic.contactTxt')}</p>
    <button class="btn pri full" id="limBuy" style="margin-bottom:14px">${t('buy.btn',{price:BUY_PRICE})}</button>
    <label class="fld">${t('lic.code')}</label>
    <input class="inp" id="unlockCode" placeholder="VBS-XXXX-XXXX" autocapitalize="characters" autocomplete="off" spellcheck="false">
    <button class="btn gho full" id="unlockOk" style="margin-top:12px">${t('lic.unlock')}</button>
    <button class="btn gho full" id="unlockAcc" style="margin-top:8px">${ACCT?'👤 '+esc(ACCT.email):t('acc.loginBtn')}</button>
    <a class="btn gho full" href="${CONTACT_URL}" target="_blank" rel="noopener" style="margin-top:8px;text-align:center;text-decoration:none">${t('lic.contact')}</a>
    ${mailBtn()}
    <button class="btn gho full" id="unlockNo" style="margin-top:8px">${t('c.close')}</button>
    <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line);text-align:center">
      <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--mut);font-weight:700">${t('lic.devId')}</div>
      <div class="row" style="justify-content:center;align-items:center;gap:10px;margin:6px 0">
        <b id="devIdTxt" style="font-size:22px;letter-spacing:2px;font-family:monospace;user-select:all">${fmtDevId(DEVICE_ID)}</b>
        <button class="btn sm gho" id="devIdCopy">${t('lic.copy')}</button></div>
      <div style="font-size:12px;color:var(--mut2)">${t('lic.devHint')}</div></div>`);
  $('#unlockNo').onclick=()=>closeModal();
  $('#unlockAcc').onclick=()=>accountSheet();
  $('#limBuy').onclick=()=>buySheet();
  $('#devIdCopy').onclick=async()=>{try{await navigator.clipboard.writeText(fmtDevId(DEVICE_ID));toast(t('lic.copied'));}catch(_){const r=document.createRange();r.selectNodeContents($('#devIdTxt'));const sl=getSelection();sl.removeAllRanges();sl.addRange(r);}};
  $('#unlockOk').onclick=async()=>{
    const c=$('#unlockCode').value;if(!normCode(c))return toast(t('lic.enterCode'));
    let ok=false;try{ok=await isValidCode(c);}catch(_){return toast(t('lic.noHttps'));}
    if(!ok)return toast(t('lic.invalid'));
    LIC.code=normCode(c);LIC.byCode=true;applyLicState();await saveLic();
    closeModal();renderMatchView();toast(t('lic.activated'));
  };
}
