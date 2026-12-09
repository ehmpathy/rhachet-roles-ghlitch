import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import { asEnvHermetic } from '@src/domain.roles/.test/runRoleSkill';

import { spawnSync } from 'node:child_process';
import { mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

/**
 * .what = clamp that provision.database reaches its operator peers when run through the
 *         role link a consumer's `.agent` tree holds
 * .why  = a consumer runs `.agent/repo=ghlitch/role=deployer/skills/provision.database.sh`,
 *         where `skills` is a link into the package. a `../../operator/skills` walked from
 *         the link lands lexically on `.agent/repo=ghlitch/operator/skills`, which is
 *         absent; bash's `cd` then falls back to the physical path, which holds the peers.
 *         that fallback is what keeps the peer lookup sound, so it is locked here: the skill
 *         line runs before arg parse under `set -e`, so a lost fallback fails even `--help`
 */

const ROLES_DIR: string = join(__dirname, '..', '..');

describe('provision.database (run through a consumer role link)', () => {
  given(
    '[case1] a consumer .agent tree whose role dirs link into the package',
    () => {
      const scene = useBeforeAll(async () => {
        const dir = genTempDir({ slug: 'provision-database-linked' });
        const repoDir = join(dir, '.agent', 'repo=ghlitch');
        mkdirSync(join(repoDir, 'role=deployer'), { recursive: true });
        mkdirSync(join(repoDir, 'role=operator'), { recursive: true });
        symlinkSync(
          join(ROLES_DIR, 'deployer', 'skills'),
          join(repoDir, 'role=deployer', 'skills'),
        );
        symlinkSync(
          join(ROLES_DIR, 'operator', 'skills'),
          join(repoDir, 'role=operator', 'skills'),
        );
        const result = spawnSync(
          'bash',
          [
            '--noprofile',
            '--norc',
            join(repoDir, 'role=deployer', 'skills', 'provision.database.sh'),
            '--help',
          ],
          { cwd: dir, encoding: 'utf-8', env: asEnvHermetic() },
        );
        return {
          exitCode: result.status,
          stdout: result.stdout,
          stderr: result.stderr,
        };
      });

      when('[t0] --help runs through the link', () => {
        then('it exits 0 with no peer-dir error', () => {
          expect(scene.exitCode).toBe(0);
          expect(scene.stderr).not.toContain('No such file or directory');
        });

        then('it renders the help', () => {
          expect(scene.stdout).toContain('provision.database');
          expect(scene.stdout).toContain('--which');
        });
      });
    },
  );
});
