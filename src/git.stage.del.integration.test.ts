import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import { asEnvHermetic } from '@src/domain.roles/.test/runRoleSkill';

import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync, writeFileSync } from 'node:fs';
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
 * .what = a stderr with the temp repo root replaced by `<repo>`, and git's own `fatal:`
 *         block collapsed to one placeholder line
 * .why  = git names the lock it could not take by its full path, new on every run; and
 *         git's own words for a held lock differ across git versions (five lines on one,
 *         one line on another), so the snapshot pins only the lines this skill writes
 */
const asStderrMasked = (input: { stderr: string; dir: string }): string => {
  const lines = input.stderr
    .split(realpathSync(input.dir))
    .join('<repo>')
    .split('\n');
  const fatalAt = lines.findIndex((line) => line.startsWith('fatal:'));
  // the skill's own block opens on its mascot line; all above it, from `fatal:`, is git's
  const headerAt = lines.findIndex((line) => line.startsWith('🐈 '));
  if (fatalAt === -1 || headerAt <= fatalAt) return lines.join('\n');
  // the skill seams its block off from git's words with a blank line; keep that seam
  const seamAt = lines[headerAt - 1] === '' ? headerAt - 1 : headerAt;
  return [
    ...lines.slice(0, fatalAt),
    "fatal: <git's own words, which vary by git version>",
    ...lines.slice(seamAt),
  ].join('\n');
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

      then('the stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.result.stdout).toMatchSnapshot();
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

  given('[case6] several paths in one call', () => {
    // each path renders as a leaf of the verdict branch; all but the last take `├─`
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'stage-del-multi' });
      writeFileSync(join(dir, 'second.txt'), 'second\n');
      runGit({ args: ['add', 'second.txt'], cwd: dir });
      return {
        dir,
        result: runStageDel({
          args: ['--path', 'staged.txt', '--path', 'second.txt'],
          cwd: dir,
        }),
        status: runGit({ args: ['status', '--porcelain'], cwd: dir }),
      };
    });

    when('[t0] the default unstage runs on two paths', () => {
      then('it exits 0 and both paths leave the index', () => {
        expect(scene.result.exitCode).toBe(0);
        expect(scene.status).toContain('?? staged.txt');
        expect(scene.status).toContain('?? second.txt');
      });

      then('the first path is a `├─` leaf and the last closes the tree', () => {
        expect(scene.result.stdout).toContain(
          '      ├─ staged.txt\n      └─ second.txt\n',
        );
      });

      then('the stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.result.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case4] git cannot write the index', () => {
    // a held index.lock is the shape another git process leaves: `git rm --cached` must
    // write the index, so it fails, and the skill must say so loud with exit 1
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'stage-del-untrack-locked' });
      writeFileSync(join(dir, '.git', 'index.lock'), '');
      const unstageDir = setupRepo({ slug: 'stage-del-unstage-locked' });
      writeFileSync(join(unstageDir, '.git', 'index.lock'), '');
      return {
        dir,
        result: runStageDel({
          args: ['--path', 'kept.txt', '--untrack'],
          cwd: dir,
        }),
        unstageDir,
        unstage: runStageDel({
          args: ['--path', 'staged.txt'],
          cwd: unstageDir,
        }),
      };
    });

    when('[t1] the default unstage runs', () => {
      then('it is a malfunction (exit 1), named on stderr with its fix', () => {
        expect(scene.unstage.exitCode).toBe(1);
        expect(scene.unstage.stderr).toContain(
          '💥 MalfunctionError: git reset failed for: staged.txt',
        );
        expect(scene.unstage.stderr).toContain('   ├─ fix: clear the cause');
        expect(scene.unstage.stdout).toEqual('');
      });

      then('the stderr matches snapshot (visual vibecheck)', () => {
        expect(
          asStderrMasked({
            stderr: scene.unstage.stderr,
            dir: scene.unstageDir,
          }),
        ).toMatchSnapshot();
      });
    });

    when('[t0] --untrack runs', () => {
      then('it is a malfunction (exit 1), named on stderr', () => {
        expect(scene.result.exitCode).toBe(1);
        expect(scene.result.stderr).toContain(
          '💥 MalfunctionError: git rm --cached failed for: kept.txt',
        );
        expect(scene.result.stdout).toEqual('');
      });

      then(
        'the skill block is a seam, a mascot, its header, the fix, then the verdict',
        () => {
          // the blank seam sets the block off from git's own `fatal:` words above it
          expect(scene.result.stderr).toMatch(
            /\n\n🐈 wet paws\.\.\.\n\n🦺 git\.stage\.del\n {3}├─ fix: .+\n {3}└─ halted: 💥 MalfunctionError: git rm --cached failed for: kept\.txt\n/,
          );
        },
      );

      then('the stderr matches snapshot (visual vibecheck)', () => {
        expect(
          asStderrMasked({ stderr: scene.result.stderr, dir: scene.dir }),
        ).toMatchSnapshot();
      });
    });
  });

  given('[case5] the call itself is malformed', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'stage-del-constraints' });
      return {
        dir,
        help: runStageDel({ args: ['--help'], cwd: dir }),
        noPath: runStageDel({ args: ['--untrack'], cwd: dir }),
        outside: runStageDel({
          args: ['--path', '../outside.txt', '--untrack'],
          cwd: dir,
        }),
        unknown: runStageDel({
          args: ['--path', 'kept.txt', '--all'],
          cwd: dir,
        }),
        bare: runStageDel({ args: ['--path'], cwd: dir }),
      };
    });

    when('[t4] --path is given no value', () => {
      then('it is a constraint (exit 2) in the paved shape', () => {
        expect(scene.bare.exitCode).toBe(2);
        expect(scene.bare.stderr).toContain(
          '   └─ blocked: ✋ ConstraintError: --path needs a value',
        );
        expect(scene.bare.stderr).toMatchSnapshot();
      });
    });

    when('[t0] --help is asked', () => {
      then('it exits 0 and names both forms', () => {
        expect(scene.help.exitCode).toBe(0);
        expect(scene.help.stdout).toContain(
          'rhx git.stage.del --path <path> [--path <path> ...] --untrack',
        );
        expect(scene.help.stdout).toMatchSnapshot();
      });
    });

    when('[t1] no --path is given', () => {
      then('it is a constraint (exit 2) that names the fix', () => {
        expect(scene.noPath.exitCode).toBe(2);
        expect(scene.noPath.stderr).toMatchSnapshot();
      });
    });

    when('[t2] the path sits outside the repo', () => {
      then('it is a constraint (exit 2), and the index is untouched', () => {
        expect(scene.outside.exitCode).toBe(2);
        expect(scene.outside.stdout).toEqual('');
        expect(scene.outside.stderr).toContain('fix: name a path inside');
        expect(
          asStderrMasked({ stderr: scene.outside.stderr, dir: scene.dir }),
        ).toMatchSnapshot();
      });
    });

    when('[t3] an unknown arg is given', () => {
      then('it is a constraint (exit 2) that names the help', () => {
        expect(scene.unknown.exitCode).toBe(2);
        expect(scene.unknown.stderr).toMatchSnapshot();
      });
    });
  });
});
