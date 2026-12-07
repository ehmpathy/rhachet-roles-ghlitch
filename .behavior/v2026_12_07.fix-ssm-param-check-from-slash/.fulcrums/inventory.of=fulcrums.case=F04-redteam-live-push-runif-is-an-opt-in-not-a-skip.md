# F04: the redteam `given.runIf(REDTEAM_LIVE_PUSH)` is an opt-in, not a skip

## the fork

5.3 forbids skips. the one gate in the suite is `src/blackbox/security.habitat.redteam.acceptance.test.ts:638`, `given.runIf(process.env.REDTEAM_LIVE_PUSH === 'true')`, around `[case9]`.

- A. remove the gate so `[case9]` always runs
- B. leave it: `[case9]` pushes a lesson live to a real upstream issue tracker, and the gate is the human's opt-in to that

## taken

B. the gate guards a public, external write, not an absent credential, so it is not a silent bypass. it predates #252 (#193, on origin/main), and the #252 diff does not touch that file. to remove it would make every acceptance run open real public issues.

## rework

clean: one line in a file outside this pr.

## confidence

90%: the gate is deliberate, as its given's name says; the only doubt is whether the gate's own rule wants a fail-loud form in its place.

## where

`src/blackbox/security.habitat.redteam.acceptance.test.ts:638`
