# F08 — a removed `-dev` renders beside a live `-prep`

- fork: once a repo renames its prep stage from `dev` to `prep` (app-marketplace-web#439) and deletes the old `-dev` stack, `--env prep` status can (a) render both, the dead `-dev` as `DELETE_COMPLETE` with its old failed events, or (b) skip a removed `-dev` whenever a live `-prep` is known, while a removed stack with no live peer still renders (gap 3's failed-create read)
- taken: (a). it is what F07 and the approved vision prescribe (`1.vision.yield.md:83`: both known → both render), and a change mid-stone would re-decide a settled fulcrum
- rework: clean. one condition in the probe loop of `aws.cloudformation.status.sh`, one clamp case in [case11]; no caller parses the render
- confidence: 70%. (a) shows a reader a dead stack's history beside the live one, which can read as a live failure; (b) hides a stack cloudformation still answers for, which a debugger of the rename itself might want. no consumer has hit either yet
- where: `src/domain.roles/deployer/skills/aws.cloudformation.status.sh`, the `--env prep` probe loop; found in `review/self/for.5.1.execution.from_vision._.has-pruned-backcompat.md`
- verdict: open — for the wisher
