# F16 — the `git.stage.del` repair and the practs bump ride this branch

- fork: enroll-impl-arch-defects (i004 item 10) names scope leaks: `git.stage.del.sh` with its test and snapshot, the husky hooks, the `package.json` bump, and the `settings.of.repo.json` diff. the branch can (a) split them into their own PRs, or (b) keep them here, each recorded
- taken: (b). each arrived as a precondition of this route, not as drift: the declapract bump is what `npm ci` and the hooks of this branch run on (F09 keeps the hook repair upstream), and `git.stage.del` was repaired and clamped because an l1 reviewer of this very stone raised its failhide in round 1. a split now would land one PR whose only purpose is to unblock the other, and re-run every review on both
- rework: clean. a split is a cherry-pick of the named files into a second branch; no code depends across the seam
- confidence: 70%. the 30% is the commander's taste for one-concern PRs
- where: `.agent/repo=.this/role=any/skills/git.stage.del.sh`, `package.json`, `.husky/`, the actor settings; raised by enroll-impl-arch-defects item 10, i004
- verdict: open — for the commander
