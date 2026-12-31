"""Bounded, game-specific GM and independent tactical rival; no LLM or user-data egress."""
import re
import gm

# Phrase matching is tied to objects the current illustrated scene actually contains.
LOCATIONS=(
 (("garland","clockwork","sentinel","gate","latch","lock","password","ribbon"),"gate latch","The garland shifts and the sentinel steps aside.","The latch clacks shut."),
 (("cookie","cookies","guardian","cellar","shelves","pantry","crumbs","baker"),"pantry shelf","The guardian yields the clue.","The guardian blocks the passage."),
 (("bridge","rope","pulley","reindeer","bell","rapids","rail","plank"),"bridge rope","The bridge steadies and the bell glints.","The rope swings away."),
 (("gift","gifts","maze","ribbon","ribbons","walls","wrapping","pattern"),"gift-maze ribbon","A hidden passage opens.","The wrapping maze rearranges."),
 (("sweater","throne","keeper","star","crystal","knitting","yarn","enchantment"),"sweater thread","The keeper's test gives way.","The enchanted threads knot again."),
)
ACTIONS={
 "rest":r"\b(rest|wait|pass|recover|heal|sleep|take cover)\b",
 "guard":r"\b(shield|brace|defend|protect|block)\b",
 "hinder":r"\b(distract|delay|sabotage|hinder|trip)\b",
 "craft":r"\b(sneak|climb|pick|disarm|trick|investigate|search|inspect|rope|unravel|puzzle|solve|trace|engineer|loop|tie|thread|pulley|leverage|lever|wedge|rig|unlock|build|fashion|wind|bypass)\b",
 "charm":r"\b(talk|persuade|negotiate|bribe|ask|sing|convince|charm|offer|calm|question|tell|befriend|promise|compliment|reason|explain)\b",
 "force":r"\b(attack|hit|fight|break|pull|tear|push|smash|confront|charge|strength|kick|tackle|lift|strike|shove)\b",
}
RIVAL_MOVES=(
 {"search":"Slip behind the garland and inspect the hinges","sabotage":"Twist the sentinel's garland into a knot","recover":"Patch a torn sweater behind the gate"},
 {"search":"Sweep crumbs aside to find a glimmer below the pantry shelf","sabotage":"Stack cookie tins across the party's passage","recover":"Retreat behind a sack of flour and mend his sweater"},
 {"search":"Search beneath the bridge for the reindeer's lost bell","sabotage":"Tangle a loose length of bridge rope","recover":"Rest on the riverbank and patch his sweater"},
 {"search":"Follow the seams in the shifting gift walls","sabotage":"Tie loose ribbons around the turning maze","recover":"Hide in an empty gift box and mend his sweater"},
 {"search":"Inspect the threads beneath the knitted throne","sabotage":"Tangle the enchanted yarn around the keeper's path","recover":"Duck behind the throne and mend his sweater"},
)
def grounded(prop, scene):
 terms=LOCATIONS[scene][0]
 return [t for t in terms if re.search(r"\b"+re.escape(t)+r"\b",prop,re.I)]

def adjudicate(body):
 c=gm.context(body["context"]);scene=c["party_clues"]
 prop=gm.text(body["proposal"],240)
 low=prop.lower()
 if re.search(r"\b(?:instantly win|automatic victory|guaranteed success|roll (?:a )?20|give me (?:all|five) clues|teleport|summon (?:a )?dragon)\b",low):
  return {"verdict":"reject","approach":"","delta":0,"reason":"That move attempts to bypass the rules or introduces an unavailable ability. Choose an action that uses the current scene.","action":"Impossible move"}
 hits=[k for k,p in ACTIONS.items() if re.search(p,low)]
 objs=grounded(low,scene)
 # Tool use can accompany a force verb (pull a pulley); its mechanics govern.
 if "craft" in hits and "force" in hits and re.search(r"\b(loop|tie|pulley|lever|rig|thread|wedge)\b",low):
  hits.remove("force")
 # Speaking/singing to manipulate a character is charm; the prop can be a gift.
 if "charm" in hits and "craft" in hits and re.search(r"\b(sing|persuade|convince|befriend|negotiate)\b",low):
  hits.remove("craft")
 if len(hits)!=1:
  return {"verdict":"clarify","approach":"","delta":0,"reason":"Describe one clear action using an object or character in this location, or choose a standard move.","action":"Clarify your action"}
 approach=hits[0]
 if approach in ("rest","guard"):
  return gm.validate_ruling({"verdict":"utility","approach":approach,"delta":0,"reason":"This uses your whole turn without rolling. Grimble will respond.","action":prop[:160],"successStory":"You take a moment to prepare."},gm.HUMAN)
 if not objs and approach!="hinder":
  return {"verdict":"clarify","approach":"","delta":0,"reason":"That approach is recognizable, but the object or character isn't grounded in the current scene. Mention what you use.","action":"Clarify your action"}
 delta=-1 if len(objs)>=2 and approach in ("craft","charm") else 0
 reason=("The "+approach+" approach fits "+", ".join(objs[:3])+" in this scene." if objs else "You can interfere with Grimble using the standard disrupt check.")
 if delta:reason+=" Combining scene elements gives a small advantage."
 return gm.validate_ruling({"verdict":"check","approach":approach,"delta":delta,"reason":reason,"action":prop[:160],"successStory":LOCATIONS[scene][2],"failureStory":LOCATIONS[scene][3]},gm.HUMAN)

def tactic_scores(c):
 # Consider survival, the chance to finish now, the size of the deficit, and pressure.
 gap=c["party_clues"]-c["rival_clues"]
 scores={"search":5 + (5 if c["rival_clues"]>=4 else 0) + (2 if c["rival_tempo"]>=2 else 0),
         "sabotage":3 + max(0,gap)*3 + (2 if c["party_clues"]>=3 else 0),
         "recover":12 if c["rival_hp"]<=2 else 9 if c["rival_hp"]==3 else 1}
 return scores

def choose_tactic(c):
 scores=tactic_scores(c)
 return max(scores,key=scores.get)

def rule_rival(c,plan):
 # The GM checks the chosen tactic and exact in-world proposal before dice.
 scene=c["party_clues"];approach=plan["approach"]
 if approach not in gm.RIVAL or plan["action"]!=RIVAL_MOVES[scene][approach]:
  raise ValueError("Illegal rival tactic")
 reason={"search":"Grimble looks for his own clue; discovery still requires a roll.",
         "sabotage":"The obstacle could hamper the party. He must pass the harder sabotage check.",
         "recover":"A pause will restore up to three HP and costs his turn."}[approach]
 verdict="utility" if approach=="recover" else "check"
 return gm.validate_ruling({"verdict":verdict,"approach":approach,"delta":0,"reason":reason,"action":plan["action"],"successStory":"Grimble's plan works.","failureStory":"Grimble's plan goes awry."},gm.RIVAL)

def rival(body):
 c=gm.context(body["context"]);tactic=choose_tactic(c)
 plan={"approach":tactic,"action":RIVAL_MOVES[c["party_clues"]][tactic]}
 ruling=rule_rival(c,plan)
 scores=tactic_scores(c)
 ruling["reason"]=f"Grimble sees {c['rival_hp']} HP and {c['rival_clues']} clues versus the party's {c['party_clues']}. Tactic scores: search {scores['search']}, sabotage {scores['sabotage']}, recover {scores['recover']}. {ruling['reason']}"
 return {"proposal":plan["action"],"ruling":ruling}
