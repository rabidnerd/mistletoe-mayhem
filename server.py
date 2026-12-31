"""Private prototype server. Only external call is a scoped SRD creature lookup."""
import json,sys,subprocess,hashlib,os,argparse,threading,time,random,datetime
import gm,re,sessions,procedural
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.request import urlopen,Request
from urllib.parse import urlsplit
from pathlib import Path
ROOT=Path(__file__).parent
CREATURES=('goblin','skeleton','wolf')
FIXTURE={'goblin':{'name':'Goblin','hit_points':7,'armor_class':[{'value':15}]},'skeleton':{'name':'Skeleton','hit_points':13,'armor_class':[{'value':13}]},'wolf':{'name':'Wolf','hit_points':11,'armor_class':[{'value':13}]}}
cache={};lock=threading.Lock()
def encounter(monster,fixture=False):
 if monster not in CREATURES:raise ValueError('Unknown encounter')
 route='/api/2014/monsters/'+monster
 if fixture:
  data=FIXTURE[monster];source='Offline fixture — not a live connector'
 else:
  with lock:
   key=monster; cached=cache.get(key)
   if cached and time.monotonic()-cached[0]<600:return dict(cached[1],cached=True)
   result=subprocess.run(['sprite-env','connectors','find','srd-creatures'],capture_output=True,text=True,timeout=10,check=True)
   found=json.loads(result.stdout)
   if found.get('match')!='connected':raise RuntimeError('SRD connector not connected')
   base=found['connector']['gateway_base_url'].rstrip('/')
   parsed=urlsplit(base)
   if parsed.scheme not in ('https','http') or not parsed.hostname:raise RuntimeError('Invalid gateway')
   with urlopen(Request(base+route,headers={'Accept':'application/json'}),timeout=10) as res:
    if res.status!=200:raise RuntimeError('Bad response')
    raw=res.read(512*1024+1)
    if len(raw)>512*1024:raise RuntimeError('Response too large')
    data=json.loads(raw)
   source='Fly Sprites connector · srd-creatures'
   if data.get('index')!=monster:raise RuntimeError('Unexpected creature')
 ac=data.get('armor_class')
 ac=ac[0]['value'] if isinstance(ac,list) else ac
 if not isinstance(ac,int) or not isinstance(data.get('hit_points'),int):raise RuntimeError('Invalid creature stats')
 output=dict(name=data['name'],hp=data['hit_points'],ac=ac,source=source,route=route,digest=hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest()[:12],cached=False)
 if not fixture:
  with lock:cache[monster]=(time.monotonic(),output)
 return output
# Account-wide daily request cap persists across Sprite idle/wake or process restart.
quota_lock=threading.Lock()
recent_calls=[]
quota_path=Path(os.environ.get("MM_QUOTA_FILE",str(ROOT/".agent-quota.json")))
quota_limit=max(1,min(250,int(os.environ.get("MM_DAILY_MODEL_LIMIT","80"))))
def charge_quota(cost):
 with quota_lock:
  now=time.monotonic();recent_calls[:]=[t for t in recent_calls if now-t<60]
  if len(recent_calls)+cost>15:raise gm.AgentUnavailable('Game master is busy; wait a minute')
  day=datetime.datetime.now(datetime.timezone.utc).date().isoformat()
  try:
   q=json.loads(quota_path.read_text())
   used=int(q.get("used",0)) if q.get("day")==day else 0
  except FileNotFoundError:used=0
  except Exception:raise gm.AgentUnavailable("Daily allowance unavailable")
  if used+cost>quota_limit:raise gm.AgentUnavailable("Daily game-master allowance reached")
  tmp=quota_path.with_suffix(".tmp")
  tmp.write_text(json.dumps({"day":day,"used":used+cost}));os.replace(tmp,quota_path);recent_calls.extend([now]*cost)
GM_MODE=os.environ.get("MM_AGENT_MODE","gemini" if os.environ.get("MM_ENABLE_AGENT")=="1" else "offline")
def session_encounter():
 try:return encounter(random.choice(CREATURES),fixture=False)
 except Exception:return {'name':'Clockwork patrol','hp':7,'ac':12,'source':'Offline encounter fixture — live connector unavailable'}
def mode_available():
 return GM_MODE=="rules" or GM_MODE=="gemini" and gm.is_available()
GAME_SESSIONS=sessions.SessionStore(charge_quota,
 adjudicate=procedural.adjudicate if GM_MODE=="rules" else gm.adjudicate,
 rival=procedural.rival if GM_MODE=="rules" else gm.rival,
 encounter=session_encounter)
class Handler(SimpleHTTPRequestHandler):
 fixture=False
 def log_message(self,*args):pass
 def end_headers(self):
  self.send_header('Cache-Control','no-store')
  self.send_header('X-Content-Type-Options','nosniff')
  self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'")
  super().end_headers()
 def json(self,code,result):
  data=json.dumps(result).encode();self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
 def do_GET(self):
  if self.path=='/api/agent-status':
   self.json(200,{'agentAvailable':mode_available(),'connectorDetected':GM_MODE=='gemini' and gm.is_available(),'mode':GM_MODE,'model':gm.MODEL if GM_MODE=='gemini' else None});return
  if self.path=='/api/encounter':
   try:self.json(200,encounter(random.choice(CREATURES),self.fixture))
   except Exception:self.json(503,{'error':'Live SRD connector unavailable. No live data was returned.'})
  elif self.path=='/health':self.json(200,{'ok':True,'fixture':self.fixture})
  elif self.path in ('/','/index.html','/engine.js','/app.js','/style.css') or re.fullmatch(r'/art/(scene-[0-6]|knight|trickster|bard|tinkerer|rival)\.webp',self.path):super().do_GET()
  else:self.send_error(404)
 def do_POST(self):
  if self.path in ('/api/adjudicate','/api/rival'):self.json(410,{'error':'Direct model access disabled. Start a game session.'});return
  if not re.fullmatch(r'/api/session/(new|state|adjudicate|act|rival|ready)',self.path):self.send_error(404);return
  if GM_MODE not in ('rules','gemini'):self.json(503,{'error':'Conversational GM is not enabled. No model call was made.'});return
  if self.headers.get('Content-Type','').split(';')[0]!='application/json':self.json(415,{'error':'JSON required'});return
  try:
   n=int(self.headers.get('Content-Length','0'))
   if not 1<=n<=2048:raise ValueError('Invalid request size')
   body=json.loads(self.rfile.read(n))
   if not isinstance(body,dict):raise ValueError('Invalid request')
   route=self.path.rsplit('/',1)[-1]
   if route=='new':
    if not mode_available():raise gm.AgentUnavailable('GM is unavailable. Choose offline play.')
    data=GAME_SESSIONS.start(body)
   else:data=GAME_SESSIONS.command(self.headers.get('X-Game-Session'),route,body)
   self.json(200,data)
  except sessions.SessionError as e:self.json(e.code,{'error':str(e)})
  except ValueError:self.json(400,{'error':'The requested move or model ruling was invalid. No game result was changed.'})
  except gm.AgentUnavailable as e:self.json(503,{'error':str(e)})
  except Exception:self.json(503,{'error':'Conversational GM temporarily unavailable. No game result was changed.'})
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--demo',action='store_true');p.add_argument('--host',default='127.0.0.1');p.add_argument('--port',type=int,default=8082);a=p.parse_args()
 Handler.fixture=a.demo;os.chdir(ROOT);ThreadingHTTPServer((a.host,a.port),Handler).serve_forever()
