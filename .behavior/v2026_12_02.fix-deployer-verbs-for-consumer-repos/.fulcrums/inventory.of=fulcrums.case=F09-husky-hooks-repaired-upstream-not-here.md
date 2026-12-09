# F09 — the `.husky` hooks are repaired upstream, not here

- fork: peer reviewers flag defects in `.husky/check.lockfile.sh` (a failhide on the reflog diff), `.husky/check.secrets.sh` + `.husky/check.timestamps.sh` (inline line-number parse), and `.husky/check.yalc.sh` (inline regex). this branch can (a) edit the hooks in place, or (b) leave them as the practice ships them and reseed the fix to `declapract-typescript-ehmpathy`
- taken: (b). the hooks entered this branch only through the practice bump `5111c32` (declapract-typescript-ehmpathy 0.51.2), and each is byte-identical to `node_modules/declapract-typescript-ehmpathy/dist/practices/husky/best-practice/.husky/`. a local edit forks a declared file: the next `declapract apply` reverts it, and every other repo on the practice keeps the defect
- rework: clean. if the wisher wants the local patch, it is an edit to four files no deployer verb reads
- confidence: 92%. the 8% is whether a reviewer-visible defect should ride along locally until the practice ships the fix
- where: `.husky/check.lockfile.sh:14`, `.husky/check.secrets.sh:76`, `.husky/check.timestamps.sh:186`, `.husky/check.yalc.sh:57`; raised by mech-failhides blocker.1, mech-decode-friction nitpick.2 + nitpick.3
- dream: `.dream/v2026_12_09.reseed.husky-hooks-failhide-and-decode-friction.md`
- verdict: open — for the council
