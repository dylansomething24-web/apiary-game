// dev-only: a steady, sensible player for the harness. Plays every hive (dev/sim.js manageHive), then
// Rowan's side (Version 2, B27-B29): salvage, the radio, boxes and frames, deep boxes, feeding when warned,
// rough comb before the harvest opens, the Honey House, then supers, jars, the co-op and the yard limit.
// It is not a perfect player; it's a fair one.
//   __autoDay(opts) → plays one day's decisions (call before tick())
window.__autoDay=function(opts){
    opts=opts||{};
    const k=G.kp;
    G.maps.forEach((m,mi)=>withMap(mi,()=>G.hives.slice().forEach(h=>withHive(h,()=>{
        manageHive({deepen:true,proc:'full',buy:opts.buy});
        // a hungry hive stops drawing comb (wax costs honey) and sends the builders out to forage
        if(G.honey<5*LBS&&G.season!=='Winter'&&G.builders>0&&!jobAuto('builders')){G.builders=0;G.deepen=false;if(!jobAuto('foragers'))ACT.autoforage();}
        // spring: a queen held back last fall goes back to her normal pace
        if(G.season==='Spring'&&G.qMode==='conserve'&&!owns('a_queen'))G.qMode='normal';
        // fall, short of the winter stores: brace. Lay less, stop building, everyone forages (what the warnings tell a player)
        if(G.season==='Fall'&&G.honey<winterNeed()*1.3){
            if(owns('qmodes')&&!owns('a_queen')&&G.qMode!=='auto')G.qMode='conserve';
            const full=(G.honey+G.nectar)/Math.max(1,capacity())>0.85;
            if(!jobAuto('builders')&&!full){G.builders=0;}G.deepen=false;
            if(full&&!jobAuto('builders')&&G.honey>20*LBS&&G.builders<4){freeBees(4);G.builders=Math.min(4,G.builders+idle());}
            if(!jobAuto('foragers')&&idle()>0)ACT.autoforage();
        }
        if(!k)return;
        // a hive out of room gets another deep box (what the swarm warning and the comb card say)
        if(G.season!=='Winter'&&G.deeps<MAX_DEEPS&&G.boxes>0&&Object.keys(G.comb).length>=combMax()-3)addDeep();
        // feeding when warned: in fall for winter, in early spring if the stores run out before the flowers
        if(G.season!=='Winter'&&k.sugar>0){
            // and any time a hive runs out (the starving warning says to feed)
            const starving=G.honey<G.bees*ADULT_COST*2&&!(G.feed>0);
            const short=G.season==='Fall'?springNeed()-G.honey-(G.feed||0):G.season==='Spring'&&G.day<=25?G.bees*ADULT_COST*10-G.honey-(G.feed||0):starving?FEED_LB:0;
            if(short>0)feedHive(Math.min(k.sugar,Math.ceil(short/FEED_LB)));
        }
        if(G.season==='Winter')return;
        // supers go on once the deeps are filling
        if((G.honey+G.nectar)/Math.max(1,capacity())>0.75)while(G.sup.length<MAX_SUP&&boxesStored()){const t=k.st.l2?'l2':k.st.l1?'l1':k.st.d?'d':'u';putSuper(t);}
        for(let i=G.sup.length-1;i>=0;i--){const s=G.sup[i];
            if(harvestOpen()&&s.fr&&supFull(s))pullSuper(i);
            // before the harvest opens, a full super is cut for rough comb, if the hive has its winter honey
            else if(!harvestOpen()&&s.honey>=Math.max(5,supCap(s)*(G.day>=seasonStart("Fall")-10?0.25:0.8))&&G.honey>=winterNeed())cutComb(i);
        }
    }))));
    if(!k)return;
    withMap(0,()=>{
        // ── Rowan's jobs: the radio first, then boxes as they're needed
        if(!k.job&&!k.jq.length){
            const wantDeeps=G.hives.some(h=>h.deeps<MAX_DEEPS)&&G.boxes<2;
            const pick=!k.radio?(jobError('radio')?'salvage':'radio')
                :wantDeeps&&!jobError('deep')?'deep'
                :k.st.boards<12&&!jobError('salvage')?'salvage'
                :harvestOpen()&&k.st.fr<2&&!jobError('frames')?'frames'
                :boxesStored()<2&&!jobError('super')?'super':null;
            if(pick&&!jobError(pick)){const pt=toast;toast=()=>{};try{addJob(pick);}finally{toast=pt;}}
        }
        if(k.radio){
            if(k.comb>=1)sellComb();
            // sugar: enough for the hives that are short, ordered in late summer, fall, or early spring
            const shortGal=G.hives.reduce((a,h)=>a+withHive(h,()=>Math.max(0,Math.ceil((springNeed()-G.honey-(G.feed||0))/FEED_LB))),0);
            const hungry=G.hives.some(h=>h.honey<h.bees*ADULT_COST*2)&&G.season!=='Winter';
            const sugarSoon=hungry||G.season==='Fall'||(G.season==='Summer'&&G.day>=seasonStart('Fall')-15)||(G.season==='Spring'&&G.day<=20);
            if(sugarSoon&&shortGal>k.sugar+k.orders.filter(o=>o.t==='sugar').length*GAL_PER_BUCKET&&k.money>=ORDER.sugar.price)order('sugar',1);
            if(G.boxes<1&&k.money>=ORDER.deep.price+200&&!k.orders.some(o=>o.t==='deep'))order('deep',1);
            if(!k.hh&&hiveCount()>=2&&k.money>=HH_PRICE+150)buyHouse();
        }
        if(!k.hh)return;
        if(k.st.pint<20&&k.money>100)buySupply('pint',60);
        if(k.st.quart<10&&k.money>100)buySupply('quart',12);
        const tank=allTankHoney(),cap=Object.values(k.fl.c).filter(c=>c.k==='tank').reduce((a,c)=>a+tankCap(c),0);
        if(tank>cap*0.8)sellCoop(tank-cap*0.5);
        if(!k.stall&&k.money>200)k.stall=true;
        if(k.money>2000&&k.ws.length<1&&!k.debt){hire();const w=k.ws[k.ws.length-1];if(w)w.at=Object.keys(k.fl.c).find(n=>k.fl.c[n].k==='ext');}
    });
    // raise the yard limit when it's open, keeping a cushion for sugar and boxes
    withMap(0,()=>{const c=capNext();
        // saving for the Honey House once it can be bought: room is only bought if it's needed for the 3 hives the harvest needs
        const saving=!k.hh&&lvl()>=8&&hiveCount()>=2&&!(hiveCount()>=homeCap()&&hiveCount()<HARVEST_HIVES);
        if(c.open&&!saving&&k.money>400)capPayIn(Math.min(k.money-300,c.price-c.paid));});
};
