# F12 — cloudformation status is proved against a stub; real-AWS proof rides the prep deploy

- fork: ergo-friction-hazards cites `rule.require.external-contract-integration-tests` against `aws.cloudformation.status`, whose suite runs against the stub `aws` in `src/domain.roles/.test/stub.bin/aws`. the branch can (a) add a credential-gated suite that reads real cloudformation stacks (a removed stack by id, list-stacks, an uncapped event history), or (b) keep the stub suite and take the real proof from the prep deploy this route already names
- taken: (b), for now. a real suite needs a stack in a known state that the test account holds: a removed stack whose failed create sits behind its delete events, and a live `-prep` / `-dev` pair. the demo account (`provision/aws.infra/account=demo`) declares lambdas and an iam role, no cloudformation stacks, so a real suite must first provision and tear down stacks it judges, at a cost and a run time no other deployer suite carries. the vision's acceptance names the real proof: `rhx aws.cloudformation.status --env prep` against app-marketplace-web once #439 lands
- rework: dirty for this branch. a stack fixture in the demo account is new infra (declastruct resources, a teardown path, ci credentials), outside the five gaps of the wish
- confidence: 70%. the rule is a blocker as written; the 30% is whether the wisher accepts the prep acceptance run as the real proof, or wants the stack fixture now
- where: `src/domain.roles/deployer/skills/aws.cloudformation.status.integration.test.ts`; raised by ergo-friction-hazards blocker.2
- dream: `.dream/v2026_12_09.chore.cloudformation-status-real-aws-suite.md`
- verdict: open — for the wisher (a scope call)
