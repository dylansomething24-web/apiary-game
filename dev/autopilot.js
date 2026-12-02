// dev-only: a steady, sensible player for the harness. Plays every hive on every map (dev/sim.js manageHive),
// then the beekeeper side once Rowan arrives (supers, jars, the co-op, hires, the yard limit), and sends
// hives out to an outyard when home is full. It is not a perfect player; it's a fair one.
//   __autoDay(opts) → plays one day's decisions (call before tick())
window.__autoDay=function(opts){
    opts=opts||{};
    G.maps.forEach((m,mi)=>withMap(mi,()=>G.hives.slice().forEach(h=>withHive(h,()=>{
        manageHive({deepen:true,proc:'full',buy:opts.buy});
        // a hungry hive stops drawing comb (wax costs honey) and sends the builders out to forage
        if(G.honey<5&&G.season!=='Winter'&&G.builders>0&&!jobAuto('builders')){G.builders=0;G.deepen=false;if(!jobAuto('foragers'))ACT.autoforage();}
        // spring: a queen held back last fall goes back to her normal pace
        if(G.season==='Spring'&&G.qMode==='conserve'&&!owns('a_queen'))G.qMode='normal';
        // fall, short of the winter stores: brace. Lay less, stop building, everyone forages (what the warnings tell a player)
        if(G.season==='Fall'&&G.honey<winterNeed()*1.3){
            if(owns('qmodes')&&!owns('a_queen')&&G.qMode!=='auto')G.qMode='conserve';
            // ...unless the comb is what's full: then builders draw storage so the nectar has somewhere to go
            const full=(G.honey+G.nectar)/Math.max(1,capacity())>0.85;
            if(!jobAuto('builders')&&!full){G.builders=0;}G.deepen=false;
            if(full&&!jobAuto('builders')&&G.honey>20&&G.builders<4){freeBees(4);G.builders=Math.min(4,G.builders+idle());}
            if(!jobAuto('foragers')&&idle()>0)ACT.autoforage();
        }
    }))));
    const k=G.kp;if(!k)return;
    withMap(0,()=>{
        G.hives.slice().forEach(h=>withHive(h,()=>{
            if(G.season==='Winter')return;
            for(let i=G.sup.length-1;i>=0;i--)if(supFull(G.sup[i]))pullSuper(i);
            while(G.sup.length<MAX_SUP&&boxesStored()){const t=k.st.l2?'l2':k.st.l1?'l1':k.st.d?'d':'u';putSuper(t);}
        }));
        if(k.st.pint<20&&k.money>100)buySupply('pint',60);
        if(k.st.quart<10&&k.money>100)buySupply('quart',12);
        const tank=allTankHoney(),cap=Object.values(k.fl.c).filter(c=>c.k==='tank').reduce((a,c)=>a+tankCap(c),0);
        if(tank>cap*0.8)sellCoop(tank-cap*0.5);
        if(!k.stall&&k.money>200)k.stall=true;
        if(k.money>2000&&k.ws.length<1&&!k.debt){hire();const w=k.ws[k.ws.length-1];if(w)w.at=Object.keys(k.fl.c).find(n=>k.fl.c[n].k==='ext');}
        // raise the yard limit when it's open, keeping a cushion for the year's running costs
        const c=capNext();if(c.open&&k.money>800)capPayIn(Math.min(k.money-500,c.price-c.paid));
    });
    // send a hive out when an outyard has room and home has more than one
    if(opts.send!==false&&G.season!=='Winter'&&G.maps.length>1&&!G.placing){
        G.maps.forEach((m,to)=>{
            if(to===0||mapLoad(to)>=mapCap(to))return;
            const home=G.maps[0];if(home.hives.length<2)return;
            const h=home.hives.slice().sort((a,b)=>b.bees-a.bees)[0];
            withMap(0,()=>{if(sendError(h,to))return;G.placing={mode:'send',hid:h.id,from:0,to};});
            if(!G.placing)return;
            const pv=G.mi;G.mi=to;
            const ks=Object.keys(G.tiles).filter(kk=>!placeError(kk)).sort((a,b)=>kdist(a)-kdist(b));
            if(ks[0])doPlace(ks[0]);else G.placing=false;
            G.mi=pv;
        });
    }
};
