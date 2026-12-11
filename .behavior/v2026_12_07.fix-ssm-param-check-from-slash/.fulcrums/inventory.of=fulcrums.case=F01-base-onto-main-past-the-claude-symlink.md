# F01: base onto origin/main past the live `.claude` symlink

## the fork

the human asked for this branch to sit on origin/main, not pr 241. `rhx git.branch.cutover begin --from @main` refuses: pr 241 turns `.claude` into a symlink into `.agent/.actors/...`; origin/main tracks `.claude/settings.json` as a plain file. a checkout of main in this worktree swaps the hook + permission config this live session runs on.

- A. a human moves `.claude` aside here, then the cutover runs; the session's hooks swap to main's mid-run
- B. commit the fix here, then cut a fresh worktree off origin/main (a human runs `git worktree add`, not paved for the clone) and `--pick` the one commit there
- C. a peer clone on a main-based worktree picks the commit

## taken

B, best guess: it never touches the live session, and the fix is one commit whose files have zero drift from main except an import-style line it does not touch. when the route finishes: commit here, then `rhx git.branch.cutover begin --from @main --into <branch> --pick <sha>` in a worktree off origin/main (one human `git worktree add`, or a peer clone already on main). if the human prefers A, it is a clean rework: same one commit.

## rework

clean: the fix is one commit; any of A/B/C replays it unchanged.

## confidence, why low

60%: whether a hook swap mid-session (A) is safe is unknown, and B/C need a command this clone may not run.

## verdict

ruled by the director: D, none of A/B/C. no worktree off main, since the sprout gate refuses ghlitch off main while its practs are stale. the upgrade (pr 241) ships first; once it merges, this branch rebases onto origin/main and commits `fix(observer)` as the first commit past main. meanwhile the fix stays staged here.

## where

`src/domain.roles/observer/skills/aws.ssm.param.check.sh`, its integration test and snapshot — the only files the pr carries.
