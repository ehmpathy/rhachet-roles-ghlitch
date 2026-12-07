# F02 — no ghlitch-side wake test; the live proof stays upstream

- **fork**: add a ghlitch test that wakes a real bastion through `use.vpc.tunnel`, or rely on the upstream proof
- **taken**: rely on upstream. the wait lives wholly in `setEc2InstanceSession`, which ghlitch calls through an unchanged surface; upstream clamps each arm with unit tests and ran the live journey `[case1] session lifecycle` 5 of 5 in 148s (declastruct-aws#151). ghlitch's `[case10]` already stubs aws by design, and a live wake would cost minutes per run plus a demo bastion ghlitch does not own
- **rework**: clean — a new integration case, no contract change
- **confidence**: 90% — a type break in the public surface would still surface in `types`, which execution runs
- **where**: `src/domain.roles/operator/skills/use.vpc.tunnel.integration.test.ts`
- **verdict**: open
