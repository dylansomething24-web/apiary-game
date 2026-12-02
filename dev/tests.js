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
    keys.forEach((k,i)=>h.comb[k]=kdist(k)<=4?{t:'b',a:i%3?(i%20):-1}:{t:'s',a:-1});
    h.bees=300;h.honey=300;h.nectar=0;h.nurses=40;h.processors=20;h.builders=4;h.guards=10;h.swarm=0;h.qless=0;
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
T('hive','scouting a territory maps it whole',()=>{__fresh();goTo(10);G.bees=60;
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
T('hive','scouts come home when a hive runs short of bees',()=>{__fresh();goTo(10);G.bees=40;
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
// playtest 1 (2026-11-27): three splits all starved in bad weather
T('hive','a spring split survives two weeks of rain (playtest 1)',()=>{
    let alive=0;const N=8;
    for(let i=0;i<N;i++){__fresh();goTo(60);fullHive();unlockSplits();ok(doSplit(siteFor()));
        for(let d=0;d<14;d++)G.wx[G.day+d-1]='rain';
        days(60,{buy:false});if(G.hives.length===2)alive++;}
    ok(alive>=N-1,`${alive} of ${N} splits lived`);});

// ── SAVES ────────────────────────────────────────────────────────────────────
T('hive','a save loads back the same game',()=>{__fresh();days(80,true);const p=__roundTrip();ok(!p.length,p.map(x=>x.msg).join('; '));clean();});
T('hive','a game keeps running after a save and load',()=>{__fresh();days(60,true);__roundTrip();ok(days(60,true),'died after load');clean();});

// ── MAPS (separate-maps build, B24; rewritten for one big map, B25) ─────────
function openGreen(){openOutyard('green');return mapIdx('green');}
// playtest 2026-11-27: Greenwood never showed up on a 5-year save loaded mid-summer
T('maps','Greenwood opens on any summer or fall day once home has filled',()=>{__fresh();G.year=5;G._homeFull=G.year-1;goTo(80);tick();ok(mapIdx('green')>=0,'not open mid-summer');});
T('maps','Greenwood waits until the year after home first fills',()=>{__fresh();G._homeFull=G.year;goTo(80);tick();ok(mapIdx('green')<0,'opened the same year');});
T('maps','an old v8 save moves in as the home map',()=>{__fresh();days(20,true);
    const o={};Object.keys(G).forEach(k=>{if(!TRANSIENT.includes(k)&&k!=='maps'&&k!=='mi'&&k!=='travel')o[k]=G[k];});
    MFIELDS.forEach(k=>o[k]=G[k]);delete localStorage._store[SK];localStorage.setItem(SK_OLD,JSON.stringify(o));
    ok(load(),'v8 save would not load');eq(G.maps.length,1,'maps');eq(G.maps[0].hives.length,1,'home hive');clean();});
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
T('maps','paying for room raises the limit',()=>{__fresh();G.kp=newKeeper('0,0');G.kp.money=1e6;const c=capNext();
    G.capN=homeCap();const n=G.capN;const r=Math.random;Object.values(G.tiles).forEach(t=>{if(TD[t.type].forage)t.stage=3;});
    for(let i=0;i<40&&healedHexes()<c.hex;i++){const k=Object.keys(G.fog)[0];if(!k)break;G.tiles[k]={q:G.fog[k].q,r:G.fog[k].r,type:'CLOVER',stage:3};delete G.fog[k];}
    ok(capNext().open,'not open after healing');capPayIn(c.price/2);eq(G.capN,n,'raised after half');capPayIn(c.price);eq(G.capN,n+1,'not raised');});
