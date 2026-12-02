// dev-only: play the beekeeper side on autopilot to check the numbers.
// Start from a colony state (e.g. window.__simG from runSim2) and run days of keeper play.
window.runKeeper=function(g,opts){
    opts=opts||{};
    const st={toast:window.toast,showChoice:window.showChoice,save:window.save,renderAll:window.renderAll,ovShow:window.ovShow,flashSeason:window.flashSeason,S:window._S,st:window.setTimeout};
    window.toast=()=>{};window.showChoice=o=>{o.a.fn();};window.save=()=>{};window.renderAll=()=>{};window.ovShow=()=>{};window.flashSeason=()=>{};window._S=null;
    const saveG=G;G=g;const log=[];
    if(!G.kp){G._kDue=true;const sv=window.setView;window.setView=()=>{};keeperArrive();window.setView=sv;G.kp.name='Sim';}
    const k=G.kp;let pulls=0,lastS=G.season;
    try{
    for(let d=0;d<(opts.days||100);d++){
        G.hives.slice().forEach(h=>withHive(h,()=>{
            manageHive({deepen:true,proc:opts.proc||'full'});
            if(G.season==='Winter')return;
            const free=k.st.d+k.st.l1+k.st.l2+k.st.u;
            for(let i=G.sup.length-1;i>=0;i--)if(supFull(G.sup[i])&&pullSuper(i))pulls++;
            while(G.sup.length<MAX_SUP&&boxesStored()){const t=k.st.l2?'l2':k.st.l1?'l1':k.st.d?'d':'u';putSuper(t);}
        }));
        // buy jars when low, sell bulk when the tank is filling, keep some for jars
        if(k.st.pint<20&&k.money>100)buySupply('pint',60);
        if(k.st.quart<10&&k.money>100)buySupply('quart',12);
        const tank=allTankHoney(),cap=Object.values(k.fl.c).filter(c=>c.k==='tank').reduce((a,c)=>a+tankCap(c),0);
        if(tank>cap*0.8)sellCoop(tank-cap*0.5);
        if(opts.stall&&!k.stall&&k.money>200)k.stall=true;
        if(opts.hire&&k.money>2000&&k.ws.length<1&&!k.debt){hire();k.ws[0].at=Object.keys(k.fl.c).find(n=>k.fl.c[n].k==='ext');}
        if(opts.mill&&k.money>3000&&!k.debt){const fk=Object.keys(G.tiles).find(n=>canMill(n));if(fk&&buildMill(fk)){hire();k.ws[k.ws.length-1].at='mill:'+fk;}}
        if(opts.mill&&k.money>4000){k.set.cut=false;}
        tick();
        if(G.season!==lastS){log.push(`Y${G.year} ${lastS}: $${Math.round(k.money)} in ${Math.round(k.yr.in)} pulls ${pulls} jarsSold ${k.jarsSold} waiting ${k.st.full.length} tank ${Math.round(allTankHoney())} wax ${k.st.wax.toFixed(1)} boxes u${k.st.u}/d${k.st.d}/1:${k.st.l1}/2:${k.st.l2} supers ${G.hives.map(h=>h.sup.map(s=>supLevelName(s)+':'+Math.round(s.honey)).join(',')).join(' | ')}`);lastS=G.season;}
    }}finally{
        Object.assign(window,{toast:st.toast,showChoice:st.showChoice,save:st.save,renderAll:st.renderAll,ovShow:st.ovShow,flashSeason:st.flashSeason,_S:st.S});
        window.__kG=G;G=saveG;
    }
    return log;
};
'ksim loaded'
