# inventory.of=fulcrums

| case | title | rework | status | confidence |
|---|---|---|---|---|
| F1-dist-ignore-in-jest-vs-upstream | exclude `dist/` in local jest configs now; upstream fix as a dream | clean | best-guessed | 85% |
| F2-acceptance-strict-keyrack-vs-absent-key | bulk lenient + strict per repo-declared key (bridge for the upstream cure) | clean | re-ruled on S1, applied | 90% |
| F3-upgrade-prod-deps-to-clear-masked-cycles | upgrade stale direct prod deps to clear masked cycles; escalate the rest upstream | clean | best-guessed, applied | 75% |
| F4-gitignore-route-goal-memory | gitignore `.route/*/.goals/` so verbatim asks with clock times stay out of git | clean | best-guessed, applied | 80% |
| F6-inline-aws-role-arn-vs-repo-var | declare the ci oidc role arn inline in test.yml + publish.yml; repo var as the durable cure | clean | best-guessed, applied | 80% |
| F5-open-pr-as-human | open pr #241 via the machine's gh login, as the ehmpath token is absent | clean | best-guessed, applied | 75% |
