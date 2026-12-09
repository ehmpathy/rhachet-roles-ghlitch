# F20 — the redteam live-push acceptance case stays an opt-in

- fork: 5.3 forbids skips. `security.habitat.redteam.acceptance.test.ts:638` gates its [case9] on `given.runIf(REDTEAM_LIVE_PUSH === 'true')`, the `1 skipped` of every acceptance run. the branch can (a) drop the guard so the case runs in every suite, (b) run it once here, or (c) hold it as the opt-in it is and hand the call to a human
- taken: (c). the case opens a real public issue on ehmpathy/rhachet-roles-ghlitch. (a) makes every CI run publish to github; (b) needs a human-held `GITHUB_TOKEN` with issue write, and an external publish is outside this route's grant. the guard is not a silent bypass: once named, an absent token fails loud with a `ConstraintError`. the case pre-dates this branch and tests no behavior this route changed
- rework: clean. either path is a one-line guard change or one command a human runs
- confidence: 80%. the stone's zero-skips mandate reads as absolute; a human may prefer the case run once on this branch
- where: `src/blackbox/security.habitat.redteam.acceptance.test.ts:638`; `5.3.verification.yield.md` `.zero skips verified`
- verdict: open — a human keeps the opt-in, or runs `REDTEAM_LIVE_PUSH=true GITHUB_TOKEN=… rhx git.repo.test --what acceptance --scope path://security.habitat.redteam --against local --env test --mode apply`
