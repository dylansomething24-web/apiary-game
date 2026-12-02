// dev-only: THE GAME CONTRACT. What a healthy game state looks like, checked after every game day by
// the harness (dev/check.js) and runnable in the browser console: __contract() → list of problems.
// Each problem is {lv:'fail'|'warn'|'note', id, msg}. A single fail stops the run and names the rule.
// Rules are grouped by what they protect. Add a rule here whenever a bug gets past it.
window.__contract=function(){
    const out=[],P=(lv,id,msg)=>out.push({lv,id,msg});
    const num=v=>typeof v==='number'&&isFinite(v);
    const int=v=>Number.isInteger(v);
    // ── the clock
    if(!(int(G.day)&&G.day>=1&&G.day<=YEAR))P('fail','clock.day',`day ${G.day} is outside 1..${YEAR}`);
    if(G.season!==seasonOf(G.day))P('fail','clock.season',`season ${G.season} but day ${G.day} is ${seasonOf(G.day)}`);
    if(!(int(G.year)&&G.year>=1))P('fail','clock.year',`year ${G.year}`);
    if(!(Array.isArray(G.wx)&&G.wx.length===YEAR))P('fail','clock.weather',`weather has ${G.wx&&G.wx.length} days, needs ${YEAR}`);
    // ── supplies
    if(!(int(G.boxes)&&G.boxes>=0))P('fail','supply.boxes',`boxes ${G.boxes}`);
    if(G.kp){
        if(!(num(G.kp.money)&&G.kp.money>=-1e-6))P('fail','money.neg',`money ${G.kp.money}`);
        Object.entries(G.kp.st||{}).forEach(([k,v])=>{if(typeof v==='number'&&!(num(v)&&v>=-1e-6))P('fail','supply.store',`stores ${k} = ${v}`);});
    }
    // ── every hive, wherever it is
    const ids=new Set(),where=[];
    G.maps.forEach((m,mi)=>m.hives.forEach(h=>where.push([h,mi])));
    (G.travel||[]).forEach(x=>where.push([x.h,-1]));
    for(const[h,mi]of where){
        const n=`${h.name}#${h.id}`;
        if(ids.has(h.id))P('fail','hive.id',`two hives share id ${h.id}`);ids.add(h.id);
        if(!(int(h.bees)&&h.bees>=0))P('fail','hive.bees',`${n} has ${h.bees} bees`);
        if(!(num(h.honey)&&h.honey>=-1e-6))P('fail','hive.honey',`${n} has ${h.honey} lb honey`);
        if(!(num(h.nectar)&&h.nectar>=-1e-6))P('fail','hive.nectar',`${n} has ${h.nectar} lb nectar`);
        if(!(num(h.swarm)&&h.swarm>=0&&h.swarm<=100))P('fail','hive.swarm',`${n} swarm ${h.swarm}`);
        if(!(h.qless>=0))P('fail','hive.queen',`${n} qless ${h.qless}`);
        if(!(int(h.combLvl)&&h.combLvl>=0&&h.combLvl<DEEP_CAPS.length))P('fail','comb.level',`${n} comb level ${h.combLvl}`);
        // comb
        const c0=h.comb['0,0'];if(!c0||c0.t!=='q')P('fail','comb.queen',`${n} has no queen cell at the centre`);
        let cells=0,stor=0;
        for(const[k,c]of Object.entries(h.comb)){
            cells++;if(c.t==='s')stor++;
            if(!['q','b','s'].includes(c.t))P('fail','comb.type',`${n} cell ${k} type ${c.t}`);
            if(kdist(k)>MAX_COMB_R)P('fail','comb.radius',`${n} cell ${k} is past radius ${MAX_COMB_R}`);
            if(c.t==='b'&&!(int(c.a)&&c.a>=-1&&c.a<=20))P('fail','comb.age',`${n} brood ${k} age ${c.a}`);
            if(c.d!=null&&!(c.d>=0))P('fail','comb.dead',`${n} cell ${k} dead timer ${c.d}`);
            if(c.t==='q'&&k!=='0,0')P('fail','comb.queen2',`${n} has a second queen cell at ${k}`);
        }
        if(cells>MAX_CELLS)P('fail','comb.size',`${n} has ${cells} cells, max ${MAX_CELLS}`);
        if((h.deepDone||0)>stor)P('fail','comb.deepDone',`${n} deepened ${h.deepDone} of ${stor} storage cells`);
        if(mi<0)continue;   // the rest needs a map
        withMap(mi,()=>withHive(h,()=>{
            const cap=capacity();
            if(G.honey+G.nectar>cap+0.5&&!G.kp)P('warn','hive.overfull',`${n} holds ${f1x(G.honey+G.nectar)} lb in ${f1x(cap)} lb of comb`);
            if(occupied()>G.bees)P('fail','hive.jobs',`${n} has ${occupied()} bees on jobs and only ${G.bees} bees`);
            if(!(G.frad>=1&&G.frad<=3))P('fail','hive.reach',`${n} reach ${G.frad}`);
            const t=G.tiles[hkey(h.q,h.r)];
            if(!t||t.type!=='HIVE_BOX')P('fail','hive.tile',`${n} stands on ${t?t.type:'nothing'} at ${h.q},${h.r}`);
            Object.entries(G.fa).forEach(([k,v])=>{const ft=G.tiles[k];
                if(!(int(v)&&v>0))P('fail','job.forage',`${n} has ${v} foragers on ${k}`);
                if(!ft||!TD[ft.type].forage)P('fail','job.forageTile',`${n} forages ${k}, which is ${ft?ft.type:'unexplored'}`);});
            Object.entries(G.pa).forEach(([k,v])=>{const ft=G.tiles[k];
                if(!(int(v)&&v>0))P('fail','job.poll',`${n} has ${v} pollinators on ${k}`);
                if(!ft||ft.type!=='DEAD_ZONE')P('fail','job.pollTile',`${n} pollinates ${k}, which is ${ft?ft.type:'unexplored'}`);});
            G.scouts.forEach(s=>{if(!G.trips.some(t=>t.id===s.t))P('fail','job.scout',`${n} has scouts on a trip that doesn't exist`);});
            ['nurses','processors','builders','guards'].forEach(j=>{if(!(int(G[j])&&G[j]>=0))P('fail','job.count',`${n} ${j} = ${G[j]}`);});
        }));
    }
    // ── every map
    G.maps.forEach((m,mi)=>{
        const nm=m.id;
        if(!MAPS[m.id])P('fail','map.id',`unknown map ${m.id}`);
        const spots=new Set();
        m.hives.forEach(h=>{const k=hkey(h.q,h.r);if(spots.has(k))P('fail','map.stack',`${nm}: two hives on ${k}`);spots.add(k);});
        for(const[k,t]of Object.entries(m.tiles)){
            if(!TD[t.type])P('fail','tile.type',`${nm} ${k} type ${t.type}`);
            if(!(int(t.stage)&&t.stage>=0&&t.stage<=3))P('fail','tile.stage',`${nm} ${k} stage ${t.stage}`);
            if(hkey(t.q,t.r)!==k)P('fail','tile.key',`${nm} tile ${k} says it is at ${t.q},${t.r}`);
            if(t.type==='HIVE_BOX'&&!spots.has(k))P('fail','tile.orphan',`${nm} ${k} is a hive box with no hive`);
            if(m.fog[k])P('fail','fog.overlap',`${nm} ${k} is both mapped and fogged`);
            if(t.res&&!(G.travel||[]).some(x=>x.h.id===t.res&&x.k===k&&x.to===m.id))P('fail','tile.res',`${nm} ${k} is held for a hive that isn't coming`);
        }
        Object.entries(m.restore).forEach(([k,v])=>{if(!m.tiles[k]||m.tiles[k].type!=='DEAD_ZONE'||!(v>=0&&v<=100))P('fail','tile.restore',`${nm} restore on ${k} = ${v}`);});
        const cap=m.capN||MAPS[m.id].cap0;
        if(m.hives.length>cap)P('warn','map.cap',`${nm} has ${m.hives.length} hives, limit ${cap}`);
        if(mi===0&&!m.hives.length&&hiveCount())P('note','map.homeEmpty','home has no hive (Bring home recovers)');
    });
    // ── hives on the road
    (G.travel||[]).forEach(x=>{
        const i=mapIdx(x.to);
        if(i<0)P('fail','travel.to',`${x.h.name} is going to ${x.to}, which isn't open`);
        else if(!G.maps[i].tiles[x.k]||G.maps[i].tiles[x.k].res!==x.h.id)P('fail','travel.spot',`${x.h.name}'s landing spot isn't held for it`);
        if(!(x.days>0))P('fail','travel.days',`${x.h.name} has ${x.days} days left on the road`);
    });
    return out;
};
function f1x(v){return Math.round(v*10)/10;}
// save, load it back, and check nothing that matters changed. Returns problems like __contract.
window.__roundTrip=function(){
    const out=[],P=(lv,id,msg)=>out.push({lv,id,msg});
    const snap=()=>JSON.stringify({day:G.day,year:G.year,maps:G.maps.map(m=>({id:m.id,cap:m.capN,tiles:Object.keys(m.tiles).length,
        hives:m.hives.map(h=>[h.id,h.bees,Math.round(h.honey*100),Object.keys(h.comb).length,h.combLvl])})),travel:(G.travel||[]).length,boxes:G.boxes,kp:!!G.kp,money:G.kp?Math.round(G.kp.money):0});
    const a=snap();
    (window.__realSave||save)();
    if(!load())P('fail','save.load','the save would not load');
    else{const b=snap();if(a!==b)P('fail','save.same',`the game changed across save and load:\n  before ${a}\n  after  ${b}`);}
    return out;
};
