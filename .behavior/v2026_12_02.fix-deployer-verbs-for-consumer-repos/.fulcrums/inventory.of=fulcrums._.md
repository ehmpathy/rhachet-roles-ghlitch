# inventory.of=fulcrums

| case | title | rework | status | confidence |
|---|---|---|---|---|
| F01-partial-nvmrc-matched-at-segment-boundary | a partial `.nvmrc` is satisfied by a host node at a segment boundary | clean | best-guessed | 85% |
| F02-deploy-prep-wins-when-both-declared | `deploy:prep` wins over `deploy:dev` when both are declared | clean | best-guessed | 90% |
| F03-removed-stack-reads-full-event-history | a removed stack's events are read in full, not capped at 50 | clean | best-guessed | 85% |
| F04-neither-prep-command-belays | no prep command declared → belay exit 2 | clean | best-guessed | 90% |
| F05-npm-stage-in-scope-of-gap-1 | the npm stage copy ships with gap 1 | clean | overruled (cut) | — |
| F06-terraform-pin-from-required-version | the root's terraform pin is read from `required_version` | clean | best-guessed | 88% |
| F07-prep-stage-read-from-the-stacks-the-repo-deployed | `--env prep` status reads each of `-prep`, `-dev` that cloudformation knows | clean | best-guessed | 80% |
| F08-removed-dev-beside-live-prep-still-renders | a removed `-dev` renders beside a live `-prep` | clean | best-guessed | 70% |
