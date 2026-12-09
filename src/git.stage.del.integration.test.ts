import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import { asEnvHermetic } from '@src/domain.roles/.test/runRoleSkill';

import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * .what = clamps for the repo's own `git.stage.del` skill: unstage, and --untrack
 * .why  = the skill lives under `.agent/`, which jest skips by design, so its clamp
 *         lives here. --untrack is the branch that drops a committed path from the tree
 *         while the worktree copy stays; a regression there deletes or keeps a file
 *         unseen, so each guarantee in the skill header gets a case
 */

const SKILL_PATH: string = join(
  __dirname,
  '..',
  '.agent/repo=.this/role=any/skills/git.stage.del.sh',
);

/**
 * .what = run git in a temp repo, with a fixed fake identity
 */
const runGit = (input: { args: string[]; cwd: string }): string => {
  const result = spawnSync(
    'git',
    [
      '-c',
      'user.name=Test Human',
      '-c',
      'user.email=human@example.com',
      ...input.args,
    ],
    { cwd: input.cwd, encoding: 'utf-8', env: asEnvHermetic() },
  );
  return result.stdout;
};

/**
 * .what = run the skill in a temp repo, in a hermetic bash
 */
const runStageDel = (input: {
  args: string[];
  cwd: string;
}): { exitCode: number | null; stdout: string; stderr: string } => {
  const result = spawnSync(
    'bash',
    ['--noprofile', '--norc', SKILL_PATH, ...input.args],
    { cwd: input.cwd, encoding: 'utf-8', env: asEnvHermetic() },
  );
  return {
    exitCode: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
};

/**
 * .what = a temp repo with one committed file and one file staged but never committed
 */
const setupRepo = (input: { slug: string }): string => {
  const dir = genTempDir({ slug: input.slug, git: true });
  writeFileSync(join(dir, 'kept.txt'), 'kept\n');
  runGit({ args: ['add', 'kept.txt'], cwd: dir });
  runGit({ args: ['commit', '-q', '-m', 'add kept'], cwd: dir });
  writeFileSync(join(dir, 'staged.txt'), 'staged\n');
  runGit({ args: ['add', 'staged.txt'], cwd: dir });
  return dir;
};

describe('git.stage.del', () => {
  given('[case1] a committed path, untracked', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'stage-del-untrack' });
      const result = runStageDel({
        args: ['--path', 'kept.txt', '--untrack'],
        cwd: dir,
      });
      return {
        dir,
        result,
        tracked: runGit({ args: ['ls-files', 'kept.txt'], cwd: dir }),
        status: runGit({
          args: ['status', '--porcelain', 'kept.txt'],
          cwd: dir,
        }),
      };
    });

    when('[t0] --untrack runs', () => {
      then('it exits 0', () => {
        expect({
          exitCode: scene.result.exitCode,
          stderr: scene.result.stderr,
        }).toEqual({ exitCode: 0, stderr: '' });
      });

      then('the index entry is gone; the next commit deletes it', () => {
        expect(scene.tracked).toEqual('');
        expect(scene.status).toEqual('D  kept.txt\n?? kept.txt\n');
      });

      then('the worktree copy stays', () => {
        expect(existsSync(join(scene.dir, 'kept.txt'))).toBe(true);
      });

      then('the stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.result.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case2] a path git never tracked, untracked', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'stage-del-untrack-absent' });
      writeFileSync(join(dir, 'loose.txt'), 'loose\n');
      return {
        result: runStageDel({
          args: ['--path', 'loose.txt', '--untrack'],
          cwd: dir,
        }),
      };
    });

    when('[t0] --untrack runs', () => {
      then('it is a no-op, exit 0 (idempotent)', () => {
        expect({
          exitCode: scene.result.exitCode,
          stderr: scene.result.stderr,
        }).toEqual({ exitCode: 0, stderr: '' });
      });
    });
  });

  given('[case3] a path staged by mistake, unstaged', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'stage-del-unstage' });
      const result = runStageDel({ args: ['--path', 'staged.txt'], cwd: dir });
      return {
        dir,
        result,
        status: runGit({
          args: ['status', '--porcelain', 'staged.txt'],
          cwd: dir,
        }),
      };
    });

    when('[t0] the default unstage runs', () => {
      then('it exits 0 and the path leaves the index', () => {
        expect(scene.result.exitCode).toBe(0);
        expect(scene.status).toEqual('?? staged.txt\n');
      });

      then('the worktree copy stays', () => {
        expect(existsSync(join(scene.dir, 'staged.txt'))).toBe(true);
      });

      then('the stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.result.stdout).toMatchSnapshot();
      });
    });
  });
});
