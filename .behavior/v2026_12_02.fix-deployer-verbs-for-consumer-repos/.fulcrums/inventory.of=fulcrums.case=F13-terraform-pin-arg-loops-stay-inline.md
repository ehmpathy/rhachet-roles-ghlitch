# F13 — the terraform pin-arg read loops stay inline in the orchestrator

- fork: mech-decode-friction (i003 nitpick.1) asks that the two `while IFS= read -r … done <<<` loops in `provision.terraform.sh`, which turn the newline output of `get_all_terraform_root_constraints` / `get_all_terraform_root_constraint_files` into `pin=` / `file=` named-arg arrays, move into named transformers. the branch can (a) move them, or (b) keep the two loops inline under their paragraph comment
- taken: (b). a bash function cannot hand an array back to its caller except through `eval` or a global, and `mapfile` (the one-statement read) is absent from the bash 3.2 a macos host ships, which the comment above the loops already names. the one-statement alternative, `IFS=$'\n' read -r -d '' -a`, exits 1 at end of input, so it needs a `|| true` that `rule.forbid.failhide` forbids. each extant path to a transformer trades the decode friction for an `eval`, a hidden global, or a swallowed exit; the 3-line loop is the least of these
- rework: clean. if the council prefers a global-array setter, it is one function in `provision.terraform.operations.sh` and two call sites
- confidence: 75%. the 25% is whether the council holds bash 3.2 portability below the narrative rule
- where: `src/domain.roles/deployer/skills/provision.terraform.sh` (the `TF_PIN_ARGS` and `TF_FILE_ARGS` loops); raised by mech-decode-friction nitpick.1, i003
- verdict: open — for the council
