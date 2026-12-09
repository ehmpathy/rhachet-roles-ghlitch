# S3 — the commander's review: credentials only via keyrack

## .said

> isnt it only ever via keyrack? so why would you misguide to aws sso login? forbid raw aws cli actions, always via keyrack

## .settled

- credentials reach a skill only via keyrack; the fix a skill prints is `rhx keyrack unlock ...`, never `aws sso login` nor any raw aws cli act
- every hint, error text, brief, and doc in the pr that names a raw aws act is rewritten to the keyrack path
- a test fails if a verb prints a raw aws command as the fix

## .landed

| settled | landed in |
|---|---|
| keyrack-only fix text | the credential hints of `deploy`, `provision.terraform`, `aws.cloudformation.status`, `aws.cloudformation.rollback`, and the observer and operator verbs; `im_a.ghlitch_cat.md`; `src/.test/useKeyrack.ts`; `rule.forbid.declastruct-provider-assumptions.md` |
| the rule | `.agent/repo=.this/role=any/briefs/rule.forbid.raw-aws-cli-fixes.md` |
| the test | `src/domain.roles/deployer/skills/credentials.via-keyrack.integration.test.ts` |
