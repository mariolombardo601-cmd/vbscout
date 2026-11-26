'use strict';
/* VBScout · data */
// =========================================================
//  TEAMS
// =========================================================
async function loadAll(){
  S.teams=await getAll('teams');
  S.players=await getAll('players');
  S.matches=await getAll('matches');
  await fixDecidedMatches();
  const meta=await getOne('meta','state')||{};
  S.currentTeam=S.teams.find(t=>t.id===meta.currentTeam)||S.teams[0]||null;
  S.currentMatch=S.matches.find(m=>m.id===meta.currentMatch)||null;
}
// Partite giocate prima della chiusura automatica: già decise (3 set vinti, o 2 nel meglio dei 3)
// ma mai segnate come concluse, spesso con un set vuoto in più. Le segna concluse e torna
// sull'ultimo set giocato. Non tocca quelle riaperte a mano (m.reopened) né i set fissi.
async function fixDecidedMatches(){
  for(const m of S.matches){
    if(m.finished||m.reopened||!Array.isArray(m.sets)||matchFormat(m).type==='fixed')continue;
    let last=-1;m.sets.forEach((x,i)=>{if((x.us||0)+(x.them||0)>0)last=i;});
    if(last<0||!matchOverAfter(m,last))continue;
    m.finished=true;m.curSet=last;
    await put('matches',m);
  }
}
async function saveState(){await put('meta',{k:'state',currentTeam:S.currentTeam?.id,currentMatch:S.currentMatch?.id});}
