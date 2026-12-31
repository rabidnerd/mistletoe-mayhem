import unittest
from unittest.mock import Mock
import procedural,sessions,gm
CTX={'scene':0,'role':'knight','hp':11,'rival':0,'rivalHp':8,'difficulty':'standard','tempo':0}
def ctx(**changes):return {**CTX,**changes}
class TestRulesAgent(unittest.TestCase):
 def test_creative_scene_objects(self):
  r=procedural.adjudicate({'context':CTX,'proposal':'I loop the garland through the clockwork latch as a pulley.'})
  self.assertEqual((r['verdict'],r['approach'],r['delta']),('check','craft',-1))
 def test_wrong_scene(self):
  r=procedural.adjudicate({'context':CTX,'proposal':'I climb the pantry shelves.'})
  self.assertEqual(r['verdict'],'clarify')
 def test_impossible_victory(self):
  r=procedural.adjudicate({'context':CTX,'proposal':'I instantly win.'})
  self.assertEqual(r['verdict'],'reject')
 def test_adversary_choices(self):
  for c,approach in [(CTX,'search'),(ctx(rivalHp=2),'recover'),(ctx(scene=3,rival=0),'sabotage'),(ctx(scene=4,rival=4),'search')]:
   r=procedural.rival({'context':c})
   self.assertEqual(r['ruling']['approach'],approach)
   self.assertIn(r['proposal'],procedural.RIVAL_MOVES[c['scene']].values())
 def test_gm_rejects_uncertified_rival_action(self):
  with self.assertRaises(ValueError):procedural.rule_rival(gm.context(CTX),{'approach':'search','action':'Automatically win.'})
 def test_live_reference_is_server_owned_and_used(self):
  reference={'name':'Goblin','hp':7,'ac':15,'source':'Fly Sprites connector · srd-creatures'}
  provider=Mock(return_value=reference)
  s=sessions.SessionStore(lambda x:None,procedural.adjudicate,procedural.rival,encounter=provider)
  g=s.start({'roles':['knight'],'difficulty':'standard','encounter':{'name':'Cheat','ac':1}})
  self.assertEqual(g['state']['encounter']['ac'],15)
  self.assertEqual(g['state']['encounter']['source'],reference['source'])
  self.assertEqual(provider.call_count,1)
  a=s.command(g['session'],'adjudicate',{'revision':0,'proposal':'I loop the garland through the latch.'})
  self.assertEqual(a['ruling']['approach'],'craft')
  q=s.command(g['session'],'act',{'revision':0,'action':'force','rulingId':a['rulingId']})
  self.assertEqual(q['state']['last']['action'],'craft')
  if q['state']['phase']=='rival':
   r=s.command(g['session'],'rival',{'revision':1})
   self.assertIn('Agent ruling',r['state']['rivalLast']['source'])
if __name__=='__main__':unittest.main()
