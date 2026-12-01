# F2 — acceptance strict keyrack vs an absent key

## .the fork

`jest.acceptance.prepare.ts` sources keyrack `strict` in bulk. `ehmpathy.test.OPENROUTER_API_KEY` (the extended mechanic manifest's `env.test`; same at v1.41.0) is absent in the ehmpath vault, so local acceptance halts before a test runs.

the key is not owed and will not be filled (seed S1): no test gets a live-brain key, no suite reads it, and the strict-over-every-manifest demand is a practice defect whose cure belongs to ehmpathy/declapract-typescript-ehmpathy.

- a. a human fills the key for `test` — ruled out (S1)
- b. bulk `lenient` locally — clears the halt, but drops fail-fast for keys the repo itself needs
- c. drop the mechanic manifest from `extends` — removes keys the mechanic role needs; `rhachet init --keys` re-adds it
- d. bulk `lenient` + `strict` per key the repo's own `.agent/keyrack.yml` declares (`env.all` + `env.<access>`) — the shape of the upstream cure, carried locally as a bridge

## .taken, why

d. it ends the halt on role-tool keys and keeps fail-fast where a suite could need a key. it matches the cure dispatched upstream, so when the practice ships it, the next upgrade's prepare file replaces this bridge with the same behavior.

## .rework

clean. one call swap in `jest.acceptance.prepare.ts` + two small `src/.test` files; a revert is two lines.

## .confidence, why

90%. proved both ways: acceptance green (5 suites, 56 passed, 1 pre-extant `runIf` live-push skip); a probe key declared in `env.test` and absent from the vault halts with the fix named. residual: the next `declapract.upgrade` before the upstream cure lands would restore the bulk strict call and re-halt — loud, not silent.

## .where

`jest.acceptance.prepare.ts`, `src/.test/asKeyrackDeclaredKeys.ts` (+ `.test.ts`), `src/.test/useKeyrackDeclaredKeys.ts`. upstream: queued `ehmpathy/declapract-typescript-ehmpathy` (`appendix/upstream.ask.declapract.acceptance-strict-scope.md`)

## .verdict

re-ruled by the driver on seed S1, per the wisher's grant of the call: d.
