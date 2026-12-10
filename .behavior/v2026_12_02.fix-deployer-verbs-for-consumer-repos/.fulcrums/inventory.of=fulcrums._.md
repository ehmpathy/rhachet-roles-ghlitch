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
| F09-husky-hooks-repaired-upstream-not-here | the `.husky` hooks are repaired upstream in declapract, not here | clean | disputed | 92% |
| F10-terraform-pin-operations-as-one-sourced-library | the terraform pin operations live in one sourced library | clean | disputed | 85% |
| F11-test-fixture-builders-keep-optional-inputs | test fixture builders keep their optional inputs | clean | disputed | 80% |
| F12-cloudformation-status-proved-against-a-stub | cloudformation status is proved against a stub; real-AWS proof rides the prep deploy | dirty | disputed | 70% |
| F13-terraform-pin-arg-loops-stay-inline | the terraform pin-arg read loops stay inline (bash 3.2 has no mapfile) | clean | disputed | 75% |
| F14-deployer-operations-stay-per-skill-this-round | the deployer belay, credential, and read operations stay per skill this round | clean | disputed | 75% |
| F15-nvmrc-honored-by-deploy-alone | the `.nvmrc` node is honored by `deploy` alone this round | clean | disputed | 80% |
| F16-git-stage-del-and-practs-bump-ride-this-branch | the `git.stage.del` repair and the practs bump ride this branch | clean | disputed | 70% |
| F17-status-exit-grades-the-read-not-the-stack | status exit code grades the read, not the stack | clean | disputed | 85% |
| F18-acceptance-expansion-waits-on-the-exec-bit | the acceptance expansion waits on the exec bit | clean | resolved, cases landed | 85% |
| F19-multi-event-status-snapshot-rides-the-root-cause-render | the multi-event status snapshot rides the root-cause-first render | clean | disputed | 75% |
| F20-redteam-live-push-opt-in-held | the redteam live-push acceptance case stays an opt-in | clean | open, human call | 80% |
| F21-real-terraform-pin-check-rides-the-practice-workflow | a real-terraform cross-check of the pin parser waits on declapract's workflow to install terraform | clean | disputed | 80% |
| F22-event-time-of-day-masked-under-check-timestamps | the status event time of day masks under `check.timestamps`; date and order stay pinned | clean | disputed | 80% |
| F23-ghlitch-render-convention-sweep-rides-its-own-wish | the repo-wide belay-header and gate-render sweep rides its own wish | clean | disputed | 75% |
| F24-acceptance-proves-the-dist-layout-integration-proves-the-paths | acceptance proves the dist layout; each positive path is proved in integration | clean | disputed | 70% |
| F25-status-and-rollback-belay-names-its-fix | the status and rollback env-required belay names its valid values (two l3 lanes demand opposites) | clean | disputed | 85% |
| F26-render-polish-a-peer-lane-asked-for-rides-this-branch | help `.what` and examples, the `status reason:` label, and two help/belay rewords ride this branch (two l3 lanes demand opposites) | clean | disputed | 85% |