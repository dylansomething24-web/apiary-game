const $=id=>document.getElementById(id);
const f1=n=>(Math.round(n*10)/10).toFixed(1);
const sgn=n=>(n>=0?'+':'−')+f1(Math.abs(n));

// Don't rebuild a screen while a finger is on it (that's what eats taps)
let _holdUntil=0;
['pointerdown','pointerup','touchstart','touchend'].forEach(ev=>document.addEventListener(ev,()=>{_holdUntil=performance.now()+450;},true));

// ── TOASTS ────────────────────────────────────────────────────────────────────
function toast(msg,type='info'){
    const box=$('toasts');if(!box)return;
    const el=document.createElement('div');el.className='toast t-'+type;el.textContent=(_ctx?_ctx+': ':'')+msg;
    box.appendChild(el);while(box.children.length>3)box.firstChild.remove();
    setTimeout(()=>{el.classList.add('out');setTimeout(()=>el.remove(),400);},type==='mile'?5000:3600);
    if(type==='mile')Snd.mile();
}

// ── CHOICE MODAL ──────────────────────────────────────────────────────────────
let _choice=null;
function showChoice({icon,title,body,a,b}){
    const hh=H(),mi=G.mi;_choice={a:()=>withMap(mi,()=>withHive(hh,a.fn)),b:()=>withMap(mi,()=>withHive(hh,b.fn))};
    if(G.maps.length>1)body=`${MAPS[G.maps[mi].id].name}, ${hh.name}: ${body}`;
    $('ch-icon').textContent=icon||'';$('ch-title').textContent=title;$('ch-body').textContent=body;
    $('ch-a').innerHTML=`${a.label}<small>${a.hint||''}</small>`;
    $('ch-b').innerHTML=`${b.label}<small>${b.hint||''}</small>`;
    ovShow('ov-c');
}

// ── ALERTS (most urgent problem, always visible) ──────────────────────────────
function alerts(e){
    const out=[],A=jobAuto;
    if(G.honey<0.25&&e.net<0)out.push(['bad',A('foragers')&&A('processors')?'Out of honey — the bees are starving.':'Out of honey — bees are starving. Send foragers and keep processors working.']);
    if(e.bs.larvae>e.nurseCap)out.push(['bad',A('nurses')?`Only ${e.nurseCap} of ${e.bs.larvae} larvae can be fed — the hive is short of bees.`:`Only ${e.nurseCap} of ${e.bs.larvae} larvae can be fed — add nurses.`]);
    if(!A('builders')&&G.season!=='Winter'&&e.bs.empty===0)out.push(e.dpg&&G.builders>0
        ?['warn','Brood cells are full — builders are deepening storage, not adding comb. Pause it in Colony → Hive.']
        :G.builders>0&&e.canBuild
        ?['info','Brood cells are full — the queen waits while builders add comb.']
        :['warn',`No empty brood cells — the queen can’t lay. ${G.deeps<MAX_DEEPS?'Add a deep box, or builders to draw comb.':'Add builders to draw comb.'}`]);
    if(G.swarm>=60&&G.season!=='Winter')out.push([G.swarm>=85?'bad':'warn',`Swarm pressure ${~~G.swarm}% — tap to split or raise a queen cell.`,'swarm']);
    if(G.kp&&G.season!=='Winter'){
        if(G.sup.some(supFull))out.push(['warn',G.sup.length<MAX_SUP&&boxesStored()?'A super is 90% full. Pull it or add another.':'A super is 90% full. Pull it to make room.']);
        if(G._up&&!G.sup.length&&!boxesStored())out.push(['warn','No spare supers in the Storehouse.']);
        else if(!G.sup.length&&boxesStored()&&(G.honey+G.nectar)/Math.max(1,e.cap)>0.75)out.push(['info','The deeps are filling. Put a super on in Supers.']);
    }
    if(G.honey+G.nectar>=e.cap-0.15&&e.nectarIn>0&&!(G.kp&&supRoom()>0.25))out.push(['warn',G.kp?(G.deeps<MAX_DEEPS&&!e.canBuild?'The deeps and supers are full. Add a deep box or a super, or cut the comb.':'The deeps and supers are full. Add a super, or pull or cut the comb.'):A('builders')?'The comb is full — nectar is being turned away.':'Storage full — add builders or paint storage cells.']);
    if(!A('processors')&&G.nectar>1&&e.nectarIn>e.procCap)out.push(['warn','Nectar is piling up — add processors.']);
    if(G.season==='Fall'&&A('builders')&&G.honey<winterReserve())out.push(['warn',`Short of the winter reserve: ${G.honey.toFixed(0)} / ${winterReserve()} lb. Building has stopped.`]);
    else if(G.season==='Fall'&&G.honey+(G.feed||0)<springNeed())out.push(['warn',`Short for winter: ${f1(G.honey+(G.feed||0))} of about ${springNeed()} lb. Feed syrup on the Hive screen.`]);
    if(!A('foragers')&&G.season!=='Winter'&&foragerTotal()>0){
        // a field past its bloom: point to a better one in reach (B21: fields fade as the bloom passes)
        const best=Math.max(0,...Object.keys(G.tiles).filter(k=>inRange(G.tiles[k])&&TD[G.tiles[k].type].forage&&!isMill(k)&&tileForagers(k)<tileSlots(k)).map(k=>bloomMult(G.tiles[k].type,G.day)*TD[G.tiles[k].type].forage*STAGE_MULT[G.tiles[k].stage]));
        const weak=Object.keys(G.fa).find(k=>{const t=G.tiles[k];return bloomMult(t.type,G.day)*TD[t.type].forage*STAGE_MULT[t.stage]<best*0.5;});
        if(weak)out.push(['info',`The ${TD[G.tiles[weak].type].label.toLowerCase()} is past its bloom. Move those foragers to a field in flower.`]);
    }
    if(!A('foragers')&&foragerTotal()===0&&G.season!=='Winter')out.push(['info','No foragers out — tap a flower tile next to the hive, or use Colony → Land.']);
    if(!A('foragers')&&idle()>3&&G.season!=='Winter')out.push(['info',`${idle()} bees are idle — give them work in the Colony tab.`]);
    if(A('foragers')&&G._rest>3&&G.season!=='Winter')out.push(['info',`${G._rest} bees have no open field. Scout or heal more land.`]);
    if(!A('guards')&&G.guards<guardsNeeded()&&G.year>=2)out.push(['info',`Guards ${G.guards}/${guardsNeeded()} — raiders can get in.`]);
    return out;
}

// ── HUD ───────────────────────────────────────────────────────────────────────
function hud(e,fromTick){
    $('h-bees').textContent=G.bees;
    $('h-honey').textContent=f1(G.honey);
    $('h-cap').textContent=f1(e.cap);
    $('h-nectar').textContent=f1(G.nectar);
    const net=$('h-net');net.textContent=sgn(e.net)+'/day';net.className='hv '+(e.net>=0?'good':'bad');
    $('h-date').textContent=`${G.season} · Day ${dayInSeason(G.day)} · Year ${G.year}`;
    $('h-date').style.color=SCOL[G.season];
    $('h-stage').textContent=`Level ${lvl()} ›`;
    $('h-wx').innerHTML='🌼';
    const bn=bloomNow(G.day);
    $('h-bloom').innerHTML=G.season==='Winter'?`Winter rest · spring in ${YEAR-G.day+1} days`
        :`In bloom: <b>${bn.cur[1]}</b>${bn.nxt&&bn.nxt[0]<seasonStart('Winter')?` · next: ${bn.nxt[1]} in ${bn.nxt[0]-G.day} day${bn.nxt[0]-G.day===1?'':'s'}`:''}`;
    $('tab-shop').classList.toggle('dot',shopDot());
    const kp=G.kp;$('h-money').hidden=!kp;
    if(kp){$('h-money').textContent=cr(kp.money)+(kp.debt?' · owe '+cr(kp.debt):'');$('h-money').classList.toggle('bad',kp.debt>0);}
    $('tab-house').hidden=!kp;$('tab-house').textContent=kp&&kp.hh?'Honey House':'Rowan';const t2=$('tab-hive');t2.textContent='Hive';t2.dataset.v=kp?'supers':'hive';   // one hive screen: supers on top, deeps below (12-12)
    document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('on',t.dataset.v===G.view||(G.view==='hive'&&t.id==='tab-hive')));
    $('speed-btn').textContent=(G.speed===0.5?'½':G.speed)+'×';
    const pb=$('pause-btn');pb.textContent=G.paused?'▶ Play':'❚❚';pb.classList.toggle('on',!!G.paused);    // the most urgent problem in any hive
    const rank={bad:0,warn:1,info:2};let best=null;const first=[];
    G.hives.forEach((h,i)=>{
        const al=withHive(h,()=>alerts(econ())[0]);first.push(al);
        if(!al)return;
        const score=rank[al[0]]*10+(i===G.ci?0:1);
        if(!best||score<best.score)best={score,i,al};
    });
    const a=$('h-alert');
    if(best){
        const other=best.i!==G.ci,sw=best.al[2]==='swarm';
        a.textContent=(G.hives.length>1?G.hives[best.i].name+': ':'')+best.al[1]+(other||sw?'  ›':'');a.className='alert a-'+best.al[0];
        if(sw||other){a.dataset.a=sw?'goswarm':'gohive';a.dataset.i=best.i;}else{delete a.dataset.a;delete a.dataset.i;}
    }else{a.textContent=G.hives.length?'The colony is working well.':`No hives at ${mapDef().name} yet.${G.travel.some(x=>x.to===curMap().id)?' One is on the road.':G.mi?' Send one from home.':''}`;a.className='alert a-ok';delete a.dataset.a;delete a.dataset.i;}
    // the maps strip (B24): one button per map, with a dot when a hive there is in trouble
    const ms=$('mapsel');ms.hidden=G.maps.length<2;
    if(G.maps.length>1&&!(fromTick&&performance.now()<_holdUntil))ms.innerHTML=G.maps.map((m,i)=>{
        const d=MAPS[m.id],bad=m.hives.some(h=>withMap(i,()=>withHive(h,()=>{const x=alerts(econ())[0];return x&&x[0]==='bad';})));
        const road=G.travel.filter(x=>x.to===m.id&&x.from!==m.id).length;
        return`<button class="${i===G.mi?'on':''}${bad?' bad':''}" data-a="gomap" data-i="${i}">${d.icon} ${d.short}<small>${m.hives.length}/${mapCap(i)}${road?` +${road}🚚`:''}</small></button>`;}).join('');
    const hs=$('hivesel');hs.hidden=G.hives.length<2;
    if(G.hives.length>1&&!(fromTick&&performance.now()<_holdUntil))hs.innerHTML=G.hives.map((h,i)=>`<button class="${i===G.ci?'on':''}${first[i]&&first[i][0]==='bad'?' bad':''}" data-a="gohive" data-i="${i}">${h.name}<small>${h.bees}</small></button>`).join('');
    a.hidden=false;
}

// ── ACTIONS (every button in the game goes through here) ──────────────────────
const ACT={
    role(d){
        if(jobAuto(d.r)){toast('The hives handle this job on their own now','info');return;}
        const r=d.r,delta=+d.d;
        if(delta>0){const n=Math.min(delta,handFree());if(!n){toast('Every bee is on a job — take some off another job first','warn');return;}G[r]+=n;}
        else G[r]=Math.max(0,G[r]+delta);
        reflowForagers();
    },
    fa(d){
        const k=d.k,delta=+d.d,t=G.tiles[k];
        if(jobAuto('foragers')){toast('The hives send their own foragers now','info');return;}
        if(delta>0){
            if(isMill(k)){toast('The bees no longer forage where a mill stands','warn');return;}
            if(!inRange(t)){toast('Too far — the colony needs more bees to reach it','warn');return;}
            const room=tileSlots(k)-tileForagers(k);
            if(room<=0){toast('This field is full — more bees would only crowd it. Try another tile.','warn');return;}
            const n=Math.min(delta,idle(),room);if(!n){toast('No idle bees — take some off another job first','warn');return;}
            G.fa[k]=(G.fa[k]||0)+n;
        }else{G.fa[k]=Math.max(0,(G.fa[k]||0)+delta);if(!G.fa[k])delete G.fa[k];}
    },
    farecall(d){delete G.fa[d.k];},
    farecallall(){G.fa={};},
    autoforage(){
        if(jobAuto('foragers'))return;
        let n=idle();if(!n){toast('No idle bees to send','warn');return;}
        const ks=Object.keys(G.tiles).filter(k=>inRange(G.tiles[k])&&TD[G.tiles[k].type].forage&&!isMill(k)).sort((a,b)=>tileYield(b)-tileYield(a));
        if(!ks.length){toast('No flowers in range','warn');return;}
        let sent=0,used=0;
        for(const k of ks){if(n<=0)break;const room=tileSlots(k)-tileForagers(k);if(room<=0)continue;const m=Math.min(room,n);G.fa[k]=(G.fa[k]||0)+m;n-=m;sent+=m;used++;}
        if(!sent){toast('Every field in range is full — scout further or heal more land','warn');return;}
        toast(`${sent} bees sent to ${used} field${used>1?'s':''}${n?` (${n} still idle — the fields are full)`:''}`,'green');
    },
    pa(d){
        if(!owns('poll')){toast('Buy Pollinators in Upgrades first. They open at level 3.','warn');return;}
        if(G.season==='Winter'){toast('Pollinators rest in winter. They head back out in spring.','info');return;}
        const delta=+d.d;G.pollN=Math.max(0,(G.pollN||0)+delta);placePollinators();reflowForagers();
    },
    prio(d){const on=togglePrio(d.k);if(!on){}toast(on?'Marked as a priority. The bees go here first.':'No longer a priority.',on?'green':'info');G.hives.forEach(h=>withHive(h,()=>{placePollinators();reflowForagers();}));if(window._S)window._S.refresh();},
    pbees(d){if(G.sel)G.sel.n=(G.sel.n||0)+(+d.d);},
    tripgo(d){if(G.sel&&sendTrip(d.k,G.sel.n))closePanel();},
    tripend(d){const t=G.trips.find(x=>x.id===+d.id);if(t)endTrip(t,'The scouts head home');if(G.sel&&G.sel.kind==='fog')closePanel();},
    qmode(d){setQueenMode(d.v);},
    newcomb(d){G.newComb=d.v;},
    hmode(d){G.hmode=d.v;if(d.v!=='inspect')closePanel();},
    zoom(d){if(window._S)window._S.zoomBy(+d.d);},
    fit(){if(window._S)window._S.fitHive();},
    cellset(d){setCell(d.k,d.v);},
    view(d){if(d.t)G.ctab=d.t;if(d.h)G.htab=d.h;setView(d.v);},
    ctab(d){G.ctab=d.v;},
    deepen(){
        if(owns('a_deep')){toast('The builders deepen the comb on their own now','info');return;}
        if((G.combLvl||0)>=DEEP_CAPS.length-1)return;
        G.deepen=!G.deepen;
        if(G.deepen&&!G.builders)toast('Deepening needs builders — assign some in Colony → Workers','warn');
    },
    speed(){G.speed=SPEEDS[(SPEEDS.indexOf(G.speed)+1)%SPEEDS.length];if(G.paused)G.paused=false;},
    pause(){G.paused=!G.paused;},
    close(){closePanel();},
    begin(){beginGame();},
    choice(d){ovHide('ov-c');const f=_choice&&_choice[d.c];_choice=null;if(f)f();},
    prepswarm(){prepSwarm();},
    progress(){renderProgress();ovShow('ov-p');$('pbody').scrollTop=0;return'norender';},
    progclose(){ovHide('ov-p');},
    progshop(){ovHide('ov-p');setView('shop');},
    newok(){ovHide('ov-l');_newQ=[];},
    newgo(){ovHide('ov-l');_newQ=[];setView('shop');},
    buyup(d){buyUp(d.id);},
    gohive(d){
        const i=+d.i;if(!G.hives[i]||i===G.ci)return;
        G.ci=i;closePanel();G.cams.hive=null;if(window._S)window._S.focusHive();
    },
    splitstart(){
        const c=canSplit();if(!c.ok){toast(c.reason,'warn');return;}
        G.placing=true;setView('map');closePanel();
        toast(`Tap a highlighted flower tile ${SPLIT_MINDIST} to ${SPLIT_MAXDIST} tiles away`,'green');
    },
    splitcancel(){const p=G.placing;G.placing=false;closePanel();if(p&&p!==true&&p.from!==G.mi)goMap(p.from);},
    dosplit(d){if(doSplit(d.k)&&window._S)window._S.focusHive();},
    gomap(d){const i=+d.i;if(i!==G.mi)goMap(i);},
    sendout(d){startSend(+d.h,+d.to);},
    placego(d){doPlace(d.k);},
    millmove(d){if(!millAt(d.k))return;G.placing={mode:'bmove',k:mkey(d.k),from:G.mi};closePanel();toast('Tap a highlighted Thriving forest to move the mill there','green');},
    millgo(d){doMoveMill(d.k);},
    replay(d,btn){
        if(btn.dataset.armed){ovHide('ov-p');newGame();return;}
        btn.dataset.armed='1';btn.textContent='Tap again to start over';
        setTimeout(()=>{if(btn.isConnected){delete btn.dataset.armed;btn.textContent='Replay from the beginning';}},3000);
        return'norender';
    },
    restart(){newGame();},
    ystory(){ovHide('ov-y');const n=_storyQ.shift();if(n)setTimeout(()=>showStory(...n),250);return'norender';},
    wxinfo(){
        const cur=bloomNow(G.day).cur;
        const cal=BLOOM_EVENTS.filter(e=>e[0]<seasonStart('Winter')).map(e=>`<div class="gm-row"><span>${seasonOf(e[0])} ${dayInSeason(e[0])}</span><b class="${cur===e?'good':''}">${e[1]}</b></div>`).join('');
        showStory('🌼','The bloom','The flowers come and go by season. Every day is good flying weather.',
            'Each flower type has its own season. Clover and sunflowers peak in summer, the forest edge in linden time, wildflowers again in fall.',
            `<div class="lv-h">The bloom calendar</div>${cal}`);
        return'norender';
    },
    capslide(d,el){G._capv=+el.value;const o=$('cap-v');if(o)o.textContent=cr(G._capv);return'norender';},
    cappay(){const v=G._capv||0;if(capPayIn(v))G._capv=0;},
    hx(d){_hx[d.id]=!_hx[d.id];},
    swsplit(d){const i=+d.i;if(G.hives[i])G.ci=i;ACT.splitstart();},
    swcell(d){const h=G.hives[+d.i];if(h)withHive(h,prepSwarm);},
    goswarm(d){
        const h=G.hives[+d.i];if(!h)return;
        G.ci=G.hives.indexOf(h);G.ctab=allJobsAuto()?'swarms':'queen';setView('colony');
        setTimeout(()=>{const el=$('sw-'+h.id);if(el){el.scrollIntoView({block:'start'});el.classList.add('flash');}},0);
    },
};
document.addEventListener('input',ev=>{
    const b=ev.target.closest('[data-in]');if(!b)return;const f=ACT[b.dataset.in];if(f)f(b.dataset,b);
});
document.addEventListener('click',ev=>{
    const b=ev.target.closest('[data-a]');if(!b||b.disabled)return;
    const f=ACT[b.dataset.a];if(!f)return;
    Snd._start();Snd.tap();hap(12);
    const res=f(b.dataset,b);
    if(res==='norender')return;
    save();if(window._S)window._S.refresh();renderAll();
});

function setCell(k,v,quiet){
    const c=G.comb[k];if(!c||c.t==='q')return false;
    if(G.qMode==='auto'){if(!quiet)toast('Auto queen manages the cells. Switch her to a manual mode to paint.','info');return false;}
    if(c.t===v){if(c.p){delete c.p;return true;}return false;}
    if(v==='b'){
        if(G.honey+G.nectar>capacity()*(combCount('s')-1)/combCount('s')){if(!quiet)toast('That storage is full of honey — can’t clear it','warn');return false;}
        c.t='b';c.a=-1;delete c.p;return true;
    }
    if(c.a>=0||c.d>0){if(c.p==='s')return false;c.p='s';if(!quiet)toast('This cell will become storage once its bee hatches','info');return true;}
    c.t='s';delete c.a;c.a=-1;return true;
}

// ── VIEWS ─────────────────────────────────────────────────────────────────────
function setView(v){
    if(v==='hive'&&G.kp)v='supers';   // the round comb view is gone: the deeps are drawn on the hive screen (12-12)
    if(G.view===v)return;
    if(!G.hives.length&&(v==='hive'||v==='supers')){toast(`No hive at ${mapDef().name} to look inside yet`,'info');return;}
    if(window._S)window._S.saveCam();
    G.view=v;if(v!=='map')G.placing=false;closePanel();
    document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('on',t.dataset.v===v));
    $('colony').hidden=v!=='colony';$('supers').hidden=v!=='supers';$('house').hidden=v!=='house';$('shop').hidden=v!=='shop';
    $('hivebar').hidden=v!=='hive';
    if(window._S)window._S.showView(v);
    renderAll();
}

// ── RENDER ────────────────────────────────────────────────────────────────────
function renderAll(fromTick){
    const e=econ();
    hud(e,fromTick);
    $('placebar').hidden=!(G.placing&&G.view==='map');
    if(G.placing){const p=G.placing;$('placebar-t').textContent=p===true?'Choose a site for the new hive: tap a green tile.':p.mode==='bmove'?'Moving the mill: tap a green Thriving forest.':p.mode==='move'?'Moving the hive: tap a green hex.':`Sending a hive to ${mapDef().name}: tap a green hex.`;}
    if(fromTick&&performance.now()<_holdUntil)return;
    if(G.view==='colony')renderColony(e);
    if(G.view==='hive')renderHivebar();
    if(G.view==='supers')renderSupers();
    if(G.view==='house')renderHouse();
    if(G.view==='shop')renderShop();
    if(G.sel)renderPanel(e);
}

const btn=(label,a,data='',cls='')=>`<button class="${cls}" data-a="${a}" ${data}>${label}</button>`;
const steps=(a,data,big=true)=>`<div class="steps">${(big?[-5,-1,1,5]:[-1,1]).map(d=>btn((d>0?'+':'−')+Math.abs(d),a,`${data} data-d="${d}"`)).join('')}</div>`;
const bar=(pct,cls='')=>`<div class="bar ${cls}"><i style="width:${clamp(pct,0,100)}%"></i></div>`;

function roleRow(key,label,desc,status){
    const auto=jobAuto(key);
    return`<div class="row"><div class="row-top"><span class="rname">${label}${auto?' <span class="lvtag">Auto</span>':''}</span><span class="rnum">${G[key]}</span></div>
    <div class="rdesc ${status||''}">${desc}</div>${auto?'':steps('role',`data-r="${key}"`)}</div>`;
}

// pollinators and scouts: still the player's job at every level, pooled across the hives
function landCards(){
    let h='';const winter=G.season==='Winter';
    const mini=(a,k)=>`<button data-a="${a}" data-k="${k}" data-d="-1">−</button><button data-a="${a}" data-k="${k}" data-d="1">+</button>`;
    const dz=Object.keys(G.tiles).filter(k=>G.tiles[k].type==='DEAD_ZONE');
    const reach=k=>paHives(k).length>0,near=k=>{const t=G.tiles[k];return Math.min(...G.hives.map(hv=>hdist(t.q,t.r,hv.q,hv.r)));};
    const count=k=>paTotal(k)+(winter?G.hives.reduce((a,hv)=>a+((hv._paW||{})[k]||0),0):0);
    h+=`<section class="card"><h3>Pollinators <span class="sub">${dz.reduce((a,k)=>a+paTotal(k),0)} restoring</span></h3>`;
    if(!owns('poll'))h+=`<p class="hint">${upOpen(upById('poll'))?'Pollinators are open in Upgrades. Buy them to bring dead zones back to life.':'Pollinators open in Upgrades at level 3. They bring dead zones back to life.'}</p>`;
    else{
        // the player sets how many bees heal (Dylan 12-12); they spread over the dead zones in reach on their own
        const rate=PA_RATE*(owns('poll2')?1.2:1);
        h+=`<div class="row"><div class="row-top"><span class="rname">${H().name} sends</span><span class="rnum">${G.pollN||0}</span></div>
          <div class="rdesc">${winter?'Resting at home for winter.':`${pollTotal()} out now${(G.pollN||0)>pollTotal()?' (no more room in reach)':''}`}</div>${steps('pa','')}</div>`;
        dz.sort((a,b)=>isPrio(b)-isPrio(a)||paTotal(b)-paTotal(a)||(G.restore[b]||0)-(G.restore[a]||0)||near(a)-near(b));
        const far=dz.filter(k=>!reach(k)).length;
        h+=dz.filter(k=>reach(k)).map(k=>{const p=G.restore[k]||0,n=paTotal(k);
            return`<div class="frow"><div class="fi"><div class="rname">Dead Zone · ${near(k)} out${isPrio(k)?' · <span class="lvtag">Priority</span>':''}</div>${bar(p,'greenbar')}
            <div class="rdesc">${n?`${~~p}% · ${n} pollinator${n===1?'':'s'} · about ${Math.ceil((100-p)/(n*rate))} days left`:`${~~p}% restored`}</div></div></div>`;}).join('')||'<p class="hint">No dead zones in reach.</p>';
        if(far)h+=`<div class="kv"><span>Out of reach of every hive</span><b>${far} dead zone${far===1?'':'s'}</b></div>`;
        h+=`<p class="hint">${winter?'Pollinators rest at home in winter and head back out in spring.':'They go to the dead zones in reach on their own: priority zones first, then the ones closest to done. Tap a dead zone on the Map to make it a priority.'}</p>`;
    }
    h+=`</section>`;

    const out=G.hives.reduce((a,hv)=>a+hv.scouts.reduce((b,x)=>b+x.n,0),0);
    h+=`<section class="card"><h3>Scouting <span class="sub">${out} scout${out===1?'':'s'} out</span></h3>
    ${G.trips.map(t=>{const n=tripBees(t);
        return`<div class="row"><div class="row-top"><span class="rname">${t.name}</span><span class="rnum">${Math.floor(tripPct(t))}%</span></div>${bar(tripPct(t),'greenbar')}
        <div class="rdesc">${t.total} hexes · ${winter?'waiting for spring':`${n} scout${n===1?'':'s'} · ${tripDays(t)} day${tripDays(t)===1?'':'s'} left`}</div>
        ${btn('Call them home','tripend',`data-id="${t.id}"`,'wide ghost')}</div>`;}).join('')||'<p class="hint">No scouts out.</p>'}
    <p class="hint">Tap a territory on the Map to scout it. It opens all at once when the scouts finish. Each hex is 6 bee-days of work. Up to ${SCOUT_CAP} scouts from each hive, closest hive first.${winter?' Scouts stay home in winter.':''}</p>
    </section>`;
    return h;
}

// fields card when the hives send their own foragers
function autoFields(e){
    const fk=Object.keys(G.fa).sort((a,b)=>tileYield(b)*G.fa[b]-tileYield(a)*G.fa[a]);
    return`<section class="card"><h3>Fields <span class="sub">${H().name} · ${foragerTotal()} out · ${f1(e.nectarIn)} lb nectar/day</span></h3>
      ${fk.length?fk.map(k=>{const t=G.tiles[k];return`<div class="kv"><span>${TD[t.type].label} · ${STG[t.stage]} · ${hiveDist(t)} out</span><b>${G.fa[k]} · ${f1(tileYield(k)*G.fa[k])} lb</b></div>`;}).join('')
        :`<p class="hint">${G.season==='Winter'?'No foraging in winter.':'No open fields in reach.'}</p>`}
      ${G._rest>0&&G.season!=='Winter'?`<p class="note warn">${G._rest} bees have no open field. Scout or heal more land.</p>`:''}
      <p class="hint">The hives send their own foragers to the best open fields each day. Reach: ${G.frad} tile${G.frad>1?'s':''}. Switch hives with the chips at the top.</p></section>`;
}

// one Swarm and split card per hive
function swarmCard(hv,i){return withHive(hv,()=>{
    const cs=canSplit(),pl=splitPlan(),lv=owns('split');
    return`<section class="card" id="sw-${hv.id}"><h3>Swarm and split <span class="sub">${hv.name} · ${hv.bees} bees</span></h3>
      <div class="kv"><span>Swarm pressure</span><b class="${G.swarm>=85?'bad':G.swarm>=60?'warn':''}">${~~G.swarm}%</b></div>${bar(G.swarm,'redbar')}
      <div class="pair">${btn('Split the hive','swsplit',`data-i="${i}" ${cs.ok?'':'disabled'}`,'wide')}${btn('Raise a queen cell','swcell',`data-i="${i}" ${G.swarm>0&&G.honey>=SWARM_CELL?'':'disabled'}`,'wide')}</div>
      ${cs.ok||!lv?'':`<div class="kv"><span>Room in the yard</span><b class="${G.hives.length<homeCap()?'good':'bad'}">${G.hives.length} of ${homeCap()} hives</b></div>
      <div class="kv"><span>Empty boxes</span><b class="${G.boxes>0?'good':'bad'}">${G.boxes||0}</b></div>
      <div class="kv"><span>Strength (Full at ${Math.round(FULL_AT*100)}%)</span><b class="${hiveStrength(hv)>=FULL_AT?'good':'bad'}">${Math.floor(hiveStrength(hv)*100)}%</b></div>
      <div class="kv"><span>Season</span><b class="${G.season==='Spring'||G.season==='Summer'?'good':'bad'}">${G.season}</b></div>`}
      <p class="hint">${cs.ok?`A split takes ${pl.n} bees and ${f1(pl.honey+pl.nectar)} lb of stores to a new hive ${SPLIT_MINDIST} to ${SPLIT_MAXDIST} tiles away.`:cs.reason+'.'} A queen cell costs ${SWARM_CELL} lb of honey and takes 45% off the pressure. A hive out of room swarms: another deep box helps. Swarm cells show at 80%. At 100% the old queen leaves with half the bees and they are gone, and the hive has to raise a new queen.</p>
    </section>`;
});}

// ── COLONY PAGE ONCE EVERY JOB IS AUTOMATED (the hives run themselves) ────────
const CTABS5=[['hives','Hives'],['swarms','Swarms']];
let _hx={};   // which hive rows are open on the Hives tab
function renderColonyAuto(e){
    if(!CTABS5.some(t=>t[0]===G.ctab))G.ctab='hives';
    const tab=G.ctab;let h='';
    if(tab==='hives'){
        h+=`<section class="card"><h3>Automations <span class="sub">running on their own</span></h3>
          ${UPG.filter(u=>u.auto&&owns(u.id)).map(u=>`<div class="kv"><span>${u.name}</span><b class="good">on</b></div>`).join('')}
          <p class="hint">Every hive plans its own jobs each morning and keeps a winter reserve before it builds. Pollinators, scouts, splitting and supers are still yours.</p></section>`;
        h+=`<section class="card"><h3>Hives${G.maps.length>1?` at ${mapDef().name}`:''} <span class="sub">${G.hives.length} of ${homeCap()} · ${totalBees()} bees in all</span></h3>${capLine()}`;
        G.hives.forEach((hv,i)=>{withHive(hv,()=>{
            const ee=econ(),res=winterReserve(),al=alerts(ee)[0],open=!!_hx[hv.id],bs=ee.bs,lvl=G.combLvl||0;
            const total=Object.keys(G.comb).length,maxCells=combMax();
            h+=`<div class="hrow5"><button class="hhead" data-a="hx" data-id="${hv.id}">
                <span class="dot ${al?'d-'+al[0]:'d-ok'}"></span><span class="rname">${hv.name}${i===G.ci?' <span class="sub">(here)</span>':''}</span>
                <span class="chev">${open?'▾':'▸'}</span><span class="hsum">${hv.bees} bees · ${f1(G.honey)} / ${res} lb · ${hiveState(hv)} · swarm ${~~G.swarm}%</span></button>`;
            if(open){
                const jobs=[['Nurses',G.nurses],['Processors',G.processors],['Guards',G.guards],['Builders',G.builders],['Foragers',foragerTotal()],['Pollinators',pollTotal()],['Scouts',scoutTotal()],['Resting',idle()]];
                h+=`<div class="hdet">
                  ${al?`<p class="note ${al[0]==='bad'?'bad':al[0]==='warn'?'warn':''}">${al[1]}</p>`:''}
                  <div class="lv-h">Jobs today</div><div class="jobgrid">${jobs.map(([l,n])=>`<div><b>${n}</b><span>${l}</span></div>`).join('')}</div>
                  <div class="lv-h">Honey per day</div>
                  <div class="ledger" style="margin-top:0;border-top:none">
                    <div><span>Made</span><b class="good">+${f1(ee.honeyIn)}</b></div>
                    <div><span>Eaten by bees and larvae</span><b class="bad">−${f1(ee.adultCost+ee.larvaCost)}</b></div>
                    <div><span>Wax for building</span><b class="bad">−${f1(ee.buildCost)}</b></div>
                    <div class="tot"><span>Net</span><b class="${ee.net>=0?'good':'bad'}">${sgn(ee.net)}</b></div></div>
                  <div class="kv"><span>Winter reserve</span><b class="${G.honey>=res?'good':'warn'}">${G.honey>=res?'ready for winter':`short ${Math.ceil(res-G.honey)} lb`}</b></div>
                  <div class="kv"><span>Comb</span><b>${total} / ${maxCells} cells · ${G.deeps} deep${G.deeps>1?'s':''} · level ${lvl}</b></div>
                  <div class="kv"><span>Brood</span><b>${bs.eggs} eggs · ${bs.larvae} larvae · ${bs.capped} capped</b></div>
                  <div class="kv"><span>Queen</span><b>${ee.layRate} eggs/day</b></div>
                  ${G.kp?`<div class="kv"><span>Supers</span><b>${G.sup.length} on · ${f1(supHoney())} lb</b></div>`:''}
                  <div class="kv"><span>State</span><b>${hiveState(hv)} · strength ${Math.floor(hiveStrength(hv)*100)}%</b></div>
                  <div class="kv"><span>Condition</span><b class="${hiveCondition(hv).ok?'good':'warn'}">${hiveCondition(hv).t}</b></div>
                  <div class="kv"><span>Queen</span><b>${queenAge(hv)?`${queenAge(hv)} year${queenAge(hv)>1?'s':''} old`:'raised this year'}</b></div>
                  ${hv.hist&&hv.hist.length?`<div class="lv-h">History</div>${hv.hist.slice(0,4).map(l=>`<div class="rdesc logl">${l}</div>`).join('')}`:''}
                  ${(G._log&&G._log.length)?`<div class="lv-h">What the hive did</div>${G._log.map(l=>`<div class="rdesc logl">${l}</div>`).join('')}`:''}
                  ${i===G.ci?'':btn('Go to this hive','gohive',`data-i="${i}"`,'wide ghost')}${travelButtons(hv)}
                </div>`;
            }
            h+=`</div>`;
        });});
        h+=`</section>`+autoFields(e)+landCards()+roadCard();
        h+=`<section class="card"><h3>${G._colonyName||'Your Colony'}</h3>
          ${btn('See progress','progress','','wide')}</section>`;
    }
    if(tab==='swarms'){
        G.hives.map((hv,i)=>({hv,i})).sort((a,b)=>b.hv.swarm-a.hv.swarm).forEach(({hv,i})=>{h+=swarmCard(hv,i);});
    }
    $('ctabs').innerHTML=CTABS5.map(([v,l])=>btn(l,'ctab',`data-v="${v}"`,tab===v?'on':'')).join('');
    $('cbody').innerHTML=h;
    if(_lastCtab!==tab){$('cbody').scrollTop=0;_lastCtab=tab;}
}

const CTABS=[['hive','Hive'],['workers','Workers'],['queen','Queen']];   // Land is part of Workers now (Dylan 12-12)
let _lastCtab='';
function renderColony(e){
    if(!G.hives.length){
        $('ctabs').innerHTML='';
        $('cbody').innerHTML=`<section class="card"><h3>${mapDef().name} <span class="sub">0 of ${homeCap()} hives</span></h3>
          <p class="desc">No hives here yet. Send a Full hive from home: tap it at home, then Send out.</p>${capLine()}</section>`+roadCard();
        return;
    }
    if(allJobsAuto())return renderColonyAuto(e);
    const bs=e.bs,aq=owns('a_queen'),gn=guardsNeeded();
    const fill=(G.honey+G.nectar)/Math.max(1,e.cap)*100;
    if(!CTABS.some(t=>t[0]===G.ctab))G.ctab='hive';
    const tab=G.ctab;
    let h='';

    if(tab==='hive'){
    if(aq)h+=`<section class="card"><h3>Queen and brood <span class="sub">Auto</span></h3>
    <div class="kv"><span>Laying</span><b>${e.layRate} eggs/day</b></div>
    <div class="kv"><span>Brood cells</span><b>${bs.total} (${bs.empty} empty)</b></div>
    <div class="brood-mix"><span>Eggs ${bs.eggs}</span><span>Larvae ${bs.larvae}</span><span>Capped ${bs.capped}</span>${bs.dead?`<span class="bad">Dead ${bs.dead}</span>`:''}</div>
    </section>`;
    h+=`<section class="card"><h3>Stores</h3>
    <div class="kv"><span>Honey</span><b>${f1(G.honey)} lb</b></div>
    <div class="kv"><span>Nectar waiting</span><b>${f1(G.nectar)} lb</b></div>
    <div class="kv"><span>Storage used</span><b>${f1(G.honey+G.nectar)} / ${f1(e.cap)} lb</b></div>${bar(fill,fill>90?'warnbar':'')}
    <div class="ledger">
      <div><span>Processed into honey</span><b class="good">+${f1(e.honeyIn)}</b></div>
      <div><span>Adult bees eat</span><b class="bad">−${f1(e.adultCost)}</b></div>
      <div><span>Larvae fed by nurses</span><b class="bad">−${f1(e.larvaCost)}</b></div>
      <div><span>Wax for comb work</span><b class="bad">−${f1(e.buildCost)}</b></div>
      <div class="tot"><span>Honey per day</span><b class="${e.net>=0?'good':'bad'}">${sgn(e.net)}</b></div>
    </div>
    ${G.season==='Fall'||G.season==='Winter'?`<div class="note ${G.honey>=winterNeed()?'good':'bad'}">Winter needs about ${winterNeed()} lb.</div>`:''}
    </section>`;
    }

    if(tab==='workers'){
    h+=`<section class="card"><h3>Workers <span class="sub">${G.bees} bees · <b class="${idle()?'warn':''}">${idle()} idle</b></span></h3>
    ${anyJobAuto()?'<p class="hint">Jobs marked Auto are planned by the hive every morning. Bees you send by hand give way when an Auto job needs them.</p>':''}
    ${roleRow('nurses','Nurses',`Feed larvae (honey from stores). Can feed ${e.nurseCap}; ${bs.larvae} larvae now.`,bs.larvae>e.nurseCap?'bad':'good')}
    ${roleRow('processors','Processors',`Turn nectar into honey: ${f1(e.procCap)} lb nectar/day max → ${f1(e.procCap*PROC_EFF)} lb honey.`,e.nectarIn>e.procCap?'warn':'')}
    ${roleRow('builders','Builders',e.dpg?`Deepening storage: ${f1(e.deepRate)} cells/day, using ${f1(e.buildCost)} lb honey as wax.${G.season==='Winter'?' Resting for winter.':''}`:e.canBuild?(G.season==='Winter'?'Resting for winter. They draw new comb again in spring.':`Draw ${f1(e.buildRate)} new cells/day, using ${f1(e.buildCost)} lb honey as wax.`):'The comb is at full size.','')}
    ${roleRow('guards','Guards',`Defend the entrance. About ${gn} needed at this size.`,G.guards<gn?'warn':'good')}
    </section>`;
    }

    if(tab==='workers'&&jobAuto('foragers'))h+=autoFields(e);
    else if(tab==='land'){
    const fk=Object.keys(G.fa).sort((a,b)=>tileYield(b)*G.fa[b]-tileYield(a)*G.fa[a]);
    const mini=(a,k)=>`<button data-a="${a}" data-k="${k}" data-d="-1">−</button><button data-a="${a}" data-k="${k}" data-d="1">+</button>`;
    h+=`<section class="card"><h3>Foragers <span class="sub">${foragerTotal()} out · ${f1(e.nectarIn)} lb nectar/day</span></h3>
    ${fk.length?fk.map(k=>{const t=G.tiles[k],tf=tileForagers(k),sl=tileSlots(k);return`<div class="frow"><div class="fi"><div class="rname">${TD[t.type].label}</div>
      <div class="rdesc">${STG[t.stage]} · ${hiveDist(t)} out · ${f1(tileYield(k)*G.fa[k])} lb/day · ${tf}/${sl}${tf>sl?' <b class="bad">crowded</b>':''}</div></div>
      <div class="fs">${mini('fa',k).replace('</button><button','</button><b>'+G.fa[k]+'</b><button')}</div></div>`;}).join(''):'<p class="hint">No foragers yet. Tap a flower tile on the Map, or send the idle bees below.</p>'}
    <div class="pair">${btn(`Send ${idle()} idle`,'autoforage','','wide')}${btn('Recall all','farecallall',foragerTotal()?'':'disabled','wide ghost')}</div>
    <p class="hint">Reach: ${G.frad} tile${G.frad>1?'s':''} (grows at ${REACH_AT[0]} and ${REACH_AT[1]} bees). Each field feeds only so many foragers, and far flowers give less. Send picks the best open fields.</p>
    </section>`;

    }
    if(tab==='workers')h+=landCards();

    if(tab==='queen'){
    const qb=(m,l)=>btn(l,'qmode',`data-v="${m}"`,G.qMode===m?'on':'');
    if(!aq)h+=`<section class="card"><h3>Queen</h3>
    <div class="kv"><span>Laying</span><b>${e.layRate} eggs/day${G.qMode==='auto'?' (auto)':''}</b></div>
    <div class="kv"><span>Brood cells</span><b>${bs.total} (${bs.empty} empty)</b></div>
    <div class="brood-mix"><span>Eggs ${bs.eggs}</span><span>Larvae ${bs.larvae}</span><span>Capped ${bs.capped}</span>${bs.dead?`<span class="bad">Dead ${bs.dead}</span>`:''}</div>
    ${owns('qmodes')?`<div class="seg">${qb('conserve','Conserve')}${qb('normal','Normal')}${qb('overdrive','Overdrive')}</div>
      <p class="hint">The Auto queen opens in Upgrades with your second hive. Until then, paint brood cells in the Hive tab to choose where she lays.</p>`
      :`<p class="hint">${upOpen(upById('qmodes'))?'Laying modes are open in Upgrades.':'Laying modes open in Upgrades at level 3.'} Tell her where to lay by painting brood cells in the Hive tab.</p>`}
    </section>`;
    G.hives.forEach((hv,i)=>{h+=swarmCard(hv,i);});
    }

    if(tab==='hive'){
    const total=Object.keys(G.comb).length,maxCells=combMax(),lvl=G.combLvl||0,maxed=lvl>=DEEP_CAPS.length-1;
    h+=`<section class="card"><h3>Comb <span class="sub">${total} / ${maxCells} cells · ${G.deeps} deep box${G.deeps>1?'es':''}</span></h3>
    ${bar(total/maxCells*100)}
    <div class="kv"><span>Brood cells</span><b>${bs.total}</b></div>
    <div class="kv"><span>Storage cells</span><b>${combCount('s')}</b></div>
    <div class="kv"><span>Each storage cell holds</span><b>${f1(perCell())} lb</b></div>
    <div class="kv"><span>Total storage</span><b>${f1(e.cap)} lb</b></div>
    ${G.qMode==='auto'?'<p class="hint">The Auto queen is managing which cells are brood and which are storage.</p>':`<div class="kv"><span>New cells become</span></div>
    <div class="seg">${[['auto','Auto'],['b','Brood'],['s','Storage']].map(([v,l])=>btn(l,'newcomb',`data-v="${v}"`,G.newComb===v?'on':'')).join('')}</div>`}
    ${G.qMode==='auto'?'':`<p class="hint">${G.newComb==='auto'?'Auto keeps brood in the middle and honey around the outside, like a real hive. The queen gets about three weeks of room.':G.newComb==='b'?'Every new cell is brood.':'Every new cell is storage.'}</p>`}
    ${total>=maxCells?`<p class="note">${G.deeps<MAX_DEEPS?'Every deep is drawn. Add a deep box on the Hive screen to give the bees room.':'The comb has reached its full size.'}</p>`:''}
    ${btn('Look inside the hive','view',G.kp?'data-v="supers"':'data-v="hive"','wide')}
    </section>`;

    h+=`<section class="card"><h3>Deepen the cells <span class="sub">level ${lvl} / ${DEEP_CAPS.length-1}</span></h3>`;
    if(maxed)h+=`<p class="hint">Fully deepened — every storage cell holds ${cellCapAt(lvl)} lb.</p>`;
    else{
        const n=combCount('s'),left=Math.max(0,n-(G.deepDone||0)),cost=DEEP_COST[lvl],rate=G.builders*DEEP_RATE;
        h+=`<p class="desc">Builders go back over the storage cells and draw them deeper: ${cellCapAt(lvl)} → ${cellCapAt(lvl+1)} lb each.</p>
        ${bar((G.deepDone||0)/Math.max(1,n)*100,'greenbar')}
        <div class="kv"><span>Progress</span><b>${G.deepDone||0} / ${n} cells</b></div>
        <div class="kv"><span>Wax still needed</span><b>${f1(left*cost)} lb honey</b></div>
        <div class="kv"><span>Time with ${G.builders} builder${G.builders===1?'':'s'}</span><b>${rate?`about ${Math.ceil(left/rate)} days`:'needs builders'}</b></div>
        ${owns('a_deep')?`<p class="note">${G.deepen?'The builders are deepening on their own.':'The builders deepen on their own once the comb is full size.'}</p>`:btn(G.deepen?'Pause deepening':'Start deepening','deepen','','wide')}
        <p class="hint">While deepening, builders don’t add new comb. The work rests in winter. Deepening makes each cell hold more, but never more cells than the boxes hold.</p>`;
    }
    h+=`</section>`;
    }

    if(tab==='queen'){
    h+=`<section class="card"><h3>${G._colonyName||'Your Colony'}</h3>
    ${btn('See progress','progress','','wide')}
    </section>`;
    h+=`<section class="card"><h3>Hives${G.maps.length>1?` at ${mapDef().name}`:''} <span class="sub">${G.hives.length} of ${homeCap()}</span></h3>${capLine()}
    ${G.hives.map((hv,i)=>hiveCard(hv,i)).join('')}
    </section>`+roadCard();
    }

    $('ctabs').innerHTML=CTABS.map(([v,l])=>btn(v==='queen'&&aq?'Swarms':l,'ctab',`data-v="${v}"`,tab===v?'on':'')).join('');
    $('cbody').innerHTML=h;
    if(_lastCtab!==tab){$('cbody').scrollTop=0;_lastCtab=tab;}
}

// ── RECORDS SCREEN ────────────────────────────────────────────────────────────
function renderProgress(){
    let h=G._colonyName?`<section class="card"><h3 class="pl-name">${G._colonyName}</h3><p class="hint">Year ${G.year}, ${G.season}</p></section>`:'';
    h+=levelCards();
    const run=UPG.filter(u=>owns(u.id));
    h+=`<section class="card"><h3>Upgrades bought <span class="sub">${run.length} / ${UPG.length}</span></h3>
      ${run.length?run.map(u=>`<div class="kv"><span>${u.name}</span><b class="good">on</b></div>`).join(''):'<p class="hint">None yet. The first ones open at level 3.</p>'}
      ${btn('Open Upgrades','progshop','','wide')}
    </section>`;
    const p=restorationPct(),r=landRank();
    h+=`<section class="card"><h3>Land healing <span class="sub">${STG[r]}</span></h3>
      <div class="kv"><span>Land healed</span><b>${~~p}%</b></div>${bar(p,'greenbar')}
      <p class="hint">${r<3?`Next: ${STG[r+1]} at ${LAND_AT[r+1]}% healed.`:'Thriving land: varroa does 25% less harm.'} Healed land counts flower tiles at Recovering or better. Dead zones count against it.</p>
    </section>`;
    h+=`<section class="card"><h3>Colony record</h3>
      <div class="kv"><span>Year</span><b>${G.year}</b></div>
      <div class="kv"><span>Winters survived</span><b>${G._wintersS}</b></div>
      <div class="kv"><span>Most bees at once</span><b>${G._peakB}</b></div>
      <div class="kv"><span>Hives now / most</span><b>${G.hives.length} / ${G._maxHives}</b></div>
      <div class="kv"><span>Honey made</span><b>${G._totH.toFixed(0)} lb</b></div>
      <div class="kv"><span>Dead zones restored</span><b>${G._tilesRestored}</b></div>
    </section>`;
    const LR=lifeRec();
    h+=`<section class="card"><h3>Lifetime record <span class="sub">every colony you have played</span></h3>
      <div class="kv"><span>Colonies played</span><b>${LR.runs}</b></div>
      <div class="kv"><span>Most upgrades bought</span><b>${LR.ups}</b></div>
      <div class="kv"><span>Most hives</span><b>${LR.hives}</b></div>
      <div class="kv"><span>Most bees at once</span><b>${LR.bees}</b></div>
      <div class="kv"><span>Most winters survived</span><b>${LR.years}</b></div>
      ${btn('Replay from the beginning','replay','','wide danger')}
      <p class="hint">Starts a fresh map with nothing bought. This colony ends, and the lifetime record stays.</p>
    </section>`;
    $('pbody').innerHTML=h;
}

// the level, the XP bar, every lifetime total, and the ladder (B27 sections 7, 8 and 20)
function levelCards(){
    const n=lvl(),bank=G.xpBank||0,now=xpTotal(),lo=lvXP(n),hi=lvXP(n+1),d=nextTally();
    let h=`<section class="card"><h3>Level ${n} <span class="sub">${money(bank)} XP</span></h3>
      <div class="kv"><span>To level ${n+1}</span><b>${money(Math.max(0,hi-bank))} XP</b></div>${bar(clamp((bank-lo)/(hi-lo)*100,0,100),'greenbar')}
      <div class="kv"><span>Next tally</span><b>${d?`in ${d} day${d===1?'':'s'}`:'tonight'}</b></div>
      ${now>bank?`<div class="kv"><span>Waiting to be counted</span><b class="good">+${money(now-bank)} XP</b></div>`:''}
      <p class="hint">Everything you've ever done counts, every 10 days. A bad winter never takes it away. A hex earns each healing stage once.</p></section>`;
    h+=`<section class="card"><h3>Lifetime totals</h3>${XP_LIVE.map(k=>{const v=(G.xp||{})[k]||0,[l,u]=XP_LABEL[k];
        return`<div class="kv"><span>${l}</span><b>${money(Math.floor(v))}${u?' '+u:''} · ${money(xpBy(k))} XP</b></div>`;}).join('')}
      <p class="hint">XP: ${XP_RATE.honey} per lb of honey, 1 per ${Math.round(1/XP_RATE.bees)} bees raised, 1 per ${Math.round(1/XP_RATE.comb)} cells of comb, ${XP_RATE.heal} per healing stage, ${XP_RATE.terr} per territory. Pest jobs, pollination and ground won back count once they arrive.</p></section>`;
    h+=`<section class="card"><h3>What arrives by level</h3>${LADDER.map(x=>{const got=n>=x.lv;
        return`<div class="kv"><span>${got?'✓ ':''}Level ${x.lv}: ${x.txt}</span><b class="${got?'good':''}">${got?'here':x.on?'':'coming'}</b></div>`;}).join('')}
      <p class="hint">"Coming" parts are in a later build. They arrive at their level once they're in.</p></section>`;
    return h;
}

function renderHivebar(){
    $('hb-hint').textContent='The queen keeps brood in the middle and honey around the outside · drag to move, tap a cell to inspect';
}

// ── SLIDE-UP PANEL ────────────────────────────────────────────────────────────
function openSel(sel){G.sel=sel;renderPanel(econ());$('panel').classList.add('open');}
function closePanel(){G.sel=null;$('panel').classList.remove('open');if(window._S)window._S.clearHl();}

function renderPanel(e){
    const s=G.sel;if(!s)return;
    let title='',body='';
    if(s.kind==='fog'){
        const tr=tripOf(s.k),id=terrOfK(s.k),hexes=terrHexes(id),hl=hexes.filter(k=>G.fog[k]);
        title=terrName(id);
        if(tr){
            const w=G.season==='Winter';
            body=`<p class="desc">Scouts are mapping this territory. It opens all at once when they finish.</p>${bar(tripPct(tr),'greenbar')}
              <div class="kv"><span>Mapped</span><b>${Math.floor(tripPct(tr))}% of ${tr.total} hexes</b></div>
              <div class="kv"><span>Scouts</span><b>${w?'home for winter':tripBees(tr)}</b></div>
              <div class="kv"><span>Time left</span><b>${w?'waiting for spring':`about ${tripDays(tr)} days`}</b></div>
              ${btn('Call the scouts home','tripend',`data-id="${tr.id}"`,'wide ghost')}`;
        }else{
            const room=scoutRoomAll();
            s.n=room?clamp(s.n==null?Math.min(room,SCOUT_CAP):s.n,1,room):0;
            body=!scoutable(s.k)?`<p class="desc">Unexplored territory, ${hexes.length} hexes.</p><p class="note">Too deep. Scout a territory next to your land first.</p>`
              :`<p class="desc">Unexplored territory. Scouts map all ${hexes.length} hexes, and the whole territory opens at once when they finish.</p>
              <div class="row"><div class="row-top"><span class="rname">Scouts</span><span class="rnum">${s.n}</span></div>
                <div class="rdesc">${room} free${G.hives.length>1?` across ${G.hives.length} hives`:''} · up to ${SCOUT_CAP} from each hive, closest first</div>${steps('pbees','')}</div>
              <div class="kv"><span>Territory</span><b>${hexes.length} hexes</b></div>
              <div class="kv"><span>Trip</span><b>${s.n?`about ${Math.ceil(HEX_WORK*hexes.length/s.n)} days`:'no bees free'}</b></div>
              ${G.season==='Winter'?'<p class="note warn">Scouts stay home in winter.</p>':''}
              ${btn(`Send ${s.n} scout${s.n===1?'':'s'}`,'tripgo',`data-k="${s.k}" ${s.n&&G.season!=='Winter'?'':'disabled'}`,'wide')}
              <p class="hint">Each hex is 6 bee-days of work: 6 scouts map a ${hexes.length}-hex territory in ${Math.ceil(HEX_WORK*hexes.length/6)} days.${jobAuto('foragers')?'':' Scouts must be idle bees.'}</p>`;
        }
        if(window._S)window._S.hlPatch(hl,s.k);
    }else if(s.kind==='cell'){
        const c=G.comb[s.k];if(!c){closePanel();return;}
        if(c.t==='q'){title='The Queen';body=`<p class="desc">She lays ${e.layRate} eggs a day into empty brood cells, nearest the centre first.</p>${btn('Queen settings','view','data-v="colony" data-t="queen"','wide')}`;}
        else if(c.t==='b'){
            title='Brood Cell';
            const st=c.d>0?`Dead brood — nurses will clear it in ${c.d} day${c.d>1?'s':''}`:c.a<0?'Empty — waiting for an egg':c.a<=2?`Egg · day ${c.a+1} of 21`:c.a<=8?`Larva · day ${c.a+1} of 21 · needs a nurse`:`Capped pupa · hatches in ${21-c.a} days`;
            body=`<p class="desc">${st}</p>${c.p?'<p class="note">Will become storage after it hatches.</p>':''}${G.qMode==='auto'?'<p class="note">The Auto queen is managing the cells.</p>':btn(c.p?'Keep as brood':'Make this a storage cell','cellset',`data-k="${s.k}" data-v="${c.p?'b':'s'}"`,'wide')}`;
        }else{
            title='Storage Cell';
            body=`<p class="desc">Holds ${f1(perCell())} lb. The hive is ${~~((G.honey+G.nectar)/Math.max(1,e.cap)*100)}% full (${f1(G.honey)} honey, ${f1(G.nectar)} nectar).</p>${G.qMode==='auto'?'<p class="note">The Auto queen is managing the cells.</p>':btn('Make this a brood cell','cellset',`data-k="${s.k}" data-v="b"`,'wide')}`;
        }
    }else if(s.kind==='place'&&G.placing&&G.placing.mode==='bmove'){
        const err=millSiteError(s.k);title='New mill site';
        body=err?`<p class="note warn">${err}.</p>`:`<p class="desc">Take the mill down and put it up here. It's free, and it makes nothing for ${BLD_MOVE_DAYS} days while it moves. The old hex starts growing again.</p>${btn('Move the mill here','millgo',`data-k="${s.k}"`,'wide')}`;
    }else if(s.kind==='place'&&G.placing&&G.placing!==true){
        const p=G.placing,k=s.k,t=G.tiles[k],err=placeError(k),h=G.maps[p.from].hives.find(x=>x.id===p.hid);
        const same=p.from===G.mi;title=same?'Move the hive here':`${h?h.name:'The hive'} to ${mapDef().name}`;
        body=err||!h?`<p class="note warn">${err||'That hive is gone'}.</p>`:`<div class="chips"><span class="chip">${TD[t.type].label}</span><span class="chip">${STG[t.stage]}</span></div>
          <p class="desc">${same?`${h.name} moves here and settles in tomorrow. Its foragers start over from the new spot.`:`${h.name} travels for ${TRAVEL_DAYS} days with all its bees, honey and comb, then settles here. On the road it eats but doesn't forage.`} The hex under the hive stops growing while it's there.</p>
          ${btn(same?'Move here':'Send it here','placego',`data-k="${k}"`,'wide')}`;
    }else if(s.kind==='place'){
        const k=s.k,t=G.tiles[k],err=siteError(k),pl=splitPlan();
        title='New hive site';
        body=err?`<p class="note warn">${err}.</p>`:`<div class="chips"><span class="chip">${TD[t.type].label}</span><span class="chip">${hiveDist(t)} tiles out</span></div>
          <p class="desc">Found a new hive here. It takes ${pl.n} bees and ${f1(pl.honey+pl.nectar)} lb of stores. The flowers on this tile are lost.</p>
          ${btn('Found the new hive here','dosplit',`data-k="${k}"`,'wide')}`;
    }else{
        const k=s.k,t=G.tiles[k];if(!t){closePanel();return;}
        const d=TD[t.type],ok=inRange(t),dist=hiveDist(t);
        title=d.label;
        if(t.type==='HIVE_BOX'){
            const hi=G.hives.findIndex(o=>o.q===t.q&&o.r===t.r),hv=G.hives[hi]||H();
            title=hv.name;
            body=`<div class="chips"><span class="chip st-tag st-${hiveState(hv)}">${hiveState(hv)}</span><span class="chip">${hiveCondition(hv).t}</span></div>`+(hi===G.ci||hi<0
              ?`<div class="kv"><span>Bees</span><b>${G.bees} (${idle()} idle)</b></div><div class="kv"><span>Honey</span><b>${f1(G.honey)} lb</b></div>
                ${btn('Manage workers','view','data-v="colony" data-t="workers"','wide')}${btn('Look inside the hive','view',G.kp?'data-v="supers"':'data-v="hive"','wide')}`
              :`<div class="kv"><span>Bees</span><b>${hv.bees}</b></div><div class="kv"><span>Honey</span><b>${f1(hv.honey)} lb</b></div>
                ${btn('Go to this hive','gohive',`data-i="${hi}"`,'wide')}`)+travelButtons(hv);
        }else if(t.type==='DEAD_ZONE'){
            const p=G.restore[k]||0,n=paTotal(k);
            body=`<p class="desc">${d.desc}</p>${bar(p,'greenbar')}<p class="note">${~~p}% restored</p>`+
              (!owns('poll')?`<p class="note warn">${upOpen(upById('poll'))?'Buy Pollinators in Upgrades to heal it.':'Pollinators open in Upgrades at level 3.'}</p>`:
               !paHives(k).length?`<p class="note warn">Out of reach of every hive. Reach grows with hive size.</p>`:
               G.season==='Winter'?`<p class="note">Pollinators rest at home in winter.</p>`:
               `<div class="kv"><span>Pollinators here</span><b>${n}</b></div><p class="hint">Pollinators go to the dead zones in reach on their own. Set how many each hive sends in Colony → Land.</p>`)+
              (owns('poll')?btn(isPrio(k)?'Remove priority':'Make this a priority','prio',`data-k="${k}"`,'wide ghost'):'');
        }else if(t.res){
            const x=G.travel.find(o=>o.k===k&&o.to===curMap().id);
            body=`<p class="desc">${x?`${x.h.name} is on its way here. It settles in ${x.days} day${x.days===1?'':'s'}.`:'A hive is on its way here.'}</p>`;
        }else if(isMill(k)){
            const m=millAt(k);title=MILL[m.lv].name;
            body=`<p class="desc">A lumber mill on a Thriving forest. The bees no longer forage here.</p>
              <div class="kv"><span>Boards on site</span><b>${Math.floor(m.boards+m.pool)}</b></div><div class="kv"><span>Supers on site</span><b>${m.sup}</b></div>
              ${m.why?`<p class="note warn">${m.why}</p>`:''}${btn('Manage in the Honey House','view','data-v="house" data-h="store"','wide')}
              ${m.moving>0?'':btn('Move this mill','millmove',`data-k="${k}"`,'wide ghost')}`;
        }else if(d.forage){
            const n=G.fa[k]||0,y=tileYield(k);
            body=`<div class="chips"><span class="chip">${STG[t.stage]}</span>${hasWater(t)?'<span class="chip blue">water +10%</span>':''}<span class="chip">${dist} hex out</span><span class="chip">${Math.round(Math.max(.4,1-DIST_LOSS*(Math.max(1,dist)-1))*100)}% load</span></div>
            <p class="desc">${d.desc}</p>
            <div class="kv"><span>Each forager brings</span><b>${y.toFixed(2)} lb nectar/day</b></div>
            <div class="kv"><span>Field is feeding</span><b class="${tileForagers(k)>tileSlots(k)?'bad':''}">${tileForagers(k)} / ${tileSlots(k)} foragers</b></div>`+
            (!ok?`<p class="note warn">Out of range. Your bees reach ${G.frad} hex${G.frad>1?'es':''}; range grows at ${REACH_AT[0]} bees.</p>`:
            jobAuto('foragers')?`<div class="kv"><span>Foragers here</span><b>${n}</b></div><p class="hint">The hives send their own foragers to the best open fields each day${isPrio(k)?', and here first':''}.</p>${btn(isPrio(k)?'Remove priority':'Make this a priority','prio',`data-k="${k}"`,'wide ghost')}`:
            `<div class="row"><div class="row-top"><span class="rname">Foragers here</span><span class="rnum">${n}</span></div>
             <div class="rdesc">${f1(y*n)} lb nectar/day · ${idle()} idle bees at home</div>${steps('fa',`data-k="${k}"`)}</div>
             ${btn('Recall all','farecall',`data-k="${k}" ${n?'':'disabled'}`,'wide ghost')}`)+
            (G.kp&&t.type==='FOREST'?(t.stage>=3?`<div class="row"><div class="rname">Lumber mill</div><div class="rdesc">Build a sawpit here for ${money(MILL[1].cost)} cr. It makes boards and supers, and the bees stop foraging this tile for good.</div>${btn('Build a sawpit','millbuild',`data-k="${k}"`,'wide')}</div>`:'<p class="hint">A lumber mill can go here once this forest is Thriving.</p>'):'');
        }else if(t.wreck&&!isHH(k)){
            title='The wreck of the Seedling';
            body=`<p class="desc">The ship came down hard. Most of it didn't survive. One hive did.</p><div class="kv"><span>Boards · parts left to salvage</span><b>${G.kp.wreck.boards} · ${G.kp.wreck.parts}</b></div><div class="kv"><span>Empty deep boxes here</span><b>${G.boxes||0}</b></div>${btn('Open Rowan','view','data-v="house" data-h="rowan"','wide')}`;
        }else body=`<p class="desc">${d.desc}</p>`;
    }
    if(s.kind==='tile'&&isHH(s.k)){
        title=G.kp.camp?'Beekeeper’s camp':'Honey House';
        body=`<p class="desc">Where ${G.kp.name||'the beekeeper'} uncaps, extracts and bottles the honey.</p>${btn('Open the Honey House','view','data-v="house"','wide')}`+body;
    }
    $('panel-title').textContent=title;$('panel-body').innerHTML=body;
}

// this map's hive limit in one line (B21 section 7, B24 section 8)
function yardName(){return G.mi===0?'Home yard':mapDef().name;}
function capLine(){
    const c=capNext();
    return`<div class="kv"><span>${yardName()}</span><b>${G.hives.length} of ${homeCap()} hives${G.mi===0?` · ${G.boxes||0} empty deep${G.boxes===1?'':'s'}`:''}</b></div>
      <p class="hint">${c.open?`Room for a ${ordinal(c.to)} hive here is open in Upgrades.`:!c.lv?`Room for more hives opens at level 5.`:`Next slot here: ${Math.min(c.healed,c.hex)} of ${c.hex} hexes healed.`}</p>`;
}
// Send out / Move / Bring home for hive hv on the active map (B24 section 4)
function travelButtons(hv){
    if(!hv||hv.ghost)return'';
    let b='';
    if(G.mi===0)G.maps.forEach((m,i)=>{if(i)b+=btn(`Send out to ${MAPS[m.id].name}`,'sendout',`data-h="${hv.id}" data-to="${i}"`,'wide');});
    else b+=btn('Bring home','sendout',`data-h="${hv.id}" data-to="0"`,'wide');
    b+=btn('Move to another hex','sendout',`data-h="${hv.id}" data-to="${G.mi}"`,'wide ghost');
    return`<div class="pair">${b}</div>`;
}
// hives on the road, in one card
function roadCard(){
    if(!G.travel.length)return'';
    return`<section class="card"><h3>On the road <span class="sub">${G.travel.length}</span></h3>${G.travel.map(x=>`<div class="kv"><span>${x.h.name}${x.from===x.to?' (moving)':` → ${MAPS[x.to].name}`}</span><b>${x.days} day${x.days===1?'':'s'}</b></div>`).join('')}</section>`;
}
// a hive's card (B19): name, state, strength, condition, queen, latest history line
function hiveCard(hv,i){
    const st=hiveState(hv),str=hiveStrength(hv),cd=hiveCondition(hv),qa=queenAge(hv);
    return`<div class="hcard"><div class="row-top"><span class="rname">${hv.name}<span class="st-tag st-${st}">${st}</span></span><span class="rnum">${hv.bees}</span></div>
      ${bar(str/FULL_AT*100,str>=FULL_AT?'greenbar':'')}
      <div class="rdesc">Strength ${Math.floor(str*100)}% · <span class="${cd.ok?'':'warn'}">${cd.t}</span> · queen ${qa?`${qa} yr`:'this year'} · ${f1(hv.honey)} lb</div>
      ${hv.hist&&hv.hist[0]?`<div class="rdesc logl">${hv.hist[0]}</div>`:''}
      ${i===G.ci?'':btn('Go to this hive','gohive',`data-i="${i}"`,'wide ghost')}${G.maps.length>1||i===G.ci?travelButtons(hv):''}</div>`;
}
