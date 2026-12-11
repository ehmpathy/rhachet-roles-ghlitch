# F03 — prune the `declastruct-aws` dpdm exclude once the unmasked run shows no cycle

- **fork**: leave `declastruct-aws` in `.dpdmrc.yaml` `exclude`, or prune it with the bump
- **taken**: prune, gated on `rhx lint.cycles.unmasked` at 1.13.3. the entry exists for one cycle (`sdks/index.js <-> getDeclastructAwsProvider.js`, `.dpdmrc.yaml:14`); v1.13.3 breaks it (`getDeclastructAwsProvider.ts:32` imports the dao from its own file; v1.13.1 `:63` used the barrel). the file's own rule: an entry that masks none would hide a future cycle, so prune it
- **rework**: clean — one line in `.dpdmrc.yaml`, restored if a cycle remains
- **confidence**: 80% — 1.13.3 may carry a second, unlisted cycle that the same entry masks; the unmasked run settles it before the cut
- **where**: `.dpdmrc.yaml:14, 24`
- **verdict**: open
