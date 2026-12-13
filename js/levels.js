// ── LEVELS AND XP (Version 2, build step 2: B27 sections 7, 8 and 20) ─────────
// One level for the whole game, from one XP total. XP comes from lifetime totals (what the bees and Rowan
// have ever done), so a bad winter never takes progress away. It's added up every 10 days (the tally);
// crossing a level shows a card with what arrived. Each hex earns each healing stage once, ever.
// Nothing that keeps a hive alive is locked by level (Dylan 12-06): feeding, deeps, salvage, the radio, rough comb.

// XP per unit. The sim set these so the levels land near their target years (B27 section 20).
const XP_RATE={honey:2,bees:1/3,comb:0.5,heal:20,terr:25,pest:50,poll:30,won:40};
const XP_LABEL={honey:['Honey made','lb'],bees:['Bees raised',''],comb:['Comb drawn','cells'],heal:['Healing stages',''],terr:['Territories scouted',''],
    pest:['Pest jobs',''],poll:['Pollination jobs',''],won:['Ground won back','hexes']};
// sources that exist today; the rest arrive with their build steps
const XP_LIVE=['honey','bees','comb','heal','terr'];
// total XP to reach each level (index = level). Past the table, each level costs 20% more than the last.
const LV_XP=[0,0,50,400,700,1000,1900,3000,4500,6300,8300,10500,12000,13500,15000,16500,18000,20000];   // levels 6+ retuned 12-12: hives fill and split sooner now
const TALLY=10;
function lvXP(n){
    if(n<LV_XP.length)return LV_XP[n];
    let x=LV_XP[LV_XP.length-1],step=x-LV_XP[LV_XP.length-2];
    for(let i=LV_XP.length;i<=n;i++){step=Math.round(step*1.2);x+=step;}
    return x;
}
function levelFor(xp){let n=1;while(xp>=lvXP(n+1))n++;return n;}
function lvl(){return G.lvl||1;}
function newXP(){return{honey:0,bees:0,comb:0,heal:0,terr:0,pest:0,poll:0,won:0,hx:{}};}
function xpAdd(k,v){if(!G.xp)G.xp=newXP();G.xp[k]=(G.xp[k]||0)+v;}
// a hex went from stage a to stage b: only stages it has never reached before earn XP
function xpHeal(k,a,b){
    if(!G.xp)G.xp=newXP();
    const id=`${curMap().id}:${k}`,top=G.xp.hx[id]||0,from=Math.max(a,top);
    if(b>from){G.xp.heal+=b-from;G.xp.hx[id]=b;}
}
function xpTotal(){const x=G.xp||newXP();let t=0;for(const k in XP_RATE)t+=(x[k]||0)*XP_RATE[k];return Math.floor(t);}
function xpBy(k){return Math.floor(((G.xp||{})[k]||0)*XP_RATE[k]);}
function nextTally(){return TALLY-((G.day-1)%TALLY)-1;}   // days until the next tally (0 = tonight)

// ── THE ONE LADDER (B27 section 20). `on` says whether that part is in the game yet.
const LADDER=[
    {lv:1, txt:'The hive, all three deeps, salvage, the radio, Halloran, rough comb and sugar feeding', on:true},
    {lv:2, txt:'Scouting territories', on:true},
    {lv:3, txt:'Pollinators', on:true},
    {lv:4, txt:'Strong pollinators', on:true},
    {lv:5, txt:'Splits, and buying room for more hives', on:true},
    {lv:6, txt:'The first Blight colony, guard bees and pest jobs', on:false},
    {lv:7, txt:'Pollination work', on:false},
    {lv:8, txt:'The Honey House can be bought (the harvest still needs 3 hives)', on:true},
    {lv:9, txt:'Halloran buys extracted honey in bulk, and the Sawpit', on:false},
    {lv:10,txt:'The first helper bees (Auto nurses, processors, guards and builders for now), mad bees and Blight sickness', on:true},
    {lv:11,txt:'Swarm watch', on:true},
    {lv:12,txt:'Carpenter bees, the handcart and better tools', on:false},
    {lv:13,txt:'Honey House bees', on:false},
    {lv:14,txt:'Routes and breeding', on:false},
    {lv:15,txt:'Orchards', on:false},
    {lv:17,txt:'Cow bees', on:false},
    {lv:20,txt:'The Highlands', on:false},
];
function ladderAt(n){return LADDER.filter(x=>x.lv===n);}
// the reason a level-gated part is closed, or '' when it's open
function lvGate(n,what){return lvl()>=n?'':`${what} opens at level ${n}. You're level ${lvl()}.`;}

// ── THE TALLY: every 10 days, everything is added up
function xpTally(silent){
    const tot=xpTotal(),was=lvl(),now=levelFor(tot);
    G.xpBank=tot;
    if(now<=was)return;
    G.lvl=now;
    checkShop(true);
    if(silent)return;
    const got=[];for(let n=was+1;n<=now;n++)ladderAt(n).forEach(x=>got.push(x));
    const list=got.length?got.map(x=>`<div class="lv-inst"><b>Level ${x.lv}</b><span>${x.txt}${x.on?'':' (coming in a later build)'}</span></div>`).join('')
        :'<div class="lv-inst"><span>Nothing new this time. The next part arrives at level '+(LADDER.find(x=>x.lv>now)||{lv:'?'}).lv+'.</span></div>';
    showStory('⭐',`Level ${now}`,now-was>1?`${now-was} levels in one tally.`:'The colony and the land have come a long way.','Everything you\'ve ever done counts. See it all in Progress.',list);
    hap([60,30,60]);
}

// ── AN OLD SAVE (made before levels): work XP out from what the game already tracked (Dylan 12-06)
function xpBackfill(){
    const x=newXP();
    x.honey=G._totH||0;
    // bees raised weren't counted before; the sim shows about 1.5 bees hatch for every pound of honey made
    x.bees=Math.round((G._totH||0)*1.5);
    // comb: every cell drawn past the starting 37, in the deeps and the supers
    allHives().concat(G.travel.map(t=>t.h)).forEach(h=>{x.comb+=Math.max(0,Object.keys(h.comb).length-37)+(h.sup||[]).reduce((a,s)=>a+(s.d||0),0);});
    // healing: rings 2 and up started at stage 0, ring 1 at stage 2, so each tile's stages now tell what it earned
    G.maps.forEach((m,mi)=>withMap(mi,()=>Object.entries(G.tiles).forEach(([k,t])=>{
        const st=t.type==='HIVE_BOX'?((t.was||{}).stage||0):t.stage;
        if(t.type==='WATER'||t.type==='STRUCTURE'||!(st>0))return;
        const ring=hdist(t.q,t.r,0,0),base=m.id==='home'?(ring<=1?2:0):(ring<=1?1:0),gain=Math.max(0,st-base);
        if(gain){x.heal+=gain;x.hx[`${m.id}:${k}`]=st;}
    })));
    x.terr=(G._ach&&G._ach._terr)||0;
    G.xp=x;G.lvl=1;
    xpTally(true);
}
