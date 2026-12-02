// dev-only: replay one seeded autopilot game and print the home hive every N days.
//   node dev/trace.js <seed> [days=200] [every=5] [from=0]
// Use it on a seed that check.js reports, to see what happened.
const {loadGame}=require('./game');
const [seed,days=200,every=5,from=0]=process.argv.slice(2).map(Number);
const g=loadGame({seed});
console.log(g.run(`(function(){__fresh();const L=[];
for(let d=0;d<${days};d++){__autoDay();tick();
  if(hiveCount()&&d%50===49)__roundTrip();   // same steps as check.js, so a seed replays the same game
  const dead=!hiveCount();
  if(d>=${from}&&(d%${every}===0||dead)){
    const e=withMap(0,()=>econ());
    L.push(['y'+G.year,G.day,G.season.slice(0,2),wxOn(G.day).padEnd(5),'hv '+hiveCount(),'b '+G.bees,'h '+G.honey.toFixed(1),'cap '+e.cap.toFixed(0),
      'fa '+foragerTotal(),'n '+G.nurses,'p '+G.processors,'bd '+G.builders,'g '+G.guards,'sc '+scoutTotal(),'in '+e.nectarIn.toFixed(2),'net '+e.net.toFixed(2),
      'cells '+Object.keys(G.comb).length,'br '+e.bs.total,'sw '+(~~G.swarm),'q '+G.qless,G.kp?'$'+Math.round(G.kp.money):''].join(' '));}
  if(dead){L.push('DEAD');break;}}
return L.join('\\n');})()`));
