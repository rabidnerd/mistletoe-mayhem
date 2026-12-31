'use strict';
const $=id=>document.getElementById(id), STORE='rn-mistletoe-mayhem-agent-v1';
const DIE_COLORS={emerald:'#57bb90',ruby:'#f18a8a',sapphire:'#73b6ee',gold:'#f3ce6a'};
const GLYPHS={force:'⚔',craft:'⚙',charm:'♫',rest:'✚',hinder:'↶',guard:'◆'};
const ICONS=['⌂','✿','⌁','◇','★'];
let state=null,busy=false,pending=null,celebrated=false,agentDetected=false,agentModeName="offline";
const E=(tag,txt,cls)=>{let e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e;};
const clone=s=>JSON.parse(JSON.stringify(s));
function setSweater(on){document.body.classList.toggle('sweater-mode',on);$('sweater-mode').setAttribute('aria-pressed',String(on));$('sweater-mode').textContent=on?'🧶 Normal art mode':'🧶 Ugly sweater mode';try{localStorage.setItem('rn-mistletoe-sweater',on?'1':'0');}catch{}}
try{setSweater(localStorage.getItem('rn-mistletoe-sweater')==='1');}catch{}
$('sweater-mode').onclick=()=>setSweater(!document.body.classList.contains('sweater-mode'));

function rosterSetup(){
 let prev=Array.from($('roster').children).map(c=>[c.querySelector('input').value,c.querySelector('select').value]);
 $('roster').replaceChildren();
 for(let i=0;i<+$('count').value;i++){
  let row=E('div',undefined,'person'), portrait=E('span',undefined,'mini-portrait'),nam=E('label','Player '+(i+1)),input=E('input');
  input.placeholder='Adventurer '+(i+1);input.maxLength=30;input.value=prev[i]?.[0]||'';nam.append(input);
  let role=E('label','Hero'),select=E('select');for(let [k,v] of Object.entries(MM.ROLES)){let o=E('option',v.title);o.value=k;select.append(o);}
  select.value=prev[i]?.[1]||Object.keys(MM.ROLES)[i%4];role.append(select);let perk=E('small',MM.ROLES[select.value].perk);
  portrait.dataset.role=select.value;select.onchange=()=>{perk.textContent=MM.ROLES[select.value].perk;portrait.dataset.role=select.value;};
  row.append(portrait,nam,role,perk);$('roster').append(row);
 }
}
function getPlayers(){return Array.from($('roster').children).map((r,i)=>({name:r.querySelector('input').value||'Player '+(i+1),role:r.querySelector('select').value}));}
function store(){try{localStorage.setItem(STORE,JSON.stringify(state));}catch{}}
function load(){try{let v=JSON.parse(localStorage.getItem(STORE));if(MM.verify(v))return v;}catch{}return null;}
function openGame(){celebrated=false; $('setup').hidden=true;$('game').hidden=false;render();window.scrollTo(0,0);if(state.phase==='rival')void resumeRival();}
function localStart(reference){state=MM.newGame(getPlayers(),reference,$('difficulty').value);state.agentMode=false;state.roster.forEach((p,i)=>p.dieColor=Object.keys(DIE_COLORS)[i]);openGame();}
async function startGame(reference,agentMode=false){
 if(!agentMode){localStart(reference);return;}
 const players=getPlayers(),data=await askModel('/api/session/new',{roles:players.map(x=>x.role),difficulty:$('difficulty').value},null);
 state=data.state;state._session=data.session;state._revision=data.revision;state._names=players.map(x=>x.name);state._colors=Object.keys(DIE_COLORS).slice(0,players.length);relabel();openGame();
}
function relabel(){if(!state?.agentMode)return;let names=state._names||[],colors=state._colors||[];for(let i=0;i<state.roster.length;i++){state.roster[i].name=names[i]||'Player '+(i+1);state.roster[i].dieColor=colors[i]||Object.keys(DIE_COLORS)[i];}
 if(state.humanMove?.player){const m=/^Player ([1-4])$/.exec(state.humanMove.player);if(m)state.humanMove.player=names[+m[1]-1]||state.humanMove.player;}
 if(state.last?.player){const m=/^Player ([1-4])$/.exec(state.last.player);if(m)state.last.player=names[+m[1]-1]||state.last.player;}}
function accept(data){let session=state._session,names=state._names,colors=state._colors;state=data.state;state._session=session;state._revision=data.revision;state._names=names;state._colors=colors;relabel();store();}
function failConnection(e){$('connection-status').hidden=false;$('connection-message').textContent=e.message+' Reconnect without rerolling, or continue offline.';$('actions').hidden=true;}
async function syncServer(){if(!state?.agentMode)return true;try{let q=await sessionCall('state',{});accept(q);$('connection-status').hidden=true;return true;}catch(e){failConnection(e);return false;}}
function offlineContinue(){if(!state)return;state.agentMode=false;delete state._session;delete state._revision;delete state._names;delete state._colors;$('connection-status').hidden=true;render();if(state.phase==='rival')resumeRival();}
$('count').onchange=rosterSetup;rosterSetup();
$('resume').hidden=!load();$('resume').onclick=async()=>{state=load();if(state){if(state.agentMode){$('setup').hidden=true;$('game').hidden=false;render();if(!await syncServer())return;}openGame();}};
const fixture={name:'Clockwork patrol',hp:7,ac:12,source:'Offline fixture — not a live connector'};
async function checkAgent(){
 if(window.MM_OFFLINE)return false;
 try{const r=await fetch('/api/agent-status',{cache:'no-store'});const d=await r.json();agentDetected=!!(d.agentAvailable||d.connectorDetected);agentModeName=d.mode||"offline";}
 catch{agentDetected=false;}
 $('agent-status').textContent=agentModeName==='rules'?'Connected game master · scene-aware rules and autonomous rival. No external language model.':agentDetected?'Conversational GM connected. Fictional moves are sent to the model when used.':'Offline mode available.';
 return agentDetected;
}
checkAgent();
$('start').onclick=async()=>{if($('start').disabled)return;if(window.MM_OFFLINE){localStart(fixture);return;}
 $('start').disabled=true;$('setup-status').textContent='GM is looking up a creature reference…';$('offline').hidden=true;
 try{const enabled=await checkAgent();if(enabled)await startGame(fixture,true);else{let reference=fixture;try{const r=await fetch('/api/encounter',{cache:'no-store'});const x=await r.json();if(r.ok)reference=x;}catch{} localStart(reference);}
 }catch(e){$('setup-status').textContent='Unable to start the agent mode. Choose the offline adventure, or retry.';$('offline').hidden=false;}
 finally{$('start').disabled=false;}
};
$('offline').onclick=()=>localStart(fixture);
function meter(value,max){let d=E('div',undefined,'meter'),p=E('progress');p.max=max;p.value=value;p.setAttribute('aria-label','Health '+value+' of '+max);d.append(p);return d;}
function dieColor(p){return Object.hasOwn(DIE_COLORS,p.dieColor)?p.dieColor:'emerald';}
function drawStage(s,actor=null){
 const p=actor||MM.current(s),sc=MM.scene(s);
 $('progress').textContent=s.scene+'/'+MM.TARGET;$('rival-progress').textContent=s.rival.progress+'/'+MM.TARGET;$('round').textContent=s.round;
 $('arena').dataset.scene=String(Math.min(s.scene,MM.TARGET-1));$('scene-num').textContent='LOCATION '+Math.min(s.scene+1,MM.TARGET)+' OF '+MM.TARGET;
 $('scene-name').textContent=sc.name;$('description').textContent=sc.desc+(s.scene===1&&s.encounter.source.includes('Fly Sprites connector')?' The guardian is modeled on a '+s.encounter.name.toLowerCase()+' (armor '+s.encounter.ac+').':'');$('hero-portrait').dataset.role=p.role;
 $('hero-name').textContent=p.name;$('hero-hp').textContent=p.hp+'/'+p.maxHp+' HP';$('rival-hp').textContent=s.rival.hp+'/'+s.rival.maxHp+' HP';
 $('trail').replaceChildren();for(let i=0;i<MM.TARGET;i++){let x=E('span',ICONS[i],'node'+(i<s.scene?' done':i===s.scene?' current':''));x.title=MM.SCENES[i].name;x.setAttribute('aria-label',MM.SCENES[i].name+(i<s.scene?' completed':''));if(i<s.rival.progress)x.append(E('span','◆','rv'));$('trail').append(x);}
}
function render(){
 store();let s=state,p=MM.current(s);drawStage(s);
 $('arena').classList.toggle('won',s.winner==='party');
 $('arena').classList.toggle('lost',s.winner==='rival'||s.winner==='retreat');
 $('victory').hidden=s.winner!=='party';
 if(s.winner==='party'){
 $('arena').dataset.scene='6';$('scene-num').textContent='QUEST COMPLETE';$('scene-name').textContent='The Winter Star is yours!';$('description').textContent='The village lights up as you return the crystal. The party has won.';
 if(!celebrated){celebrated=true;$('victory').classList.remove('celebrate');void $('victory').offsetWidth;$('victory').classList.add('celebrate');}
 }
 if(s.winner==='rival'){$('scene-num').textContent='QUEST LOST';$('scene-name').textContent='Grimble stole the Winter Star!';$('description').textContent='He escaped with the crystal. Try another route next time.';}
 if(s.winner==='retreat'){$('scene-num').textContent='PARTY RETREATED';$('scene-name').textContent='The adventure ends here.';$('description').textContent='All heroes are down. Regroup and try another strategy.';}
 $('stage-badge').textContent=s.winner?'QUEST OVER':s.phase==='handoff'?'PASS THE DEVICE':s.phase==='rival'?'GRIMBLE’S TURN':'YOUR TURN';
 $('handoff').hidden=s.phase!=='handoff';$('next-name').textContent=p.name+', you’re up!';
 $('turn').textContent=p.name+' · '+MM.ROLES[p.role].title+' • '+p.hp+'/'+p.maxHp+' HP'+(p.shield?' • Shield':'');
 $('actions').hidden=s.phase!=='turn';$('free-help').textContent=s.agentMode?'Describe an action using objects or characters in this scene. The impartial GM shows the check and stakes before you commit. Do not enter personal information.':'Offline rules can only match a limited set of intents to existing actions.';$('options').replaceChildren();$('intent').textContent='';pending=null;$('luck').checked=false;$('luck').disabled=!p.luck;
 $('dice-choices').replaceChildren();for(const [color,hex] of Object.entries(DIE_COLORS)){let b=E('button','20','swatch'+(dieColor(p)===color?' active':''));b.type='button';b.title=color+' d20';b.setAttribute('aria-label',color+' d20');b.setAttribute('aria-pressed',String(dieColor(p)===color));b.style.setProperty('--swatch',hex);b.onclick=()=>{if(busy)return;p.dieColor=color;if(state.agentMode)state._colors[p.id]=color;store();for(const x of $('dice-choices').children){const selected=x===b;x.classList.toggle('active',selected);x.setAttribute('aria-pressed',String(selected));}};$('dice-choices').append(b);}
 for(const o of MM.options(s)){let b=E('button',undefined,'choice'+(o.dc?'':' utility'));b.type='button';let body=E('div',undefined,'choice-body');let title=E('strong',o.label);if(o.stance)title.append(E('span',o.stance,'stance '+o.id));body.append(title);if(o.success)body.append(E('span',o.success,'benefit'));if(o.failure)body.append(E('span',o.failure,'risk'));b.append(E('span',GLYPHS[o.id],'glyph'),body);if(o.dc){let stats=E('small',undefined,'stats');stats.append(E('b',MM.odds(o.dc,o.bonus)+'%','chance'),E('span','DC '+o.dc+' · +'+o.bonus));stats.dataset.dc=o.dc;stats.dataset.bonus=o.bonus;b.append(stats);}b.onclick=()=>play(o.id);$('options').append(b);}
 $('luck').onchange=()=>{for(const stats of $('options').querySelectorAll('.stats'))stats.querySelector('.chance').textContent=MM.odds(+stats.dataset.dc,+stats.dataset.bonus,$('luck').checked&&p.luck)+'%';};

 $('party').replaceChildren();for(const x of s.roster){let box=E('div',undefined,'party-card'+(x.id===s.index?' active':''));box.append(E('b',x.name+' · '+MM.ROLES[x.role].title),meter(x.hp,x.maxHp),E('div',x.hp+'/'+x.maxHp+' HP · '+x.score+' clues'+(!x.hp?' · DOWN':'')));$('party').append(box);}
 let r=E('div',undefined,'rival-card');r.append(E('b',s.rival.name),meter(s.rival.hp,s.rival.maxHp),E('div',s.rival.progress+' clues · '+s.rival.hp+' HP'+(s.rival.pressure?' · Trap pressure +1 DC':'')));$('rival').replaceChildren(r);
 const result=x=>x.rolls.length?x.rolls.join(' / ')+' + '+x.bonus+' = '+x.total+' vs '+x.target+' • '+(x.success?'SUCCESS':'SETBACK'):x.detail||'No roll';
 const hm=s.humanMove;
 $('last-hero-portrait').dataset.role=hm?.role||p.role;
 $('last-player-action').textContent=hm?hm.player+' · '+hm.action:'No move yet';
 $('last-player-result').textContent=hm?(s.last?result(s.last)+' • ':'')+hm.detail+(hm.story?' · '+hm.story:'')+(hm.reason?' · GM: '+hm.reason:''):'Choose an action to begin.';
 $('last-rival-action').textContent=s.rivalLast?s.rivalLast.action:(s.winner?'No further rival action':'Waiting for his turn');
 $('last-rival-result').textContent=s.rivalLast?(s.rivalLast.rolls.length?result(s.rivalLast)+' • ':'')+s.rivalLast.detail+(s.rivalLast.story?' · '+s.rivalLast.story:'')+(s.rivalLast.source?' · '+s.rivalLast.source:'')+(s.rivalLast.reason?' · GM: '+s.rivalLast.reason:'') :'';
 $('last').textContent=(s.last?'Your last roll: '+result(s.last):'No player roll this turn.')+(s.rivalLast?'\nGrimble: '+result(s.rivalLast):'');

 $('log').replaceChildren();for(const line of s.log.slice().reverse()){let e=E('div',undefined,'entry'+(line.speaker==='Rival'?' rival':''));e.append(E('b',line.speaker+' · Round '+line.round),E('div',line.text));$('log').append(e);}
 $('evidence').textContent=s.encounter.source+' · '+s.encounter.name+' · AC '+s.encounter.ac+' · HP '+s.encounter.hp+(s.encounter.route?' · '+s.encounter.route:'')+'. The Cookie Cellar force difficulty changes with this armor reference.';
 $('agent-proof').textContent=s.agentMode?'Server-owned game on Fly Sprite. Encounter tool runs through the scoped connector at game start; server rolls dice, checks custom moves and chooses a rival action. '+(agentModeName==='rules'?'Rules agent; no LLM.':'Conversational GM when enabled.'):'Local game mode; no conversational requests.';
 $('result').hidden=!s.winner;$('again').hidden=!s.winner;if(s.winner){let msg=s.winner==='party'?'The Winter Star is yours!':s.winner==='rival'?'Grimble won the race.':'The party retreated.';$('result').replaceChildren(E('h2',msg));}
}
const asleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function anim(cls){const d=$('die');d.classList.remove('tumble','land');void d.offsetWidth;d.classList.add(cls);return asleep(reduced()?30:cls==='tumble'?850:450);}
async function showRoll(actor,action,roll,color,utility,detail,reason=''){
 $('roll-overlay').hidden=false;$('roll-actor').textContent=actor;$('roll-action').textContent=action;$('gm-reason').textContent=reason;
 $('die').className='d20 '+color;$('die').hidden=!roll?.rolls?.length;$('roll-outcome').className='roll-outcome';$('roll-outcome').textContent='';
 if(!roll?.rolls?.length){$('roll-total').textContent=utility||roll?.detail||'Action complete';await asleep(780);return;}
 if(reason){$('roll-total').textContent='GM has set DC '+roll.target;await asleep(1350);}
 for(let i=0;i<roll.rolls.length;i++){
  $('roll-action').textContent=action+(roll.rolls.length>1?' · '+(i?'Lucky reroll':'First roll'):'');
  $('die-value').textContent='?';$('roll-total').textContent='Rolling…';
  const flicker=setInterval(()=>{$('die-value').textContent=String(Math.floor(Math.random()*20)+1);},65);
  await anim('tumble');clearInterval(flicker);$('die-value').textContent=roll.rolls[i];await anim('land');
  $('roll-total').textContent='Rolled '+roll.rolls[i];await asleep(i===roll.rolls.length-1?100:480);
 }
 $('roll-total').textContent=roll.die+' + '+roll.bonus+' = '+roll.total+'  /  target '+roll.target;
 $('roll-outcome').textContent=(roll.success?'SUCCESS':'SETBACK')+(detail?' · '+detail:'');$('roll-outcome').className='roll-outcome '+(roll.success?'good':'bad');await asleep(1400);
}
function payload(s){let p=MM.current(s);return {scene:Math.min(s.scene,4),rival:Math.min(s.rival.progress,4),rivalHp:s.rival.hp,role:p.role,hp:p.hp,difficulty:s.difficulty,tempo:s.rival.tempo||0};}
async function askModel(path,body,token=state?._session){const headers={'Content-Type':'application/json'};if(token)headers['X-Game-Session']=token;const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(50000)});const d=await r.json();if(!r.ok)throw Error(d.error||'The GM is not available.');return d;}
function sessionCall(route,body){return askModel('/api/session/'+route,{...body,revision:state._revision});}
async function doRival(){
 if(state.phase!=='rival'||state.winner)return;
 $('stage-badge').textContent='GRIMBLE’S TURN';$('roll-overlay').hidden=false;$('roll-actor').textContent='Grimble is planning his move';$('roll-action').textContent=state.agentMode?'The game master will evaluate it before he rolls.':'The rival chooses a tactic.';$('gm-reason').textContent='';$('die').hidden=true;$('roll-total').textContent='';$('roll-outcome').textContent='';
 let fallback='';
 if(state.agentMode){const r=await sessionCall('rival',{});fallback=r.fallback||'';accept(r);}
 else{const next=clone(state);MM.resolveRival(next,Math.random,null);state=next;store();}
 const next=state;
 if(next.rivalLast)await showRoll('Grimble’s turn',next.rivalLast.action,next.rivalLast,'obsidian',next.rivalLast.detail,[next.rivalLast.detail,next.rivalLast.story].filter(Boolean).join(' · '),fallback||next.rivalLast.reason||'');
}
async function resumeRival(){if(busy||!state||state.phase!=='rival')return;busy=true;try{await doRival();render();}catch(e){failConnection(e);}finally{$('roll-overlay').hidden=true;busy=false;}}
async function play(id,judgment=null){
 if(busy||!state||state.phase!=='turn')return;
 busy=true;let old=state,next=clone(state),mid=null,p=MM.current(old),o=MM.options(old).find(x=>x.id===id);
 try{
  if(old.agentMode){const r=await sessionCall('act',{action:id,luck:$('luck').checked,...(judgment?.rulingId?{rulingId:judgment.rulingId}:{})});accept(r);next=state;mid=clone(state);}
  else{MM.act(next,id,Math.random,$('luck').checked,s=>mid=clone(s),judgment,true);state=next;store();} // Commit human outcome immediately; later rival resolution is separately committed.
  $('actions').hidden=true;$('stage-badge').textContent='PLAYER TURN';
  $('arena').scrollIntoView({behavior:reduced()?'auto':'smooth',block:'start'});
  const m=mid||next,mp=m.roster[p.id];const humanDetail=[m.last?.detail,m.last?.story].filter(Boolean).join(' · ');
  await showRoll(p.name,judgment?.action||o.label,m.last,dieColor(p),id==='guard'?'Shield raised':mp.hp>p.hp?'+'+(mp.hp-p.hp)+' HP':'Pass',humanDetail,judgment?.reason||'');
  $('roll-overlay').hidden=true;drawStage(m,mp);await asleep(270);
  if(state.phase==='rival')await doRival();
 }catch(e){if(state.agentMode){failConnection(e);$('roll-overlay').hidden=true;busy=false;return;}$('intent').textContent=e.message;}
 finally{$('roll-overlay').hidden=true;busy=false;render();if(!$('connection-status').hidden)$('actions').hidden=true;if(state.phase==='handoff')$('handoff').scrollIntoView({block:'nearest'});else if(state.winner)$('arena').scrollIntoView({block:'start',behavior:reduced()?'auto':'smooth'});}
}
$('interpret').onclick=async()=>{
 if(busy||!state||state.phase!=='turn')return;let proposal=$('custom').value.trim();if(!proposal||proposal.length>240){$('intent').textContent='Describe one action in 240 characters or fewer.';return;}
 const currentTurn=state.turns;let match;
 if(state.agentMode){busy=true;$('interpret').disabled=true;$('intent').textContent='The impartial GM is evaluating your proposal…';
  try{let r=await sessionCall('adjudicate',{proposal});match={...r.ruling,rulingId:r.rulingId};}
  catch(e){$('intent').textContent=e.message+' You may use a standard choice or retry.';return;}
  finally{busy=false;$('interpret').disabled=false;}
  if(!['check','utility'].includes(match.verdict)){$('intent').textContent=match.reason;return;}
 }else{let x=MM.classify(proposal);if(x.error){$('intent').textContent=x.error;return;}match={approach:x.action,delta:0,reason:'Offline pattern match, not conversational judgment.'};}
 let o=MM.options(state).find(x=>x.id===match.approach);if(!o)return;
 let dc=o.dc?Math.max(6,Math.min(20,o.dc+match.delta)):null;
 $('intent').replaceChildren(E('strong',match.action||o.label),E('p',match.reason),E('p',dc?'DC '+dc+' · +'+o.bonus+' · '+MM.odds(dc,o.bonus,$('luck').checked)+'% success':'No die roll required'),E('p','Success: '+(o.success||'Action complete')),E('p',o.failure?'Setback: '+o.failure:''));
 let confirm=E('button','Commit to this move','secondary');confirm.onclick=()=>{if(state.turns!==currentTurn||busy)return;$('custom').value='';play(o.id,state.agentMode?match:null);};$('intent').append(confirm);
};
$('ready').onclick=async()=>{if(busy)return;busy=true;try{if(state.agentMode)accept(await sessionCall('ready',{}));else MM.nextPlayer(state);render();$('arena').scrollIntoView({block:'start'});}catch(e){failConnection(e);}finally{busy=false;}};
function setup(){if(busy)return;if(state&&!state.winner&&!confirm('Return to setup? Your current adventure stays saved until you start another.'))return;$('game').hidden=true;$('setup').hidden=false;$('resume').hidden=!load();window.scrollTo(0,0);}
$('again').onclick=setup;$('restart').onclick=setup;$('retry-connection').onclick=async()=>{if(busy)return;busy=true;let ok=await syncServer();busy=false;if(ok){render();if(state.phase==='rival')resumeRival();}};$('continue-offline').onclick=offlineContinue;
$('savefile').onclick=()=>{if(busy)return;let a=E('a');a.href=URL.createObjectURL(new Blob([JSON.stringify((()=>{let copy=clone(state);copy.agentMode=false;delete copy._session;delete copy._revision;delete copy._names;delete copy._colors;return copy;})(),null,2)],{type:'application/json'}));a.download='mistletoe-adventure.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
$('importfile').onchange=async()=>{let f=$('importfile').files[0];if(!f||busy)return;try{if(f.size>128000)throw Error('File too large.');let x=JSON.parse(await f.text());if(!MM.verify(x))throw Error('Invalid saved adventure.');x.agentMode=false;delete x._session;delete x._revision;delete x._names;delete x._colors;state=x;render();if(state.phase==='rival')resumeRival();}catch(e){alert(e.message);}finally{$('importfile').value='';}};
