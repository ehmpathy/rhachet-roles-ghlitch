# F07 — keep the regenerated `.husky` hooks; patch the one the lock leaves open; leave the rest to the template

- **fork**: five reviewers raised points on the `.husky` hooks that the declapract upgrade regenerated (F01): a git fault and a grep fault dropped in `check.lockfile.sh`, no acceptance test or snapshot for the hook output, a shouted word, a capital at a sentence start. the options: revert the `.husky` files to the base, patch them all here, or keep them as generated
- **taken**: keep the regenerated hooks, with two changes. one, `check.lockfile.sh` is the only hook the timestamp lock does not pin, so it takes a local repair (a git fault halts as a malfunction, a grep fault is read, a fresh clone still shows the reminder) and an acceptance test that pins its four branches. two, the other hooks stay as generated, since the timestamp lock halts every commit on a changed `check.timestamps.sh`, and a hook suite for them belongs with the template. the dream `v2026_12_07.reseed.declapract-lockfile-hook-swallows-git-faults.md` carries the same repair to the template
- **why not a revert**: the regenerated hooks are stronger than the base ones: the timestamp hook scans every staged file, the secrets hook reads git and grep faults as malfunctions and ranks the anthropic shape above the wider openai shape. a revert returns the weaker guards to satisfy a coverage point
- **rework**: clean — revert the `.husky` files to the base commit, or add a spawn-based suite for the other four hooks
- **confidence**: 70% — two lanes kept the coverage point after the first answer, and the commander may prefer either rework
- **where**: `.husky/*`, `src/blackbox/husky.check.lockfile.acceptance.test.ts`
- **verdict**: open
