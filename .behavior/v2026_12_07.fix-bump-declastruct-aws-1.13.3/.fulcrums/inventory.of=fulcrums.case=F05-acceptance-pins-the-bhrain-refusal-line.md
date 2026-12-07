# F05 — the redteam acceptance test pins the full text of bhrain's refusal

- **fork**: the F01 role bumps took bhrain to 0.45.0, whose `route.bind.set` appends a hint to its protected-branch refusal. the redteam acceptance test pinned the old full line and failed in ci. three ways out: (a) update the assertion and snapshot to the new full line, (b) loosen the assertion to the stable head of the line, so a later text change cannot break it, (c) pin bhrain back to 0.44.1 and drop that part of F01
- **taken**: (a). the test is the blackbox check that the redteam skill relays the real bind's refusal word for word. a loosened line would pass even if the relay dropped or changed the hint, so it would stop to catch the one defect it exists for. (c) undoes F01 and trades a test edit for a version lag
- **rework**: clean — change one assertion line and re-record one snapshot line, or revert the bhrain pin and the lockfile
- **confidence**: 80% — (a) couples this test to bhrain's exact text, so it will break again when that text changes, and the commander may prefer (b) and accept the weaker check. the vision predicted no test fallout from F01, so this call was made at execution
- **where**: `src/blackbox/security.habitat.redteam.acceptance.test.ts:305-307` and its snapshot, case3
- **verdict**: open
