# F01 — the role + husky bumps already in the tree ride in this pr

- **fork**: the worktree began with uncommitted bumps beside the target (rhachet 1.55.1, the bhrain/bhrowser/bhuild/ehmpathy roles, declapract-typescript-ehmpathy 0.51.4, regenerated `.husky/*` and `.claude` settings). ship them in this `fix(deps)` pr, or set them aside for a separate pr
- **taken**: ride along. they are routine rhachet/role bumps, in scope by default (`rule.require.git-release-confidence`), and the lockfile already reflects them, so a split means a lockfile rebuild twice
- **rework**: clean — revert those files and regenerate the lockfile with only `declastruct-aws` moved
- **confidence**: 85% — the wish names only declastruct-aws, and the commander may want a single-purpose diff
- **where**: `package.json`, `pnpm-lock.yaml`, `.husky/*`, `.agent/.actors/**/settings.*.json`
- **verdict**: open
