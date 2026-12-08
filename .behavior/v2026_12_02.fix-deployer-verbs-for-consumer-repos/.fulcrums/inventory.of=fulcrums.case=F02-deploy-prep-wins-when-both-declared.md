# F02 — `deploy:prep` wins over `deploy:dev` when both are declared

- fork: a repo mid-migration could declare both. run `deploy:prep`, run `deploy:dev`, or belay on ambiguity
- taken: `deploy:prep`, the current practice name (same order as svc-app-usage-events#41)
- why: the upgraded practice is the direction every repo moves; a belay would block a repo that kept an alias on purpose
- rework: clean — one line
- confidence 90%: no repo seen declares both, so the case is hypothetical
- where: `1.vision.yield.md` `.evaluation`
- verdict: open
