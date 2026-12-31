/* Mistletoe Mayhem — original d20 engine; UI independent; no paid model. */
(function(root, factory){const e=factory();if(typeof module==='object'&&module.exports)module.exports=e;else root.MM=e;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const ROLES={
  knight:{title:'Knight',force:3,craft:0,charm:1,hp:11,perk:'Strong; can shield teammates.'},
  trickster:{title:'Trickster',force:1,craft:3,charm:0,hp:7,perk:'Inventive; excels at tricks and traps.'},
  bard:{title:'Bard',force:0,craft:1,charm:3,hp:7,perk:'Persuasive; excels at negotiations.'},
  tinkerer:{title:'Tinkerer',force:1,craft:2,charm:1,hp:8,perk:'Versatile; finds alternate paths.'}
};
const SCENES=[
  {name:'The Tinsel Gate',desc:'An enormous garland blocks the village gate. A clockwork sentinel demands a password; beyond it, the star trail glows.',dc:10,actions:[['force','Break through the garland'],['craft','Disarm the clockwork lock'],['charm','Convince the sentinel to let you through']]},
  {name:'The Cookie Cellar',desc:'The baker’s cellar contains a shimmering clue, but a sugar-dusted guardian towers over the crumbly floor.',dc:12,actions:[['force','Challenge the guardian'],['craft','Sneak across the pantry shelves'],['charm','Offer a cookie truce']]},
  {name:'The Reindeer Bridge',desc:'A rope bridge swings above peppermint rapids. A nervous reindeer holds the missing bell.',dc:13,actions:[['force','Pull the bridge into place'],['craft','Arrange a rope and pulley'],['charm','Calm the reindeer']]},
  {name:'The Wrapping Room',desc:'The gift maze rearranges itself. Your rival is hunting for the last fragment too.',dc:12,actions:[['force','Tear through the wrapping walls'],['craft','Trace the pattern of moving walls'],['charm','Question the helpful talking gift']]},
  {name:'The Ugly Sweater Throne',desc:'The stolen Winter Star hovers above a gloriously atrocious sweater throne. Its keeper challenges the party to earn it.',dc:15,actions:[['force','Confront the star keeper'],['craft','Unravel the throne’s enchantment'],['charm','Persuade the keeper to release the star']]}
];
const TARGET=SCENES.length;
// Each approach reveals its actual stakes before the roll, not after it.
const STAKES={
 force:{stance:'Bold',success:'Recover clue; knock Grimble off course if he has a clue',failure:'3 HP lost (4 on natural 1)'},
 craft:{stance:'Clever',success:'Recover clue; earn a shield (absorbs 2 HP)',failure:'2 HP lost (3 on natural 1)'},
 charm:{stance:'Cautious',success:'Recover clue; Grimble gets +2 on his response',failure:'No HP lost, but Grimble gets +4 on his response'},
 hinder:{stance:'Disrupt',success:'Grimble loses 1 clue and 2 HP',failure:'No clue or HP change; Grimble still acts'}
};

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function roll(rng=Math.random){return Math.floor(clamp(Number(rng()),0,0.999999999)*20)+1;}
function emit(s,speaker,text){s.log.push({speaker,text,round:s.round}); if(s.log.length>160)s.log.shift();}
function newGame(players,encounter={source:'Offline fixture — not a live connector',name:'Clockwork patrol',hp:7,ac:12},difficulty='standard'){
 if(!Array.isArray(players)||players.length<1||players.length>4)throw Error('Select 1–4 human players.');
 const roster=players.map((p,i)=>{
   const role=ROLES[p.role];if(!role)throw Error('Choose a valid character role.');
   const name=String(p.name||'Player '+(i+1)).trim().slice(0,30)||'Player '+(i+1);
   return {id:i,name,role:p.role,hp:role.hp,maxHp:role.hp,luck:1,shield:0,score:0,down:false};
 });
 const e={source:String(encounter.source||'Offline fixture'),name:String(encounter.name||'Clockwork patrol').slice(0,50),hp:clamp(Number(encounter.hp)||7,1,100),ac:clamp(Number(encounter.ac)||12,5,25),digest:encounter.digest||'',route:encounter.route||''};
 const s={version:1,roster,index:0,scene:0,round:1,phase:'turn',rival:{name:'Grimble the Gift Grifter',progress:0,hp:8,maxHp:8,pressure:0,tempo:0},encounter:e,difficulty,log:[],winner:null,last:null,rivalLast:null,roundProgress:0,turns:0};
 emit(s,'GM','The Winter Star is stolen. Recover five clues before Grimble gets there. Every player shares the party’s progress. Each turn, choose an approach or type a short action; the GM will tell you what check it recognizes.');
 emit(s,'GM','The patrol reference is '+e.name+'. Its armor adjusts the challenge of physical approaches. The story and simplified rules are original.');
 return s;
}
function current(s){return s.roster[s.index];}
function scene(s){return SCENES[Math.min(s.scene,TARGET-1)];}
function dc(s,act){let base=scene(s).dc+(s.difficulty==='easy'?-2:s.difficulty==='hard'?2:0);if(act==='force'&&s.scene===1)base=clamp(s.encounter.ac+(s.difficulty==='easy'?-2:s.difficulty==='hard'?2:0),9,19);const shifts={force:[1,1,2,0,1],craft:[-1,0,-1,1,0],charm:[0,-1,0,-1,-1]};return clamp(base+(shifts[act]?.[s.scene]||0)+s.rival.pressure,6,20);}
function odds(target,bonus,useLuck=false){let hits=0;for(let die=1;die<=20;die++)if(die===20||(die!==1&&die+bonus>=target))hits++;let p=hits/20;return Math.round((useLuck?1-(1-p)*(1-p):p)*100);}

function options(s){
 if(s.phase!=='turn'||s.winner)return [];
 const p=current(s);
 return [...scene(s).actions.map(([id,label])=>({id,label,dc:dc(s,id),bonus:ROLES[p.role][id],...STAKES[id],...(s.scene===TARGET-1?{success:'Recover the Winter Star and win before Grimble responds'}:{})})),{id:'rest',label:p.hp<p.maxHp?'Take cover and recover 3 HP':'Wait / pass turn',success:'Recover up to 3 HP; Grimble gets a turn',failure:''},{id:'hinder',label:'Delay Grimble',dc:12,bonus:ROLES[p.role].craft,...STAKES.hinder},{id:'guard',label:'Raise your shield',success:'Absorb up to 2 HP on your next damaging setback; Grimble gets a turn',failure:''}];
}
function classify(text){
 const x=String(text||'').toLowerCase().trim();if(!x)return {error:'Describe an action or choose a button.'};
 const words=[['rest',/\b(rest|wait|pass|hide|recover|heal|sleep)\b/],['hinder',/\b(distract|delay|sabotage|hinder)\b/],['guard',/\b(shield|defend|protect)\b|(?:^|\bi\s+)guard\b/],['charm',/\b(talk|persuade|negotiate|bribe|ask|sing|convince|charm|offer|calm|question)\b/],['craft',/\b(sneak|climb|pick|disarm|trick|investigate|search|inspect|rope|unravel|puzzle|solve|trace|engineer)\b/],['force',/\b(attack|hit|fight|break|pull|tear|push|smash|confront|charge|strength)\b/]];
 const matches=words.filter(([_,r])=>r.test(x));return matches.length===1?{action:matches[0][0]}:{error:matches.length?'Several approaches fit. Choose a specific check or clarify.':'The rule-based GM could not identify your intent. Choose an approach below.'};
}
function finish(s,winner){s.winner=winner;s.phase='end';emit(s,'GM',winner==='party'?'The party secures the Winter Star! The village erupts in cheers.':winner==='rival'?'Grimble claims the Winter Star first. The village demands a rematch!':'The party retreats, living to quest another day.');}
function adversary(s,rng,plan=null){
 if(s.winner)return;
 const r=s.rival; const bonus=2+(r.tempo||0);r.tempo=0;s.rivalLast=null;
 // Model can propose a narrative and bounded difficulty before the dice. It cannot mutate state.
 const valid=plan&&['search','sabotage','recover'].includes(plan.approach)&&Number.isInteger(plan.delta)&&Math.abs(plan.delta)<=2&&typeof plan.action==='string'&&plan.action.length<=160;
 const mode=valid?plan.approach:r.hp<=3?'recover':s.scene>=r.progress+2&&s.scene>=2?'sabotage':'search';
 const label=valid?plan.action:mode==='recover'?'Mend sweater':mode==='sabotage'?'Sabotage the party’s route':'Search an alternate passage';
 const source=valid?'Agent ruling':'Rule-based rival';
 if(mode==='recover'){
   const healed=Math.min(r.maxHp,r.hp+3)-r.hp;r.hp+=healed;s.rivalLast={action:label,rolls:[],success:true,detail:'+'+healed+' HP',player:r.name,source,reason:valid?plan.reason:''};emit(s,'Rival',label+' (+'+healed+' HP).');
 }else{
   const die=roll(rng),target=clamp((mode==='sabotage'?13:10)+(valid?plan.delta:0),6,20),total=die+bonus,success=die===20||(die!==1&&total>=target);
   let detail=mode==='sabotage'?(success?'One rival clue found • next party check +1 DC':'Sabotage failed'):(success?'One clue found':'No clue found');
   s.rivalLast={action:label,rolls:[die],die,bonus,target,total,success,detail,player:r.name,source,reason:valid?plan.reason:''};
   if(success){r.progress=Math.min(TARGET,r.progress+1);if(mode==='sabotage')r.pressure=1;}
   emit(s,'Rival',label+': '+die+' + '+bonus+' vs '+target+' — '+detail+'.');
 }
 if(valid&&s.rivalLast){const story=s.rivalLast.success?plan.successStory:plan.failureStory;if(typeof story==='string'&&story.length<=160){s.rivalLast.story=story;if(story)emit(s,'GM',story);}}
 if(r.progress>=TARGET)finish(s,'rival');
}
function advance(s,rng,plan=null){
 if(s.winner)return;
 const old=s.index;let next=old,wrapped=false;
 for(let j=0;j<s.roster.length;j++){next=(next+1)%s.roster.length;if(next<=old)wrapped=true;if(s.roster[next].hp>0)break;}
 if(!s.roster.some(p=>p.hp>0)){finish(s,'retreat');return;}
 adversary(s,rng,plan);if(wrapped){s.round++;s.roundProgress=0;}
 if(!s.winner){s.index=next;s.phase=s.roster.length>1?'handoff':'turn';}
}
function resolveRival(s,rng=Math.random,plan=null){if(s.phase!=='rival'||s.winner)throw Error('No rival turn pending.');advance(s,rng,plan);return s;}
function nextPlayer(s){if(s.phase!=='handoff')throw Error('No handoff pending.');s.phase='turn';return s;}
function act(s,action,rng=Math.random,useLuck=false,onHumanResolved=null,judgment=null,deferRival=false){
 if(s.phase!=='turn'||s.winner)throw Error('Not your turn.');
 const p=current(s), role=ROLES[p.role], sc=scene(s);if(!p.hp)throw Error('Character is down.');
 if(!options(s).some(o=>o.id===action))throw Error('Choose an available action.');
 const judged=judgment&&judgment.approach===action&&Number.isInteger(judgment.delta)&&Math.abs(judgment.delta)<=2&&typeof judgment.action==='string'&&judgment.action.length<=160;
 s.last=null;s.rivalLast=null; s.turns++;
 s.humanMove={player:p.name,role:p.role,action:judged?judgment.action:options(s).find(o=>o.id===action).label,detail:'',reason:judged?judgment.reason:'',source:judged?'Agent ruling':'Rule-based action'};
 if(action==='rest'){const hp=p.hp;p.hp=Math.min(p.maxHp,p.hp+3);s.humanMove.detail=p.hp>hp?'Recovered '+(p.hp-hp)+' HP.':'Passed the turn.';emit(s,'GM',p.name+' '+(p.hp>hp?'recovers '+(p.hp-hp)+' HP.':'passes the turn.'));}
 else if(action==='guard'){p.shield=2;s.humanMove.detail='Shield raised: absorb up to 2 HP.';emit(s,'GM',p.name+' shields themself; next damage is reduced by 2.');}
 else{
   let skill=action==='hinder'?'craft':action;let die=roll(rng);let rolls=[die];
   if(useLuck&&p.luck){p.luck--;let d2=roll(rng);rolls.push(d2);die=Math.max(die,d2);}
   let bonus=role[skill],target=clamp((action==='hinder'?12:dc(s,action))+(judged?judgment.delta:0),6,20),total=die+bonus;
   let success=die===20||(die!==1&&total>=target);s.last={player:p.name,action,rolls,die,bonus,target,total,success,detail:''};
   let prefix=p.name+' rolls '+rolls.join(' / ')+' + '+bonus+' = '+total+' against DC '+target+'. ';
   if(action==='hinder'){
     if(success){s.rival.hp=Math.max(1,s.rival.hp-2);s.rival.progress=Math.max(0,s.rival.progress-1);s.last.detail='Grimble loses up to 1 clue and 2 HP.';emit(s,'GM',prefix+'Success! Grimble loses a clue and 2 HP.');}
     else {s.last.detail='Grimble evades.';emit(s,'GM',prefix+'Grimble evades the attempt.');}
   }else if(success){
     s.scene++;p.score++;s.roundProgress++;s.rival.pressure=0;
     let consequence='';
     if(action==='force'&&s.scene<TARGET&&s.rival.progress>0){s.rival.progress--;consequence=' Grimble loses 1 clue.';}
     if(action==='craft'&&s.scene<TARGET){p.shield=2;consequence=' You earn a shield (absorbs 2 HP).';}
     if(action==='charm'&&s.scene<TARGET){s.rival.tempo=2;consequence=' Grimble gets +2 on his response.';}
     s.last.detail='Clue recovered.'+consequence;
     emit(s,'GM',prefix+'Success! '+(die===20?'Critical triumph. ':'')+'You recover a clue at '+sc.name+'.'+consequence);
     if(s.scene>=TARGET)finish(s,'party');else emit(s,'GM','Next: '+scene(s).name+'. '+scene(s).desc);
   }else{
     const baseDamage=action==='force'?3:action==='craft'?2:0;
     const rawDamage=baseDamage+(baseDamage&&die===1?1:0);
     const damage=Math.max(0,rawDamage-p.shield);
     if(rawDamage)p.shield=0;
     p.hp=Math.max(0,p.hp-damage);p.down=p.hp===0;s.rival.pressure=0;
     if(action==='charm')s.rival.tempo=4;
     const detail=action==='charm'?'No HP lost. Grimble gets +4 on his response.':damage?damage+' HP lost.':'Your shield absorbs the setback.';
     s.last.detail=detail;
     emit(s,'GM',prefix+'Setback at '+sc.name+'. '+detail+(p.down?' '+p.name+' is down; other players continue.':''));
     if(p.down&&s.roster.length===1)finish(s,'retreat');
   }
 }
 if(s.last)s.humanMove.detail=s.last.detail||'Check resolved.';if(judged){let story=s.last&&!s.last.success?judgment.failureStory:judgment.successStory;if(typeof story==='string'&&story.length<=160){s.humanMove.story=story;if(s.last)s.last.story=story;if(story)emit(s,'GM',story);}}if(onHumanResolved)onHumanResolved(s);if(!s.winner&&deferRival){if(!s.roster.some(p=>p.hp>0))finish(s,'retreat');else s.phase='rival';}else advance(s,rng);return s;
}
function verify(s){return !!(s&&s.version===1&&Array.isArray(s.roster)&&s.roster.length>=1&&s.roster.length<=4&&s.roster.every((p,i)=>ROLES[p.role]&&p.id===i&&typeof p.name==='string'&&p.name.length<=30&&Number.isInteger(p.hp)&&p.maxHp===ROLES[p.role].hp&&p.hp>=0&&p.hp<=p.maxHp&&[0,1].includes(p.luck)&&Number.isInteger(p.score)&&p.score>=0&&p.score<=TARGET&&[0,2].includes(p.shield))&&Number.isInteger(s.index)&&s.index>=0&&s.index<s.roster.length&&Number.isInteger(s.scene)&&s.scene>=0&&s.scene<=TARGET&&s.rival&&Number.isInteger(s.rival.progress)&&s.rival.progress>=0&&s.rival.progress<=TARGET&&Number.isInteger(s.rival.hp)&&s.rival.hp>=1&&s.rival.hp<=8&&s.rival.maxHp===8&&[0,1].includes(s.rival.pressure)&&typeof s.rival.name==='string'&&s.encounter&&typeof s.encounter.source==='string'&&typeof s.encounter.name==='string'&&Number.isInteger(s.encounter.ac)&&Number.isInteger(s.encounter.hp)&&Number.isInteger(s.round)&&s.round>=1&&['easy','standard','hard'].includes(s.difficulty)&&['turn','handoff','rival','end'].includes(s.phase)&&[null,'party','rival','retreat'].includes(s.winner)&&Array.isArray(s.log)&&s.log.length<=160&&s.log.every(l=>['GM','Rival'].includes(l.speaker)&&typeof l.text==='string'&&Number.isInteger(l.round))&&(!s.last||(Array.isArray(s.last.rolls)&&typeof s.last.player==='string'&&Number.isInteger(s.last.total)&&Number.isInteger(s.last.target))));}
return {ROLES,SCENES,TARGET,STAKES,roll,newGame,current,scene,dc,odds,options,classify,act,resolveRival,nextPlayer,verify};
});
