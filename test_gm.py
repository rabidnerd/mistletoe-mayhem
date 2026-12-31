import unittest
import gm
from unittest.mock import Mock
C={"scene":2,"rival":1,"rivalHp":8,"role":"knight","hp":10,"difficulty":"standard","tempo":0}
class Tests(unittest.TestCase):
 def test_hero_evaluated(self):
  model=Mock(return_value={"verdict":"check","approach":"craft","delta":-1,"reason":"Using the bridge's existing rope is plausible.","action":"Loop the rope around the railing"})
  r=gm.adjudicate({"context":C,"proposal":"Loop my scarf around the rail and use the rope"},model)
  self.assertEqual(r["delta"],-1);self.assertEqual(r["approach"],"craft");self.assertNotIn("roll",model.call_args.args[1])
 def test_rival_two_separate_invocations(self):
  model=Mock(side_effect=[{"approach":"sabotage","action":"Untie a decorative ribbon across the path"},{"verdict":"check","approach":"sabotage","delta":0,"reason":"The ribbon obstruction is plausible.","action":"Trip the path with ribbon"}])
  r=gm.rival({"context":C},model)
  self.assertEqual(model.call_count,2)
  self.assertEqual(model.call_args_list[0].args[0],gm.RIVAL_POLICY)
  self.assertEqual(model.call_args_list[1].args[0],gm.GM_POLICY)
  self.assertEqual(r["ruling"]["approach"],"sabotage")
 def test_no_impossible_dc_or_illegal_action(self):
  for bad in [{"verdict":"check","approach":"force","delta":9,"reason":"OK","action":"Try"},{"verdict":"check","approach":"win","delta":0,"reason":"OK","action":"Try"},{"verdict":"utility","approach":"force","delta":0,"reason":"OK","action":"Try"}]:
   with self.assertRaises(ValueError):gm.validate_ruling(bad,gm.HUMAN)
 def test_no_automatic_win(self):
  r=gm.validate_ruling({"verdict":"reject","approach":"win","delta":0,"reason":"Not possible.","action":"Claim star"},gm.HUMAN)
  self.assertEqual(r["approach"],"")
 def test_context_limit(self):
  with self.assertRaises(ValueError):gm.context({**C,"hp":999})
 def test_invalid_proposal(self):
  with self.assertRaises(ValueError):gm.adjudicate({"context":C,"proposal":"x"*401},Mock())
if __name__=="__main__":unittest.main()
