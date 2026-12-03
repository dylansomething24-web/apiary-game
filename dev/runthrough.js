// dev-only: THE BROWSER RUN-THROUGH. Paste into the console on the game page (or eval it):
//   await (await fetch('dev/runthrough.js',{cache:'reload'})).text() |> eval  →  await __runthrough()
// On a copy of the current game it visits every map and view, opens the panel for every kind of hex and
// comb cell, presses every button it finds (except replay/restart), runs a few days between rounds,
// and checks the game contract after each step. Then it puts the real save back and reloads.
// Returns {pressed, errors, contract} — errors are anything thrown or logged as an error.
window.__runthrough=async function(opts){
    opts=opts||{};
    const SKIP=new Set(['replay','restart','newgo','newok','begin','kpbegin','fire','flrm','pause','speed','ystory','choice','close','progclose']);
    const backup={};Object.keys(localStorage).forEach(k=>backup[k]=localStorage.getItem(k));
    if(!window.__contract)eval(await (await fetch('dev/contract.js',{cache:'reload'})).text());
    const errors=[],contract=[],pressed={};
    const onErr=e=>errors.push(String(e.error&&e.error.stack||e.message||e));window.addEventListener('error',onErr);
    const ce=console.error;console.error=(...a)=>{errors.push(a.map(String).join(' '));ce.apply(console,a);};
    const wasPaused=G.paused;G.paused=true;
    const check=where=>{(__contract()||[]).filter(p=>p.lv==='fail').forEach(p=>contract.push(`${where}: [${p.id}] ${p.msg}`));};
    // buttons that move the screen elsewhere are pressed last, or the rest of the screen never gets pressed
    const NAV=new Set(['view','gomap','gohive','ctab','htab','progress','wxinfo','close','hx']);
    // (SVG shapes have no offsetParent, so they count as visible when they take up room on screen)
    const vis=b=>b.isConnected&&!b.disabled&&(b.offsetParent!==null||(b instanceof SVGElement&&b.getBoundingClientRect().width>0));
    const press=where=>{
        // every visible button with an action, pressed once per round. A press redraws the screen, so the
        // buttons are found again after each one (the first version only ever pressed the first button on a screen)
        const done=new Set(),sig=b=>b.dataset.a+'|'+JSON.stringify(Object.assign({},b.dataset))+'|'+(b.textContent||'').slice(0,40);
        for(let guard=0;guard<200;guard++){
            const all=[...document.querySelectorAll('[data-a]')].filter(b=>vis(b)&&!SKIP.has(b.dataset.a)&&!done.has(sig(b)));
            const b=all.find(x=>!NAV.has(x.dataset.a))||all[0];if(!b)break;
            done.add(sig(b));const a=b.dataset.a;pressed[a]=(pressed[a]||0)+1;
            try{b.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));}catch(e){errors.push(`${where} ${a}: ${e.stack||e}`);}
            document.querySelectorAll('.ov.show').forEach(o=>{if(o.id!=='ov-g')o.classList.remove('show');});
            if(NAV.has(a))break;   // the screen changed: this screen is done
        }
        check(where);
    };
    try{
        for(let round=0;round<(opts.rounds||2);round++){
            for(let mi=0;mi<G.maps.length;mi++){
                goMap(mi);
                for(const v of['map','hive','supers','colony','house','shop']){
                    const show=()=>{try{if(G.mi!==mi)goMap(mi);setView(v);renderAll();}catch(e){errors.push(`view ${v}: ${e.stack||e}`);}};
                    show();
                    // every sub-tab of this view (the Colony and Honey House tabs)
                    const tabs=[...document.querySelectorAll('[data-a="ctab"],[data-a="htab"]')].filter(vis).map(b=>[b.dataset.a,b.dataset.v]);
                    if(!tabs.length)press(`map ${G.maps[mi].id} view ${v}`);
                    for(const[a,val]of tabs){show();G[a]=val;renderAll();press(`map ${G.maps[mi].id} view ${v} tab ${val}`);}
                    show();
                    if(v==='map'){
                        // one panel for each kind of thing on the map
                        const kinds={};Object.entries(G.tiles).forEach(([k,t])=>{const key=t.type+(isMill(k)?'mill':'')+(t.res?'res':'');if(!kinds[key])kinds[key]=k;});
                        for(const k of Object.values(kinds)){try{openSel({kind:'tile',k});}catch(e){errors.push(`tile ${k}: ${e.stack||e}`);}press(`tile ${G.tiles[k]&&G.tiles[k].type} ${k}`);G.placing=false;}
                        const fk=Object.keys(G.fog)[0];if(fk){try{openSel({kind:'fog',k:fk});}catch(e){errors.push(`fog: ${e.stack||e}`);}press('fog '+fk);}
                    }
                    if(v==='hive'&&G.hives.length){
                        const seen={};for(const[k,c]of Object.entries(G.comb)){const key=c.t+(c.a>=0);if(seen[key])continue;seen[key]=1;
                            try{openSel({kind:'cell',k});}catch(e){errors.push(`cell ${k}: ${e.stack||e}`);}press(`cell ${c.t} ${k}`);}
                    }
                    closePanel();G.placing=false;
                }
            }
            for(let d=0;d<(opts.days||15);d++){try{tick();}catch(e){errors.push(`tick: ${e.stack||e}`);break;}check('day '+G.day);}
        }
    }finally{
        window.removeEventListener('error',onErr);console.error=ce;
        Object.keys(localStorage).forEach(k=>localStorage.removeItem(k));Object.entries(backup).forEach(([k,v])=>localStorage.setItem(k,v));
        G.paused=wasPaused;
    }
    const res={pressed:Object.keys(pressed).length,actions:pressed,errors,contract};
    if(opts.reload!==false)setTimeout(()=>location.reload(),50);
    return res;
};
'runthrough loaded'
