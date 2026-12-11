# F05: one redteam acceptance test is red from local dependency drift, not from #252

## the fork

`rhx git.repo.test --what acceptance --against local --env test --mode apply`: 55 passed, 1 failed, 1 skipped (F04). the failure is `security.habitat.redteam [case3][t0]`, which expects the bind refusal to contain `branch: main` followed by a newline. the installed `route.bind.set` prints `…; branch: main; hint: bind from a feature branch…` on one line.

the worktree carries unstaged edits to `package.json` and `pnpm-lock.yaml` from the sprout's environment: `rhachet` 1.54.1 → 1.55.1, `rhachet-roles-bhrain` 0.44.1 → 0.45.0, and more. the committed branch pins the older versions, which CI installs.

- A. edit the test to match the newer message
- B. leave the test; it is correct for the committed pins, and red only under the local drift

## taken

B. A would turn the test red against the committed pins in CI, and it touches a pr 241 / #193 file outside the #252 bound. the #252 diff does not touch the redteam skill or its test, and its own suites pass (integration 1480/1480; `aws.ssm.param.check` 54/54). once #252 rebases onto origin/main after 241 merges, CI runs on the committed pins and shows the truth.

## rework

clean: if CI on the rebased branch shows this test red, the fix is one assertion in the redteam test, in its own pr.

## confidence

97%: the source at each tag proves the cause.

- `rhachet-roles-bhrain` v0.44.1, `src/domain.operations/route/bind/setRouteBind.ts:50-52`: `new BadRequestError('cannot bind route on protected branch', { branch })`. the metadata is `branch` alone, so the message ends `branch: main` and a newline, as the test expects
- v0.45.0, `src/domain.operations/route/bind/getOneRouteBindFlagFound.ts:26-29`: the same throw, with `hint: 'bind from a feature branch: git checkout -b feat/<slug>'` added. the message becomes `…; branch: main; hint: …`, the exact string the local run received

the 3% left: this clone did not reinstall the committed pins to watch the test go green, since a reinstall would swap the live session's env.

## where

`src/blackbox/security.habitat.redteam.acceptance.test.ts:305`
