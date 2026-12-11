# F10 — pin the forwarded exit code against the stub, and leave the real declastruct exit codes unconfirmed

- **fork**: `[case11]` pins that the skill forwards the exit code that `npx declastruct` returns, and the stub returns 2. whether the real `declastruct apply` exits 2 on the `ConstraintError` and 1 on the `MalfunctionError` that 1.13.3 raises is the dependency's behavior. confirm it with a live failure, or record it as unconfirmed
- **taken**: record it. a live failure needs a role without the ssm reads, or a bastion that never registers, and neither is reachable here without a real prep account. the skill forwards whatever code it gets (`|| exit $?`), so the contract ghlitch owns is true for any code. the skill's guarantee lines name exit 1 for a malfunction and exit 2 for a constraint, which matches the codes `helpful-errors` ties to those two error classes
- **rework**: clean — run `rhx use.vpc.tunnel --env prep` from a role without the reads, read the exit code, and align the guarantee and the stub text to it
- **confidence**: 80% — `helpful-errors` carries the exit codes (`ConstraintError` exit 2, `MalfunctionError` exit 1), and declastruct-aws throws both classes
- **where**: `src/domain.roles/operator/skills/use.vpc.tunnel.sh`, `src/domain.roles/operator/skills/use.vpc.tunnel.integration.test.ts`
- **verdict**: open
