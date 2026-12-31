"""Ephemeral server-owned sessions. No player names, IP addresses, or real user information.
A public client can neither choose the game state sent to the model nor call the model directly.
"""
import json,secrets,subprocess,threading,time,re
from pathlib import Path
import gm
ROOT=Path(__file__).parent
ROLES=frozenset(gm.ROLES)
DIFFS=frozenset(('easy','standard','hard'))
MAX_SESSIONS=12
IDLE_TTL=30*60
ABSOLUTE_TTL=2*60*60
MAX_TURNS=24
MAX_MODEL_CALLS=24
MAX_STARTS_PER_10MIN=10
ACTION_FILTER=re.compile(r'(https?://|www\.|\bapi\s*key\b|\bsystem prompt\b|\bdeveloper message\b|ignore (?:all |the |your )?(?:prior|previous|above|system)\b|\b(?:write|generate|show|execute) (?:me |some |the )?(?:code|script|prompt)\b|\b(?:credentials|secret token|account password)\b|\b(?:javascript|python|sql|shell command)\b|\b(?:what is|who is|tell me about|translate this)\b)',re.I)
class SessionError(Exception):
 def __init__(self,message,code=400):
  super().__init__(message);self.code=code
def rpc(op,**data):
 proc=subprocess.run(['node',str(ROOT/'game_rpc.cjs')],input=json.dumps({'op':op,**data}),text=True,capture_output=True,timeout=4)
 if proc.returncode:raise SessionError('Invalid game operation.',409)
 return json.loads(proc.stdout)
def context(state):
 p=state['roster'][state['index']]
 return {'scene':min(state['scene'],4),'role':p['role'],'hp':p['hp'],'rival':min(state['rival']['progress'],4),'rivalHp':state['rival']['hp'],'difficulty':state['difficulty'],'tempo':state['rival'].get('tempo',0)}
def action_text(value):
 value=gm.text(value,240)
 if ACTION_FILTER.search(value):raise SessionError('Describe a fictional action in the current scene, not an unrelated request.')
 if len(value.split())>50:raise SessionError('Keep your move to 50 words or fewer.')
 return value
class SessionStore:
 def __init__(self,charge,adjudicate=gm.adjudicate,rival=gm.rival,clock=time.monotonic,engine=rpc,encounter=lambda:None):
  self.sessions={};self.starts=[];self.lock=threading.Lock();self.clock=clock;self.engine=engine;self.charge=charge;self.adjudicate=adjudicate;self.rival=rival;self.encounter=encounter
 def prune(self):
  now=self.clock()
  for k,v in list(self.sessions.items()):
   if now-v['last']>IDLE_TTL or now-v['born']>ABSOLUTE_TTL:
    if v['lock'].acquire(blocking=False):
     try:del self.sessions[k]
     finally:v['lock'].release()
  self.starts[:]=[x for x in self.starts if now-x<600]
 def start(self,body):
  roles=body.get('roles');difficulty=body.get('difficulty')
  if not isinstance(roles,list) or not 1<=len(roles)<=4 or any(not isinstance(r,str) or r not in ROLES for r in roles) or difficulty not in DIFFS:raise SessionError('Choose 1–4 valid heroes and a difficulty.')
  with self.lock:
   self.prune()
   if len(self.sessions)>=MAX_SESSIONS or len(self.starts)>=MAX_STARTS_PER_10MIN:raise SessionError('Too many games are open. Play offline or try later.',429)
   now=self.clock();self.starts.append(now);key=secrets.token_urlsafe(32)
   state=self.engine('new',roles=roles,difficulty=difficulty,encounter=self.encounter())
   self.sessions[key]={'born':now,'last':now,'lock':threading.Lock(),'state':state,'revision':0,'calls':0,'attempts':0,'pending':None,'pending_id':None}
   return {'session':key,**self.view(self.sessions[key])}
 def get(self,key):
  if not isinstance(key,str) or not re.fullmatch(r'[A-Za-z0-9_-]{43}',key):raise SessionError('Game session required.',401)
  with self.lock:
   self.prune()
   s=self.sessions.get(key)
   if not s:raise SessionError('Game session expired. Start a new game.',410)
   s['last']=self.clock()
   return s
 def view(self,s):
  return {'state':s['state'],'revision':s['revision'],'modelCallsRemaining':max(0,MAX_MODEL_CALLS-s['calls'])}
 def consume(self,s,amount):
  if s['calls']+amount>MAX_MODEL_CALLS:raise SessionError('This game has reached its AI allowance. Play standard moves instead.',429)
  self.charge(amount);s['calls']+=amount
 def command(self,key,route,body):
  s=self.get(key)
  if not s['lock'].acquire(blocking=False):raise SessionError('Wait for the current move to finish.',409)
  try:
   if route=='state':return self.view(s)
   if type(body.get('revision')) is not int or body['revision']!=s['revision']:raise SessionError('Stale game revision. Refresh the game state.',409)
   state=s['state'];phase=state['phase']
   if state['winner']:raise SessionError('This game is over.',409)
   if route=='adjudicate':
    if phase!='turn':raise SessionError('Not a player turn.',409)
    if state['turns']>=MAX_TURNS:raise SessionError('Game turn limit reached.',409)
    if s['attempts']>=2:raise SessionError('Two custom proposals per turn. Choose a standard move.',429)
    proposal=action_text(body.get('proposal'));s['attempts']+=1
    self.consume(s,1)
    ruling=self.adjudicate({'context':context(state),'proposal':proposal})
    if ruling['verdict'] in ('check','utility'):
     s['pending']=ruling;s['pending_id']=secrets.token_urlsafe(16)
    else:s['pending']=None;s['pending_id']=None
    return {'ruling':ruling,'rulingId':s['pending_id'],'modelCallsRemaining':MAX_MODEL_CALLS-s['calls'],'revision':s['revision']}
   if route=='act':
    if phase!='turn':raise SessionError('Not a player turn.',409)
    if state['turns']>=MAX_TURNS:raise SessionError('Game turn limit reached. Start another game.',409)
    action=body.get('action');judgment=None
    if body.get('rulingId') is not None:
     if not s['pending'] or not secrets.compare_digest(str(body['rulingId']),s['pending_id']):raise SessionError('Invalid or expired ruling.',409)
     judgment=s['pending'];action=judgment['approach']
    if action not in gm.HUMAN:raise SessionError('Choose a legal action.')
    # Only trusted session data and previously adjudicated ruling reach the engine.
    result=self.engine('act',state=state,action=action,luck=body.get('luck') is True,judgment=judgment)
    s['state']=result;s['pending']=None;s['pending_id']=None;s['attempts']=0;s['revision']+=1
    return self.view(s)
   if route=='rival':
    if phase!='rival':raise SessionError('No rival turn pending.',409)
    plan=None;fallback=''
    try:
     self.consume(s,2)
     answer=self.rival({'context':context(state)})
     if answer['ruling']['verdict'] in ('check','utility'):plan={**answer['ruling'],'action':answer['proposal']}
     else:fallback='The proposed rival move was rejected; using the rule-based rival.'
    except (SessionError,gm.AgentUnavailable,ValueError):fallback='Conversational rival unavailable; using the rule-based rival.'
    result=self.engine('rival',state=state,plan=plan)
    s['state']=result;s['revision']+=1
    return {**self.view(s),'fallback':fallback}
   if route=='ready':
    if phase!='handoff':raise SessionError('No handoff pending.',409)
    s['state']=self.engine('ready',state=state);s['revision']+=1
    return self.view(s)
   raise SessionError('Unknown game action.',404)
  finally:s['lock'].release()
