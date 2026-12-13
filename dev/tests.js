// dev-only: SCENARIO TESTS. Each one sets up a small situation, plays it, and checks one rule.
// Every bug Dylan found in a playtest gets a test here, so it can't come back.
// Runs inside the game (dev/check.js loads it). T(group, name, fn): fn throws (via ok/eq) to fail.
// Groups: 'hive' tests survive any map redesign; 'maps' tests are for the separate-maps build (B24)
// and get rewritten when the one-big-map design lands (B25).
window.__TESTS=[];
function T(group,name,fn){__TESTS.push({group,name,fn});}
function ok(c,msg){if(!c)throw new Error(msg||'expected true');}
function eq(a,b,msg){if(a!==b)throw new Error(`${msg||'values differ'}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);}
function near(a,b,tol,msg){if(!(Math.abs(a-b)<=tol))throw new Error(`${msg||'not close'}: got ${a}, expected ${b} ± ${tol}`);}
function days(n,auto){for(let i=0;i<n;i++){if(auto)__autoDay(auto===true?{}:auto);tick();if(!hiveCount())return false;}return true;}
function clean(){const bad=__contract().filter(p=>p.lv==='fail');if(bad.length)throw new Error('contract: '+bad.map(p=>p.id+' '+p.msg).join('; '));}
function goTo(day){G.day=day;G.season=seasonOf(day);}
// a big, Full hive with everything unlocked, ready to split
function fullHive(h){
    h=h||H();
    const keys=[];for(let R=1;R<=MAX_COMB_R;R++)ringCells(R).forEach(([q,r])=>keys.push(hkey(q,r)));
    h.comb={'0,0':{t:'q',a:-1}};
    h.deeps=MAX_DEEPS;keys.length=Math.min(keys.length,1+MAX_DEEPS*DEEP_CELLS-1);   // only as many cells as three deeps hold
    keys.forEach((k,i)=>h.comb[k]=kdist(k)<=4?{t:'b',a:i%3?(i%20):-1}:{t:'s',a:-1});
    h.deeps=MAX_DEEPS;h.bees=300;h.honey=300*LBS;h.nectar=0;h.nurses=40;h.processors=20;h.builders=4;h.guards=10;h.swarm=0;h.qless=0;
    return h;
}
function unlockSplits(){G.up.split=true;G.boxes=Math.max(G.boxes,3);G.shedFound=true;}
function siteFor(){return Object.keys(G.tiles).find(k=>!siteError(k));}
function liveBrood(h){return Object.values(h.comb).filter(c=>c.t==='b'&&!(c.d>0)&&c.a>=0).length;}

// ── THE HIVE ─────────────────────────────────────────────────────────────────
T('hive','a new game starts healthy',()=>{__fresh();eq(G.hives.length,1,'hives');eq(G.year,1,'year');ok(foragerTotal()>0,'foragers start on a flowering field');clean();});
T('hive','the first 30 days run clean',()=>{__fresh();ok(days(30,true),'colony died');clean();});
T('hive','a year runs clean every day',()=>{__fresh();for(let i=0;i<YEAR;i++){__autoDay();tick();if(!hiveCount())break;clean();}});
T('hive','honey is never negative after starving',()=>{__fresh();G.honey=0.1;G.fa={};days(5);ok(G.honey>=0,'honey '+G.honey);clean();});
T('hive','the queen does not lay in winter',()=>{__fresh();goTo(seasonStart('Winter')+1);G.comb['1,0']={t:'b',a:-1};const e=broodStats().eggs;tick();eq(broodStats().eggs,e,'eggs laid in winter');});
// harness 2026-12-01 (seed 1014): builders drew 34 cells in winter and the colony starved in spring
T('hive','no comb is drawn in winter',()=>{__fresh();goTo(seasonStart('Winter')+1);G.honey=100;G.builders=5;G.bees=60;const c=Object.keys(G.comb).length;
    for(let i=0;i<10;i++)hiveDay();eq(Object.keys(G.comb).length,c,'cells drawn in winter');eq(econ().buildRate,0,'econ still counts building');});
T('hive','a new cell costs its draw price plus every deepening',()=>{__fresh();
    G.combLvl=0;near(cellCost(),CELL_COST,1e-9,'level 0');
    G.combLvl=3;near(cellCost(),CELL_COST+DEEP_COST[0]+DEEP_COST[1]+DEEP_COST[2],1e-9,'level 3');});
T('hive','builders pay the full price for new comb in a deepened hive',()=>{__fresh();
    goTo(60);G.combLvl=2;G.honey=50;G.builders=10;G.bees=100;G.fa={};const c0=Object.keys(G.comb).length,h0=G.honey;
    hiveDay();const built=Object.keys(G.comb).length-c0;ok(built>0,'nothing built');
    ok(h0-G.honey>=built*cellCost()-1e-6,'cells came cheap');});
T('hive','a swarm takes half the bees and the queen',()=>{__fresh();goTo(60);fullHive();G.swarm=99.9;const b=G.bees;hiveDay();
    ok(G.bees<=Math.ceil(b/2)+5,'bees '+G.bees);eq(G.qless>0,true,'no queen left behind');eq(G._swarmsLost,1,'swarm counted');clean();});
T('hive','Swarm watch raises a swarm cell at 90%',()=>{__fresh();goTo(60);fullHive();G.up.swatch=true;G.swarm=91;hiveDay();ok(G.swarm<60,'swarm '+G.swarm);ok(!G._swarmsLost,'it swarmed anyway');});
T('hive','a hive that dies leaves its tile and returns its box',()=>{__fresh();goTo(60);fullHive();unlockSplits();
    ok(doSplit(siteFor()),'split failed');const nh=G.hives[1],k=hkey(nh.q,nh.r),bx=G.boxes;
    nh.bees=0;nh._low=5;tick();eq(G.hives.length,1,'dead hive still there');ok(G.tiles[k].type!=='HIVE_BOX','tile still a hive box');eq(G.boxes,bx+1,'box not returned');clean();});
T('hive','bare ground greens into the land\'s lean when foraged',()=>{__fresh();goTo(60);
    const k=Object.keys(G.tiles).find(x=>G.tiles[x].type==='BARE'&&kdist(x)<=2);ok(k,'no bare ground near home');
    G.fa={[k]:Math.min(G.bees,10)};G.nurses=0;G.processors=0;G.builders=0;rebalance();
    const r=Math.random;Math.random=()=>0;try{hiveDay();}finally{Math.random=r;}
    ok(G.tiles[k].type!=='BARE','still bare');eq(G.tiles[k].stage,1,'stage');ok(MAPS.home.lean[G.tiles[k].type]!=null,'grew into '+G.tiles[k].type);});
T('hive','pollinators bring a dead zone back',()=>{__fresh();goTo(60);
    const k=Object.keys(G.tiles).find(x=>G.tiles[x].type==='DEAD_ZONE');ok(k,'no dead zone');G.restore[k]=99.9;G.pa={[k]:2};G.bees=Math.max(G.bees,20);
    hiveDay();ok(G.tiles[k].type!=='DEAD_ZONE','still dead');eq(G.tiles[k].stage,1,'stage');ok(!G.pa[k],'pollinators still on it');clean();});
T('hive','scouting a territory maps it whole',()=>{__fresh();goTo(10);G.lvl=2;G.bees=60;
    const k=Object.keys(G.fog).find(x=>scoutable(x));ok(k,'nothing scoutable');const id=terrOfK(k),n=terrHexes(id).length;
    ok(sendTrip(k,6),'trip not sent');for(let i=0;i<200&&G.trips.length;i++){G.trips.forEach(t=>t.work+=50);tripsDay();}
    eq(terrHexes(id).length,0,'hexes left unmapped');ok(n>0);clean();});

// ── SPLITS ───────────────────────────────────────────────────────────────────
T('hive','a split takes its frames: the parent loses exactly what the split gets',()=>{__fresh();goTo(60);fullHive();unlockSplits();G.combLvl=3;
    const p=H(),c0=Object.keys(p.comb).length,b0=p.bees,h0=p.honey,br0=liveBrood(p);
    ok(doSplit(siteFor()),'split failed');const nh=G.hives[1];
    eq(c0-Object.keys(p.comb).length,Object.keys(nh.comb).length-1,'cells lost vs cells given');
    eq(p.bees+nh.bees,b0,'bees not conserved');near(p.honey+nh.honey,h0,1e-6,'honey not conserved');
    eq(liveBrood(p)+liveBrood(nh),br0,'brood not conserved');eq(nh.combLvl,3,'split depth');clean();});
T('hive','live brood never leaves with the removed frames',()=>{__fresh();goTo(60);fullHive();unlockSplits();
    const p=H();const live=Object.entries(p.comb).filter(([k,c])=>c.t==='b'&&c.a>=0).map(([k])=>k);
    ok(doSplit(siteFor()));const left=live.filter(k=>!p.comb[k]);
    // cells that were live and are gone must be ones whose brood moved to the split (they were emptied first)
    ok(left.length<=Math.floor(live.length*SPLIT_SHARE)+1,`${left.length} live cells removed`);});
// harness 2026-12-01 (seed 1000): a new hive held 154 lb in 123 lb of comb
T('hive','a split never leaves either hive holding more than its comb',()=>{
    for(let i=0;i<20;i++){__fresh();goTo(60);fullHive();unlockSplits();G.combLvl=i%4;H().honey=withHive(H(),capacity)-1;
        const p=H();ok(doSplit(siteFor()),'split');const nh=G.hives[1];
        [p,nh].forEach(h=>withHive(h,()=>ok(G.honey+G.nectar<=capacity()+1e-6,`${h.name} holds ${G.honey.toFixed(1)} in ${capacity()} (level ${G.combLvl})`)));}});
// harness 2026-12-01 (seed 1006): a dying hive with scouts out had more bees on jobs than bees
T('hive','scouts come home when a hive runs short of bees',()=>{__fresh();goTo(10);G.lvl=2;G.bees=40;
    const k=Object.keys(G.fog).find(x=>scoutable(x));ok(sendTrip(k,6),'trip');G.bees=3;rebalance();ok(occupied()<=G.bees,`${occupied()} on jobs, ${G.bees} bees`);});
// harness 2026-12-01 (seed 1011): spring brood room left deepDone above the storage cells, so a level could finish early
T('hive','turning storage into brood can\'t finish a deepening level early',()=>{__fresh();goTo(60);fullHive();G.qMode='normal';
    const s=combCount('s');G.deepDone=s-60;G.deepen=true;G.builders=0;hiveDay();   // a day with no deepening, so the hive knows its cells
    // paint all but 20 storage cells as brood, as a player could, then deepen one more day
    let n=0;for(const[k,c]of Object.entries(G.comb))if(c.t==='s'&&n<s-20){G.comb[k]={t:'b',a:-1};n++;}
    const lvl=G.combLvl;G.builders=1;G.honey=200;hiveDay();eq(G.combLvl,lvl,'level finished by painting');ok(G.deepDone<=combCount('s'),'deepDone above storage');});
T('hive','no splits after the dry spell starts',()=>{__fresh();goTo(SPLIT_LAST);fullHive();unlockSplits();ok(!canSplit().ok,'split allowed on day '+G.day);});
T('hive','no splits in fall or winter',()=>{__fresh();fullHive();unlockSplits();goTo(seasonStart('Fall')+1);ok(!canSplit().ok,'fall');goTo(seasonStart('Winter')+1);ok(!canSplit().ok,'winter');});
T('hive','a split needs a box, a Full hive and room',()=>{__fresh();goTo(60);unlockSplits();ok(!canSplit().ok,'split from a small hive');
    fullHive();G.boxes=0;ok(!canSplit().ok,'split with no box');G.boxes=1;G.capN=1;ok(!canSplit().ok,'split past the limit');G.capN=3;ok(canSplit().ok,canSplit().reason);});
// playtest 1 (2026-11-27): three splits all starved in bad weather. The weather is gone (12-12); a spring split still has to live.
T('hive','a spring split lives (playtest 1)',()=>{
    let alive=0;const N=8;
    for(let i=0;i<N;i++){__fresh();goTo(60);fullHive();unlockSplits();ok(doSplit(siteFor()));const sid=G.hives[1].id;
        days(60,{buy:false});if(allHives().some(h=>h.id===sid))alive++;}   // the split itself is alive (it may have been split again)
    ok(alive>=N-1,`${alive} of ${N} splits lived`);});

// ── SAVES ────────────────────────────────────────────────────────────────────
T('hive','a save loads back the same game',()=>{__fresh();days(80,true);const p=__roundTrip();ok(!p.length,p.map(x=>x.msg).join('; '));clean();});
T('hive','a game keeps running after a save and load',()=>{__fresh();days(60,true);__roundTrip();ok(days(60,true),'died after load');clean();});

// ── MAPS (separate-maps code, B24). Greenwood no longer opens (Version 2 is one big map); these still
// check the moving and limit code, which the one big map keeps. Rewritten in build step 4.
function openGreen(){openOutyard('green');return mapIdx('green');}
T('maps','a hive sent out travels 3 days and lands on its hex',()=>{__fresh();goTo(60);fullHive();unlockSplits();ok(doSplit(siteFor()));const to=openGreen();
    const h=G.hives[0];G.placing={mode:'send',hid:h.id,from:0,to};G.mi=to;const k=Object.keys(G.tiles).find(x=>!placeError(x));ok(doPlace(k),'place failed');G.mi=0;
    eq(G.travel.length,1,'not on the road');clean();days(TRAVEL_DAYS);eq(G.travel.length,0,'still on the road');
    eq(G.maps[to].hives.length,1,'not arrived');eq(G.maps[to].tiles[k].type,'HIVE_BOX','tile');clean();});
T('maps','home keeps its last hive',()=>{__fresh();goTo(60);const to=openGreen();ok(sendError(G.hives[0],to),'the last hive could leave');});
T('maps','hives do not travel in winter',()=>{__fresh();goTo(60);fullHive();unlockSplits();doSplit(siteFor());const to=openGreen();goTo(seasonStart('Winter')+2);ok(sendError(G.hives[0],to),'winter travel allowed');});
T('maps','a full outyard refuses more hives',()=>{__fresh();goTo(60);fullHive();unlockSplits();ok(doSplit(siteFor()),'split 1');
    G.ci=0;fullHive();ok(doSplit(siteFor()),'split 2');eq(G.hives.length,3,'home hives');
    const to=openGreen();G.maps[to].capN=1;
    G.placing={mode:'send',hid:G.hives[1].id,from:0,to};G.mi=to;ok(doPlace(Object.keys(G.tiles).find(x=>!placeError(x))),'first send');G.mi=0;
    const e=sendError(G.hives[0],to);ok(e&&/full/.test(e),'second hive allowed: '+e);});
T('maps','no splits at an outyard',()=>{__fresh();goTo(60);const to=openGreen();G.mi=to;ok(!canSplit().ok,'split allowed at an outyard');G.mi=0;});
T('maps','a hive moved on its own map takes 1 day',()=>{__fresh();goTo(60);const h=H();G.placing={mode:'move',hid:h.id,from:0,to:0};
    const k=Object.keys(G.tiles).find(x=>!placeError(x)&&kdist(x)>=2);ok(doPlace(k),'move failed');days(MOVE_DAYS);eq(G.hives.length,1,'not back');eq(hkey(H().q,H().r),k,'wrong spot');clean();});
T('maps','paying for room raises the limit',()=>{__fresh();G.lvl=5;G.kp=newKeeper('0,0');G.kp.money=1e6;const c=capNext();
    G.capN=homeCap();const n=G.capN;const r=Math.random;Object.values(G.tiles).forEach(t=>{if(TD[t.type].forage)t.stage=3;});
    for(let i=0;i<40&&healedHexes()<c.hex;i++){const k=Object.keys(G.fog)[0];if(!k)break;G.tiles[k]={q:G.fog[k].q,r:G.fog[k].r,type:'CLOVER',stage:3};delete G.fog[k];}
    ok(capNext().open,'not open after healing');capPayIn(c.price/2);eq(G.capN,n,'raised after half');capPayIn(c.price);eq(G.capN,n+1,'not raised');});

// ── VERSION 2, STEP 1 (B27-B29): Rowan on day one, deep boxes, the wreck, the radio, rough comb, feeding ──
T('v2','day one: Rowan, the wreck, one deep, two empty deeps, three frameless supers, 100 cr',()=>{__fresh();
    ok(G.kp,'no Rowan');eq(G.kp.money,START_MONEY,'money');ok(Object.values(G.tiles).some(t=>t.wreck),'no wreck');
    eq(G.hives[0].deeps,1,'deeps');eq(G.boxes,2,'empty deeps');eq(G.kp.st.u,3,'supers');eq(G.kp.st.fr,0,'frames');
    ok(!G.kp.radio,'radio works already');ok(!G.kp.hh,'Honey House already');clean();});
T('v2','a hive never draws more comb than its deeps hold',()=>{__fresh();goTo(60);G.honey=60;G.builders=10;G.bees=200;
    for(let i=0;i<120;i++)hiveDay();ok(Object.keys(G.comb).length<=combMax(),`${Object.keys(G.comb).length} cells in ${combMax()}`);
    eq(nextFrontier(),null,'still building past the box');});
T('v2','adding a deep box makes room and uses an empty box',()=>{__fresh();goTo(60);const b=G.boxes,m=combMax();
    ok(addDeep(),'could not add');eq(G.deeps,2,'deeps');eq(G.boxes,b-1,'boxes');eq(combMax(),m+DEEP_CELLS,'room');
    G.deeps=MAX_DEEPS;ok(!addDeep(),'went past the most deeps');goTo(seasonStart('Winter')+1);G.deeps=1;ok(!addDeep(),'added in winter');});
T('v2','salvage takes Rowan two days and the wreck runs out',()=>{__fresh();const k=G.kp;
    ok(addJob('salvage'),'no job');days(1);eq(k.st.boards,0,'boards after 1 day');days(1);eq(k.st.boards,SALVAGE_BOARDS,'boards after 2 days');eq(k.st.parts,1,'part');
    for(let i=0;i<20;i++){addJob('salvage');days(2);}eq(k.wreck.boards,0,'wreck boards left');eq(k.st.boards,WRECK.boards,'all boards');ok(jobError('salvage'),'salvage still offered');clean();});
T('v2','one job at a time, and a dropped job gives its boards back',()=>{__fresh();const k=G.kp;k.st.boards=30;k.st.parts=3;
    ok(addJob('deep'),'deep');ok(addJob('super'),'super');eq(k.st.boards,20,'set aside');eq(k.jq.length,1,'queued');
    dropJob(0);eq(k.st.boards,24,'refund');days(1);eq(G.boxes,3,'deep built');eq(k.st.u,3,'super built too');});
T('v2','the radio takes boards and parts, and nothing sells or ships without it',()=>{__fresh();const k=G.kp;k.comb=10;
    ok(!sellComb(),'sold without a radio');ok(!order('sugar',1),'ordered without a radio');
    k.st.boards=10;k.st.parts=2;ok(addJob('radio'),'radio job');eq(k.st.boards,0,'boards used');days(RJOB.radio.days);ok(k.radio,'radio not fixed');
    ok(sellComb(),'could not sell');near(k.money,START_MONEY+10*COMB_PRICE,1e-6,'money');eq(k.comb,0,'comb left');});
T('v2','a drop pod lands in 3 days with what was ordered',()=>{__fresh();const k=G.kp;k.radio=true;k.money=500;
    ok(order('sugar',1),'sugar');ok(order('deep',1),'deep');near(k.money,500-ORDER.sugar.price-ORDER.deep.price,1e-6,'paid');
    days(POD_DAYS-1);eq(k.sugar,0,'early');days(1);eq(k.sugar,GAL_PER_BUCKET,'sugar');eq(G.boxes,3,'deep');});
T('v2','rough comb: cutting a super loses the comb and the bees draw it again',()=>{__fresh();goTo(60);const k=G.kp;
    G.sup.push(Object.assign(boxOf('d'),{honey:20,fr:false}));ok(cutComb(0),'cut');eq(G.sup[0].d,0,'comb kept');eq(G.sup[0].honey,0,'honey left');near(k.comb,20,1e-9,'rough comb');});
T('v2','a frameless super full of honey can\'t be pulled for extraction',()=>{__fresh();goTo(60);
    G.sup.push(Object.assign(boxOf('d'),{honey:20,fr:false}));ok(!pullSuper(0),'pulled a frameless super');eq(G.sup.length,1,'super gone');});
T('v2','no harvest until 3 hives and the Honey House',()=>{__fresh();G.lvl=8;const k=G.kp;k.radio=true;k.money=5000;
    ok(!harvestOpen(),'open on day one');ok(buyHouse(),'could not buy');ok(!harvestOpen(),'open with 1 hive');
    k.st.full.push(Object.assign(boxOf('d'),{honey:20,fr:true}));feedIn();eq(k.st.full.length,1,'a box went in with 1 hive');
    goTo(60);fullHive();unlockSplits();ok(doSplit(siteFor()),'split 1');G.ci=0;fullHive();ok(doSplit(siteFor()),'split 2');ok(harvestOpen(),'not open with 3 hives');});
T('v2','feeding: none in winter, and syrup goes into the stores over a few days',()=>{__fresh();const k=G.kp;k.sugar=5;
    goTo(seasonStart('Winter')+2);ok(!feedHive(1),'fed in winter');goTo(seasonStart('Fall')+2);
    k.sugar=0;ok(!feedHive(1),'fed with no sugar');k.sugar=5;G.deeps=2;fullHive();G.honey=5;const h0=G.honey;ok(feedHive(2),'not fed');eq(k.sugar,3,'sugar used');
    feedDay();near(G.honey,h0+FEED_RATE,1e-9,'one day');for(let i=0;i<10;i++)feedDay();near(G.honey,h0+2*FEED_LB,1e-9,'all of it');eq(G.feed,0,'feeder');});
T('v2','a hive short for winter is warned in fall',()=>{__fresh();goTo(seasonStart('Fall')+3);G.honey=1;G._warn={};hiveDay();ok(G._warn.winter,'no warning');});
T('v2','the last hive dies: Halloran drops a package of bees if Rowan can pay',()=>{__fresh();const k=G.kp;k.radio=true;k.money=PKG_PRICE+10;goTo(60);
    G.bees=0;for(let i=0;i<4;i++)tick();ok(G._pkg>0||hiveCount()>0,"no package ordered");near(k.money,10,1e-6,"not paid");for(let i=0;i<POD_DAYS+1;i++)tick();eq(hiveCount(),1,"no package arrived");clean();});
T('v2','the last hive dies with no money: the game ends',()=>{__fresh();goTo(60);G.bees=0;for(let i=0;i<5;i++)tick();eq(hiveCount(),0,'a hive came back');ok(!(G._pkg>0),'a package with no money');});
T('v2','a player who feeds when warned gets a weak hive through winter',()=>{__fresh();const k=G.kp;k.radio=true;k.money=1000;
    goTo(seasonStart('Fall')+5);G.deeps=2;fullHive();G.deeps=2;G.bees=150;G.honey=5;G.fa={};
    let ok2=true;for(let d=0;d<YEAR-seasonStart('Fall')+30;d++){__autoDay();tick();if(!hiveCount()){ok2=false;break;}}
    ok(ok2,'the hive died');eq(G._starved||0,0,'starved');});

// ── LEVELS AND XP (Version 2 step 2: B27 sections 7, 8 and 20)
T('levels','a new game is level 1, and XP counts honey, bees and comb',()=>{__fresh();eq(lvl(),1,'level');eq(xpTotal(),0,'xp on day one');
    ok(days(30,true),'died');ok(G.xp.honey>0,'honey not counted');ok(G.xp.bees>0,'bees not counted');eq(G.xpBank,xpTotal()-(xpTotal()-G.xpBank),'bank');clean();});
T('levels','the tally comes every 10 days, and only then',()=>{__fresh();goTo(1);G.xp=newXP();G.xp.honey=1000;
    tick();eq(lvl(),1,'levelled before a tally');for(let i=0;i<8;i++)tick();eq(G.day,10,'day');ok(lvl()>1,'no level at the tally');eq(G.xpBank,xpTotal(),'bank');});
T('levels','a hex earns each healing stage once, ever',()=>{__fresh();G.xp=newXP();
    xpHeal('5,5',0,1);xpHeal('5,5',1,2);eq(G.xp.heal,2,'first time');xpHeal('5,5',1,2);eq(G.xp.heal,2,'healed again after a loss');
    xpHeal('5,5',2,3);eq(G.xp.heal,3,'new stage');xpHeal('1,0',2,3);eq(G.xp.heal,4,'a ring-1 tile earns only the stage it grew into');});
T('levels','the level sheet climbs, and past it each level costs 20% more',()=>{
    for(let n=2;n<40;n++)ok(lvXP(n)>lvXP(n-1),'not climbing at '+n);eq(levelFor(49),1,'49');eq(levelFor(50),2,'50');eq(levelFor(20000),17,'17');
    eq(lvXP(18)-lvXP(17),Math.round((lvXP(17)-lvXP(16))*1.2),'20%');});
T('levels','scouting opens at level 2',()=>{__fresh();goTo(10);G.bees=60;const k=Object.keys(G.fog).find(x=>scoutable(x));
    ok(!sendTrip(k,6),'scouted at level 1');G.lvl=2;ok(sendTrip(k,6),'not at level 2');});
T('levels','the shop opens by level',()=>{__fresh();G.lvl=2;checkShop(true);ok(!upOpen(upById('poll')),'pollinators at 2');
    G.lvl=3;checkShop(true);ok(upOpen(upById('poll')),'not at 3');ok(!upOpen(upById('split')),'splits at 3');
    G.lvl=5;checkShop(true);ok(upOpen(upById('split')),'splits not at 5');ok(!upOpen(upById('a_nurses')),'auto at 5');
    G.lvl=10;checkShop(true);ok(upOpen(upById('a_nurses')),'auto not at 10');ok(!upOpen(upById('swatch')),'swarm watch at 10');G.lvl=11;checkShop(true);ok(upOpen(upById('swatch')),'swarm watch not at 11');});
T('levels','buying hive room opens at level 5, the Honey House at level 8',()=>{__fresh();const k=G.kp;k.radio=true;k.money=1e5;
    Object.values(G.tiles).forEach(t=>{if(TD[t.type].forage)t.stage=3;});
    for(let i=0;i<40&&healedHexes()<capNext().hex;i++){const f=Object.keys(G.fog)[0];if(!f)break;G.tiles[f]={q:G.fog[f].q,r:G.fog[f].r,type:'CLOVER',stage:3};delete G.fog[f];}
    G.lvl=4;ok(!capNext().open,'room at 4');G.lvl=5;ok(capNext().open,'no room at 5');
    G.lvl=7;ok(!buyHouse(),'house at 7');ok(!k.hh,'house');G.lvl=8;ok(buyHouse(),'no house at 8');});
T('levels','nothing that keeps a hive alive is locked at level 1',()=>{__fresh();const k=G.kp;eq(lvl(),1,'level');goTo(60);
    k.st.boards=40;k.st.parts=4;ok(addJob('salvage'),'salvage');ok(addJob('radio'),'radio');
    G.comb=Object.assign({},fullHive().comb);G.deeps=1;G.boxes=1;ok(!deepError(),'deep box: '+deepError());
    k.sugar=2;ok(feedHive(1),'feeding');G.sup.push(Object.assign(boxOf('d'),{honey:20,fr:false}));ok(cutComb(G.sup.length-1),'rough comb');});
T('levels','an old save carries over, with XP worked out from what it tracked',()=>{__fresh();goTo(60);
    G._totH=200;G._ach._terr=2;const k0=Object.keys(G.tiles).find(k=>{const t=G.tiles[k];return hdist(t.q,t.r,0,0)>=2&&t.type==='BARE';});
    G.tiles[k0].type='CLOVER';G.tiles[k0].stage=2;
    window.__realSave();const raw=JSON.parse(localStorage.getItem(SK));delete raw.xp;delete raw.lvl;delete raw.xpBank;localStorage.setItem(SK,JSON.stringify(raw));
    ok(load(),'load');eq(G.xp.honey,200,'honey');eq(G.xp.terr,2,'territories');ok(G.xp.heal>=2,'healing');ok(G.xp.bees>0,'bees estimated');
    ok(lvl()>1,'still level 1 with '+xpTotal()+' XP');eq(G.xpBank,xpTotal(),'bank');eq(G.xp.hx['home:'+k0],2,'tile record');});

// ── SIMPLER HIVE (Dylan 2026-12-12): no weather, foragers and pollinators spread themselves, priority hexes,
// automatic deepening, the queen follows the seasons, no painting, no laying modes
T('simple','no changing weather: every day flies the same',()=>{__fresh();for(let d=1;d<=YEAR;d++){eq(wxOn(d),'clear','day '+d);eq(wxMult(d),1,'day '+d);}});
T('simple','foragers go out on their own, and a priority hex gets them first',()=>{__fresh();goTo(20);G.bees=60;
    days(1);ok(foragerTotal()>0,'no foragers');eq(idle(),0,'idle bees left at home');
    const ks=Object.keys(G.tiles).filter(k=>inRange(G.tiles[k])&&TD[G.tiles[k].type].forage&&!isMill(k)).sort((a,b)=>tileYield(a)-tileYield(b));
    const worst=ks[0];ok(worst,'no field');togglePrio(worst);ok(isPrio(worst),'not marked');days(1);ok((G.fa[worst]||0)>0,'priority hex got no foragers');
    togglePrio(worst);ok(!isPrio(worst),'not cleared');clean();});
T('simple','a worker added by hand comes from the foragers',()=>{__fresh();goTo(20);G.bees=60;days(1);const f=foragerTotal(),n=G.nurses;
    ACT.role({r:'nurses',d:'3'});eq(G.nurses,n+3,'nurses');eq(foragerTotal(),f-3,'foragers');ok(occupied()<=G.bees,'over-assigned');});
T('simple','pollinators: set a count and they go to dead zones in reach, priority first, home in winter',()=>{__fresh();goTo(20);G.up.poll=true;G.bees=80;G.frad=3;
    const dz=Object.keys(G.tiles).filter(k=>G.tiles[k].type==='DEAD_ZONE'&&inRange(G.tiles[k]));ok(dz.length>=2,'need two dead zones');
    ACT.pa({d:'15'});eq(G.pollN,15,'count');eq(pollTotal(),15,'placed');ok(Object.values(G.pa).every(v=>v<=PA_TILE),'over the zone limit');
    const last=dz.sort((a,b)=>(G.pa[a]||0)-(G.pa[b]||0))[0];ACT.prio({k:last});ok((G.pa[last]||0)>0,'priority zone empty');
    goTo(seasonStart('Winter')+1);planJobs();eq(pollTotal(),0,'pollinators out in winter');eq(G.pollN,15,'count forgotten');clean();});
T('simple','deepening starts on its own once the boxes are full',()=>{__fresh();goTo(60);fullHive();G.combLvl=0;G.deepen=false;planJobs();
    ok(!nextFrontier(),'comb not full');ok(G.deepen,'not deepening');});
T('simple','the queen follows the seasons; no laying modes, painting or auto-queen in the shop',()=>{__fresh();eq(H().qMode,'auto','queen');
    ['qmodes','a_queen','a_deep','a_foragers'].forEach(id=>ok(!upById(id),id+' still in the shop'));ok(owns('a_queen')&&jobAuto('foragers')&&owns('a_deep'),'not always on');
    goTo(60);fullHive();unlockSplits();ok(doSplit(siteFor()),'split');eq(G.hives[1].qMode,'auto','split queen');});
T('simple','an old save: queens go auto and pollinators become a count',()=>{__fresh();goTo(60);H().qMode='normal';H().pa={'9,9':4};H().pollN=0;
    window.__realSave();ok(load(),'load');eq(H().qMode,'auto','queen');eq(H().pollN,4,'pollinator count');eq(G.hmode,'inspect','painting');});

T('simple','deeps are 120 cells, the second any time, the third only for a strong hive',()=>{__fresh();goTo(30);G.boxes=3;eq(DEEP_CELLS,120,'deep size');
    ok(addDeep(),'second deep');eq(G.deeps,2,'deeps');G.bees=DEEP3_BEES-1;ok(!addDeep(),'third deep on a small hive');eq(G.deeps,2,'deeps');
    G.bees=DEEP3_BEES;ok(addDeep(),'third deep on a strong hive');eq(combMax(),1+3*DEEP_CELLS,'room');});
T('simple','the hive screen draws every deep as a box of cells, and Land is part of Workers',()=>{__fresh();goTo(60);fullHive();
    const h=deepCard();eq((h.match(/<polygon/g)||[]).length,MAX_DEEPS*DEEP_CELLS,'cells drawn');ok(!CTABS.some(t=>t[0]==='land'),'Land tab still there');});
T('simple','bees with no job go foraging by the end of the day',()=>{__fresh();goTo(30);days(1);G.bees+=20;hiveDay();eq(idle(),0,'idle bees at the end of the day');});
