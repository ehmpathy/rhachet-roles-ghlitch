# F14 — the deployer belay, credential, and read operations stay per skill this round

- fork: enroll-impl-arch-defects (i004 items 5, 8, 9, and the `$AWS_ERR_FILE` note) asks for shared `_.belay.sh` / `_.credentials.sh` libraries across the deployer skills, a status read that returns structured views with one halt site, and one terraform read in place of two passes. the branch can (a) extract them now, or (b) keep each verb's operations local, fix the local smells, and catch the extraction as a dream
- taken: (b). the extraction reshapes about six skills the wish never named, which turns a five-gap repair into a cross-skill refactor under review; the right seam is proved by its second and third consumers (rule.prefer.wet-over-dry), and only `deploy` and `provision.terraform` grew new belays here. the local smells are fixed: the leaked `name` loop variable, the hardcoded `PREP_CANDIDATES[0]` / `[1]` (now a loop), the twice-called node verdict (now computed once). the full shape is caught in `.dream/v2026_12_09.chore.deployer-shared-skill-libraries.md`
- rework: clean. each extraction is a new sourced file plus call-site swaps; no contract or render changes
- confidence: 75%. the 25% is whether the council wants the extraction to ride this PR, since the reviewer counts ~150 lines it would remove
- where: `deploy.sh`, `provision.terraform.sh`, `aws.cloudformation.status.sh`, `provision.terraform.operations.sh`; raised by enroll-impl-arch-defects, i004
- verdict: open — for the council
