# F4 — gitignore route goal memory

## .the fork

the achiever role writes each ask verbatim into `$route/.goals/asks.inventory.jsonl`. an ask held a deadline clock, and the new `check.timestamps` pre-commit hook refuses any tracked file with a clock. the goal guard forbids a direct edit of `.goals/`.

- A: track `.goals/`, mask the clock → not permitted (guarded; a mask would also break the entry's content hash)
- B: gitignore `.route/*/.goals/` → goal memory stays local
- C: halt for a human

## .taken, why

B. main tracks no `.goals/` file in any route, so no prior history is lost; the memory still works locally. verbatim asks are also a privacy surface the hook exists to guard.

## .rework, why

clean: drop one `.gitignore` line and stage the dir. no caller leans on it.

## .confidence, why low

80%. the achiever may intend goal memory to travel with the route; that intent is not stated anywhere this repo can read.

## .where

`.gitignore` (tail). upstream conflict caught as dream `v2026_12_01.reseed.achiever-goals-vs-check-timestamps`.

## .verdict

open.
