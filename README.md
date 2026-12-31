# Mistletoe Mayhem — Hack-mas agent candidate

An illustrated, original, turn-based d20 adventure for one to four humans against Grimble. The map, hero portraits, four selectable dice and crystal reward are embedded as local assets. Odds and stakes are visible. Dice are resolved by the engine, not by the language model.

## Verified connected rules-agent mode
The server currently uses a bounded original scene-aware rules agent, not an external language model. It retrieves a public SRD creature via the scoped Fly Sprites srd-creatures connector at session creation, stores that result in the server-owned game state, and uses the armor value to set the Cookie Cellar force difficulty. If the connector fails, an expressly labeled offline encounter fixture is used. The adversary scores survival, progress, pressure, and a chance to win, then proposes a location-specific tactic; a separate GM checks that tactic before cryptographic dice and authoritative state updates. Custom human moves are interpreted using scene objects and legal approaches; ambiguous or ungrounded proposals ask for clarification. No free-text proposal leaves the game server in rules mode. The rival move card reports its selected action and result; About > Technical details retains the real computed tactic scores and game-master rationale for inspection. The competition edition includes an optional ugly-sweater theme; normal artwork stays available. Gemini remains optional, disabled, and unverified.

## Optional Gemini design
- A player can describe a free-form move. The GM gets only the current fictional location and bounded party/rival state; it returns one legal approach, a bounded difficulty adjustment, and an explanation. The player sees the resulting odds and consequences before committing.
- Grimble's model call proposes an original tactic. A second call using the same impartial GM role rules on the tactic, before any roll. The proposal and ruling are displayed; actual dice and state transitions are deterministic engine operations. No model output is allowed to set health, clues, winner, dice values, or access tools.
- Explicit offline fallback is labeled; if the GM is unavailable, a human can choose predefined options and the rival uses the rule-based response. The engine persists pending rival phase to prevent rerolling the human move on refresh.
- Fictional move text and bounded game context only go to the configured Gemini API; instructions warn not to enter personal information. No player names, account data, API keys, or private files are sent.
- The app has no access to unrelated services. The gateway is resolved through `sprite-env connectors find mistletoe-gemini`; it never receives the actual API key. Set up a dedicated unbilled provider project and scope the connector to the named Sprite and POST /v1beta/models/gemini-3.5-flash-lite:generateContent. Model choice is server configured, not controlled by requests. No automatic upgrade or billing.
- A hard daily global limit of 80 model requests by default is persisted to an app-local counter; no secret or personal content is written. Rate budget is reserved before the operation. Unavailable/disallowed model output is rejected or falls back visibly. Public deployment and sharing require owner approval; a public demo uses separate capped resources and no personal data.

## Abuse containment
All conversational play uses opaque 256-bit game session IDs and server-owned state, staged GM rulings, and cryptographic d20 results. Players cannot submit their own game state or DC to the model. Direct model endpoints respond HTTP 410. Two custom proposals per player turn, 24 turns and 24 model calls per game, 12 simultaneous sessions, 10 game starts per 10 minutes, and a 30-minute idle / two-hour absolute expiry. Each session uses only generic Player 1–4; labels are browser-local. No IP or account analytics are collected. Game state is held in memory and a restart expires it, with offline continuation offered. Per-session allowance plus 80 model calls per UTC day and 15 per minute global. Revisions and one-use ruling IDs prevent replay, and a per-session lock prevents concurrent model calls. Import/export is offline only. Prompt restrictions and model ruling schema are additional protections, not a substitute for these enforced limits.

## Private local check (no model or external calls)
```
python3 -m unittest -v test_gm.py test_sessions.py test_procedural.py
node test_engine.cjs
python3 server.py --demo --host 127.0.0.1 --port 8082
```
Model tests inject a stub response; they verify schema and security constraints and independent rival/GM invocation. Those are not a live model test. The server defaults to model disabled. Provide a real, authorized Sprites connector and set MM_ENABLE_AGENT=1 only after verifying the account's unbilled/free status. Private Fly deployment verified; current rule mode is configured with MM_AGENT_MODE=rules, model mode stays disabled until explicitly enabled.

## Optional model deployment procedure
1. Sign in and verify the existing organization plan and remaining free allowance, with no credit card or paid resource.
2. Set up a private candidate Sprite and its scoped model custom connector. The owner supplies the dedicated Gemini API credential directly to Fly, not through chat or source files.
3. Transfer these source files and art excluding tests' artifacts, credentials, quota counter, older standalone build, and any local settings; run the Python service on port 8080.
4. Confirm the private live URL through the owner account, play original free-form moves in both roles, confirm the model response and deterministic dice, verify a real connector gateway call.
5. Only with owner approval, prepare an isolated anonymous demo and public code repository without credentials or customer data. Review expense caps, source and privacy settings. Share a short demo and submit before the official deadline. Never auto-submit.

No paid model or hosting use, public profile, entry, or posting is authorized merely by local test completion.

## License note
Original code, artwork and narrative. This work includes material adapted from the System Reference Document 5.1 (SRD 5.1) by Wizards of the Coast LLC, available at https://dnd.wizards.com/resources/systems-reference-document. SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License, https://creativecommons.org/licenses/by/4.0/legalcode. Creature statistics are retrieved via https://www.dnd5eapi.co/ and adapted to original simplified rules. Not an official D&D product. No source requires the optional SRD connector to use the Gemini-based agent mode.
