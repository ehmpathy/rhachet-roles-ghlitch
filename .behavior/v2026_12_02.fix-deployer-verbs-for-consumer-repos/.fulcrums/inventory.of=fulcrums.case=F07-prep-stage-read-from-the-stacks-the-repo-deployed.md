# F07 — the prep stage is read from the stacks the repo deployed

- fork: `aws.cloudformation.status --env prep` must find the stack of the stage the repo declares. the verb could (a) parse the stage out of the repo's `package.json` deploy commands, (b) take a new `--stage` flag, or (c) probe the stage names a prep deploy can carry — `${service}-prep`, then `${service}-dev` — and read each cloudformation knows, live or removed
- taken: (c). one `list-stacks` call classifies both names; each known stack renders as its own tree, `-prep` first; neither known → exit 1, both names in the error, hint `--stack`. `--env prod` stays `${service}-prod`; `--stack` still overrides
- why: every consumer declares its prep stage in shell, never as data — app-marketplace-web#439 `SLS_STAGE="${ACCESS}"` (→ `prep`); svc-jobs a ternary prep → `dev` plus a second `sls deploy --stage prep` (→ both); svc-app-usage-events `STAGE=dev` (→ `dev`). a parse of that shell is unsound, and a `--stage` flag asks the crew for what the verb can find. the stacks cloudformation holds are what the repo's declaration produced
- rework: clean — the stack-name pick is one function; (a) or (b) would swap its body
- confidence 80%: the probe reads deploy history, not the current declaration, so a repo mid-rename (both `-dev` from before and `-prep` from after) shows both trees; that reads as honest, but a shepherd may prefer a single answer
- where: `1.vision.yield.md` `.the solution` (gap 3); `case=3` [t4]–[t6]; dimensions D9
- verdict: open
