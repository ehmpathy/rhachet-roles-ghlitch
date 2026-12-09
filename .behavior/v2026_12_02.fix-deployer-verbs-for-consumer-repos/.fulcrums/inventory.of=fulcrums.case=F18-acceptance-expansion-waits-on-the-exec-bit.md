# F18 — the acceptance expansion waits on the exec bit

- fork: enroll-impl-behavior-intent (i005 nits 4–6) asks the acceptance suite to add a credential-free `deploy --env prep` belay, a `provision.database --env prod --mode apply` gate case, and consumer-view snapshots. the branch can (a) write them now, or (b) catch them in a dream and write them once the suite can run
- taken: (b). the acceptance suite builds the package first, and the build refuses `provision.terraform.operations.sh` until its exec bit is set — an act only the commander may take. a case written now cannot be run, so it would ship unverified, and an unverified test is the false confidence `philosophy.verification-strictness` forbids. the integration suites already prove each belay these cases would cover (deploy case11/case13, provision.database gate cases); the acceptance cases add the consumer-install view, which waits on the bit
- rework: clean. three `given` blocks in `src/blackbox/deployer.verbs.acceptance.test.ts` plus a `package.json` fixture, no prod code change
- confidence: 85%
- where: `src/blackbox/deployer.verbs.acceptance.test.ts`; dream `dreams/v2026_12_09.chore.deployer-acceptance-expansion.md`; raised by enroll-impl-behavior-intent nits 4–6, i005
- verdict: resolved by the work — the director set the bit (c3e4923); the deploy and provision.database cases landed as `[t4]` and `[t5]` with snapshots, and the suite passes locally
