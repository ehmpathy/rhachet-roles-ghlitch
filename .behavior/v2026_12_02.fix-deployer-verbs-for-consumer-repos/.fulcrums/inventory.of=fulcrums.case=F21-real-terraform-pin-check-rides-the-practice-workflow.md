# F21 — a real-terraform cross-check of the pin parser waits on the practice workflow

## .the fork
- a: add a real `terraform` case to the integration suite now
- b: hold it until the integration workflow installs terraform, and catch the upstream fix as a dream

## .taken
b. the integration runner has no terraform. `.github/workflows/.test.yml` is shipped by declapract's `cicd-common` practice, so a local edit is overwritten on the next upgrade. a skip is forbidden, so option a fails loud on every runner.

## .rework
clean: once the practice installs terraform, the case is one new given in `provision.terraform.integration.test.ts` (`terraform version`, a pin derived from it, admitted and refused). no caller depends on its absence.

## .confidence
80%. low because the parser's tfenv and pin paths are proved only against stub binaries until then; a real terraform's `version` text could drift from the stub.

## .where
- `.dream/v2026_12_09.reseed.declapract-cicd-installs-terraform-for-integration.md`
- r003 nitpick.1 (mech-external-contracts, 5.3.verification i001)

## .verdict
open — disputed to the council.
