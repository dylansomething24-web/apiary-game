// ── CONSTANTS ─────────────────────────────────────────────────────────────────
const S3=Math.sqrt(3),SZ=38,HS=22;
const SEASONS=['Spring','Summer','Fall','Winter'],SLEN=[50,70,50,30],YEAR=200;   // B01: the 200-day year
const SCOL={Spring:'#5fd07a',Summer:'#f0c838',Fall:'#e07a30',Winter:'#8ab8e8'};
const STG=['Barren','Sparse','Recovering','Thriving'];
const STAGE_MULT=[0.25,0.6,1,1.3];
const LAY={conserve:2,normal:4,overdrive:7};      // eggs per day
// Version 2 (B27): honey is in real-feeling pounds. Everything a hive makes or eats is scaled by LBS, so a
// full deep holds about what a real one does and a strong hive needs about 40 lb for winter.
const LBS=0.25;
const DEEP_CAPS=[0.5,0.58,0.66,0.75];   // lb one storage cell holds, by comb level: a deep full of honey is about 45 lb, a super about 40 (real-feeling)
const DEEP_COST=[0.15,0.25,0.35].map(v=>v*LBS); // lb honey (wax) to deepen one cell to the next level
const DEEP_RATE=1.5;     // cells one builder deepens per day
const CELL_COST=0.4*LBS;     // lb honey (as wax) per new cell
const BUILD_RATE=0.5;    // cells per builder per day
const PROC_RATE=1.2*LBS;     // lb nectar per processor per day
const PROC_EFF=0.75;     // nectar → honey
const NURSE_CAP=4;       // larvae one nurse can feed
const LARVA_COST=0.04*LBS;   // lb honey per larva per day
const ADULT_COST=0.04*LBS,WINTER_COST=0.03*LBS;   // winter is twice as long now (30 days), so it costs half per day
const FORAGE_K=0.045*LBS;     // nectar per bee per forage point per day (B21: lowered from 0.07)
const MAX_COMB_R=11;     // 397 cells: room for three 120-cell deeps (12-12)
const MAX_CELLS=3*MAX_COMB_R*(MAX_COMB_R+1)+1;
// deep boxes (B27 section 4): the brood nest is boxes, each 90 cells. A hive draws no more comb than its
// boxes hold; three deeps are the old full comb.
const DEEP_CELLS=120,MAX_DEEPS=3;   // 10 x 12 cells: a deep is about 1.5 times a 10 x 8 super, like the real boxes (12-12)
const DEEP_W=10,DEEP_H=12,DEEP3_BEES=150;   // the third deep needs a hive this strong (Dylan 12-12)
const SWARM_CELL=5*LBS;   // honey a queen cell costs
// ── ROWAN AND THE WRECK (B27, B28, B29): money in credits, salvage before forests, Halloran over the radio ──
const START_MONEY=100;
const WRECK={boards:60,parts:6};
const RJOB={   // Rowan does one job at a time; a job's boards and parts are set aside when it's queued
    salvage:{name:'Salvage the wreck',days:2},
    radio:  {name:'Fix the radio',days:3,boards:10,parts:2},
    deep:   {name:'Build a deep box',days:1,boards:6},
    super:  {name:'Build a super',days:1,boards:4},
    frames: {name:'Build a set of frames',days:1,boards:2},
};
const SALVAGE_BOARDS=10,RJOB_QUEUE=4;
const ORDER={sugar:{name:'Sugar syrup',unit:'bucket (5 gallons)',price:40},deep:{name:'Deep box',unit:'box',price:60},
    super:{name:'Super',unit:'box',price:45},frames:{name:'Frames',unit:'set',price:25}};
const POD_DAYS=3,COMB_PRICE=5,HH_PRICE=1200,PKG_PRICE=250,HARVEST_HIVES=3;
const FEED_LB=10,FEED_RATE=3,GAL_PER_BUCKET=5;   // a gallon of syrup is about 10 lb of stores; the bees take 3 lb a day
function cr(v){return`${money(v)} cr`;}
// bees die faster instead of laying slower (B01, B21): share that dies each day
const DEATH={forager:.025,house:.010,winter:.004};
const TILE_SLOTS=[8,12,16,20];   // foragers one tile can feed per day, by health stage (all hives together)
const DIST_LOSS=0.08;    // each tile beyond the first costs a forager 8% of its load (flight effort)
const PA_RATE=0.5;       // % of a dead zone one pollinator restores per day
const HEAL_RATE=0.003;   // daily chance per forager that its tile improves a stage
const SPLIT_MINDIST=2,SPLIT_MAXDIST=4,SPLIT_SHARE=0.3,SPLIT_HONEY=0.3,SPLIT_COMB=0.3,SPLIT_LAST=110;   // last split day = start of the dry spell
const FULL_AT=0.9;       // a hive is Full at 90% of its comb cap (B19)
const REACH_AT=[80,180]; // bees for forage reach 2 and 3
// ── THE HOME HIVE CAP (B21, B22) ──
// Starts at 3. Each raise is unlocked by healing hexes, then bought with money (paid in parts).
const CAP_START=3;
const CAP_STEPS=[{hex:25,price:500},{hex:50,price:1700},{hex:80,price:4000}];   // a third of the old prices (Dylan 12-01)
// outyards (B24): every other map starts with room for 2, and raises the same way, a little cheaper
const OUT_CAP_START=2;
const OUT_CAP_STEPS=[{hex:12,price:2000},{hex:24,price:6000},{hex:40,price:14000}];
function capStep(n,id){   // the raise from n to n+1 slots on map id
    const home=(id||(G&&G.maps?curMap().id:'home'))==='home',T=home?CAP_STEPS:OUT_CAP_STEPS;
    const i=n-(home?CAP_START:OUT_CAP_START);if(i<T.length)return T[Math.max(0,i)];
    const last=T[T.length-1],x=i-T.length+1;
    return{hex:last.hex+35*x,price:Math.round(last.price*Math.pow(2.2,x)/100)*100};
}
// ── THE MAPS (B23, B24): home makes the splits, outyards heal land and make honey ──
// lean: what bare land tends to grow into once it greens. wood: grown fields slowly turn to forest.
const MAPS={
    home: {name:'The Apiary',short:'Home',icon:'🏡',lean:{WILDFLOWER:4,CLOVER:2,SUNFLOWER:1,FOREST:1},cap0:3,wood:false},
    green:{name:'Greenwood',short:'Greenwood',icon:'🌲',lean:{FOREST:5,WILDFLOWER:2,CLOVER:1},cap0:2,wood:true},
};
const TRAVEL_DAYS=3,MOVE_DAYS=1,BLD_MOVE_DAYS=2,WOOD_RATE=1/360;   // a grown field on a wooded map turns to young forest in about two years
const SHED_BOXES=3;
const HIVE_NAMES=['Bramble','Clover','Linden','Hazel','Sorrel','Willow','Thistle','Marigold','Tansy','Juniper','Aster','Yarrow','Elder','Meadowsweet','Heather','Fennel'];
const AUTO_LAY={Spring:'overdrive',Summer:'normal',Fall:'conserve',Winter:'conserve'};
const SITE_TYPES=['WILDFLOWER','FOREST','CLOVER','SUNFLOWER','BARE'];

const TD={
    WILDFLOWER:{label:'Wildflower Meadow',forage:3,fill:[0x3a3222,0x4a5a2c,0x5a8a36,0x6cae44],desc:'Mixed blooms. Reliable all season and quick to heal.'},
    FOREST:    {label:'Forest Edge',      forage:2,fill:[0x2c2a1e,0x2e4a26,0x2c6232,0x26803c],desc:'Linden and basswood. Slower, but steady.'},
    CLOVER:    {label:'Clover Field',     forage:4,fill:[0x363222,0x406232,0x4c8c3e,0x5ab44a],desc:'Dense white clover. The best ground forage.'},
    SUNFLOWER: {label:'Sunflower Field',  forage:4,fill:[0x3c3218,0x5c5222,0x8c7622,0xb49424],desc:'Big heads, heavy nectar. Loves summer.'},
    BARE:      {label:'Bare Ground',      forage:1.5,fill:[0x34302a,0x34302a,0x34302a,0x34302a],desc:'Cracked ground with a few weeds. Foragers working it bring it back, and it greens into whatever this land leans toward.'},
    WATER:     {label:'Freshwater',       forage:0,fill:[0x1c4478,0x1c4478,0x1c4478,0x1c4478],desc:'No nectar, but flowers beside water yield 10% more.'},
    DEAD_ZONE: {label:'Dead Zone',        forage:0,fill:[0x2c1e16,0x2c1e16,0x2c1e16,0x2c1e16],desc:'Touched by the Stillness. Pollinators can bring it back.'},
    STRUCTURE: {label:'Old Structure',    forage:0,fill:[0x4a4842,0x4a4842,0x4a4842,0x4a4842],desc:'Something people left behind.'},
    HIVE_BOX:  {label:'Your Hive',        forage:0,fill:[0x8a6010,0x8a6010,0x8a6010,0x8a6010],desc:'Home.'},
};
function lighten(c,a){const r=Math.min(255,((c>>16)&255)+a),g=Math.min(255,((c>>8)&255)+a),b=Math.min(255,(c&255)+a);return(r<<16)|(g<<8)|b;}

// ── THE BLOOM CALENDAR (B01 section 2, B21 section 5) ──
// Each flower type has its own windows: [from day, nectar multiplier]. Day 1 is the first day of spring.
const BLOOM={
    WILDFLOWER:[[1,1.1],[51,1.2],[80,1.1],[110,.45],[126,1.2],[156,.6],[171,0]],
    FOREST:    [[1,1.2],[51,.7],[80,1.8],[106,.8],[110,.45],[126,.4],[171,0]],
    CLOVER:    [[1,.8],[55,1.5],[110,.45],[126,.5],[171,0]],
    SUNFLOWER: [[1,.4],[51,.7],[85,1.7],[110,.45],[126,.6],[156,.3],[171,0]],
    BARE:      [[1,.6],[110,.35],[126,.5],[171,0]],
};
const BLOOM_EVENTS=[[1,'Willow and fruit blossom'],[55,'White clover'],[80,'Linden'],[85,'Sunflowers'],[110,'The dry spell'],[126,'Goldenrod and aster'],[156,'The last asters'],[171,'Winter rest']];
const DEARTH=[110,125];
function bloomMult(type,d){const w=BLOOM[type];if(!w)return 0;let m=0;for(const[f,v]of w)if(d>=f)m=v;return m;}
function bloomNow(d){let cur=BLOOM_EVENTS[0],nxt=null;for(const e of BLOOM_EVENTS){if(d>=e[0])cur=e;else{nxt=e;break;}}return{cur,nxt};}
// ── WEATHER: spells of 2 to 6 days, and each year rolls its own pattern ──
const WX={clear:{icon:'☀',label:'Clear',m:1},cloud:{icon:'☁',label:'Cloudy',m:.7},rain:{icon:'☂',label:'Rain',m:0},heat:{icon:'♨',label:'Heat',m:.85},cold:{icon:'❄',label:'Cold',m:0}};
const WX_YEARS={
    gentle:    {name:'a gentle year',      hint:'',w:{Spring:[6,3,1,0],Summer:[7,2,1,0],Fall:[6,3,1,0]}},
    fair:      {name:'a fair year',        hint:'The old signs point to a fair year.',w:{}},
    wetspring: {name:'a wet spring',       hint:'The old signs point to a wet spring.',w:{Spring:[3,3,5,0]}},
    hotsummer: {name:'a hot, dry summer',  hint:'The old signs point to a hot, dry summer.',w:{Summer:[5,1,.4,4]}},
    wetfall:   {name:'a wet fall',         hint:'The old signs point to a wet fall.',w:{Fall:[3,3,4,0]}},
};
const WX_BASE={Spring:[5,3,2,0],Summer:[6,2,1,1.5],Fall:[5,3,2,.3]};
function rollYearType(y){if(y<=1)return'gentle';const ks=['fair','fair','wetspring','hotsummer','wetfall'];return ks[~~(Math.random()*ks.length)];}
function makeWeather(y,type){
    type=type||rollYearType(y);const out=[];const kinds=['clear','cloud','rain','heat'];
    while(out.length<YEAR){
        const s=seasonOf(out.length+1);
        let k='cold';
        if(s!=='Winter'){
            const w=(WX_YEARS[type].w[s])||WX_BASE[s];
            let r=Math.random()*w.reduce((a,b)=>a+b,0);k=kinds[3];
            for(let i=0;i<4;i++){r-=w[i];if(r<=0){k=kinds[i];break;}}
        }
        const len=2+~~(Math.random()*5);
        for(let i=0;i<len&&out.length<YEAR;i++)out.push(k);
    }
    return out;
}
// the changing weather is gone (Dylan 2026-12-12): every day is clear. The bloom seasons stay. The old
// weather tables are kept above only so older saves still load.
function wxOn(d){return'clear';}
function wxMult(d){return 1;}
// ── HEX MATH (pointy-top axial) ───────────────────────────────────────────────
const DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
function h2p(q,r){return{x:SZ*S3*(q+r/2),y:SZ*1.5*r};}
function hv2p(q,r){return{x:HS*S3*(q+r/2),y:HS*1.5*r};}
function p2h(px,py,sz=SZ){
    const fr=py/(sz*1.5),fq=px/(sz*S3)-fr/2,fs=-fq-fr;
    let q=Math.round(fq),r=Math.round(fr),s=Math.round(fs);
    const dq=Math.abs(q-fq),dr=Math.abs(r-fr),ds=Math.abs(s-fs);
    if(dq>dr&&dq>ds)q=-r-s;else if(dr>ds)r=-q-s;
    return{q,r};
}
function hkey(q,r){return q+','+r;}
function kq(k){const[q,r]=k.split(',').map(Number);return{q,r};}
function hdist(q1,r1,q2=0,r2=0){return(Math.abs(q1-q2)+Math.abs(q1+r1-q2-r2)+Math.abs(r1-r2))/2;}
function kdist(k){const{q,r}=kq(k);return hdist(q,r);}
function nbrs(q,r){return DIRS.map(([dq,dr])=>[q+dq,r+dr]);}
function ringCells(R){if(R===0)return[[0,0]];const out=[];let q=-R,r=R;for(let s=0;s<6;s++)for(let i=0;i<R;i++){out.push([q,r]);q+=DIRS[s][0];r+=DIRS[s][1];}return out;}
function cors(cx,cy,sz){const p=[];for(let i=0;i<6;i++){const a=Math.PI/180*(60*i-30);p.push(cx+sz*Math.cos(a),cy+sz*Math.sin(a));}return p;}

// ── WORLD GENERATION ──────────────────────────────────────────────────────────
function pick(w){const pool=[];Object.entries(w).forEach(([t,n])=>{for(let i=0;i<n;i++)pool.push(t);});return pool[~~(Math.random()*pool.length)];}
// Every map starts barren (B24 section 3): bare ground the bees bring back. Home keeps the meadow
// pocket around the first hive, the one patch still flowering, or the first spring can't be survived.
function makeMap(id){
    id=id||'home';const tiles={},lean=MAPS[id].lean;
    if(id==='home'){
        tiles['0,0']={q:0,r:0,type:'HIVE_BOX',stage:3,was:{type:'WILDFLOWER',stage:2}};
        ringCells(1).forEach(([q,r],i)=>{
            const t=i===3?pick({WATER:1,WILDFLOWER:2}):pick({WILDFLOWER:3,CLOVER:2,SUNFLOWER:1,FOREST:1});
            tiles[hkey(q,r)]={q,r,type:t,stage:2};
        });
        for(let R=2;R<=3;R++)ringCells(R).forEach(([q,r])=>{
            const t=pick({BARE:9,DEAD_ZONE:R===2?5:6,WATER:1,STRUCTURE:R===3?1:0});
            tiles[hkey(q,r)]={q,r,type:t,stage:0};
        });
        // the wreck of the Seedling (B28): two hexes out, where Rowan came down. It's the shed and the salvage.
        const[sq,sr]=ringCells(2)[~~(Math.random()*12)];
        tiles[hkey(sq,sr)]={q:sq,r:sr,type:'STRUCTURE',stage:0,wreck:true};
        return tiles;
    }
    // an outyard: a clearing just greening, then bare ground and a little water
    tiles['0,0']={q:0,r:0,type:pick(lean),stage:1};
    ringCells(1).forEach(([q,r])=>{tiles[hkey(q,r)]={q,r,type:pick(lean),stage:1};});
    for(let R=2;R<=3;R++)ringCells(R).forEach(([q,r])=>{
        tiles[hkey(q,r)]={q,r,type:pick({BARE:8,DEAD_ZONE:6,WATER:1}),stage:0};
    });
    return tiles;
}
// what a bare hex greens into: the map's lean, pulled toward what grows next to it
function growType(k){
    const t=G.tiles[k],w=Object.assign({},mapDef().lean);
    nbrs(t.q,t.r).forEach(([q,r])=>{const n=G.tiles[hkey(q,r)];if(n&&w[n.type]!=null&&n.type!=='DEAD_ZONE')w[n.type]+=1;});
    return pick(w);
}
function makeFog(tiles){
    const fog={};
    ringCells(4).forEach(([q,r])=>fog[hkey(q,r)]={q,r,level:1});
    ringCells(5).forEach(([q,r])=>fog[hkey(q,r)]={q,r,level:2});
    return fog;
}
function makeComb(){
    const c={'0,0':{t:'q',a:-1}};
    // the swarm arrives with some brood already started, so hatching begins early
    for(let R=1;R<=3;R++)ringCells(R).forEach(([q,r],i)=>c[hkey(q,r)]={t:R<=2?'b':'s',a:R<=2&&i%3!==2?(i*5+R*3)%20:-1});
    return c;
}

// ── STATE ─────────────────────────────────────────────────────────────────────
// Everything that belongs to one hive lives on a hive object. G exposes the ACTIVE hive's fields
// (G.bees, G.honey, G.comb ...) through accessors, so the rest of the code reads like one hive.
function makeHive(q,r,name,id){
    return{id,q,r,name,
        bees:15,honey:4,nectar:0,deeps:1,feed:0,nurses:3,processors:2,builders:1,guards:0,
        fa:{},pa:{},pollN:0,scouts:[],comb:makeComb(),qMode:'auto',newComb:'auto',swarm:0,frad:1,
        combLvl:0,deepDone:0,_sN:0,deepen:false,_dp:0,_bf:0,_df:0,_low:0,_warn:{},
        _nIn:0,_hIn:0,_born:0,_died:0,_wW:false,_w82:false,_wasLow:false,
        sup:[],_up:false,_sbf:0,_rest:0,_log:[],
        qY:1,qless:0,hist:[]};   // queen's year of birth, days left without a laying queen, the hive's history
}
// one line in a hive's history (newest first)
function histAdd(h,txt){h.hist=h.hist||[];h.hist.unshift(`Year ${G.year}, ${G.season} ${dayInSeason(G.day)}: ${txt}`);if(h.hist.length>12)h.hist.length=12;}
function nextHiveName(){
    const used=new Set(G.hives.map(h=>h.name));
    const free=HIVE_NAMES.filter(n=>!used.has(n));
    return free.length?free[~~(Math.random()*free.length)]:`Hive ${G._hid}`;
}
const HFIELDS=Object.keys(makeHive(0,0,'',0)).filter(k=>!['id','q','r','name'].includes(k));
// a map with no hive on it yet reads as an empty hive, so nothing breaks while you look at it
const GHOST=Object.assign(makeHive(0,0,'',0),{bees:0,honey:0,nurses:0,processors:0,builders:0,comb:{'0,0':{t:'q',a:-1}},ghost:true});
function bindHive(g){
    HFIELDS.forEach(k=>Object.defineProperty(g,k,{get(){const h=this.hives[this.ci];return(h||GHOST)[k];},set(v){const h=this.hives[this.ci];if(h)h[k]=v;},enumerable:false,configurable:true}));
    return g;
}
// everything that belongs to one map lives on the map object; G exposes the ACTIVE map's fields
const MFIELDS=['tiles','fog','restore','hives','ci','capN','capPaid','trips','_tid'];
function bindMap(g){
    MFIELDS.forEach(k=>Object.defineProperty(g,k,{get(){return this.maps[this.mi][k];},set(v){this.maps[this.mi][k]=v;},enumerable:false,configurable:true}));
    return g;
}
function makeMapObj(id){
    const tiles=makeMap(id);
    return{id,tiles,fog:makeFog(tiles),restore:{},hives:[],ci:0,capN:MAPS[id].cap0,capPaid:0,trips:[],_tid:0};
}
function curMap(){return G.maps[G.mi];}
function mapDef(m){return MAPS[(m||curMap()).id];}
function mapIdx(id){return G.maps.findIndex(m=>m.id===id);}
function withMap(i,fn){const pv=G.mi;G.mi=i;try{return fn();}finally{G.mi=pv;}}
function allHives(){return G.maps.flatMap(m=>m.hives);}
function newState(){
    const hm=makeMapObj('home'),tiles=hm.tiles;
    const val=k=>TD[tiles[k].type].forage*bloomMult(tiles[k].type,1);
    const start=Object.keys(tiles).filter(k=>tiles[k].stage>=1&&TD[tiles[k].type].forage).sort((a,b)=>val(b)-val(a))[0];
    const home=makeHive(0,0,'Home hive',1);
    if(start)home.fa={[start]:8};
    home.hist=['Year 1, Spring 1: the hive came down with the Seedling, and lived.'];
    hm.hives=[home];
    const wreck=Object.keys(tiles).find(k=>tiles[k].wreck);
    const o=bindHive(bindMap({
        maps:[hm],mi:0,travel:[],
        boxes:2,shedFound:true,   // two empty deep boxes in the wreck (B27 section 3)
        wx:null,wxType:'none',wxNext:'none',   // no changing weather (12-12)
        _ys:{honey:0,healed:0,hives:1,swarms:0,dead:0,wx:'gentle'},_swarmsLost:0,_hivesLost:0,
        _hid:1,
        hmode:'inspect',prio:{},   // priority hexes Rowan marks on the map, by map id and hex (Dylan 12-12)
        season:'Spring',day:1,year:1,speed:1,
        _nt:30,_totH:0,_peakB:15,_ach:{},
        xp:null,lvl:1,xpBank:0,   // levels and XP (levels.js, B27 section 7); xp is made on first use
        _wintersS:0,_tilesRestored:0,_colonyName:'',_maxHives:1,_landPrev:0,
        up:{},_open:{},
        kp:null,_kDue:false,_pkg:0,
        view:'map',sel:null,_dt:0,cams:{},
    }));
    // Rowan is here from day one (B27). keeper.js loads after this file, so it gives the very first state its Rowan.
    if(typeof newKeeper==='function')o.kp=newKeeper(wreck);
    return o;
}
let G=newState();
const TRANSIENT=['view','sel','_dt','cams','paused','ctab','placing','_capv'];
const SPEEDS=[0.5,1,2,3,6];   // 1x is half the old pace
// v9: maps (home plus outyards). A v8 save moves in as the home map; anything older is left behind.
// v10: Version 2 (B27). A fresh save: the start is completely different, so older saves don't carry over.
const SK='apiary_v10',SK_OLD='apiary_v10';
function save(){try{const o={};Object.keys(G).forEach(k=>{if(!TRANSIENT.includes(k))o[k]=G[k];});localStorage.setItem(SK,JSON.stringify(o));}catch(e){}lifeSave();}
// lifetime record: kept under its own key, so it survives replays
const LK='apiary_life';
function lifeRec(){
    let L=null;try{L=JSON.parse(localStorage.getItem(LK));}catch(e){}
    L=Object.assign({runs:1,ups:0,hives:0,bees:0,years:0},L||{});delete L.lvl;
    L.ups=Math.max(L.ups,Object.keys(G.up||{}).length);L.hives=Math.max(L.hives,G._maxHives||1);L.bees=Math.max(L.bees,G._peakB);L.years=Math.max(L.years,G._wintersS);
    return L;
}
function lifeSave(L){try{localStorage.setItem(LK,JSON.stringify(L||lifeRec()));}catch(e){}}
function load(){
    try{const raw=localStorage.getItem(SK)||localStorage.getItem(SK_OLD);if(!raw)return false;
        const o=JSON.parse(raw);const base=newState();
        // a v8 save has tiles/hives/... at the top level; the map accessors drop them into the home map
        G=Object.assign(base,o);G.mi=0;G.travel=G.travel||[];
        const fix=h=>Object.assign(makeHive(h.q,h.r,h.name,h.id),h);
        G.maps.forEach(m=>{
            Object.assign(m,Object.assign(makeMapObj(m.id),m));   // fields added later get defaults
            m.hives=m.hives.map(fix);if(!(m.ci>=0&&m.ci<m.hives.length))m.ci=0;
        });
        G.travel.forEach(t=>t.h=fix(t.h));
        if(G.kp){const b=newKeeper(G.kp.site),st0=b.st;G.kp=Object.assign(b,G.kp);G.kp.st=Object.assign(st0,G.kp.st);}   // fields added later get defaults
        if(!G._homeFull&&G.maps[0].hives.length>=CAP_START)G._homeFull=G.year-1;   // a full yard from before maps: Greenwood opens this summer
        G._hid=Math.max(G._hid||1,...allHives().map(h=>h.id),...G.travel.map(t=>t.h.id));
        G.view='map';G.sel=null;G._dt=0;G.cams={};G.placing=false;
        G.maps.forEach((m,i)=>withMap(i,openFog));
        // 12-12 simplifying: queens follow the seasons on their own, no painting, pollinators are a count per hive
        G.hmode='inspect';G.prio=G.prio||{};
        allHives().concat(G.travel.map(t=>t.h)).forEach(h=>{h.qMode='auto';h.newComb='auto';if(!h.pollN)h.pollN=sum(h.pa||{})+sum(h._paW||{});});
        if(!o.xp)xpBackfill();   // a save from before levels: XP worked out from what it tracked (Dylan 12-06)
        return true;
    }catch(e){console.error(e);return false;}
}

// ── HELPERS ───────────────────────────────────────────────────────────────────
const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
function foragerTotal(){return sum(G.fa);}
function pollTotal(){return sum(G.pa);}
function scoutTotal(){return G.scouts.reduce((a,s)=>a+s.n,0);}
function occupied(){return G.nurses+G.processors+G.builders+G.guards+foragerTotal()+pollTotal()+scoutTotal();}
function idle(){return Math.max(0,G.bees-occupied());}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function seasonOf(d){let n=d,i=0;while(i<3&&n>SLEN[i]){n-=SLEN[i];i++;}return SEASONS[i];}
function dayInSeason(d){let n=d,i=0;while(i<3&&n>SLEN[i]){n-=SLEN[i];i++;}return n;}
function seasonStart(s){let st=1;for(let i=0;i<SEASONS.indexOf(s);i++)st+=SLEN[i];return st;}
function H(){return G.hives[G.ci]||GHOST;}
function hiveDist(t,h){h=h||H();return hdist(t.q,t.r,h.q,h.r);}
function inRange(t){return hiveDist(t)<=G.frad;}
function totalBees(){return allHives().reduce((a,h)=>a+h.bees,0)+G.travel.reduce((a,t)=>a+t.h.bees,0);}
function hiveCount(){return allHives().length+G.travel.length;}
let _ctx=null;   // name of the hive being processed, so toasts can say which one
function withHive(h,fn){
    const i=G.hives.indexOf(h);if(i<0)return;
    const pv=G.hives[G.ci],pc=_ctx;G.ci=i;_ctx=G.hives.length>1?h.name:null;
    try{return fn();}finally{G.ci=Math.max(0,G.hives.indexOf(pv));_ctx=pc;}
}
function tileForagers(k){let n=0;for(const h of G.hives)n+=h.fa[k]||0;return n;}
function tileSlots(k){const t=G.tiles[k];return t?TILE_SLOTS[t.stage]:0;}
function guardsNeeded(){return Math.max(2,Math.ceil(G.bees/30));}
// nectar one forager of the ACTIVE hive brings from tile k: flight cost by distance, shared by everyone on the tile
// buildings are keyed by map: home keeps plain tile keys (old saves), outyards prefix theirs
function mkey(k){return G.mi===0?k:curMap().id+'@'+k;}
function isMill(k){return!!(G.kp&&G.kp.mills[mkey(k)]);}
function millAt(k){return G.kp&&G.kp.mills[mkey(k)];}
function isHH(k){return!!(G.kp&&G.mi===0&&G.kp.hh===k);}
function tileYield(k){
    const t=G.tiles[k];if(!t||isMill(k))return 0;const d=TD[t.type];if(!d.forage)return 0;
    const water=nbrs(t.q,t.r).some(([q,r])=>{const n=G.tiles[hkey(q,r)];return n&&n.type==='WATER';});
    const flight=Math.max(.4,1-DIST_LOSS*(Math.max(1,hiveDist(t))-1));
    const tot=tileForagers(k),slots=tileSlots(k),crowd=tot>slots?slots/tot:1;
    return d.forage*STAGE_MULT[t.stage]*FORAGE_K*bloomMult(t.type,G.day)*wxMult()*(water?1.1:1)*flight*crowd;
}
function hasWater(t){return nbrs(t.q,t.r).some(([q,r])=>{const n=G.tiles[hkey(q,r)];return n&&n.type==='WATER';});}

// ── COMB ──────────────────────────────────────────────────────────────────────
function combCount(t){let n=0;for(const c of Object.values(G.comb))if(c.t===t)n++;return n;}
function cellCapAt(l){return DEEP_CAPS[clamp(l|0,0,DEEP_CAPS.length-1)];}
function deepening(){return !!G.deepen&&(G.combLvl||0)<DEEP_CAPS.length-1&&combCount('s')>0;}
// storage cells already deepened to the next level hold the bigger amount
function capacity(){
    const n=combCount('s'),l=G.combLvl||0;if(!n)return 0;
    const bonus=l<DEEP_CAPS.length-1?Math.min(G.deepDone||0,n)*(cellCapAt(l+1)-cellCapAt(l)):0;
    return n*cellCapAt(l)+bonus;
}
// wax for one new cell: drawing it, plus every deepening the hive's comb has had (a redrawn cell costs the full rebuild)
function cellCost(){let c=CELL_COST;for(let i=0;i<(G.combLvl||0);i++)c+=DEEP_COST[i];return c;}
function perCell(){const n=combCount('s');return n?capacity()/n:cellCapAt(G.combLvl);}
// the storage cell closest to the centre that sits nearer than distance d (for tidying brood inward)
function innerStorage(d){
    let best=null,bd=d;
    for(const[k,c]of Object.entries(G.comb)){if(c.t!=='s')continue;const kd=kdist(k);if(kd<bd||(kd===bd&&best&&k<best)){bd=kd;best=k;}}
    return bd<d?best:null;
}
function broodStats(){
    let eggs=0,larvae=0,capped=0,empty=0,dead=0,total=0;
    for(const c of Object.values(G.comb)){
        if(c.t!=='b')continue;total++;
        if(c.d>0)dead++;else if(c.a<0)empty++;else if(c.a<=2)eggs++;else if(c.a<=8)larvae++;else capped++;
    }
    return{eggs,larvae,capped,empty,dead,total};
}
// the most cells this hive's deep boxes hold (the queen's cell plus 90 a deep)
function combMax(h){return 1+((h||H()).deeps||1)*DEEP_CELLS;}
function nextFrontier(){
    if(Object.keys(G.comb).length>=combMax())return null;   // every deep is drawn: add a box
    let best=null,bd=1e9;
    for(const k of Object.keys(G.comb)){
        const{q,r}=kq(k);
        for(const[nq,nr]of nbrs(q,r)){
            const nk=hkey(nq,nr);if(G.comb[nk])continue;
            const d=hdist(nq,nr);if(d>MAX_COMB_R)continue;
            const ang=Math.atan2(hv2p(nq,nr).y,hv2p(nq,nr).x);
            const score=d*10+ang;
            if(score<bd){bd=score;best=nk;}
        }
    }
    return best;
}
// the laying mode actually in force (Auto follows the seasons)
function effMode(){return G.qMode==='auto'?AUTO_LAY[G.season]:G.qMode;}
function layNow(){
    if(G.season==='Winter'||G.qless>0)return 0;
    const r=LAY[effMode()];
    return G.day>=seasonStart('Winter')-20?Math.ceil(r/2):r;   // every queen tapers off in late fall
}
// Auto queen: brood cells she can use = the most she can fill in one 21-day cycle, plus a few spare
function autoBroodTarget(){
    const rate=layNow();if(!rate)return 0;
    return Math.min(rate*21+4,Math.floor((Object.keys(G.comb).length-1)*0.75));
}
function newCellType(){
    if(G.qMode==='auto')return's';
    if(G.newComb!=='auto')return G.newComb;
    // give the queen room for a full 21-day cycle, unless honey has nowhere to go
    const fill=(G.honey+G.nectar)/Math.max(1,capacity());
    if(broodStats().total<LAY[G.qMode]*21&&fill<0.95)return'b';
    return's';
}

// ── ECONOMY (single source of truth for rates) ────────────────────────────────
function econ(){
    let nectarIn=0;
    for(const[k,n]of Object.entries(G.fa))nectarIn+=tileYield(k)*n;
    const procCap=G.processors*PROC_RATE;
    const processed=Math.min(G.nectar+nectarIn,procCap);
    const honeyIn=processed*PROC_EFF;
    const winter=G.season==='Winter';
    const adultCost=G.bees*(winter?WINTER_COST:ADULT_COST);
    const bs=broodStats();
    const nurseCap=G.nurses*NURSE_CAP;
    const fedLarvae=Math.min(bs.larvae,nurseCap);
    const larvaCost=fedLarvae*LARVA_COST;
    const canBuild=!!nextFrontier();
    const dpg=deepening();
    const deepRate=dpg&&!winter?G.builders*DEEP_RATE:0;
    const deepCost=dpg?DEEP_COST[G.combLvl]:0;
    const buildRate=(!dpg&&canBuild&&!winter)?G.builders*BUILD_RATE:0;
    const buildCost=buildRate*cellCost()+deepRate*deepCost;
    const layRate=layNow();
    return{nectarIn,procCap,processed,honeyIn,adultCost,larvaCost,buildRate,buildCost,canBuild,
        net:honeyIn-adultCost-larvaCost-buildCost,bs,nurseCap,fedLarvae,layRate,cap:capacity(),dpg,deepRate,deepCost};
}
// the bees now plus the capped brood that will hatch into the winter cluster
function winterNeed(){let cap=0;for(const c of Object.values(G.comb))if(c.t==='b'&&!(c.d>0)&&c.a>=9)cap++;return Math.ceil((G.bees+cap)*0.9*WINTER_COST*SLEN[3]);}

// ── KEEP ROLES WITHIN POPULATION ──────────────────────────────────────────────
function rebalance(){
    let over=occupied()-G.bees;
    const biggest=o=>{let bk=null,bn=0;for(const[k,n]of Object.entries(o))if(n>bn){bn=n;bk=k;}return bk;};
    while(over>0){
        let k=biggest(G.fa);if(k){if(--G.fa[k]<=0)delete G.fa[k];over--;continue;}
        k=biggest(G.pa);if(k){if(--G.pa[k]<=0)delete G.pa[k];over--;continue;}
        // scouts come home too (the contract caught a dying hive with more bees on jobs than bees)
        const sc=G.scouts.find(s=>s.n>0);if(sc){if(--sc.n<=0)G.scouts.splice(G.scouts.indexOf(sc),1);over--;continue;}
        if(G.builders>0){G.builders--;over--;continue;}
        if(G.guards>0){G.guards--;over--;continue;}
        if(G.processors>1){G.processors--;over--;continue;}
        if(G.nurses>1){G.nurses--;over--;continue;}
        if(G.processors>0){G.processors--;over--;continue;}
        if(G.nurses>0){G.nurses--;over--;continue;}
        break;
    }
}

// ── LAND HEALING ──────────────────────────────────────────────────────────────
function restorationPct(){
    const c=Object.values(G.tiles).filter(t=>t.type!=='HIVE_BOX'&&t.type!=='WATER'&&t.type!=='STRUCTURE');
    return c.length?c.filter(t=>t.type!=='DEAD_ZONE'&&t.stage>=2).length/c.length*100:0;
}
// hexes healed: flower land at Recovering or better (dead zones brought back count once they get there)
function healedHexes(){let n=0;for(const t of Object.values(G.tiles))if(TD[t.type].forage&&t.stage>=2)n++;return n;}
// the hive limit of the map you're on (home or an outyard)
function homeCap(){return G.capN||mapDef().cap0;}
// the next raise of this map's limit: how many hexes open it, the price, what's paid in
function capNext(){const s=capStep(homeCap(),curMap().id);const hx=healedHexes();return{to:homeCap()+1,hex:s.hex,price:s.price,paid:G.capPaid||0,healed:hx,lv:lvl()>=5,open:hx>=s.hex&&lvl()>=5};}   // room to buy opens at level 5 (B27 section 20)
function capPayIn(v){
    const c=capNext();if(!c.open||!G.kp)return false;
    v=Math.min(v,c.price-c.paid,G.kp.money);if(v<=0)return false;
    spend('build',v);G.capPaid=(G.capPaid||0)+v;
    if(G.capPaid>=c.price-1e-6){G.capN=c.to;G.capPaid=0;toast(`Room for a ${ordinal(c.to)} hive at ${mapDef().short==='Home'?'home':mapDef().name}. The yard holds ${c.to} now.`,'mile');hap([60,30,60]);}
    else toast(`Paid ${money(v)} cr toward room for a ${ordinal(c.to)} hive. ${money(c.price-G.capPaid)} cr left.`,'green');
    return true;
}
function ordinal(n){return n+(['th','st','nd','rd'][(n%100>10&&n%100<14)?0:Math.min(n%10,4)%4]||'th');}
// a hive's state (B19): Growing, Full, Ready. Strength = how much of the comb cap it fills.
// strength is measured against the hive's own boxes, but never less than two deeps: a one-deep hive is never
// Full, so only a strong hive can be split (the harness caught a 90-bee split being split again the next day)
function hiveStrength(h){const cells=Object.keys(h.comb).length,mx=Math.max(combMax(h),181);return Math.min(cells/mx,h.bees/(mx*0.6));}
function hiveCondition(h){
    if(h.qless>0)return{t:'No laying queen',ok:false};
    if(h.honey<0.25&&G.season!=='Winter')return{t:'Hungry',ok:false};
    if(h.bees<25)return{t:'Weak',ok:false};
    return{t:'Good',ok:true};
}
function queenAge(h){return Math.max(0,G.year-(h.qY||1));}
function hiveState(h){
    if(hiveStrength(h)<FULL_AT)return'Growing';
    return hiveCondition(h).ok&&queenAge(h)<3?'Ready':'Full';
}
const LAND_AT=[0,20,40,60];   // % healed for Barren, Sparse, Recovering, Thriving
function landRank(){const p=restorationPct();let r=0;LAND_AT.forEach((v,i)=>{if(p>=v)r=i;});return r;}
const LAND_MSG={1:'Green is creeping back into the land.',2:'The land is recovering. Fields that were dust are blooming again.',3:'A landscape that looks different than it did when they arrived. Varroa now does 25% less harm.'};
function checkLand(){
    const r=landRank();
    if(r>(G._landPrev||0)){
        G._landPrev=r;toast(LAND_MSG[r],'mile');
    }
}
function genColonyName(){
    const counts={};
    Object.entries(G.fa).forEach(([k,n])=>{const t=G.tiles[k];if(t)counts[t.type]=(counts[t.type]||0)+n;});
    const nm={WILDFLOWER:'Meadow',FOREST:'Forest Edge',CLOVER:'Clover',SUNFLOWER:'Sunflower'};
    const top=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
    const dir=['North','South','East','West'][~~(Math.random()*4)];
    return`The ${dir} ${top?(nm[top[0]]||'Wild'):'Wild'} Colony`;
}
// ── MILESTONES ────────────────────────────────────────────────────────────────
const MS=[
    {id:'b30', chk:()=>totalBees()>=30, msg:'Colony growing — 30 bees'},
    {id:'b60', chk:()=>totalBees()>=60, msg:'A busy hive — 60 bees'},
    {id:'b100',chk:()=>totalBees()>=100,msg:'One hundred strong — forage range grows'},
    {id:'b200',chk:()=>totalBees()>=200,msg:'The hive is roaring with life'},
    {id:'c60', chk:()=>allHives().some(h=>Object.keys(h.comb).length>=61),msg:'The comb fills the frame'},
    {id:'h30', chk:()=>G._totH>=30, msg:'Thirty pounds of honey made'},
    {id:'h150',chk:()=>G._totH>=150,msg:"A season's worth of honey"},
    {id:'s3',  chk:()=>(G._ach._terr||0)>=3,msg:'Three territories mapped'},
    {id:'w1',  chk:()=>G._wintersS>=1,msg:'First winter — survived'},
    {id:'w2',  chk:()=>G._wintersS>=2,msg:'A second winter endured'},
    {id:'w5',  chk:()=>G._wintersS>=5,msg:'Five winters. The colony endures.'},
    {id:'hv2', chk:()=>hiveCount()>=2,msg:'A second hive — the colony spreads'},
    {id:'sp',  chk:()=>!!G._ach.sp,msg:'Swarm instinct redirected'},
    {id:'rcv', chk:()=>allHives().some(h=>h._wasLow&&h.bees>50),msg:'They pulled back from the edge'},
];
function checkMS(){MS.forEach(m=>{if(!G._ach[m.id]&&m.chk()){G._ach[m.id]=true;toast(m.msg,'mile');hap([40,20,40]);}});}

// ── AUDIO ─────────────────────────────────────────────────────────────────────
const Snd=(()=>{
    let ctx,gn,ready=false;
    function _start(){
        if(ready)return;
        try{
            ctx=new(window.AudioContext||window.webkitAudioContext)();
            gn=ctx.createGain();gn.gain.value=0.01;gn.connect(ctx.destination);
            [238,242].forEach(f=>{const o=ctx.createOscillator();o.frequency.value=f;o.connect(gn);o.start();});
            ready=true;
        }catch(e){}
    }
    function tone(freq,dur=60,type='sine',vol=0.04){
        if(!ready)return;
        const g=ctx.createGain();g.gain.setValueAtTime(vol,ctx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+dur/1000);g.connect(ctx.destination);
        const o=ctx.createOscillator();o.type=type;o.frequency.value=freq;o.connect(g);o.start();o.stop(ctx.currentTime+dur/1000+0.05);
    }
    return{
        _start,
        setVol(){if(ready)gn.gain.value=0.006+Math.min(1,foragerTotal()/Math.max(1,G.bees))*0.03;},
        tap:()=>tone(420,30),
        honey:()=>{tone(660,40);setTimeout(()=>tone(880,40),60);},
        danger:()=>tone(280,120,'sawtooth',0.05),
        mile:()=>{tone(528,80);setTimeout(()=>tone(660,80),100);setTimeout(()=>tone(792,120),200);},
        revive:()=>{tone(440,100);setTimeout(()=>tone(550,100),120);setTimeout(()=>tone(660,150),240);},
    };
})();
function hap(p){try{if(navigator.vibrate)navigator.vibrate(p);}catch(e){}}

// ── OVERLAYS ──────────────────────────────────────────────────────────────────
function ovShow(id){document.getElementById(id).classList.add('show');}
function ovHide(id){document.getElementById(id).classList.remove('show');}
function ovOpen(){return!!document.querySelector('.ov.show');}
function beginGame(){
    const nm=document.getElementById('col-name-in').value.trim();
    if(nm)G._colonyName=nm;
    ovHide('ov-i');save();renderAll();
    toast('Tap a green flower tile next to the hive to send foragers','green');
}
function newGame(){
    const L=lifeRec();L.runs++;lifeSave(L);
    G=newState();openFog();save();
    ['ov-g','ov-c'].forEach(ovHide);
    if(window._S)window._S.rebuild();
    setView('map');closePanel();renderAll();
    document.getElementById('col-name-in').value='';
    ovShow('ov-i');
}
