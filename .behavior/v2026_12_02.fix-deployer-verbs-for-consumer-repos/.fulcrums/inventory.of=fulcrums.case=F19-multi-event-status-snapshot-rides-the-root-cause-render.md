# F19 — the multi-event status snapshot rides the root-cause render

- fork: enroll-impl-behavior-intent (i005 nit 1) asks for a status snapshot with many `CREATE_FAILED` events, where the original failure renders last under the cascade of "Resource creation cancelled". the branch can (a) snap today's newest-first render now, or (b) snap it with the root-cause-first render in the dream that changes it
- taken: (b). a snapshot of today's order would pin the very order the dream `v2026_12_09.chore.cloudformation-status-root-cause-first` exists to change, so the next round's diff would read as a regression of a pinned render rather than a fix. the gap-3 claim this branch makes is that each stack the repo deployed is read; the event order inside one stack is unchanged from main
- rework: clean. one fixture of stubbed events and one snapshot, test-only
- confidence: 75%
- where: `src/domain.roles/deployer/skills/aws.cloudformation.status.integration.test.ts`; raised by enroll-impl-behavior-intent nit 1, i005
- verdict: open — for the council
