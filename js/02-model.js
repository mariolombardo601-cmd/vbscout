'use strict';
/* VBScout · model */
// ---------- volleyball model ----------
// pt: a chi va il punto se l'azione è terminale ('us' | 'opp' | null = scambio continua)
const FUNDAMENTALS = {
  battuta:   {label:'Battuta',  short:'B', outcomes:[
    {k:'#',lbl:'Ace',          cls:'g', w:2,  pt:'us'},
    {k:'+',lbl:'Positiva',     cls:'p', w:1,  pt:null},
    {k:'-',lbl:'In campo',     cls:'n', w:0,  pt:null},
    {k:'=',lbl:'Errore',       cls:'b', w:-2, pt:'opp'}]},
  ricezione: {label:'Ricezione',short:'R', outcomes:[
    {k:'#',lbl:'Perfetta',     cls:'g', w:2,  pt:null},
    {k:'+',lbl:'Positiva',     cls:'p', w:1,  pt:null},
    {k:'-',lbl:'Negativa',     cls:'n', w:0,  pt:null},
    {k:'/',lbl:'Freeball',     cls:'b', w:-1, pt:null},    // ricezione che manda una freeball di là: lo scambio continua
    {k:'=',lbl:'Errore',       cls:'b', w:-2, pt:'opp'}]},
  attacco:   {label:'Attacco',  short:'A', outcomes:[
    {k:'#',lbl:'Punto',        cls:'g', w:2,  pt:'us'},
    {k:'+',lbl:'Positivo',     cls:'p', w:1,  pt:null},
    {k:'-',lbl:'Difeso',       cls:'n', w:0,  pt:null},
    {k:'v',lbl:'Tocco muro',   cls:'n', w:0,  pt:null},    // tocca il muro ma resta in gioco
    {k:'/',lbl:'Murato',       cls:'b', w:-1, pt:'opp'},
    {k:'=',lbl:'Errore',       cls:'b', w:-2, pt:'opp'}]},
  difesa:    {label:'Difesa',   short:'D', outcomes:[
    {k:'#',lbl:'Perfetta',     cls:'g', w:2,  pt:null},
    {k:'+',lbl:'Positiva',     cls:'p', w:1,  pt:null},
    {k:'-',lbl:'Parziale',     cls:'n', w:0,  pt:null},
    {k:'=',lbl:'Errore',       cls:'b', w:-2, pt:'opp'}]},
  muro:      {label:'Muro',     short:'M', outcomes:[
    {k:'#',lbl:'Punto',        cls:'g', w:2,  pt:'us'},
    {k:'+',lbl:'Tocco fav.',   cls:'p', w:1,  pt:null},    // resta dalla nostra parte → difendiamo
    {k:'-',lbl:'Tocco sfav.',  cls:'n', w:0,  pt:null},    // torna a loro → continuano l'attacco
    {k:'=',lbl:'Errore',       cls:'b', w:-2, pt:'opp'}]},
  alzata:    {label:'Alzata',   short:'P', outcomes:[
    {k:'#',lbl:'Perfetta',     cls:'g', w:2,  pt:null},
    {k:'+',lbl:'Buona',        cls:'p', w:1,  pt:null},
    {k:'-',lbl:'Scarsa',       cls:'n', w:0,  pt:null},
    {k:'=',lbl:'Errore',       cls:'b', w:-2, pt:'opp'}]},
};
const SET_CALLS = ['Posto 4','Primo tempo','Sette','Posto 2','Pipe','Seconda linea'];
// sottotipi opzionali, scelti dopo l'esito (salvati su azione.serveType / azione.attackType)
const SUBTYPES = {
  battuta:{field:'serveType', title:'Tipo battuta', list:[
    {k:'float',      ico:'🏐', lbl:'Float'},
    {k:'saltofloat', ico:'💨', lbl:'Salto-float'},
    {k:'salto',      ico:'⚡', lbl:'Salto'},
    {k:'corsa',      ico:'🤾', lbl:'Corsa'}]},
  attacco:{field:'attackType', title:'Tipo attacco', list:[
    {k:'attacco',    ico:'💥', lbl:'Attacco'},
    {k:'pallonetto', ico:'🤏', lbl:'Pallonetto'},
    {k:'primotempo', ico:'⚡', lbl:'Primo tempo'},
    {k:'pipe',       ico:'🔄', lbl:'Pipe'}]},
};
// etichette tradotte al volo (getter): FUNDAMENTALS[k].label, outcome.lbl, SUBTYPES[f].title, tipo.lbl
for(const f in FUNDAMENTALS){
  const F=FUNDAMENTALS[f];
  Object.defineProperty(F,'label',{get:()=>t('f.'+f),enumerable:true});
  F.outcomes.forEach(o=>Object.defineProperty(o,'lbl',{get:()=>t('o.'+f+'.'+o.k),enumerable:true}));
}
for(const f in SUBTYPES){
  const st=SUBTYPES[f];
  Object.defineProperty(st,'title',{get:()=>t('stype.'+f),enumerable:true});
  st.list.forEach(x=>Object.defineProperty(x,'lbl',{get:()=>t('stype.'+f+'.'+x.k),enumerable:true}));
}
function subtypeOf(a){
  for(const f in SUBTYPES){const st=SUBTYPES[f];if(a.fund===f&&a[st.field])return st.list.find(x=>x.k===a[st.field])||null;}
  return null;
}

const FUND_KEYS = Object.keys(FUNDAMENTALS);
const OUTCOME_COLOR = {g:'#23d3b3',p:'#7bd86b',n:'#ffb43d',b:'#ff4d5e'};   // colori vivi per canvas (campo, mappe)
const OUTCOME_VAR = {g:'var(--good)',p:'var(--pos)',n:'var(--neg)',b:'var(--bad)'}; // testi nell'interfaccia: seguono il tema
