# F1 — dist ignore in jest vs upstream

## .the fork

the upgrade widened jest testMatch to the whole repo, so the `dist/` copies of skill tests run. three places could fix it:

- a. local jest configs: add `/dist/` to `testPathIgnorePatterns` + `modulePathIgnorePatterns`
- b. local `build:complete:dist`: exclude `**/*.test.ts` from the rsync, so no test ships to `dist/` (also shrinks the npm package)
- c. upstream in declapract-typescript-ehmpathy: either a or b in the practice, so every roles repo inherits it

## .taken, why

a now, c as a dream. a is the minimal edit that restores the pre-upgrade contract ("tests live in src"), and mirrors the extant `/.agent/` ignore beside it. b touches a long practice-owned package.json command, ships a different package, and widens the diff.

## .rework

clean. three one-line edits in three config files; a revert or a swap to b touches no caller.

## .confidence, why low

85%. the practice enforces exact file contents, so the next `declapract.upgrade` reverts a. the true fix is c, which this route cannot make. b may be the better upstream choice (no test in the published package); that call belongs to the practice owner.

## .where

`jest.unit.config.ts`, `jest.integration.config.ts`, `jest.acceptance.config.ts`. dream: `.dream/v2026_11_22.reseed.declapract-jest-ignore-dist.md`
