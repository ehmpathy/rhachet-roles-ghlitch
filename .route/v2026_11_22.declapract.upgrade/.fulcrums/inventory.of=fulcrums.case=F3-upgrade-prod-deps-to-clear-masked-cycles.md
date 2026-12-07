# F3 — upgrade prod deps to clear cycles the exclude list masks

## .the fork

`rhx lint.cycles.unmasked` (dpdm, every dep walked) finds 16 cycles in `node_modules`, all masked by `.dpdmrc.yaml`. the list predates this upgrade. the review guide forbids prod-dep cycles with zero exceptions; the stone's own note says a cycle extant on origin/main is a pre-extant quirk to document.

- a. document only: pre-extant, leave the list
- b. upgrade the stale direct prod deps (`declastruct-aws` 1.5.2 → 1.13.1, `declastruct-unix-network` 1.0.5 → 1.1.0, `as-procedure` 1.1.7 → 1.1.13), re-run unmasked, escalate what remains in owned packages upstream
- c. b plus every dev dep and transitive bump until zero

## .taken, why

b. it is the guide's step 1, it narrows the prod closure (the stale `helpful-errors@1.5.3` / `domain-objects@0.31.x` copies arrive via these three), and `rhachet` 1.54.0 already declares a peer `declastruct-aws>=1.10.1` that 1.5.2 fails. c balloons the diff past an upgrade route.

## .rework

clean. three version pins; a revert restores the prior lockfile. the one prod caller (`use.vpc.tunnel.ts`) and the demo wish are covered by tests.

## .confidence, why low

75%. a 1.5 → 1.13 jump in `declastruct-aws` may move an api `use.vpc.tunnel.ts` reads; the suite decides. the residual cycles in `rhachet` (latest, owned) and the aws sdk (third-party) cannot clear here.

## .where

`package.json` dependencies; `pnpm-lock.yaml`
