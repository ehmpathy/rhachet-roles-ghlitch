# F06 — the root's terraform pin is read from `required_version`

- fork: a root can pin its terraform in `required_version` (in its `.tf` files) or in `.terraform-version` (a tfenv file). the verb could read either, or both
- taken: `required_version`, every constraint across the root's `.tf` files; a belay where PATH `terraform` is not admitted. no `.terraform-version` read
- why: `required_version` is tracked in every consumer root read (app-marketplace-web#439 prep/prod/test, `>= 1.7`); no consumer tracks a `.terraform-version`. the stale pin that misled app-marketplace-web lived on a host, which is exactly what the check must catch, not trust
- rework: clean — the pin read is one function; `.terraform-version` as a second source would be additive
- confidence 88%: the constraint grammar (`~>` and comma sets) is parsed by the verb, not by terraform; the parser clamp carries the risk
- where: `1.vision.yield.md` `.the solution` (gap 2); `case=5`
- verdict: open
