# F11 — test fixture builders keep their optional inputs

- fork: arch-hazards-behavior cites `rule.forbid.undefined-inputs` against `setupRepo` (`nvmrc?`, `declares?`, `git?`) and `runDeployWithStubs` (`env?`, `withoutFnm?`) in the deploy suite, and `setupRepo` (`envFixture?`) in the terraform suite. the branch can (a) require each field and pass explicit `null` sentinels at every call, or (b) keep the optional fields
- taken: (b). the rule scopes itself to the `input` of an internal domain contract, where an omitted field hides a forgotten decision in prod code. these are test fixture builders: each optional field states a scene variant (no `.nvmrc`, the default `deploy:dev` table, a git repo), and its default is the common scene every case before it shares. a required `null` at each of ~40 call sites would add noise to every scene and protect no prod path. `declares` already offers `'absent'` where an omission must be explicit
- rework: clean. a mechanical change of fixture signatures and call sites in two test files
- confidence: 80%. the 20% is whether the repo holds test fixtures to the prod input contract
- where: `src/domain.roles/deployer/skills/deploy.integration.test.ts` (`setupRepo`, `runDeployWithStubs`), `src/domain.roles/deployer/skills/provision.terraform.integration.test.ts` (`setupRepo`); raised by arch-hazards-behavior nitpick.2
- verdict: open — for the council
