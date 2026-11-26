'use strict';
/* VBScout · app */
// =========================================================
//  SERVICE WORKER (PWA) — percorso relativo, scope automatico
// =========================================================
if('serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js').then(reg=>{
      // se trova una nuova versione, la attiva e ricarica una volta
      reg.addEventListener('updatefound',()=>{
        const nw=reg.installing;
        nw&&nw.addEventListener('statechange',()=>{
          if(nw.state==='installed'&&navigator.serviceWorker.controller){
            nw.postMessage('skipWaiting');
          }
        });
      });
    }).catch(()=>{});
    // B6: nessun reload automatico (rischio di perdere video/selezioni a metà partita).
    // Si mostra un banner non bloccante e si ricarica solo su tap dell'utente.
    // Al primo avvio (nessun controller precedente) non c'è nulla da aggiornare.
    const hadController=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{
      if(!hadController||$('#updBanner'))return;
      const b=document.createElement('button');
      b.id='updBanner';b.className='upd-banner';b.type='button';
      b.textContent=t('upd.banner');
      b.onclick=()=>window.location.reload();
      document.body.appendChild(b);
    });
  });
}

// =========================================================
//  IMPOSTAZIONI (⚙️ nella barra in alto): tema + lingua
// =========================================================
function settingsSheet(again){
  const mode=themeMode();
  modal(`<h2 style="margin:0 0 16px;font-size:22px">⚙️ ${t('set.title')}</h2>
    <div class="setgrp"><label class="fld">${t('set.theme')}</label>
      <div class="seg" id="themeSeg" role="radiogroup" aria-label="${t('set.theme')}">
        ${THEMES.map(m=>`<button type="button" role="radio" data-theme-mode="${m}" class="${mode===m?'on':''}" aria-checked="${mode===m}">${t('set.theme.'+m)}</button>`).join('')}
      </div>
      <p style="color:var(--mut2);font-size:12px;margin:6px 2px 0">${t('set.themeNote')}</p></div>
    <div class="setgrp"><label class="fld">${t('set.lang')}</label>
      <div class="langgrid" id="langGrid" role="radiogroup" aria-label="${t('set.lang')}">
        ${LANGS.map(l=>`<button type="button" role="radio" data-lang="${l}" lang="${l}" class="${LANG===l?'on':''}" aria-checked="${LANG===l}"><b>${l.toUpperCase()}</b>${LANG_NAMES[l]}</button>`).join('')}
      </div></div>
    <div class="setgrp"><label class="fld">${t('acc.title')}</label>
      <button class="btn gho full" id="setAcc">${ACCT?'👤 '+esc(ACCT.email):t('acc.loginBtn')}</button>
      ${ACCT?`<p style="color:var(--mut2);font-size:12px;margin:6px 2px 0">${esc(acctStatusText())}</p>`:''}</div>
    <button class="btn pri full" id="setClose">${t('c.done')}</button>`);
  $('#setAcc').onclick=()=>accountSheet();
  if(again){const sh=$('#modalRoot .sheet');if(sh)sh.style.animation='none';} // ridisegno dopo una scelta: niente animazione
  $$('#themeSeg [data-theme-mode]').forEach(b=>b.onclick=()=>{setTheme(b.dataset.themeMode);settingsSheet(true);});
  $$('#langGrid [data-lang]').forEach(b=>b.onclick=()=>{setLang(b.dataset.lang);settingsSheet(true);});
  $('#setClose').onclick=()=>closeModal();
}
$('#settingsBtn').onclick=settingsSheet;
window.setLang=setLang;window.setTheme=setTheme;window.t=t; // utili anche da console / script (es. video promozionali)

// =========================================================
//  BOOT
// =========================================================
document.title=t('app.title');
applyI18n(document);
(async function(){
  // chiede al browser di non cancellare i dati (IndexedDB) quando serve spazio o dopo inattività (Safari)
  try{if(navigator.storage&&navigator.storage.persist&&!(await navigator.storage.persisted()))await navigator.storage.persist();}catch(_){}
  await openDB();
  await loadAll();
  await loadDeviceId();
  await loadAcct();
  await loadLic();
  try{S.lastBackup=((await getOne('meta','bk'))||{}).at||0;}catch(_){S.lastBackup=0;}
  renderCtx();
  renderMatchView();
  fixNavPad();
  if(navigator.onLine!==false)refreshAcctLicense(false); // verifica licenza in background (mai bloccante)
  // ritorno da Stripe dopo il pagamento (Payment Link → reindirizza a …/?pagato=1)
  try{
    const qs=new URLSearchParams(location.search);
    if(qs.get('pagato')==='1'){
      history.replaceState(null,'',location.pathname+location.hash); // toglie il parametro: niente messaggio ripetuto
      modal(`<h2 style="margin:0 0 8px;font-size:22px">${t('paid.title')}</h2>
        <p style="color:var(--mut);margin:0 0 10px;font-size:14px;line-height:1.45">${t('paid.msg')}</p>
        <p style="color:var(--mut2);margin:0 0 16px;font-size:12px;line-height:1.4">${t('paid.otherApp')}</p>
        <button class="btn pri full" id="paidOk">${t('c.close')}</button>${mailBtn()}`);
      $('#paidOk').onclick=()=>closeModal();
      if(ACCT)refreshAcctLicense(true);
    }
  }catch(_){}
})();
