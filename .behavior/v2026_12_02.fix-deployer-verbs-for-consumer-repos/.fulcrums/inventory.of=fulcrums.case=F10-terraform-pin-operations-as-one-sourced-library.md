# F10 — the terraform pin operations live in one sourced library

- fork: `provision.terraform.operations.sh` holds every operation of the root-pin check (constraint reads, version order, the `~>` upper bound, clause and pin verdicts, labels). three reviewers cite `rule.require.single-responsibility`. the branch can (a) split each operation into its own file, or (b) keep one sourced `.operations.sh` library per skill
- taken: (b). a sourced `<skill>.operations.sh` library is this repo's paved shape for bash: `uses._.operations.sh` (deployer) and the mechanic's `git.commit.operations.sh`, `git.release.operations.sh`, `set.package.operations.sh` each hold many functions for one skill. single-responsibility binds a typescript module that exports one procedure; a bash skill has no import graph, so a split into many files would add a `source` line per operation and no seam a caller could use. the library carries one responsibility — judge a root's terraform pin — and its header names each operation and its guarantee
- rework: clean. a split is a move of functions into peer files plus `source` lines in the skill and its test; no caller reads the file name
- confidence: 85%. the 15% is whether the repo wants bash held to the one-procedure-per-file rule
- where: `src/domain.roles/deployer/skills/provision.terraform.operations.sh`; raised by arch-opport-decomposition nitpick.2, arch-smell-scopeleaks nitpick.1, arch-hazards-behavior nitpick.1
- verdict: open — for the council
