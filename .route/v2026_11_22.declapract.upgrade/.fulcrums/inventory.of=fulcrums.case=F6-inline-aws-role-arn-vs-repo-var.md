# F6 — inline aws role arn vs repo var

## .the fork

the practice moved the ci oidc role arn in `test.yml` + `publish.yml` from an inline value to `vars.CREDS_CICD_AWS_PREP_OIDC_ROLE_ARN`. this repo sets no such var, so ci skipped aws auth and `aws.s3.list` / `aws.s3.get` integration cases failed: `Unable to locate credentials`.

- A: a human sets the repo var (`gh variable set CREDS_CICD_AWS_PREP_OIDC_ROLE_ARN`); declastruct-github 1.8.0 declares org vars only, so no provision file can hold it
- B: declare the arn inline again, the same value main used
- C: `vars.X || '<arn>'` → forbidden (`rule.forbid.fallbacks`)

## .taken, why

B. same role main used, so no new trust surface; no human lever; the pr lands tonight.

## .rework, why

clean: once the var is set, swap two lines back to the var. the next practice upgrade may revert to the var, and that revert is safe once the var exists.

## .confidence, why low

80%. the practice intends a per-repo var; an inline arn diverges from it until the var is set.

## .where

`.github/workflows/test.yml`, `.github/workflows/publish.yml`.

## .verdict

open.
