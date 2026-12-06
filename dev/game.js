// dev-only: load the game into Node, no browser. Shared by the sim, the tests and the checker.
//   const {loadGame}=require('./game');const g=loadGame({seed:1});g.run('G.day')
// The game scripts run in one vm context with a stub page, so their top-level let/const are shared
// the way they are in the browser. Math.random is seeded, so a failure can be replayed from its seed.
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..');
const GAME_FILES=['engine','tick','upgrades','levels','instinct','keeper','ui','keeperui'];

// mulberry32: small, fast, good enough for a game sim
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}

function loadGame(opts={}){
    const el=()=>new Proxy({classList:{add(){},remove(){},toggle(){},contains(){return false;}},style:{},dataset:{},children:[],
        appendChild(){},remove(){},scrollIntoView(){},querySelector(){return null;},querySelectorAll(){return[];}},
        {get(t,k){return k in t?t[k]:'';},set(t,k,v){t[k]=v;return true;}});
    const store={};
    const M=Object.create(Math);
    const r=rng(opts.seed==null?Date.now():opts.seed);M.random=r;
    const ctx={console,Math:M,JSON,Object,Array,Number,String,Set,Map,Proxy,Infinity,NaN,isNaN,isFinite,parseInt,parseFloat,Error,
        // delayed calls run at once: the beekeeper's arrival is one, and the old sim never saw Rowan come
        setTimeout:f=>{if(typeof f==='function')f();return 0;},clearTimeout:()=>{},performance:{now:()=>0},navigator:{},
        localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];},_store:store},
        document:{getElementById:el,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:el,body:el()}};
    ctx.window=ctx;vm.createContext(ctx);
    const src=GAME_FILES.map(f=>fs.readFileSync(path.join(root,'js',f+'.js'),'utf8')).join('\n;\n')
        +'\n;'+fs.readFileSync(path.join(root,'dev','sim.js'),'utf8')
        +'\n;'+fs.readFileSync(path.join(__dirname,'contract.js'),'utf8')
        +'\n;'+fs.readFileSync(path.join(__dirname,'autopilot.js'),'utf8')
        // a quiet game: no toasts or cards, and every choice card takes its first option
        +`\n;window.__realSave=save;save=()=>{};toast=()=>{};showChoice=o=>{o.a.fn();};renderAll=()=>{};ovShow=()=>{};flashSeason=()=>{};showStory=()=>{};closePanel=()=>{};setView=()=>{};
        window.__fresh=function(){G=newState();G._colonyName='test';openFog();return G;};`;
    vm.runInContext(src,ctx,{filename:'game'});
    return{ctx,store,run:code=>vm.runInContext(code,ctx),load:file=>vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:path.basename(file)})};
}
module.exports={loadGame,rng};
