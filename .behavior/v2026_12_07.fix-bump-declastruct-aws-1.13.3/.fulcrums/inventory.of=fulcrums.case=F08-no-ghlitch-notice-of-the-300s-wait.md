# F08 — name the 300s wait and the two ssm reads in the skill header and help, and print no runtime notice

- **fork**: a cold wake can take 150s or more, and the bound is 300s. a caller with a shorter limit (a 120s agent tool timeout, a CI step) kills the run mid-wake. ghlitch could print a one-line notice before the frame, name the wait in the header and help only, or leave the wait to the dependency's output
- **taken**: name it in the header and help of `use.vpc.tunnel.sh`, with the two ssm reads every open now needs and the order of release (grant the reads first). a header and help line adds no output at runtime and needs no new test beyond the help snapshot. no runtime notice: it is new ghlitch output with its own test, and the dependency's poll lines show the wait is live
- **rework**: clean — a one-line notice in `use.vpc.tunnel.sh` before the declastruct frame, with a test
- **confidence**: 78% — the header carries the facts to a reader of the skill, and the commander may still want the notice at runtime
- **where**: `src/domain.roles/operator/skills/use.vpc.tunnel.sh`
- **verdict**: open
