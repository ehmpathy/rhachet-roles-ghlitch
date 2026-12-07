import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import { asEnvHermetic } from '@src/domain.roles/.test/runRoleSkill';

import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * .what = acceptance journey for the husky lockfile reminder hook, run as a human's checkout would run it
 * .why  = each branch the hook can print or halt on is pinned here: a changed lockfile (pnpm and npm),
 *         a clean tree, a fresh clone with no prior HEAD, and a git fault
 * .note = each journey runs under bash and under posix sh, since pre-commit sources the husky hooks
 *         under sh; a bashism that works in one and reads literal in the other reddens the suite
 * .note = the histories are built with a commit per step, which a single cloned fixture cannot
 *         express, so the scenes use genTempDir for the repo and write the lockfiles by hand
 */

const runGit = (input: { dir: string; args: string[] }): void => {
  const run = spawnSync(
    'git',
    [
      '-c',
      'user.name=Test Human',
      '-c',
      'user.email=human@example.com',
      ...input.args,
    ],
    { cwd: input.dir },
  );
  if (run.status !== 0)
    throw new Error(
      `git ${input.args.join(' ')} failed: ${run.stderr?.toString()}`,
    );
};

const runHook = (input: {
  shell: string;
  flags: string[];
  dir: string;
  env?: Record<string, string>;
}): { exitCode: number | null; stdout: string; stderr: string } => {
  const run = spawnSync(
    input.shell,
    [...input.flags, join(input.dir, '.husky/check.lockfile.sh')],
    {
      cwd: input.dir,
      env: { ...asEnvHermetic(), ...input.env },
    },
  );
  return {
    exitCode: run.status,
    stdout: run.stdout?.toString() ?? '',
    stderr: run.stderr?.toString() ?? '',
  };
};

const SYMLINK_HOOK = [
  { at: '.husky/check.lockfile.sh', to: '.husky/check.lockfile.sh' },
];

// bash closes its rc vectors by flag; posix sh reads none and takes none
const SHELLS = [
  { shell: 'bash', flags: ['--noprofile', '--norc'] },
  { shell: 'sh', flags: [] },
];

describe('husky check.lockfile', () => {
  for (const { shell, flags } of SHELLS) {
    given(
      `[case1] under ${shell}, a repo whose last commit changed a lockfile`,
      () => {
        const scene = useBeforeAll(async () => {
          const dir = genTempDir({
            slug: `husky-lockfile-changed-${shell}`,
            git: true,
            symlink: SYMLINK_HOOK,
          });
          writeFileSync(join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
          writeFileSync(join(dir, 'package-lock.json'), '{}\n');
          runGit({ dir, args: ['add', 'pnpm-lock.yaml', 'package-lock.json'] });
          runGit({ dir, args: ['commit', '-m', 'chore(deps): add lockfiles'] });
          return { dir };
        });

        when('[t0] the hook runs', () => {
          then('it reminds the human to install, for each lockfile', () => {
            const result = runHook({ shell, flags, dir: scene.dir });
            expect(result.exitCode).toEqual(0);
            expect(result.stdout).toContain('pnpm-lock.yaml changed.');
            expect(result.stdout).toContain('package-lock.json changed.');
            expect(result.stdout).not.toContain('may have changed');
            expect(result.stdout).toMatchSnapshot();
          });
        });
      },
    );

    given(
      `[case2] under ${shell}, a repo whose last commit left the lockfile as it was`,
      () => {
        const scene = useBeforeAll(async () => {
          const dir = genTempDir({
            slug: `husky-lockfile-clean-${shell}`,
            git: true,
            symlink: SYMLINK_HOOK,
          });
          writeFileSync(join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
          runGit({ dir, args: ['add', 'pnpm-lock.yaml'] });
          runGit({ dir, args: ['commit', '-m', 'chore(deps): add lockfile'] });
          runGit({
            dir,
            args: ['commit', '--allow-empty', '-m', 'chore(x): empty'],
          });
          return { dir };
        });

        when('[t0] the hook runs', () => {
          then('it prints no reminder', () => {
            const result = runHook({ shell, flags, dir: scene.dir });
            expect(result.exitCode).toEqual(0);
            expect(result.stdout).toEqual('');
            expect(result.stdout).toMatchSnapshot();
          });
        });
      },
    );

    given(`[case3] under ${shell}, a fresh clone with no prior HEAD`, () => {
      const scene = useBeforeAll(async () => {
        const dir = genTempDir({
          slug: `husky-lockfile-fresh-${shell}`,
          git: true,
          symlink: SYMLINK_HOOK,
        });
        writeFileSync(join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
        runGit({ dir, args: ['add', 'pnpm-lock.yaml'] });
        runGit({ dir, args: ['commit', '-m', 'chore(deps): add lockfile'] });
        runGit({ dir, args: ['reflog', 'expire', '--expire=now', '--all'] });
        return { dir };
      });

      when('[t0] the hook runs', () => {
        then('it reminds the human, with no comparison', () => {
          const result = runHook({ shell, flags, dir: scene.dir });
          expect(result.exitCode).toEqual(0);
          expect(result.stdout).toContain(
            'pnpm-lock.yaml may have changed (no prior HEAD in the reflog to compare)',
          );
          expect(result.stdout).toMatchSnapshot();
        });
      });
    });

    given(`[case4] under ${shell}, a repo that git cannot read`, () => {
      const scene = useBeforeAll(async () => {
        const dir = genTempDir({
          slug: `husky-lockfile-fault-${shell}`,
          git: true,
          symlink: SYMLINK_HOOK,
        });
        return { dir };
      });

      when('[t0] the hook runs against a git dir that is absent', () => {
        then('it halts as a malfunction, never as a reminder', () => {
          const result = runHook({
            shell,
            flags,
            dir: scene.dir,
            env: { GIT_DIR: join(scene.dir, 'absent.git') },
          });
          expect(result.exitCode).toEqual(1);
          expect(result.stderr).toContain(
            '💥 MalfunctionError: check.lockfile could not read the prior HEAD',
          );
          expect(result.stdout).toEqual('');

          // snap only the hook's own lines, from its header on; any line git prints before it
          // (a fatal, an error, a hint) is git's text, and names a temp path
          const hookLines = result.stderr.slice(
            result.stderr.indexOf('💥 MalfunctionError'),
          );
          expect(hookLines).toMatchSnapshot();
        });
      });
    });
  }
});
