// dev-only simulation harness (not part of the shipped game). Load in the console: await (await fetch('dev/sim.js')).text() |> eval
window.freeBees=function(n){let g=0;while(idle()<n&&foragerTotal()>0&&g++<500){let bk=null,bn=0;for(const[k,v]of Object.entries(G.fa))if(v>bn){bn=v;bk=k;}if(!bk)break;if(--G.fa[bk]<=0)delete G.fa[bk];}};
window.manageHive=function(opts,onSplit){
      const bump=(k,t)=>{const want=Math.max(0,t-G[k]);if(!want)return;freeBees(want);const n=Math.min(want,idle());G[k]+=n;};
      const e=econ();
      const A=jobAuto;
      const need=Math.min(Math.max(3,Math.ceil((LAY[effMode()]*6+4)/4)+1),Math.max(3,Math.ceil(G.bees*0.2)));if(!A('nurses')&&G.nurses<need)bump('nurses',need);
      const pn=opts.proc==='full'?Math.min(Math.ceil((e.nectarIn+G.nectar*0.5)/PROC_RATE)+1,Math.ceil(G.bees*0.3)):Math.min(14,Math.ceil(e.nectarIn/PROC_RATE)+1,Math.max(2,Math.ceil(G.bees*0.1)));if(!A('processors')){if(G.processors<pn)bump('processors',pn);if(G.processors>pn+3)G.processors=pn+3;}
      if(!A('guards')&&G.year>=2&&G.guards<guardsNeeded())bump('guards',guardsNeeded());
      const wantB=G.bees>60?Math.min(8,Math.ceil(G.bees/50)):2;if(!A('builders')&&G.builders<wantB)bump('builders',wantB);
      if(!owns('a_deep')&&opts.deepen&&G.bees>150&&!G.deepen&&(G.combLvl||0)<3&&G.season!=='Winter')G.deepen=true;
      if(opts.buy!==false)UPG.forEach(u=>{if(upOpen(u)&&!owns(u.id))buyUp(u.id,true);});
      if(owns('qmodes')&&opts.q&&G.qMode!=='auto')G.qMode=opts.q;
      if(owns('poll')&&G.season!=='Winter'){const dz=Object.keys(G.tiles).filter(k=>G.tiles[k].type==='DEAD_ZONE'&&inRange(G.tiles[k]));let want=Math.floor(G.bees*0.1);let have=pollTotal();dz.forEach(k=>{if(have>=want)return;const n=Math.min(want-have,idle(),10-(G.pa[k]||0));if(n>0){G.pa[k]=(G.pa[k]||0)+n;have+=n;}});}
      if(G.season!=='Winter'&&G.trips.length<2&&idle()>=6){const ks=Object.keys(G.fog).filter(k=>scoutable(k)&&!tripOf(k)).sort((a,b)=>hiveDist(G.fog[a])-hiveDist(G.fog[b]));if(ks[0])sendTrip(ks[0],4);}
      if(!jobAuto('foragers')&&G.day%10===0&&G.season!=='Winter'){G.fa={};}   // a player re-picks fields as the bloom moves
      if(idle()>0&&G.season!=='Winter'&&!jobAuto('foragers'))ACT.autoforage();
      const eager=opts.split&&G.bees>=opts.split&&G.hives.length<(opts.maxHives||3);
      if(G.swarm>=70||eager||(opts.splitFull!==false&&canSplit().ok)){   // a player splits as soon as the hive is Full
        if(canSplit().ok){const ks=Object.keys(G.tiles).filter(k=>!siteError(k)).sort((a,b)=>G.tiles[b].stage-G.tiles[a].stage);if(ks[0]){doSplit(ks[0]);onSplit&&onSplit();}}
        else if(G.swarm>=70&&G.honey>20*LBS)prepSwarm();
      }
};
window.runSim2=function(opts){
  opts=opts||{};
  const st={toast:window.toast,showChoice:window.showChoice,save:window.save,renderAll:window.renderAll,ovShow:window.ovShow,flashSeason:window.flashSeason,S:window._S};
  window.toast=()=>{};window.showChoice=o=>{o.a.fn();};window.save=()=>{};window.renderAll=()=>{};window.ovShow=()=>{};window.flashSeason=()=>{};window._S=null;
  const saveG=G;G=newState();G._colonyName='sim';
  const log=[];let lastSeason=G.season;let splits=0;
  const bump=(k,t)=>{const want=Math.max(0,t-G[k]);if(!want)return;freeBees(want);const n=Math.min(want,idle());G[k]+=n;};
  try{
  for(let d=0;d<(opts.days||800);d++){
    G.hives.slice().forEach(h=>withHive(h,()=>{manageHive(opts,()=>splits++);}));
    tick();
    if(!G.hives.length||document.getElementById('ov-g').classList.contains('show')){log.push({dead:true,day:d,year:G.year});break;}
    if(G.season!==lastSeason){
      if(G.season==='Winter'||G.season==='Spring'){log.push({y:G.year,s:G.season,tot:totalBees(),hives:G.hives.map(h=>withHive(h,()=>({b:h.bees,h:Math.round(h.honey),c:Math.round(capacity()),cells:Object.keys(h.comb).length,brood:broodStats().total,mode:h.qMode,ups:Object.keys(G.up).length,fr:foragerTotal(),need:winterNeed(),sw:Math.round(h.swarm)}))),rest:Math.round(restorationPct())});}
      lastSeason=G.season;
    }
  }}finally{
    window.toast=st.toast;window.showChoice=st.showChoice;window.save=st.save;window.renderAll=st.renderAll;window.ovShow=st.ovShow;window.flashSeason=st.flashSeason;window._S=st.S;
    window.__simG=G;G=saveG;_newQ=[];
  }
  return {log,splits};
};
window.fmt=r=>JSON.stringify({splits:r.splits,log:r.log.filter(x=>x.s==='Winter'||x.dead).map(x=>x.dead?x:`y${x.y} tot${x.tot} rest${x.rest}% `+x.hives.map(h=>`[${h.b}b ${h.h}/${h.c}lb need${h.need} ${h.cells}c br${h.brood} ${h.mode} up${h.ups} fr${h.fr} sw${h.sw}]`).join(' '))});
'sim loaded'
