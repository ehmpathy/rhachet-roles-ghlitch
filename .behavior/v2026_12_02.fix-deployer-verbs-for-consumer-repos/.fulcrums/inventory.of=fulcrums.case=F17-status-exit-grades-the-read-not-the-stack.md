# F17 — `aws.cloudformation.status` exit code grades the read, not the stack

- fork: enroll-impl-behavior-intent (i004 nit 3) notes a removed failed create exits 0 under `smooth sailin!`. the branch can (a) exit nonzero when the stack it reports is failed or removed, or (b) exit 0 whenever the read succeeds, and let the render carry the stack's state
- taken: (b). status is a read verb: exit 1 means the read faulted, exit 2 means the caller must fix the call (rule.require.exit-code-semantics). a failed stack is a fact the read reported, not a fault in the read; a nonzero exit there would make every diagnosis of a broken deploy look like a broken diagnosis, and a caller that wants a gate can grep the rendered status. the mascot line names the read's outcome, and the `failed` events and `removed:` line name the stack's
- the same grade covers a name cloudformation knows neither live nor removed (5.3 i004 r011 blocker.3): status cannot tell a typo from a stack never deployed, or one in an account the creds do not read, so it reports the read's fault (`💥 MalfunctionError`, exit 1) and its hint names `--env` and `--stack` for the caller who did mistype. a ConstraintError would tell a crew whose deploy truly vanished that the fault is theirs
- rework: clean. one exit-code branch after the render, plus its snapshot updates
- confidence: 85%
- where: `src/domain.roles/deployer/skills/aws.cloudformation.status.sh` (tail); raised by enroll-impl-behavior-intent nit 3, i004
- verdict: open — for the council
