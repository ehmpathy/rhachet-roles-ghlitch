# F06: no test in the ssm suite calls real ssm

## the fork

peer r3 (5.3) states that `rule.require.external-contract-integration-tests` wants at least one integration test per external contract that calls the real service, and that `aws.ssm.param.check.integration.test.ts` fakes `aws` in every case that touches ssm ([case5]–[case9]).

- A. add a real-ssm case in this pr, on a param this suite creates and deletes
- B. add a real-ssm case on a param another repo owns (`/declastruct-demo/log-level`)
- C. leave the suite on the stub, record the real-call proof run by hand, and catch a dream for an owned fixture param

## taken

C.
- the stub gap is not new: [case5]–[case8] predate #252, and the stub is shared test infra with zero drift from origin/main
- A needs `ssm:PutParameter` and `DeleteParameter` in the `test` account for a path this repo owns, and a cleanup that survives a killed run; whether the test role may write there is unknown, and a write path in the suite of a read-only skill is new risk for a live-fire pr
- B couples this suite to another repo's provision: the s3 tests name an owned bucket for this reason (`rhachet-roles-ghlitch-test`), so a vanished param would turn this suite red for a cause it does not own
- the real-service proof exists, run by hand against the `test` account in 5.3 review 6: `config.test.json` with `$.at(aws::param/declastruct-demo/log-level)` printed `✅ /declastruct-demo/log-level`, and real ssm answered the slashed name. the `appendix/runthrough/` configs keep the repro

## rework

clean: one `given` that findserts an owned param, runs `--from`, and deletes it. the dream carries the shape.

## confidence

75%: the proof is real but it is a paste, not a test; the rule's text is on the reviewer's side.

## where

`src/domain.roles/observer/skills/aws.ssm.param.check.integration.test.ts`, [case5]–[case9]
