# rule.forbid.raw-aws-cli-fixes

## severity: blocker

credentials reach a skill only via keyrack. a fix a skill prints names `rhx keyrack unlock ...`, never `aws sso login` nor any raw aws cli act.

---
---
---

# deets

## .what

every hint, fix, error text, brief, and doc that tells a human how to recover from a credential fault names the keyrack command, in the exact form the skill itself reads with:

```bash
echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env $ENV"
```

a raw aws act offered as the fix (`aws sso login`, `aws configure ...`, `aws <service> ...` run by hand) is forbidden.

## .why

- keyrack owns the profile and its session; a raw `aws sso login` refreshes a profile behind keyrack's back, on whatever profile the host happens to hold
- the crew learns the path the fix names. a raw aws fix teaches a path the role forbids, and the next fault is met by hand again
- one path to credentials means one place to repair it; a second path is a second surface to drift

## severity: blocker

a raw aws fix misguides the crew at the worst moment, mid-fault, to a path outside keyrack.

## .how

- name the same `--owner` and `--env` the skill's own `rhx keyrack get` used, so the fix unlocks the very credential that failed
- capture the credential export before the `eval`: `eval "$(aws configure export-credentials ...)"` returns 0 when the export fails, so a lapsed session runs on and the keyrack fix never prints

```bash
# 👎 the export failure is swallowed, and the fix names a raw aws act
if ! eval "$(aws configure export-credentials --profile "$AWS_PROFILE" --format env)"; then
  echo "   └─ hint: aws sso login --profile $AWS_PROFILE"
fi

# 👍 the failure halts, and the fix is keyrack
if ! AWS_CREDS="$(aws configure export-credentials --profile "$AWS_PROFILE" --format env)" || ! eval "$AWS_CREDS"; then
  echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env $ENV"
fi
```

## .note

the export call itself is mechanism, not advice: it loads what keyrack handed the skill. the rule governs what a human is told to run.

## .enforcement

- a printed hint or fix that names a raw aws cli act = blocker
- `eval "$(aws configure export-credentials ...)"` inline = blocker
- clamp: `src/domain.roles/deployer/skills/credentials.via-keyrack.integration.test.ts`

## .see also

- rule.forbid.failhide-in-shell
- rule.require.failfast-on-omitted-input
