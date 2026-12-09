# F04 — no prep command declared → belay exit 2

- fork: the #41 patch falls back to `deploy:dev` when `deploy:prep` is absent, so a repo with neither still fails at `ERR_PNPM_NO_SCRIPT`. alternative: check both and belay before credentials are read
- taken: belay exit 2, name both candidates and the fix (rule.forbid.fallbacks, rule.require.failfast-on-omitted-input)
- why: the caller learns the cause in the verb's own words, before an sso export
- rework: clean — one guard paragraph
- confidence 90%: the exact belay text may want the ergonomist's eye
- where: `1.vision.experience.case=2.deploy-runs-declared-prep-command.md`
- verdict: open
