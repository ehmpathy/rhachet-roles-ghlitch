# fulcrums — v2026_12_07.fix-ssm-param-check-from-slash

| case | title | rework | status | confidence |
|---|---|---|---|---|
| F01 | base onto origin/main: how, given the live `.claude` symlink | clean | ruled by director: ship after 241 merges, then rebase | 100% |
| F02 | sort derived names under `LC_ALL=C` | clean | taken | 95% |
| F03 | peer concerns on pr 241 code are out of scope for #252 | clean | ruled by director: dispute | 95% |
| F04 | redteam `runIf(REDTEAM_LIVE_PUSH)` is an opt-in, not a skip | clean | taken: leave it | 90% |
| F05 | one redteam acceptance test red from local dep drift | clean | taken: leave it, CI on rebase settles | 97% |
| F06 | no test in the ssm suite calls real ssm | clean | taken: stub stays, real-call proof by hand, dream for an owned fixture | 75% |
