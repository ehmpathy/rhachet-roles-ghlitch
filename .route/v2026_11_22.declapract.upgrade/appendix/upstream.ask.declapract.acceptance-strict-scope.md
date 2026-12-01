## .what

`tests-node` `jest.acceptance.prepare.ts` calls `useKeyrack({ env: access, mode: 'strict' })`. a bulk strict source demands every key of every manifest the consumer's `.agent/keyrack.yml` `extends` — role-tool keys included. no suite reads them, and no test is owed a live-brain key.

seen in ehmpathy/rhachet-roles-ghlitch after the 0.50.0 upgrade: all 5 acceptance suites halt in globalSetup on `ehmpathy.test.OPENROUTER_API_KEY`, which the mechanic role manifest declares under `env.test`. a `grepsafe` over `src` + both acceptance jest files finds 0 reads of it.

the pre-0.50 `jest.acceptance.env.ts` sourced `lenient`, so the gap was hidden; strict surfaced it as a hard halt.

## .ask

scope strict to the keys the repo declares itself:

1. bulk `useKeyrack({ env: access, mode: 'lenient' })` — injects what is granted from every manifest
2. then, for each key in the consumer's own `.agent/keyrack.yml` `env.all` + `env.<access>` (`extends` ignored), `keyrack.source({ env, owner, key, mode: 'strict' })`

the `key`-scoped source already exists in `rhachet/keyrack` (`sourceAllKeysIntoEnv({ key })`).

the practice pins today's shape in its own clamp: `src/practices/tests-node/livedb-wake-prepare.declapract.integration.test.ts` asserts `expect(setupContents).toContain("mode: 'strict'")`. that `then` must move to the new shape (lenient bulk + a per-declared-key strict source). `tests-expo` carries no `useKeyrack` strict call (`gh search code ... useKeyrack strict`), so the fix is `tests-node` only.

## .reference impl

rhachet-roles-ghlitch carries it as a bridge: `src/.test/asKeyrackDeclaredKeys.ts` (pure parse, unit-tested) + `src/.test/useKeyrackDeclaredKeys.ts`, called from `jest.acceptance.prepare.ts`. proved: acceptance green (56 passed); a probe key declared in `env.test` and absent from the vault still halts with the fix named.
