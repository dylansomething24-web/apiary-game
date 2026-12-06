// dev-only: THE CHECK. Run before every release:  node dev/check.js [tests|sim|all] [--runs N] [--years Y] [--seed S]
//   tests  the scenario tests (dev/tests.js)
//   sim    autopilot games with the contract (dev/contract.js) checked after every game day, a save round trip
//          every 50 days, and the pacing targets below judged pass/fail
//   all    both (the default)
// Every line says PASS, WARN, NOTE or FAIL. Any FAIL exits with code 1. A failing game prints its seed:
// rerun just that one with --seed S --runs 1.
const path=require('path');
const {loadGame}=require('./game');
const args=process.argv.slice(2);
const opt=(n,d)=>{const i=args.indexOf('--'+n);return i>=0?+args[i+1]:d;};
const mode=['tests','sim','all'].find(m=>args.includes(m))||'all';
const RUNS=opt('runs',10),YEARS=opt('years',5),SEED=opt('seed',1000);
const only=(()=>{const i=args.indexOf('--only');return i>=0?args[i+1]:null;})();

// ── PACING TARGETS (Version 2: B27 section 15). Each has a band; the median of the runs must land in it.
// Change a target only with Dylan's say-so, and write down why. (The old B21 targets were retired 12-01:
// they were set before the redesign.) Years read as year + share of the year: 1.25 is the start of summer, year 1.
const TARGETS=[
    {id:'winter1', what:'first winter survived',      get:r=>r.w1?1:0,      agg:'share',  min:0.9,  src:'B27: at least 90%'},
    {id:'alive',   what:'games still alive at the end',get:r=>r.dead?0:1,   agg:'share',  min:0.9,  src:'B27: at least 90%'},
    {id:'hunger',  what:'games with no hive lost to hunger (the player feeds when warned)',get:r=>r.starved?0:1,agg:'share',min:1,src:'B27: never (the fairness rule, Dylan 12-01)'},
    {id:'comb1',   what:'first rough comb sold (year)',get:r=>r.comb1,      agg:'median', min:1.25,max:2.6, src:'B27: summer of year 1 to summer of year 2'},
    {id:'hive2',   what:'2nd hive (year)',            get:r=>r.hive2,       agg:'median', min:2.0,max:2.45, src:'B27: spring to early summer of year 2'},
    {id:'hive3',   what:'3rd hive (year)',            get:r=>r.hive3,       agg:'median', min:2.0,max:3.99, src:'B27: year 2 to year 3'},
    {id:'house',   what:'Honey House bought (year)',  get:r=>r.house,       agg:'median', min:3.0,max:4.99, src:'B27: year 3 to 4'},
    {id:'lv2',     what:'level 2, scouting (year)',  get:r=>r.lv[2],     agg:'median', min:1.05,max:1.25, src:'B27 s20: mid spring, year 1'},
    {id:'lv5',     what:'level 5 (year)',            get:r=>r.lv[5],     agg:'median', min:1.7,max:2.3,  src:'B27 s20: about the end of year 1'},
    {id:'lv8',     what:'level 8 (year)',            get:r=>r.lv[8],     agg:'median', min:2.7,max:3.3,  src:'B27 s20: about the end of year 2'},
    {id:'lv11',    what:'level 11 (year)',           get:r=>r.lv[11],    agg:'median', min:3.7,max:4.3,  src:'B27 s20: about the end of year 3'},
    {id:'supers2', what:'games with honey up in a super by the end of year 2',get:r=>r.sup2?1:0,agg:'share',min:0.5,src:'B27: a 2-deep hive puts honey in its supers by year 2'},
];

let fails=0,warns=0;
const say=(lv,msg)=>{if(lv==='FAIL')fails++;if(lv==='WARN')warns++;console.log(`${lv.padEnd(4)} ${msg}`);};

function runTests(){
    console.log('\n── Scenario tests');
    const g=loadGame({seed:SEED});g.load(path.join(__dirname,'tests.js'));
    const tests=g.ctx.__TESTS.filter(t=>!only||t.name.includes(only));
    for(const t of tests){
        const t0=Date.now();
        try{g.ctx.__fresh();t.fn();say('PASS',`[${t.group}] ${t.name} (${Date.now()-t0} ms)`);}
        catch(e){say('FAIL',`[${t.group}] ${t.name}\n       ${String(e.message||e).split('\n').join('\n       ')}`);}
    }
}

function runSims(){
    console.log(`\n── Autopilot games: ${RUNS} games × ${YEARS} years, contract checked every day`);
    const recs=[];const seen={};
    for(let i=0;i<RUNS;i++){
        const seed=SEED+i,g=loadGame({seed});
        const rec=g.run(`(function(){
            __fresh();const rec={seed:${seed},hive2:null,hive3:null,comb1:null,house:null,lv:{},sup2:false,starved:0,w1:false,dead:null,problems:[],years:[]};
            const yf=()=>+(G.year+(G.day-1)/YEAR).toFixed(2);
            for(let d=0;d<${YEARS}*YEAR;d++){
                try{__autoDay();tick();}catch(e){rec.problems.push({lv:'fail',id:'crash',msg:'the game threw: '+(e.stack||e).toString().split('\\n').slice(0,3).join(' | '),at:yf()});break;}
                if(!hiveCount()){rec.dead=yf();break;}
                const p=__contract();if(d%50===49)p.push(...__roundTrip());
                p.forEach(x=>{x.at=yf();rec.problems.push(x);});
                if(p.some(x=>x.lv==='fail'))break;
                if(hiveCount()>=2&&!rec.hive2)rec.hive2=yf();
                if(hiveCount()>=3&&!rec.hive3)rec.hive3=yf();
                if(G.kp.combSold>0&&!rec.comb1)rec.comb1=yf();
                if(G.kp.hh&&!rec.house)rec.house=yf();
                for(let n=2;n<=lvl();n++)if(!rec.lv[n])rec.lv[n]=yf();
                if(G.year<=2&&allHives().some(h=>supHoney(h)>1))rec.sup2=true;
                rec.starved=G._starved||0;
                if(G._wintersS>=1)rec.w1=true;
                if(G.day===seasonStart('Winter')-1)rec.years.push({y:G.year,hives:hiveCount(),bees:totalBees(),healed:G.maps.reduce((a,m,i)=>a+withMap(i,healedHexes),0),maps:G.maps.length,money:G.kp?Math.round(G.kp.money):0,cap:homeCap(),lv:lvl(),xp:xpTotal(),xb:Object.fromEntries(XP_LIVE.map(k=>[k,xpBy(k)])),bph:+(G.xp.bees/Math.max(1,G.xp.honey)).toFixed(1)});
            }
            return rec;})()`);
        recs.push(rec);
        const fl=rec.problems.filter(p=>p.lv==='fail');
        fl.forEach(p=>say('FAIL',`game seed ${seed}, year ${p.at}: [${p.id}] ${p.msg}`));
        rec.problems.filter(p=>p.lv!=='fail').forEach(p=>{const k=p.id;if(!seen[k]){seen[k]={lv:p.lv,msg:p.msg,seed,at:p.at,n:0};}seen[k].n++;});
        console.log(`     game ${i+1} (seed ${seed}): ${rec.dead?'died in year '+rec.dead:'alive'} · hive2 ${rec.hive2||'-'} hive3 ${rec.hive3||'-'} comb ${rec.comb1||'-'} house ${rec.house||'-'}${rec.starved?` STARVED ${rec.starved}`:''} · `+rec.years.map(y=>`y${y.y}: ${y.hives}h ${y.bees}b ${y.healed}hx ${y.money}cr L${y.lv}`).join(' | '));
        if(args.includes('--xp'))rec.years.forEach(y=>console.log(`       y${y.y} L${y.lv} ${y.xp} XP ${JSON.stringify(y.xb)} bees/lb ${y.bph}`));
    }
    Object.entries(seen).forEach(([k,s])=>say(s.lv==='warn'?'WARN':'NOTE',`[${k}] ${s.msg} (seen ${s.n} days; first: seed ${s.seed}, year ${s.at})`));
    if(!Object.keys(seen).length&&!fails)say('PASS','no contract problems on any day');
    console.log('\n── Pacing targets (median of the games)');
    const med=a=>{a=a.filter(x=>x!=null).sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:null;};
    for(const t of TARGETS){
        const vals=recs.map(t.get);
        const v=t.agg==='share'?vals.reduce((a,b)=>a+b,0)/vals.length:med(vals);
        const show=t.agg==='share'?`${Math.round(v*100)}%`:v==null?'never':String(v);
        const band=t.agg==='share'?`at least ${Math.round(t.min*100)}%`:`${t.min} to ${t.max}`;
        const good=v!=null&&(t.min==null||v>=t.min)&&(t.max==null||v<=t.max);
        say(good?'PASS':'FAIL',`${t.what}: ${show} (target ${band}; ${t.src})`);
    }
}

const t0=Date.now();
if(mode!=='sim')runTests();
if(mode!=='tests')runSims();
console.log(`\n${fails?'FAILED':'PASSED'}: ${fails} fail, ${warns} warn · ${((Date.now()-t0)/1000).toFixed(0)} s`);
process.exit(fails?1:0);
