# F03 — a removed stack's events are read in full, not capped at 50

- fork: keep `--max-items 50` (as the #441 patch did) or drop the cap for a removed stack
- taken: drop the cap for a removed stack only; a live stack keeps 50
- why: a rolled-back create appends its rollback + delete events after the `CREATE_FAILED`; a stack with many resources can push the cause out of the latest 50. a removed stack's history is final and bounded
- rework: clean — one flag on one call
- confidence 85%: the #441 case read fine at 50; the overflow is reasoned, not observed
- where: `1.vision.yield.md` `.evaluation`
- verdict: open
