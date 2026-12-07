# F06 — prune the `aws-sdk` and `aws-crypto` dpdm excludes with the `declastruct-aws` one

- **fork**: the unmasked run that settled F03 also showed no cycle behind `aws-sdk` or `aws-crypto`. the file's header calls an entry that masks none dead weight to prune. the vision scoped the prune to `declastruct-aws` alone. prune all three now, or leave the other two for a later pr
- **taken**: prune now. it is the same file, the same evidence, and the same two-line shape as F03. the cycle step then prints "no circular dependency was found", and the same step with an empty list finds seven cycles, so the check bites. a dead entry left in place would hide a future cycle
- **rework**: clean — restore the two entries and their two comment lines in `.dpdmrc.yaml`
- **confidence**: 85% — the vision scoped F03 to one entry, and the commander may want that diff only. the two entries may have masked cycles under the 1.13.1 tree, so their removal may be a consequence of this bump, but the lockfile is a binary diff in git and i could not read that off it
- **where**: `.dpdmrc.yaml`
- **verdict**: open
