# F11 — close the tunnel tree with a verdict when a child fails, for both children

- **fork**: the verification peers (repo-rules, ergo-snapshot-visual-blemishes) read the repo's own rules (`rule.require.nest-subskill-output-in-buckets`, `rule.require.consistent-skill-contracts`) as a blocker on `use.vpc.tunnel.sh`: a child that can fail (declastruct, keyrack) must use `run_sub_bucket_or_belay`, and a bare `|| exit $?` leaves the tree half drawn. earlier I disputed this and caught it as a dream, since the bare frame predates the bump. the `[case11]` snapshot then pinned the half-drawn shape, which the rule says to repair, not to snap
- **taken**: fix it in this pr, for both children of the skill. the declastruct item becomes `├─ open the channel...`, the failure closes the tree at `└─ blocked at the channel` with a column-0 belay, and success closes with `└─ channel open`. the keyrack child uses the same helper with `blocked at the keyrack`. the fix is small, safe (one skill, no kin code), and clean (the frame helper already exists in `_.nest.sh`), so the scout's rule says do it now. it also removes the dream
- **rework**: clean — revert the two call sites and the `[case10]`..`[case12]` snapshots
- **confidence**: 85% — the helper and the rule are in this repo, and the snapshots show the tree now closes
- **where**: `src/domain.roles/operator/skills/use.vpc.tunnel.sh`, `src/domain.roles/.test/stub.bin/rhx` (a `STUB_KEYRACK_UNLOCK_EXIT` knob), `use.vpc.tunnel.integration.test.ts` (`[case10]` frame lines, `[case11]`, new `[case12]`)
- **verdict**: open
