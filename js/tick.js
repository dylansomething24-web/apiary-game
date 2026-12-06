// ── SEASON FLASH ─────────────────────────────────────────────────────────────
function flashSeason(name){
    const el=document.createElement('div');el.className='season-flash';
    el.innerHTML=`<span style="color:${SCOL[name]}">${name}</span>`;
    document.body.appendChild(el);setTimeout(()=>el.remove(),1600);
}
// once-per-N-days warnings so toasts don't spam
function warnOnce(key,msg,days=6,type='warn'){
    const t=G.year*YEAR+G.day;
    if(G._warn[key]&&t-G._warn[key]<days)return;
    G._warn[key]=t;toast(msg,type);
}

// ── MAIN TICK (one in-game day) ───────────────────────────────────────────────
function tick(){
    G.day++;
    if(G.day>YEAR){
        G.day=1;G.year++;
        // a new year rolls its own weather (B21 section 5)
        G.wxType=G.wxNext||rollYearType(G.year);G.wx=makeWeather(G.year,G.wxType);G.wxNext=rollYearType(G.year+1);
    }
    const ns=seasonOf(G.day);
    if(ns!==G.season){
        const prev=G.season;G.season=ns;flashSeason(ns);
        if(prev==='Winter'){
            G._wintersS++;
            if(G._wintersS===1&&!G._colonyName){G._colonyName=genColonyName();setTimeout(()=>toast(`Your colony has known cold and kept its warmth. It is now known as ${G._colonyName}.`,'mile'),2500);}
            allHives().forEach(h=>{h._wW=false;h._w82=false;histAdd(h,`came through winter ${G._wintersS} with ${h.bees} bees.`);});
            withMap(0,()=>{checkShed();yearReview();});
            if(G._kDue&&!G.kp)setTimeout(()=>{if(G.mi!==0)goMap(0);keeperArrive();},1800);
            G.maps.forEach((m,i)=>withMap(i,springOut));
        }
        if(ns==='Winter')G.maps.forEach((m,i)=>withMap(i,winterHome));
        if(ns==='Winter')toast('Winter. No foraging, no laying — the colony lives on stored honey.','warn');
        if(ns==='Fall')toast('Fall. Flowers are thinning. Fill your storage cells before winter.','warn');
    }
    // checked every summer and fall day, so a save that loads mid-summer doesn't wait a whole year (playtest 2026-11-27)
    if(G.season==='Summer'||G.season==='Fall')checkOutyards();

    // every map lives its own day, and every hive on it (B24)
    const many=hiveCount()>1;
    G.maps.forEach((m,mi)=>withMap(mi,()=>{
        const viewing=G.hives[G.ci];
        G.hives.slice().forEach(h=>{G.ci=G.hives.indexOf(h);_ctx=many?h.name:null;if(anyJobAuto())planJobs();hiveDay();});
        _ctx=null;
        tripsDay();
        // hives that died
        G.hives.filter(h=>h.dead).forEach(h=>{
            leaveTile(h);
            G.hives.splice(G.hives.indexOf(h),1);G._hivesLost=(G._hivesLost||0)+1;
            G.boxes=(G.boxes||0)+(h.deeps||1);
            if(h.honey<0.5)G._starved=(G._starved||0)+1;   // the harness's fairness check (B27 section 6)
            if(hiveCount())toast(`${h.name} has died out. Its bees are gone. Its ${h.deeps>1?`${h.deeps} deep boxes go`:'deep box goes'} back to the wreck.`,'warn');
        });
        G.ci=Math.max(0,G.hives.indexOf(viewing));
        landGrows();
    }));
    travelDay();
    if(G.kp)withMap(0,keeperDay);
    if(hiveCount())G._pkgAsked=false;
    else if(!packageDay()){G.mi=0;G.ci=0;collapse();return;}
    else{G.mi=0;G.ci=0;save();renderAll(true);return;}
    if(G.sel&&G.sel.kind==='cell'&&!G.comb[G.sel.k])closePanel();

    G._peakB=Math.max(G._peakB,totalBees());

    // Events strike one hive at random, on any map. Year 1 is only bees, flowers, honey and winter (B21).
    if(--G._nt<=0){
        const all=[];G.maps.forEach((m,i)=>m.hives.forEach(h=>all.push([i,h])));
        G._nt=Math.round((30+~~(Math.random()*30))/Math.sqrt(Math.max(1,all.length)));
        if(G.year>=2&&all.length&&Math.random()<.65){const[i,h]=all[~~(Math.random()*all.length)];withMap(i,()=>withHive(h,threat));}
    }

    withMap(0,()=>{checkShed();checkLand();});checkShop();
    if(!G._homeFull&&G.maps[0].hives.length>=CAP_START)G._homeFull=G.year;   // opens Greenwood the summer after (B24)
    if(G.day%TALLY===0)xpTally();   // the level tally, every 10 days (B27 section 7)
    checkMS();Snd.setVol();save();
    if(window._S){window._S.refresh();if(H()._hIn>0.2&&G.view==='map')window._S.burstForage();}
    renderAll(true);
}

// ── ONE HIVE'S DAY (G.* is the hive being processed) ──────────────────────────
function hiveDay(){
    if(G.kp)superFlow();
    feedDay();
    const e=econ();

    // Foragers bring nectar home (only as much as storage can hold)
    const space=Math.max(0,e.cap-G.honey-G.nectar);
    let nIn=e.nectarIn;
    if(nIn>space+0.001){
        if(nIn>0&&!(G.kp&&supRoom()>1)&&(G.kp||!jobAuto('builders')))warnOnce('full',G.kp?'Storage is full — nectar is being wasted. Put supers on, or pull full ones.':'Storage is full — nectar is being wasted. Add builders or paint storage cells in the Hive.');
        nIn=space;
    }
    G.nectar+=nIn;G._nIn=nIn;

    // Processors turn nectar into honey
    const proc=Math.min(G.nectar,e.procCap);
    G.nectar-=proc;const hIn=proc*PROC_EFF;
    G.honey+=hIn;G._totH+=hIn;G._hIn=hIn;if(hIn>0)xpAdd('honey',hIn);
    if(!jobAuto('processors')&&e.nectarIn>e.procCap*1.3&&G.nectar>0.75)warnOnce('proc','Nectar is piling up — assign more processors.');

    // Adults eat
    G.honey-=e.adultCost;

    // Brood ages and hatches
    let born=0;
    for(const c of Object.values(G.comb)){
        if(c.t!=='b')continue;
        if(c.d>0){if(G.nurses>0)c.d--;continue;}
        if(c.a>=0){c.a++;if(c.a>=21){c.a=-1;born++;}}
        if(c.a<0&&c.p){c.t=c.p;delete c.p;}
    }
    G.bees+=born;G._born=born;if(born)xpAdd('bees',born);

    // Auto queen resizes the brood area for the season
    tuneBrood();
    // storage cells that became brood (Auto queen in spring, or painted) take their share of the deepening
    // progress with them, so a level can't be finished early by painting cells (the contract caught deepDone > cells)
    {const n=combCount('s');if(G._sN&&n<G._sN)G.deepDone=Math.floor((G.deepDone||0)*n/G._sN);G.deepDone=Math.min(G.deepDone||0,n);G._sN=n;}

    // Nurses feed larvae (costs honey); unfed larvae die
    const larvaeCells=Object.values(G.comb).filter(c=>c.t==='b'&&!(c.d>0)&&c.a>=3&&c.a<=8);
    const affordable=Math.floor(Math.max(0,G.honey)/LARVA_COST);
    const fed=Math.min(larvaeCells.length,e.nurseCap,affordable);
    G.honey-=fed*LARVA_COST;
    let starved=0;
    larvaeCells.slice(fed).forEach(c=>{c.a=-1;c.d=3;starved++;});
    if(starved){
        const why=fed>=e.nurseCap?'not enough nurses':'not enough honey';
        if(why==='not enough honey'||!jobAuto('nurses'))warnOnce('larva',`${starved} ${starved>1?'larvae':'larva'} died — ${why}.`,4);
    }

    // Builders deepen storage cells if told to, otherwise draw new comb (wax costs honey)
    let built=0;
    if(e.dpg){
        if(e.deepRate>0){
            G._dp+=e.deepRate;
            while(G._dp>=1){
                const cost=DEEP_COST[G.combLvl];if(G.honey<cost)break;
                G.deepDone++;G.honey-=cost;G._dp-=1;
                if(G.deepDone>=combCount('s')){
                    G.combLvl++;G.deepDone=0;G.deepen=false;G._dp=0;
                    toast(`Comb deepened — each storage cell now holds ${cellCapAt(G.combLvl)} lb`,'green');hap([40,20,40]);Snd.honey();break;
                }
            }
            if(G._dp>2)G._dp=2;
        }
    }else if(G.builders>0&&G.season!=='Winter'){   // comb isn't drawn in winter, same as deepening (the harness caught winter comb eating the winter stores)
        G._bf+=G.builders*BUILD_RATE;
        const cc=cellCost();
        while(G._bf>=1&&G.honey>=cc){
            const k=nextFrontier();if(!k){G._bf=0;break;}
            let t=newCellType();
            // brood belongs in the middle: swap an inner storage cell to brood and put the storage out here
            if(t==='b'&&G.newComb==='auto'){const inner=innerStorage(kdist(k));if(inner){G.comb[inner]={t:'b',a:-1};t='s';}}
            G.comb[k]={t,a:-1};G.honey-=cc;G._bf-=1;built++;
        }
        if(G._bf>2)G._bf=2;
        if(built)xpAdd('comb',built);
    }

    if(G.kp)superBuild();

    // Queen lays into empty brood cells, nearest the centre first
    if(G.season!=='Winter'&&G.honey>0){
        let n=layNow();
        const empties=Object.entries(G.comb).filter(([k,c])=>c.t==='b'&&c.a<0&&!(c.d>0)&&!c.p).sort((a,b)=>kdist(a[0])-kdist(b[0]));
        for(const[,c]of empties){if(n<=0)break;c.a=0;n--;}
        if(n>=layNow()&&G.day>3&&!jobAuto('builders'))warnOnce('lay','The queen has no empty brood cells to lay in. Build comb or paint brood cells.',8);
    }

    // Natural deaths: field bees wear out fast, house bees slower, everyone rests in winter
    if(G.season==='Winter')G._df+=G.bees*DEATH.winter;
    else{const field=Math.min(G.bees,foragerTotal()+pollTotal()+scoutTotal());G._df+=field*DEATH.forager+(G.bees-field)*DEATH.house;}
    const died=Math.floor(G._df);G._df-=died;G.bees-=died;
    // Starvation (in winter a hive will eat from its supers first)
    if(G.kp)eatSupers();
    if(G.honey<0){
        G.honey=0;const s=Math.max(1,Math.floor(G.bees*.05));G.bees-=s;
        warnOnce('starve',`The colony is starving — ${s} bee${s>1?'s':''} died.${jobAuto('foragers')&&jobAuto('processors')?'':' Get foragers and processors working.'}`,3);
    }
    G.bees=Math.max(0,G.bees);G._died=died;
    if(G.bees<=20&&G._peakB>30)G._wasLow=true;

    // Swarm pressure: a hive that has outgrown its comb wants to split
    const cells=Object.keys(G.comb).length;
    // (halved for the 200-day year, B21). At 80% the bees build swarm cells: the fair warning.
    if(G.bees>=100&&G.bees>cells*0.55&&G.qless<=0&&(G.season==='Spring'||G.season==='Summer')){
        G.swarm=Math.min(100,G.swarm+{conserve:.4,normal:1,overdrive:1.75}[effMode()]);
        if(G.swarm>=80)warnOnce('swarm',canSplit().ok?'Swarm cells! The bees are getting ready to leave. Split the hive or raise a queen cell.':G.deeps<MAX_DEEPS&&G.boxes>0?'Swarm cells! The hive is out of room. Add a deep box, or raise a queen cell.':'Swarm cells! The bees are getting ready to leave. Raise a queen cell before they go.',10);
    }else G.swarm=Math.max(0,G.swarm-1);
    // Swarm watch (B24): a swarm cell goes up on its own at 90%
    if(owns('swatch')&&G.swarm>=90&&G.honey>=SWARM_CELL){G.honey-=SWARM_CELL;G.swarm=Math.max(0,G.swarm-45);histAdd(H(),'Swarm watch raised a swarm cell.');toast('Swarm watch raised a swarm cell. The colony settles.','green');}
    if(G.swarm>=100){
        // a lost swarm is gone (Dylan, B22): half the bees and the old queen. The hive left behind
        // has to raise a new queen, about 24 days with no laying, and she can fail.
        const lost=Math.floor(G.bees*.5);G.bees-=lost;G.swarm=0;G.qless=24;G._swarmsLost=(G._swarmsLost||0)+1;
        histAdd(H(),`swarmed. Lost ${lost} bees and the old queen.`);
        const pc=_ctx;_ctx=null;toast(`${H().name} swarmed. ${lost} bees left with the old queen, and they are gone. The hive is raising a new queen.`,'warn');_ctx=pc;hap([100,50,100]);
        if(window._S)window._S.swarmFly(H().q,H().r);
    }
    // raising a new queen
    if(G.qless>0&&G.season!=='Winter'){
        if(--G.qless<=0){
            if(Math.random()<.15){G.qless=24;histAdd(H(),'the new queen failed to mate. The bees try again.');warnOnce('qfail','The new queen never came back from her mating flight. The bees are raising another.',3);}
            else{G.qless=0;G.qY=G.year;histAdd(H(),'a new queen is laying.');toast(`${H().name}: a new queen is laying.`,'green');}
        }
    }

    if(G.kp)superFlow();
    rebalance();

    // the land rests in winter: no restoring, no healing
    const growing=G.season!=='Winter';

    // Pollinators restore dead zones
    const bonus=owns('poll2')?1.2:1;
    if(growing)Object.entries(G.pa).forEach(([k,n])=>{
        const t=G.tiles[k];if(!t||t.type!=='DEAD_ZONE'){delete G.pa[k];return;}
        G.restore[k]=Math.min(100,(G.restore[k]||0)+n*PA_RATE*bonus);
        if(G.restore[k]>=100){
            const all=paTotal(k);
            t.type=growType(k);t.stage=1;delete G.restore[k];G.hives.forEach(h=>delete h.pa[k]);G._tilesRestored++;xpHeal(k,0,1);
            toast(`A dead zone stirs back to life — ${all} pollinators come home`,'green');hap([40,20,40,20,40]);Snd.revive();
        }
    });

    // Foraging heals the land (slowly)
    if(growing)Object.entries(G.fa).forEach(([k,n])=>{
        const t=G.tiles[k];if(!t||t.stage>=3||!TD[t.type].forage)return;
        if(Math.random()<n*HEAL_RATE){
            // bare ground greens into whatever this land leans toward (B24: made, not found)
            if(t.type==='BARE'){t.type=growType(k);t.stage=1;xpHeal(k,0,1);toast(`Bare ground greens into ${TD[t.type].label.toLowerCase()}`,'green');}
            else{t.stage++;xpHeal(k,t.stage-1,t.stage);toast(`${TD[t.type].label} is ${STG[t.stage].toLowerCase()} now — more nectar`,'green');}
        }
    });

    // Forage range follows population
    const nr=G.bees>=REACH_AT[1]?3:G.bees>=REACH_AT[0]?2:1;
    if(nr>G.frad){G.frad=nr;toast('The colony’s range extends — more tiles are reachable','green');}

    // The winter warning (B27 section 6): all through fall, while there's still time to feed. A hive that
    // won't reach the first spring flowers says so every 8 days, with how much syrup would cover it.
    if(G.season==='Fall'){
        const need=springNeed(),have=G.honey+(G.feed||0);
        if(have<need){const gal=Math.ceil((need-have)/FEED_LB);
            warnOnce('winter',`${Math.ceil(need-have)} lb short for winter (needs about ${need} lb to reach the spring flowers). Feed about ${gal} gallon${gal>1?'s':''} of syrup${G.kp&&G.kp.radio?'':' once the radio is fixed and you can buy sugar'}.`,8);
            if(G.day>=seasonStart('Winter')-6&&!G._w82){G._w82=true;hap([200,100,200]);}}
    }
    // early spring, before the flowers: running low
    if(G.season==='Spring'&&G.day<=20&&G.honey<G.bees*ADULT_COST*7&&!(G.feed>0))warnOnce('spring','Stores are almost gone and the flowers are only starting. Feed syrup now.',6);

    // Collapse
    if(G.bees<=2){if(++G._low>=3)H().dead=true;}else G._low=0;
}

// ── AUTO QUEEN: size the brood area to what she can lay this season ───────────
// Brood in the middle, honey around the outside. Cells beyond what she needs become storage;
// when spring comes the innermost storage cells become brood again (as far as the honey allows).
function tuneBrood(){
    if(G.qMode!=='auto')return;
    const target=autoBroodTarget();
    const brood=[];
    for(const[k,c]of Object.entries(G.comb))if(c.t==='b'&&!c.p)brood.push(k);
    const cur=brood.length;
    if(cur>target){
        brood.sort((a,b)=>kdist(b)-kdist(a));            // outermost first
        let extra=cur-target;
        for(const k of brood){
            if(extra<=0)break;const c=G.comb[k];
            if(c.a<0&&!(c.d>0)){G.comb[k]={t:'s',a:-1};}  // empty: becomes storage now
            else c.p='s';                                  // busy: becomes storage after it hatches
            extra--;
        }
    }else if(cur<target){
        let need=target-cur;
        // cells that were about to turn into storage can stay brood
        const pend=Object.keys(G.comb).filter(k=>G.comb[k].t==='b'&&G.comb[k].p).sort((a,b)=>kdist(a)-kdist(b));
        for(const k of pend){if(need<=0)break;delete G.comb[k].p;need--;}
        if(need>0){
            const store=Object.keys(G.comb).filter(k=>G.comb[k].t==='s').sort((a,b)=>kdist(a)-kdist(b));
            let cap=capacity();const pc=perCell();
            for(const k of store){
                if(need<=0)break;
                if(G.honey+G.nectar+0.5>cap-pc)break;       // the honey has to fit in what is left
                G.comb[k]={t:'b',a:-1};cap-=pc;need--;
            }
            if(need>0&&G.season!=='Winter')warnOnce('autoroom','The queen wants more brood room, but the honey stores are in the way.',10);
        }
    }
}

// ── EVENTS ────────────────────────────────────────────────────────────────────
function threat(){
    // one new threat at a time (B21 ladder): wasps, bears and blight from year 2, mites from year 3,
    // robbers from year 4, worst in the summer dry spell
    // Version 2: no wasps or bears on an empty planet (Dylan 12-03)
    const pool=[{w:1,fn:diseasedFlower}];
    if(G.year>=3)pool.push({w:2,fn:varroa});
    if(G.year>=4)pool.push({w:G.day>=DEARTH[0]&&G.day<=DEARTH[1]?6:2,fn:robbing});
    if(G.season==='Summer'&&wxOn(G.day)==='clear')pool.push({w:1.5,fn:goodWeather});
    if(G.season==='Fall')pool.push({w:1.5,fn:lateBloom});
    if(G.season==='Winter')return;
    let r=Math.random()*pool.reduce((a,b)=>a+b.w,0);
    for(const p of pool){r-=p.w;if(r<=0)return p.fn();}
}
function wasp(){
    const need=guardsNeeded();
    if(G.guards>=need){toast(`Wasps probed the entrance — your ${G.guards} guards drove them off`,'green');return;}
    Snd.danger();hap([80,40,80]);
    showChoice({icon:'🪲',title:'Wasp Raid',
        body:`Wasps are at the entrance. You have ${G.guards} guards; about ${need} are needed to hold them.`,
        a:{label:'Fight them off',hint:'Lose honey',fn:()=>{const l=Math.min(G.honey,(need-G.guards)*1.5);G.honey-=l;toast(`Wasps driven off — they carried away ${l.toFixed(1)} lb`,'warn');}},
        b:{label:'Seal the entrance',hint:'Lose a few foragers',fn:()=>{const l=Math.min(Math.max(1,Math.ceil(foragerTotal()*.1)),G.bees-3);G.bees-=Math.max(0,l);rebalance();toast(`Entrance sealed — ${l} foragers were locked out`,'warn');}},
    });
}
function varroa(){
    Snd.danger();hap([80,40,80,40,80]);
    const res=landRank()>=3?.75:1;
    const brood=Object.values(G.comb).filter(c=>c.t==='b'&&c.a>=3);
    showChoice({icon:'🕷',title:'Varroa Mites',
        body:'Mites are spreading through the capped brood.',
        a:{label:'Remove infected brood',hint:'Lose some brood now',fn:()=>{let n=0;brood.forEach(c=>{if(Math.random()<.3*res){c.a=-1;c.d=3;n++;}});toast(`${n} infected cells cleared out`,'warn');}},
        b:{label:'Wait and see',hint:'Risk adults and brood',fn:()=>{const l=Math.floor(G.bees*.12*res);G.bees-=l;let n=0;brood.forEach(c=>{if(Math.random()<.5*res){c.a=-1;c.d=3;n++;}});rebalance();toast(`Mites spread — ${l} bees and ${n} brood lost`,'warn');}},
    });
}
function bear(){
    Snd.danger();hap([200,100,200]);
    showChoice({icon:'🐻',title:'Bear',
        body:"A bear has found the hive and is tearing at the entrance.",
        a:{label:'Send everyone to sting',hint:'Lose bees, keep honey',fn:()=>{const l=Math.max(1,Math.floor(G.bees*.05));G.bees-=l;rebalance();toast(`The bear retreated — ${l} bees died defending`,'warn');}},
        b:{label:'Let her take what she wants',hint:'Lose honey and comb',fn:()=>{const h=G.honey*.35;G.honey-=h;G.nectar*=.6;toast(`The bear took ${h.toFixed(1)} lb of honey`,'warn');}},
    });
}
function robbing(){
    if(G.guards>=guardsNeeded()){toast('Robber bees tried the entrance — your guards turned them away','green');return;}
    const l=Math.min(G.honey,(guardsNeeded()-G.guards)*1.2*LBS);G.honey-=l;
    toast(`Robber bees stole ${l.toFixed(1)} lb of honey${jobAuto('guards')?'':' — you need more guards'}`,'warn');
}
function lateBloom(){const add=Math.min(4*LBS,Math.max(0,capacity()-G.honey-G.nectar));G.nectar+=add;toast(`A late bloom — foragers returned heavy (+${add.toFixed(1)} lb nectar)`,'green');}
function goodWeather(){
    showChoice({icon:'☀',title:'Perfect Weather',
        body:'Flowers everywhere. Push the foragers harder today?',
        a:{label:'Double shift',hint:'Extra nectar, a few tired bees',fn:()=>{const e=econ();const add=Math.min(e.nectarIn,Math.max(0,capacity()-G.honey-G.nectar));G.nectar+=add;const l=Math.ceil(foragerTotal()*.03);G.bees-=l;rebalance();toast(`+${add.toFixed(1)} lb nectar, ${l} bees worn out`,'green');}},
        b:{label:'Normal pace',hint:'No risk',fn:()=>toast('The bees work at their own pace','green')},
    });
}
function diseasedFlower(){
    const ks=Object.keys(G.fa);if(!ks.length)return;
    const k=ks[~~(Math.random()*ks.length)],t=G.tiles[k];
    showChoice({icon:'🥀',title:'Diseased Flowers',
        body:`Scouts report blight in the ${TD[t.type].label}.`,
        a:{label:'Recall foragers',hint:'Tile loses health',fn:()=>{delete G.fa[k];t.stage=Math.max(0,t.stage-1);toast('Foragers recalled — the field will need time','warn');}},
        b:{label:'Keep foraging',hint:'Some bees get sick',fn:()=>{const l=Math.max(1,Math.ceil((G.fa[k]||0)*.3));G.bees-=l;t.stage=Math.max(0,t.stage-1);rebalance();toast(`${l} foragers got sick and died`,'warn');}},
    });
}

// ── SCOUTING (territories, drawn from every hive) ─────────────────────────────
// The land past the start is cut into fixed territories: hexagons of 19 hexes on a set grid, so a
// territory never changes shape. A trip maps one whole territory and it opens all at once when the
// work is done. One hex is 6 bee-days of work. Scouts come from the hive closest first, 6 per hive at most.
const HEX_WORK=6,SCOUT_CAP=6,TERR_R=2;
const TN1=['Thistle','Bramble','Willow','Aster','Hazel','Cinder','Juniper','Sorrel','Mallow','Ashen','Fennel','Briar','Larch','Tansy','Yarrow','Sedge'];
const TN2=['Reach','Hollow','Flats','Ridge','Bottoms','Glen','Fields','Run','Downs','Bend','Heath','Barrens'];
// the territory hex (q,r) belongs to: nearest centre on the lattice (5,-2) / (2,3)
function terrOf(q,r){
    const fa=(3*q-2*r)/19,fb=(2*q+5*r)/19;let best=null,bd=1e9;
    for(const a of[Math.floor(fa),Math.ceil(fa)])for(const b of[Math.floor(fb),Math.ceil(fb)]){
        const d=hdist(q,r,5*a+2*b,-2*a+3*b);if(d<bd){bd=d;best=a+','+b;}
    }
    return best;
}
function terrOfK(k){const{q,r}=kq(k);return terrOf(q,r);}
function terrCentre(id){const[a,b]=id.split(',').map(Number);return{q:5*a+2*b,r:-2*a+3*b};}
// the hexes of territory id that are still unmapped
function terrHexes(id){
    const c=terrCentre(id),out=[];
    for(let dq=-TERR_R;dq<=TERR_R;dq++)for(let dr=Math.max(-TERR_R,-dq-TERR_R);dr<=Math.min(TERR_R,-dq+TERR_R);dr++){
        const k=hkey(c.q+dq,c.r+dr);if(!G.tiles[k])out.push(k);
    }
    return out;
}
function terrName(id){
    // number the territories in a spiral out from home, so the first 192 all get different names
    const[a,b]=id.split(',').map(Number),R=hdist(a,b);
    const n=R?1+3*R*(R-1)+ringCells(R).findIndex(([q,r])=>q===a&&r===b):0,x=n%16;
    return`${TN1[x*7%16]} ${TN2[(Math.floor(n/16)+5*x)%12]}`;
}
function terrTouchesLand(id){return terrHexes(id).some(k=>{const{q,r}=kq(k);return nbrs(q,r).some(([nq,nr])=>G.tiles[hkey(nq,nr)]);});}
function scoutable(k){const f=G.fog[k];return!!f&&terrTouchesLand(terrOf(f.q,f.r));}
// every territory next to known land shows in full on the map
function openFog(){
    const ids=new Set();
    Object.values(G.tiles).forEach(t=>nbrs(t.q,t.r).forEach(([q,r])=>{if(!G.tiles[hkey(q,r)])ids.add(terrOf(q,r));}));
    ids.forEach(id=>terrHexes(id).forEach(k=>{const{q,r}=kq(k);if(G.fog[k])G.fog[k].level=1;else G.fog[k]={q,r,level:1};}));
}
function tripOf(k){const id=terrOfK(k);return G.trips.find(t=>t.terr===id);}
function tripBees(t){let n=0;G.hives.forEach(h=>h.scouts.forEach(s=>{if(s.t===t.id)n+=s.n;}));return n;}
function tripLeft(t){return Math.max(0,t.total*HEX_WORK-t.work);}
function tripDays(t){const n=tripBees(t);return n?Math.ceil(tripLeft(t)/n):0;}
function tripPct(t){return t.total?Math.min(100,t.work/(t.total*HEX_WORK)*100):100;}
// bees hive h could send right now
function scoutRoom(h){
    return withHive(h,()=>Math.max(0,Math.min(SCOUT_CAP-scoutTotal(),idle()+(jobAuto('foragers')?foragerTotal():0))));
}
function scoutRoomAll(){return G.hives.reduce((a,h)=>a+scoutRoom(h),0);}
// pull n scouts for trip t, closest hive first (or back from the hives in `from`); returns how many went
function pullScouts(t,n,from){
    const f=terrCentre(t.terr);
    const hs=from||G.hives.slice().sort((a,b)=>hdist(a.q,a.r,f.q,f.r)-hdist(b.q,b.r,f.q,f.r));
    let sent=0;
    for(const h of hs){
        const want=from?Math.min(t.want[h.id]||0,n-sent):n-sent;if(want<=0)continue;
        const m=Math.min(want,scoutRoom(h));if(m<=0)continue;
        withHive(h,()=>{if(jobAuto('foragers'))freeForagers(m);G.scouts.push({t:t.id,n:m});});
        if(!from)t.want[h.id]=m;
        sent+=m;
    }
    return sent;
}
function sendTrip(k,n){
    if(G.season==='Winter'){toast('Scouts stay home in winter. Send them in spring.','warn');return false;}
    if(lvGate(2,'Scouting')){toast(lvGate(2,'Scouting'),'warn');return false;}
    if(!G.fog[k])return false;
    if(tripOf(k)){toast('Scouts are already mapping this territory','warn');return false;}
    if(!scoutable(k)){toast('Too deep. Pick a territory next to your land.','warn');return false;}
    const id=terrOfK(k),hexes=terrHexes(id);
    const t={id:++G._tid,terr:id,name:terrName(id),total:hexes.length,work:0,want:{}};
    const sent=pullScouts(t,n);
    if(!sent){toast('No bees free to scout','warn');return false;}
    G.trips.push(t);
    toast(`${sent} scouts are out to ${t.name} (${t.total} hexes, about ${tripDays(t)} days)`,'green');
    return true;
}
function endTrip(t,msg){
    G.hives.forEach(h=>{h.scouts=h.scouts.filter(s=>s.t!==t.id);});
    G.trips.splice(G.trips.indexOf(t),1);
    if(msg)toast(msg,'green');
}
// the whole territory opens at once
function mapTerritory(t){
    const found={};
    terrHexes(t.terr).forEach(k=>{if(!G.fog[k]){const{q,r}=kq(k);G.fog[k]={q,r,level:1};}const ty=revealTile(k,true);found[ty]=(found[ty]||0)+1;});
    openFog();
    G._ach._terr=(G._ach._terr||0)+1;xpAdd('terr',1);
    const f=Object.entries(found).sort((a,b)=>b[1]-a[1]).map(([ty,c])=>`${c} ${TD[ty].label.toLowerCase()}`).join(', ');
    endTrip(t,`${t.name} mapped: ${f}. The scouts head home.`);
    if(window._S&&window._S.terrOpen)window._S.terrOpen(t.terr);
}
function tripsDay(){
    if(G.season==='Winter')return;
    G.trips.slice().forEach(t=>{
        const n=tripBees(t);
        if(!n){endTrip(t);return;}
        t.work+=n;
        if(t.work>=t.total*HEX_WORK)mapTerritory(t);
    });
}
// first day of winter: scouts and pollinators come home; first day of spring: they head back out
function winterHome(){
    let n=0;
    G.hives.forEach(h=>{
        n+=h.scouts.reduce((a,s)=>a+s.n,0)+sum(h.pa);
        h.scouts=[];h._paW=h.pa;h.pa={};
    });
    if(n)toast(`${n} scouts and pollinators come home for the winter`,'info');
}
function springOut(){
    let n=0;
    G.trips.forEach(t=>{n+=pullScouts(t,Infinity,G.hives.filter(h=>t.want[h.id]));});
    G.hives.forEach(h=>{
        const w=h._paW||{};h._paW=null;
        Object.entries(w).forEach(([k,m])=>{
            const t=G.tiles[k];if(!t||t.type!=='DEAD_ZONE')return;
            withHive(h,()=>{if(jobAuto('foragers'))freeForagers(m);const c=Math.min(m,idle());if(c>0){G.pa[k]=(G.pa[k]||0)+c;n+=c;}});
        });
    });
    if(n)toast(`${n} scouts and pollinators head back out`,'green');
}
function revealTile(k,quiet){
    const f=G.fog[k];if(!f)return;
    // the land past the start is bare too (B24): it only flowers once bees bring it back
    const type=pick({BARE:8,DEAD_ZONE:hdist(f.q,f.r)>=5?8:6,WATER:1});
    G.tiles[k]={q:f.q,r:f.r,type,stage:type==='DEAD_ZONE'?0:1};delete G.fog[k];
    nbrs(f.q,f.r).forEach(([q,r])=>{const nk=hkey(q,r);if(G.tiles[nk])return;if(!G.fog[nk])G.fog[nk]={q,r,level:1};else G.fog[nk].level=1;});
    if(!quiet)toast(`Scouts found a ${TD[type].label}`,'green');
    return type;
}

// ── POLLINATORS (one pool across the colony) ──────────────────────────────────
function paTotal(k){return G.hives.reduce((a,h)=>a+(h.pa[k]||0),0);}
function paHives(k){const t=G.tiles[k];return G.hives.filter(h=>hdist(t.q,t.r,h.q,h.r)<=h.frad).sort((a,b)=>hdist(t.q,t.r,a.q,a.r)-hdist(t.q,t.r,b.q,b.r));}
function paAdd(k,n){
    const hs=paHives(k);
    if(!hs.length){toast('Out of reach of every hive. Reach grows with hive size.','warn');return;}
    let left=n;
    for(const h of hs){
        if(left<=0)break;
        withHive(h,()=>{if(jobAuto('foragers'))freeForagers(left);const m=Math.min(left,idle());if(m>0){G.pa[k]=(G.pa[k]||0)+m;left-=m;}});
    }
    if(left===n)toast('No idle bees in the hives that can reach it','warn');
}
function paRemove(k,n){
    const hs=paHives(k).reverse().concat(G.hives.filter(h=>h.pa[k]));   // farthest first
    for(const h of hs){
        if(n<=0)break;const m=Math.min(n,h.pa[k]||0);if(!m)continue;
        h.pa[k]-=m;if(!h.pa[k])delete h.pa[k];n-=m;
    }
}

// ── A PACKAGE OF BEES (Dylan 12-03): the last hive died ───────────────────────
// Halloran can drop a package of bees for a high price. If Rowan can't pay, or says no, the game ends.
// Returns true while there's still a way back.
function packageDay(){
    if(G._pkg>0){
        if(--G._pkg>0)return true;
        const t=G.tiles['0,0'],ok=t&&SITE_TYPES.includes(t.type)?'0,0':Object.keys(G.tiles).find(k=>SITE_TYPES.includes(G.tiles[k].type)&&kdist(k)<=2);
        if(!ok)return false;
        const tt=G.tiles[ok],h=makeHive(tt.q,tt.r,nextHiveName(),++G._hid);
        tt.was={type:tt.type,stage:tt.stage};tt.type='HIVE_BOX';tt.stage=3;
        G.boxes=Math.max(0,(G.boxes||0)-1);h.qY=G.year;h.hist=[];histAdd(h,'arrived as a package of bees from Halloran.');
        G.hives.push(h);G.ci=0;
        if(G.season!=='Winter')withHive(h,()=>ACT.autoforage());
        showStory('🐝','A package of bees','The drop pod hums before it lands. A queen in a little cage, and a few thousand bees around her.','Start again with this hive. The land you healed is still yours.');
        return true;
    }
    const k=G.kp;
    if(G._pkgAsked||!k||!k.radio||k.money<PKG_PRICE)return false;
    G._pkgAsked=true;
    const yes=()=>{if(pay('supplies',PKG_PRICE,'a package of bees')){G._pkg=POD_DAYS;toast(`Halloran is sending a package of bees. It lands in ${POD_DAYS} days.`,'green');}else collapse();};
    showChoice({icon:'🐝',title:'The last hive is gone',
        body:`Halloran can drop a package of bees for ${cr(PKG_PRICE)}. You have ${cr(k.money)}.`,
        a:{label:'Order a package',hint:`${cr(PKG_PRICE)}, lands in ${POD_DAYS} days`,fn:yes},
        b:{label:'Let it end',hint:'The colony is gone',fn:collapse}});
    _choice={a:yes,b:collapse};   // there's no hive to run the choice inside
    return true;
}

// ── COLLAPSE (the last hive has died) ─────────────────────────────────────────
function collapse(){
    const set=(id,v)=>document.getElementById(id).textContent=v;
    set('gm-year',`Year ${G.year}, ${G.season}`);set('gm-peak',G._peakB);set('gm-honey',G._totH.toFixed(0)+' lb');
    set('gm-winters',G._wintersS);set('gm-tiles',G._tilesRestored);set('gm-stage',`${Object.keys(G.up).length} of ${UPG.length}`);
    set('gm-name',G._colonyName?`“${G._colonyName}”`:'');
    localStorage.removeItem(SK);localStorage.removeItem(SK_OLD);ovShow('ov-g');
}

// ── QUEEN ─────────────────────────────────────────────────────────────────────
function setQueenMode(m){
    if(owns('a_queen')){toast('Your queens follow the seasons on their own now','info');return;}
    if(!owns('qmodes')){toast('Buy Queen laying modes in Upgrades first. They open at level 3.','warn');return;}
    if(m==='auto'){toast('Buy the Auto queen in Upgrades. It opens with your second hive.','warn');return;}
    G.qMode=m;
    toast({auto:'The queen follows the seasons — hard in spring, steady in summer, light in fall, resting in winter. She keeps only the brood room she needs.',conserve:'She lays with restraint — 2 eggs a day.',normal:'Her natural pace — 4 eggs a day.',overdrive:'She lays relentlessly — 7 eggs a day.'}[m],'green');
}
function prepSwarm(){
    if(G.honey<SWARM_CELL){toast(`Need ${SWARM_CELL} lb of honey to raise a swarm cell`,'warn');return;}
    G.honey-=SWARM_CELL;G.swarm=Math.max(0,G.swarm-45);G._ach.sp=true;
    toast('Swarm cell raised — the colony settles','green');
}

// ── SPLITTING INTO A NEW HIVE ─────────────────────────────────────────────────
// three gates (B21): a free slot under the home cap, a Full parent, an empty hive box
function canSplit(){
    if(!owns('split'))return{ok:false,reason:'Buy Splitting in Upgrades first'};
    if(G.mi!==0)return{ok:false,reason:'Splits are made at home. Bring this hive home to split it'};
    if(G.hives.length>=homeCap())return{ok:false,reason:`The home yard holds ${homeCap()} hives. Make room for another in Upgrades`};
    if(!(G.boxes>0))return{ok:false,reason:'No empty deep box. Rowan can build one from boards, or order one from Halloran'};
    if(G.season!=='Spring'&&G.season!=='Summer')return{ok:false,reason:'Colonies only split in spring and early summer'};
    if(G.day>=SPLIT_LAST)return{ok:false,reason:'Too late in the year. A split made in the dry spell can\'t build up before winter. Wait for spring'};
    if(G.qless>0)return{ok:false,reason:'This hive has no laying queen right now'};
    if(hiveStrength(H())<FULL_AT)return{ok:false,reason:`The hive isn't Full yet (${Math.floor(hiveStrength(H())*100)}% of ${Math.round(FULL_AT*100)}%)`};
    return{ok:true};
}
// the old shed: found once the bees' reach covers it, from the second year (B21, B12 "Old roof")
function checkShed(){
    if(G.shedFound)return;
    const s=Object.values(G.tiles).find(t=>t.shed);if(!s)return;
    if(G.year<2||!G.hives.some(h=>hdist(s.q,s.r,h.q,h.r)<=h.frad))return;
    G.shedFound=true;G.boxes=(G.boxes||0)+SHED_BOXES;
    showStory('🏚','The old shed','A roof among the flowers. Someone lived here once. Inside, under the dust, are three empty hive boxes.',
        `Each box can hold a new hive. When a hive is Full in spring or summer, you can split it into one of these boxes.${owns('split')?'':' Splitting opens in Upgrades.'}`);
}
// null if tile k can take a new hive from the active hive, otherwise why not
function siteError(k){
    const t=G.tiles[k],h=H();
    if(!t)return'Unexplored land — scout it first';
    if(t.type==='HIVE_BOX')return'There is already a hive here';
    if(!SITE_TYPES.includes(t.type))return`Bees can’t settle on ${TD[t.type].label.toLowerCase()}`;
    const d=hiveDist(t,h);
    if(d<SPLIT_MINDIST)return`Too close — a new hive needs to be at least ${SPLIT_MINDIST} tiles away`;
    if(d>SPLIT_MAXDIST)return`Too far — a swarm only flies ${SPLIT_MAXDIST} tiles`;
    if(G.hives.some(o=>o!==h&&hdist(t.q,t.r,o.q,o.r)<SPLIT_MINDIST))return'Too close to another hive';
    return null;
}
function splitPlan(){
    const n=Math.floor(G.bees*SPLIT_SHARE);
    let live=0;for(const c of Object.values(G.comb))if(c.t==='b'&&!(c.d>0)&&c.a>=0)live++;
    return{n,honey:G.honey*SPLIT_HONEY,nectar:G.nectar*SPLIT_HONEY,brood:Math.floor(live*SPLIT_SHARE)};
}
// the new hive's comb: a share of the parent's drawn cells, with SPLIT_SHARE of its brood moved across
// (the oldest brood first, so the new hive gets bees hatching within days)
function splitComb(parent,nBrood){
    const want=Math.max(37,Math.round(Object.keys(parent.comb).length*SPLIT_COMB));
    const keys=['0,0'];for(let R=1;keys.length<want&&R<=MAX_COMB_R;R++)ringCells(R).forEach(([q,r])=>{if(keys.length<want)keys.push(hkey(q,r));});
    const src=Object.values(parent.comb).filter(c=>c.t==='b'&&!(c.d>0)&&c.a>=0).sort((a,b)=>b.a-a.a).slice(0,nBrood);
    const nb=Math.max(src.length+6,Math.round((keys.length-1)*0.5));   // brood room for the queen, the rest is storage
    const ages=src.map(c=>c.a);src.forEach(c=>{c.a=-1;});
    // the frames leave the parent (Dylan 2026-11-27): outermost first, never the queen or a cell with live brood.
    // The parent has to draw them again at full price.
    const give={b:nb,s:keys.length-1-nb},took={b:0,s:0};
    const free=()=>Object.entries(parent.comb).filter(([k,c])=>k!=='0,0'&&c.t!=='q'&&!(c.t==='b'&&c.a>=0))
        .sort((a,b)=>kdist(b[0])-kdist(a[0]));
    free().forEach(([k,c])=>{if(give[c.t]>0){give[c.t]--;took[c.t]++;delete parent.comb[k];}});
    // not enough empty brood cells (the rest hold live brood): the shortfall comes out of storage, then any brood left
    let left=give.b+give.s;
    free().forEach(([k,c])=>{if(left>0){left--;took[c.t]++;delete parent.comb[k];}});
    // the new hive gets exactly the cells that left: brood as brood (with the moved brood in it), storage as storage,
    // so the honey room on both sides adds up to what it was (the contract caught a split holding more than its comb)
    const nbr=Math.max(took.b,ages.length),comb={'0,0':{t:'q',a:-1}};
    keys.slice(1,1+nbr+took.s).forEach((k,i)=>{comb[k]=i<nbr?{t:'b',a:i<ages.length?ages[i]:-1}:{t:'s',a:-1};});
    return comb;
}
function doSplit(k){
    const c=canSplit();if(!c.ok){toast(c.reason,'warn');return false;}
    const err=siteError(k);if(err){toast(err,'warn');return false;}
    const t=G.tiles[k],parent=H(),plan=splitPlan();
    // the new hive
    const id=++G._hid;
    const nh=makeHive(t.q,t.r,nextHiveName(),id);
    nh.bees=plan.n;nh.honey=plan.honey;nh.nectar=plan.nectar;nh.qY=G.year;
    // the split takes frames with it: drawn comb and a share of the parent's brood (playtest 2026-11-27)
    nh.comb=splitComb(parent,plan.brood);nh.combLvl=parent.combLvl||0;
    nh.nurses=Math.max(2,Math.round(plan.n*.12));nh.processors=Math.max(1,Math.round(plan.n*.08));nh.builders=Math.max(1,Math.round(plan.n*.05));
    nh.qMode=owns('a_queen')?'auto':parent.qMode;nh.frad=plan.n>=REACH_AT[0]?2:1;
    nh.hist=[];histAdd(nh,`split from ${parent.name} with ${plan.n} bees.`);
    histAdd(parent,`split. ${plan.n} bees went to found ${nh.name}.`);
    G.boxes--;
    // the old hive
    parent.bees-=plan.n;parent.honey-=plan.honey;parent.nectar-=plan.nectar;parent.swarm=0;
    withHive(parent,()=>{G.deepDone=Math.min(G.deepDone||0,combCount('s'));});
    withHive(parent,rebalance);
    // the tile becomes a hive; foragers working it have to go
    t.was={type:t.type,stage:t.stage};t.type='HIVE_BOX';t.stage=3;delete G.restore[k];
    G.hives.forEach(h=>{delete h.fa[k];delete h.pa[k];});
    G.hives.push(nh);
    // honey sitting in the frames that left goes with them; whatever the new comb can't hold stays with the parent
    const room=h=>withHive(h,()=>capacity()-G.honey-G.nectar);
    let m=Math.min(Math.max(0,-room(parent)),Math.max(0,room(nh)));parent.honey-=m;nh.honey+=m;
    m=Math.min(Math.max(0,-room(nh)),Math.max(0,room(parent)),nh.honey);nh.honey-=m;parent.honey+=m;
    checkShop();
    G._ach.sp=true;
    withHive(nh,()=>ACT.autoforage());   // give the new hive a working start
    toast(`${nh.name} is founded with ${plan.n} bees.${nh.qMode==='auto'?' Its queen lays on her own (Auto).':''}`,'mile');hap([60,30,60,30,100]);
    G.placing=false;G.ci=G.hives.indexOf(nh);
    closePanel();
    return true;
}

// ── OUTYARDS, SENDING AND MOVING HIVES (B24) ──────────────────────────────────
// the hex a hive stood on goes back to what it was
function leaveTile(h){
    const t=G.tiles[hkey(h.q,h.r)];if(!t||t.type!=='HIVE_BOX')return;
    const w=t.was||{type:'WILDFLOWER',stage:0};t.type=w.type;t.stage=w.stage;delete t.was;
}
// the first outyard opens in the summer of the year after the home yard first fills (B24 section 10)
function checkOutyards(){
    return;   // Version 2: one big map (B27). Greenwood becomes the forest area of the home map in a later step.
    if(mapIdx('green')>=0||!G._homeFull||G.year<=G._homeFull)return;
    openOutyard('green');
}
function openOutyard(id){
    G.maps.push(makeMapObj(id));withMap(G.maps.length-1,openFog);
    const d=MAPS[id];
    showStory(d.icon,d.name,'Past the dead land, the scouts found a ring of old stumps with green shoots coming up between them. It\'s barren, but it\'s waiting.',
        `Send a hive from home to start healing it: tap a hive at home, then Send out. ${d.name} holds ${d.cap0} hives to start. Splits are still made at home.`);
    checkShop();
}
// how many hives a map holds now, counting the ones on the road to it
function mapLoad(i){const m=G.maps[i];return m.hives.length+G.travel.filter(x=>x.to===m.id&&x.from!==m.id).length;}
function mapCap(i){return withMap(i,homeCap);}
// can hive h (on the active map) go to map index to? null if yes, otherwise why not
function sendError(h,to){
    if(G.season==='Winter')return'Hives don\'t travel in winter. Wait for spring';
    if(to===G.mi)return null;
    if(G.mi===0&&G.hives.length<=1)return'Home always keeps at least one hive. It\'s where splits are made';
    if(mapLoad(to)>=mapCap(to))return`${MAPS[G.maps[to].id].name} is full (${mapCap(to)} hives)`;
    return null;
}
function placeError(k){
    const t=G.tiles[k],p=G.placing||{};
    if(!t)return'Unexplored land. Scout it first';
    if(t.type==='HIVE_BOX')return'There is already a hive here';
    if(t.res)return'Another hive is on its way here';
    if(t.type==='WATER'||t.type==='STRUCTURE')return`Bees can't settle on ${TD[t.type].label.toLowerCase()}`;
    if(isMill(k)||isHH(k))return'A building stands here';
    if(G.hives.some(o=>o.id!==p.hid&&hdist(t.q,t.r,o.q,o.r)<SPLIT_MINDIST))return'Too close to another hive';
    const near=G.travel.some(x=>x.to===curMap().id&&G.tiles[x.k]&&hdist(t.q,t.r,G.tiles[x.k].q,G.tiles[x.k].r)<SPLIT_MINDIST);
    if(near)return'Too close to a hive on its way here';
    return null;
}
// one rule for every placing mode: a split, a hive arriving or moving, a building moving
function placeErr(k){
    const p=G.placing;if(!p)return'';
    if(p===true)return siteError(k);
    if(p.mode==='bmove')return millSiteError(k);
    return placeError(k);
}
function startSend(hid,to){
    const h=G.hives.find(x=>x.id===hid);if(!h)return;
    const err=sendError(h,to);if(err){toast(err,'warn');return;}
    G.placing={mode:to===G.mi?'move':'send',hid,from:G.mi,to};
    if(to!==G.mi)goMap(to);else{setView('map');closePanel();}
    const nm=MAPS[G.maps[to].id].name;
    toast(to===G.placing.from?`Tap a highlighted hex to move ${h.name} there (${MOVE_DAYS} day)`:`Tap a highlighted hex in ${nm} for ${h.name} (${TRAVEL_DAYS} days on the road)`,'green');
}
function doPlace(k){
    const p=G.placing;if(!p||p===true)return false;
    const err=placeError(k);if(err){toast(err,'warn');return false;}
    const src=G.maps[p.from],h=src.hives.find(x=>x.id===p.hid);if(!h){G.placing=false;return false;}
    const err2=withMap(p.from,()=>sendError(h,p.to));if(err2){toast(err2,'warn');return false;}
    const same=p.from===p.to,dest=curMap().id;
    withMap(p.from,()=>{
        h.scouts=[];h.fa={};h.pa={};h._paW=null;leaveTile(h);
        const pv=G.hives[G.ci];G.hives.splice(G.hives.indexOf(h),1);G.ci=Math.max(0,G.hives.indexOf(pv));
    });
    G.tiles[k].res=h.id;
    G.travel.push({h,from:src.id,to:dest,k,days:same?MOVE_DAYS:TRAVEL_DAYS});
    histAdd(h,same?'moved to a new spot.':`set out for ${MAPS[dest].name}.`);
    toast(same?`${h.name} is moving. It settles in tomorrow.`:`${h.name} is on the road to ${MAPS[dest].name}. It arrives in ${TRAVEL_DAYS} days.`,'green');
    G.placing=false;closePanel();
    return true;
}
// hives on the road eat as usual, and nothing else changes until they land
function travelDay(){
    G.travel.slice().forEach(x=>{
        const h=x.h;h.honey=Math.max(0,h.honey-h.bees*(G.season==='Winter'?WINTER_COST:ADULT_COST));
        if(--x.days>0)return;
        G.travel.splice(G.travel.indexOf(x),1);
        const i=mapIdx(x.to);if(i<0)return;
        withMap(i,()=>{
            const t=G.tiles[x.k];delete t.res;
            t.was={type:t.type,stage:t.stage};t.type='HIVE_BOX';t.stage=3;delete G.restore[x.k];
            G.hives.forEach(o=>{delete o.fa[x.k];delete o.pa[x.k];});
            h.q=t.q;h.r=t.r;G.hives.push(h);
            if(owns('a_queen'))h.qMode='auto';
            withHive(h,()=>{rebalance();if(!jobAuto('foragers')&&G.season!=='Winter'&&idle()>0){const pt=toast;toast=()=>{};try{ACT.autoforage();}finally{toast=pt;}}});
            histAdd(h,x.from===x.to?'settled into a new spot.':`arrived at ${MAPS[x.to].name}.`);
        });
        toast(x.from===x.to?`${h.name} has settled into its new spot.`:`${h.name} has arrived at ${MAPS[x.to].name}.`,'green');
        if(window._S)window._S.bees.sig='';
    });
}
// on a wooded map, a field left grown slowly turns to young forest (B24 section 3)
function landGrows(){
    if(!mapDef().wood||G.season==='Winter')return;
    Object.entries(G.tiles).forEach(([k,t])=>{
        if(t.stage<3||t.type==='FOREST'||!TD[t.type].forage||isMill(k))return;
        if(Math.random()<WOOD_RATE){t.type='FOREST';t.stage=1;G.hives.forEach(h=>{delete h.fa[k];});toast(`A young wood is coming up in ${mapDef().name}.`,'green');}
    });
}
// moving a lumber mill: free, 2 days with no output (B24 section 9)
function millSiteError(k){
    const t=G.tiles[k];
    if(!t)return'Unexplored land';
    if(isMill(k))return'A mill already stands here';
    if(t.type!=='FOREST'||t.stage<3)return'A mill needs a Thriving forest';
    return null;
}
function doMoveMill(k){
    const p=G.placing;if(!p||p.mode!=='bmove')return false;
    const err=millSiteError(k);if(err){toast(err,'warn');return false;}
    const K0=p.k,K1=mkey(k),m=G.kp.mills[K0];if(!m){G.placing=false;return false;}
    delete G.kp.mills[K0];G.kp.mills[K1]=m;m.moving=BLD_MOVE_DAYS;
    G.kp.ws.forEach(w=>{if(w.at==='mill:'+K0)w.at='mill:'+K1;});
    G.hives.forEach(h=>{delete h.fa[k];});
    G.placing=false;closePanel();
    toast(`The ${MILL[m.lv].name.toLowerCase()} is being taken down and put up again. It's back to work in ${BLD_MOVE_DAYS} days.`,'green');
    return true;
}
// switch the screen to another map
function goMap(i){
    if(!G.maps[i])return;
    if(G.placing&&G.placing!==true&&G.placing.to!==i&&G.placing.mode!=='bmove')G.placing=false;
    if(G.placing===true)G.placing=false;
    G.mi=i;G.sel=null;closePanel();
    if(G.view!=='map'&&(!G.hives.length||G.view==='house'||G.view==='shop'))setView('map');
    if(window._S){window._S.rebuild();window._S.showView(G.view);}
}

// ── STORY CARDS AND THE YEAR IN REVIEW (B21 section 2.3) ──────────────────────
// cards wait their turn: one on screen at a time
let _storyQ=[];
function showStory(icon,title,text,hint,listHtml){
    if(document.querySelector('#ov-y.show')){_storyQ.push([icon,title,text,hint,listHtml]);return;}
    $('y-icon').textContent=icon||'';$('y-title').textContent=title;$('y-body').textContent=text||'';
    $('y-list').innerHTML=listHtml||'';$('y-hint').textContent=hint||'';$('y-hint').hidden=!hint;
    Snd.mile();ovShow('ov-y');
}
// what the coming year holds, as one or two lines (never more)
function yearAhead(){
    const out=[],cap=homeCap();
    if(G.boxes>0&&G.hives.length<cap)out.push(owns('split')?`${G.boxes} empty deep box${G.boxes>1?'es wait':' waits'} at the wreck. Split a Full hive this spring, or give a crowded hive more room.`:`${G.boxes} empty deep box${G.boxes>1?'es wait':' waits'} at the wreck. Splitting opens in Upgrades.`);
    if(G.kp&&!G.kp.radio)out.push('The radio is still dead. Salvage the wreck and fix it, so Halloran can buy and send supplies.');
    if(G.year===3)out.push('Mites will start to show in the brood this year.');
    else if(G.year===4)out.push('Robbers will watch the hives in the summer dry spell. Guards matter now.');
    else if(G.hives.length>=cap){const c=capNext();out.push(c.open?`The yard is full. Room for a ${ordinal(c.to)} hive is open to buy.`:!c.lv?`The yard is full at ${cap}. Buying room for more opens at level 5.`:`The yard is full at ${cap}. Heal ${c.hex-c.healed} more hexes to open room for a ${ordinal(c.to)}.`);}
    const wx=WX_YEARS[G.wxType];if(wx&&wx.hint)out.push(wx.hint);
    return out.slice(0,3);
}
function yearReview(){
    const y=G._ys||{},yr=G.year-1,hx=healedHexes();
    const row=(l,v)=>`<div class="gm-row"><span>${l}</span><b>${v}</b></div>`;
    let list=row('Honey made',`${Math.round(G._totH-(y.honey||0))} lb`)
        +row('Hives',y.hives===hiveCount()?`${hiveCount()}`:`${y.hives} → ${hiveCount()}`)
        +row('Bees now',totalBees())
        +row('Hexes healed',`${hx}${hx>(y.healed||0)?` (+${hx-(y.healed||0)})`:''}`);
    const sw=(G._swarmsLost||0)-(y.swarms||0),dd=(G._hivesLost||0)-(y.dead||0);
    if(sw)list+=row('Swarms lost',sw);
    if(dd)list+=row('Hives lost',dd);
    list+=row('The weather',WX_YEARS[y.wx||'gentle'].name);
    const ahead=yearAhead();
    list+=`<div class="lv-h" style="margin-top:12px">The year ahead</div>`+ahead.map(t=>`<p class="hint" style="margin:4px 0">${t}</p>`).join('');
    G._ys={honey:G._totH,healed:hx,hives:hiveCount(),swarms:G._swarmsLost||0,dead:G._hivesLost||0,wx:G.wxType};
    showStory('🍯',`Year ${yr} in review`,G._colonyName?`${G._colonyName} wakes to spring.`:'The colony wakes to spring.','',list);
}
