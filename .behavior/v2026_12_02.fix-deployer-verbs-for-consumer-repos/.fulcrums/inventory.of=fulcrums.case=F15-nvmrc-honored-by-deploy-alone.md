# F15 — the `.nvmrc` node is honored by `deploy` alone this round

- fork: enroll-impl-arch-defects (i004 item 7) notes `provision.database` (`npm run provision:schema:*`) and `provision.declastruct` (`npx declastruct`) still run on the host node, so a repo pinned to node 14 meets the same drift there. the branch can (a) route all three verbs through one node runner now, or (b) honor `.nvmrc` in `deploy` only, as the wish names, and catch the rest
- taken: (b). the wish's gap 3 names the deploy build, and its proof repo fails there; the schema and declastruct runs have no reported failure on the host node. a shared runner is the right end state and is caught in `.dream/v2026_12_09.chore.deployer-shared-skill-libraries.md`
- rework: clean. the node choice is one block; a `_.node.sh` and two call sites carry it to the other verbs
- confidence: 80%. the 20% is whether app-marketplace-web's schema step meets the drift before the dream lands
- where: `src/domain.roles/deployer/skills/deploy.sh` (node block); raised by enroll-impl-arch-defects item 7, i004
- verdict: open — for the wisher (scope)
