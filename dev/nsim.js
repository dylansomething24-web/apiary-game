// dev-only: run the colony simulation in Node, no browser needed.
//   node dev/nsim.js [runs=20] [years=5]
// Loads the game scripts (not the Phaser scene) with a stub page, then plays each run on autopilot
// with dev/sim.js's manageHive and reports the B21 pace targets.
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.join(__dirname,'..');
const el=()=>new Proxy({classList:{add(){},remove(){},toggle(){},contains(){return false;}},style:{},dataset:{},children:[],
    appendChild(){},remove(){},scrollIntoView(){},querySelector(){return null;},querySelectorAll(){return[];}},{get(t,k){return k in t?t[k]:'';},set(t,k,v){t[k]=v;return true;}});
const store={};
const ctx={console,Math,JSON,Object,Array,Number,String,Set,Map,Proxy,Infinity,isNaN,parseInt,parseFloat,
    setTimeout:()=>0,clearTimeout:()=>{},performance:{now:()=>0},navigator:{},
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}},
    document:{getElementById:el,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:el,body:el()}};
ctx.window=ctx;vm.createContext(ctx);
const files=['engine','tick','upgrades','instinct','keeper','ui','keeperui'].map(f=>fs.readFileSync(path.join(root,'js',f+'.js'),'utf8'));
// one script, so top-level let/const are shared the way they are in the browser
vm.runInContext(files.join('\n;\n')+'\n;'+fs.readFileSync(path.join(root,'dev','sim.js'),'utf8')+`
;window.__runs=function(N,Y){
  const out=[];
  for(let r=0;r<N;r++){
    const st={toast,showChoice,save,renderAll,ovShow,flashSeason,showStory};
    toast=()=>{};showChoice=o=>{o.a.fn();};save=()=>{};renderAll=()=>{};ovShow=()=>{};flashSeason=()=>{};showStory=()=>{};
    G=newState();G._colonyName='sim';
    const rec={hive2:null,hive3:null,buy1:null,bees2:null,w1:false,dead:null,shed:null,swarms:0,heal:[],bees:[],honeyYr:[],splitOpen:null};
    let lastH=0;
    for(let d=0;d<Y*YEAR;d++){
      G.hives.slice().forEach(h=>withHive(h,()=>manageHive({deepen:true})));
      tick();
      if(!G.hives.length){rec.dead=G.year+'.'+G.day;break;}
      const yf=G.year+(G.day-1)/YEAR;
      if(G.hives.length>=2&&!rec.hive2)rec.hive2=yf.toFixed(2);
      if(G.hives.length>=3&&!rec.hive3)rec.hive3=yf.toFixed(2);
      if(Object.keys(G.up).length&&!rec.buy1)rec.buy1=yf.toFixed(2);
      if(G.shedFound&&!rec.shed)rec.shed=yf.toFixed(2);
      if(owns('split')&&!rec.splitOpen)rec.splitOpen=yf.toFixed(2);
      if(G.year===2&&G.day===seasonStart('Winter'))rec.bees2=totalBees();
      if(G.day===seasonStart('Winter')-1){rec.heal.push(healedHexes());rec.bees.push(totalBees());rec.honeyYr.push(Math.round(G._totH-lastH));lastH=G._totH;}
      if(G._wintersS>=1)rec.w1=true;
    }
    rec.swarms=G._swarmsLost;rec.ups=Object.keys(G.up).length;
    Object.assign(globalThis,st);
    out.push(rec);
  }
  return out;
};`,ctx);
if(process.argv[2]==='eval'){vm.runInContext(`toast=()=>{};showStory=()=>{};`+process.argv[3],ctx);process.exit(0);}
if(process.argv[2]==='trace'){   // node dev/nsim.js trace [days] — one colony, every 5 days
  vm.runInContext(`toast=()=>{};showChoice=o=>{o.a.fn();};save=()=>{};renderAll=()=>{};ovShow=()=>{};flashSeason=()=>{};showStory=()=>{};
  G=newState();for(let d=0;d<${+process.argv[3]||80};d++){G.hives.slice().forEach(h=>withHive(h,()=>manageHive({deepen:true})));tick();if(!G.hives.length){console.log('dead',d);break;}
  if(d%5===0){const e=econ();console.log('y'+G.year,G.day,G.season,'hv',G.hives.length,'bees',G.bees,'honey',G.honey.toFixed(1),'cap',e.cap.toFixed(0),'fa',foragerTotal(),'pa',pollTotal(),'n',G.nurses,'p',G.processors,'b',G.builders,'g',G.guards,'in',e.nectarIn.toFixed(2),'net',e.net.toFixed(2),'cells',Object.keys(G.comb).length,'br',e.bs.total,'sw',~~G.swarm,'wx',wxOn(G.day),'heal',healedHexes(),'ups',Object.keys(G.up).join('/'))}}`,ctx);
  process.exit(0);
}
const N=+process.argv[2]||20,Y=+process.argv[3]||5;
const res=ctx.__runs(N,Y);
const med=a=>{a=a.filter(x=>x!=null).map(Number).sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)]:'never';};
res.forEach((r,i)=>console.log(`#${i+1} hive2 ${r.hive2||'-'} hive3 ${r.hive3||'-'} buy1 ${r.buy1||'-'} shed ${r.shed||'-'} splitUp ${r.splitOpen||'-'} beesY2 ${r.bees2} swarms ${r.swarms} ups ${r.ups} dead ${r.dead||'-'} | bees/yr ${r.bees.join(',')} | honey/yr ${r.honeyYr.join(',')} | healed ${r.heal.join(',')}`));
console.log(`\nMEDIAN  2nd hive ${med(res.map(r=>r.hive2))} (target year 3) · 3rd hive ${med(res.map(r=>r.hive3))} (target 5) · first buy ${med(res.map(r=>r.buy1))} (target 2) · bees end of yr 2 ${med(res.map(r=>r.bees2))} (target 100-150)`);
console.log(`first winter survived: ${res.filter(r=>!r.dead||+r.dead>=2).length} of ${N} (target 18+) · runs that died: ${res.filter(r=>r.dead).length}`);
