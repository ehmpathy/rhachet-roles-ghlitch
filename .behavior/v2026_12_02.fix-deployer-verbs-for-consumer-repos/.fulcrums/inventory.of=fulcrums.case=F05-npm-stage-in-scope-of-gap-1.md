# F05 — the npm stage copy ships with gap 1

- fork: gap 1's done line names only the node. the #441 patch also stages an `npm ci` copy when the repo declares npm but the host install is pnpm. ship both, or node alone
- taken: ship both. the wish's contracts cite the stage as part of the gap 1 patch, and app-marketplace-web fails with `EISDIR ... copyfile node_modules/<pkg>` without it
- why: node alone leaves the salespages crew on a patch, which defeats the outcome
- rework: clean — the stage is one guarded paragraph; removal is a cut
- confidence 80%: the stage is the heavier half, its `GIT_DIR` export is awkward (see `.what is awkward`), and it is a bridge — app-marketplace-web#439 moves to `pnpm-lock.yaml`, after which the stage never fires there. the alternative is a belay that tells the crew to `npm ci` by hand, which would replace their pnpm `node_modules` until the merge
- where: `1.vision.yield.md` `.the solution`
- verdict: overruled by the behavioral lead (seed S1) — cut. the stage is a bridge that never fires after app-marketplace-web#439, and the task's proof waits on #439. gap 1 ships the node half only
