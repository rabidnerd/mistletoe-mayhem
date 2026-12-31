/* Trusted server's only interface to the deterministic game engine. */
const MM=require('./engine.js'),{randomInt}=require('node:crypto'),fs=require('node:fs');
try{
 const m=JSON.parse(fs.readFileSync(0,'utf8')),rng=()=>randomInt(20)/20;
 let s=m.state;
 if(m.op==='new'){
  if(!Array.isArray(m.roles)||!m.roles.length||m.roles.length>4||m.roles.some(r=>!MM.ROLES[r]))throw Error('Invalid party');
  s=MM.newGame(m.roles.map((role,i)=>({name:'Player '+(i+1),role})),m.encounter||{name:'Clockwork patrol',hp:7,ac:12,source:'Original game rules'},m.difficulty);
  s.agentMode=true;
 }else{
  if(!MM.verify(s))throw Error('Invalid trusted state');
  if(m.op==='act') MM.act(s,m.action,rng,m.luck===true,null,m.judgment||null,true);
  else if(m.op==='rival') MM.resolveRival(s,rng,m.plan||null);
  else if(m.op==='ready') MM.nextPlayer(s);
  else throw Error('Invalid command');
 }
 process.stdout.write(JSON.stringify(s));
}catch(e){process.stderr.write('Invalid game operation');process.exitCode=1}
