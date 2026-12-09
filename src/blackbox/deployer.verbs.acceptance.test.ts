import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * .what = acceptance test for the four deployer verbs this route repairs, as a CONSUMER
 *         receives them: deploy, aws.cloudformation.status, provision.terraform,
 *         provision.database
 * .why  = the collocated suites run each skill straight out of `src/`. that proves the skill
 *         works; it never proves the dist layout ships what each verb sources at runtime —
 *         the operator `_.nest.sh` peer and `provision.terraform.operations.sh`. a build glob
 *         that dropped either would leave every collocated suite green and break every
 *         consumer. so each verb is driven here through `npx rhachet init` and `rhx`
 *
 * .note = credential-free by design: each case stops at help or at a belay that runs before
 *         any credential read, so the suite runs on a bare CI runner. the terraform case
 *         belays on a pin no terraform admits (or on no terraform at all), which is reached
 *         only after the verb sourced both runtime peers
 */

/**
 * .what = run one rhx call in the consumer repo; capture exit code and stdout either way
 */
const runRhx = (input: {
  cmd: string;
  cwd: string;
}): { exitCode: number; output: string; stderr: string } => {
  try {
    const output = execSync(`npx rhx ${input.cmd}`, {
      cwd: input.cwd,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { exitCode: 0, output, stderr: '' };
  } catch (error: unknown) {
    // note: execSync throws an untyped error; these are the fields node documents on it
    const execError = error as {
      status?: number;
      stdout?: Buffer | string;
      stderr?: Buffer | string;
    };
    return {
      exitCode: execError.status ?? -1,
      output: execError.stdout?.toString() ?? '',
      stderr: execError.stderr?.toString() ?? '',
    };
  }
};

/**
 * .what = assert an exit code, and on a miss fail with the full render
 * .why  = a bare `expected 2, received 1` hides the cause; the render names it
 */
const expectExitWithRender = (input: {
  result: { exitCode: number; output: string; stderr: string };
  exitCode: number;
}): void => {
  if (input.result.exitCode === input.exitCode) return;
  throw new Error(
    `exit ${input.result.exitCode}, expected ${input.exitCode}\n--- stdout\n${input.result.output}\n--- stderr\n${input.result.stderr}`,
  );
};

describe('deployer verbs (as a consumer receives them)', () => {
  given(
    '[case1] the ghlitch deployer role is installed into a clean repo',
    () => {
      const scene = useBeforeAll(async () => {
        const tempDir = genTempDir({
          slug: 'deployer-verbs-acceptance',
          git: true,
          symlink: [
            { at: 'node_modules', to: 'node_modules' },
            { at: 'package.json', to: 'package.json' },
          ],
        });
        const initOutput = execSync(
          'npx rhachet init --roles ghlitch/deployer',
          { cwd: tempDir, encoding: 'utf8', stdio: 'pipe' },
        );

        // a terraform root whose pin no real terraform admits, so the verb belays at the
        // pin check on any host — after it sourced its runtime peers, before credentials
        const rootDir = join(tempDir, 'provision/aws/environments/prep');
        mkdirSync(rootDir, { recursive: true });
        writeFileSync(
          join(rootDir, 'versions.tf'),
          'terraform {\n  required_version = ">= 999.0"\n}\n',
        );

        return { tempDir, initOutput };
      });

      when('[t0] the delivered skill files are checked', () => {
        then('each verb and the terraform pin library landed', () => {
          const skillsDir = join(
            scene.tempDir,
            '.agent/repo=ghlitch/role=deployer/skills',
          );
          for (const file of [
            'deploy.sh',
            'aws.cloudformation.status.sh',
            'provision.terraform.sh',
            'provision.terraform.operations.sh',
            'provision.database.sh',
          ])
            expect(existsSync(join(skillsDir, file))).toBe(true);
        });
      });

      when('[t1] help is requested of each verb through rhx', () => {
        const helps = useBeforeAll(async () => ({
          deploy: runRhx({ cmd: 'deploy help', cwd: scene.tempDir }),
          status: runRhx({
            cmd: 'aws.cloudformation.status help',
            cwd: scene.tempDir,
          }),
          terraform: runRhx({
            cmd: 'provision.terraform help',
            cwd: scene.tempDir,
          }),
          database: runRhx({
            cmd: 'provision.database --help',
            cwd: scene.tempDir,
          }),
        }));

        then('each exits 0 and names its own verb', () => {
          expect(helps.deploy.exitCode).toBe(0);
          expect(helps.deploy.output).toContain('deploy');
          expect(helps.status.exitCode).toBe(0);
          expect(helps.status.output).toContain('aws.cloudformation.status');
          expect(helps.terraform.exitCode).toBe(0);
          expect(helps.terraform.output).toContain('provision.terraform');
          expect(helps.database.exitCode).toBe(0);
          expect(helps.database.output).toContain('--which');
        });
      });

      when('[t2] each verb is called with no --env', () => {
        const belays = useBeforeAll(async () => ({
          deploy: runRhx({ cmd: 'deploy', cwd: scene.tempDir }),
          status: runRhx({
            cmd: 'aws.cloudformation.status',
            cwd: scene.tempDir,
          }),
        }));

        then('each belays (exit 2) and names --env', () => {
          expect(belays.deploy.exitCode).toBe(2);
          expect(belays.deploy.output).toContain('--env');
          expect(belays.status.exitCode).toBe(2);
          expect(belays.status.output).toContain('--env');
        });
      });

      when(
        '[t3] provision.terraform plans a root whose pin no terraform admits',
        () => {
          const result = useBeforeAll(async () =>
            runRhx({
              cmd: 'provision.terraform plan --env prep',
              cwd: scene.tempDir,
            }),
          );

          then(
            'it reached its runtime peers and belays at the pin (exit 2)',
            () => {
              // the nest peer frames the header and the operations library reads the pin; a
              // dist that dropped either would fault with exit 1 before this belay
              expectExitWithRender({ result, exitCode: 2 });
              expect(result.output).toContain('required_version');
              expect(result.output).toContain('>= 999.0');
            },
          );

          then('it never reached the credential export', () => {
            expect(result.output).not.toContain('export credentials from');
          });
        },
      );

      when(
        '[t4] deploy runs --env prep in a repo that declares no prep command',
        () => {
          // ghlitch's own package.json, linked into the temp repo, declares no deploy:prep nor
          // deploy:dev, so the verb belays at the command read: after it sourced its nest peer,
          // before any credential read
          const result = useBeforeAll(async () =>
            runRhx({ cmd: 'deploy --env prep', cwd: scene.tempDir }),
          );

          then(
            'it reached its nest peer and belays on the absent command (exit 2)',
            () => {
              expectExitWithRender({ result, exitCode: 2 });
              expect(result.output).toContain('deploy:prep');
              expect(result.output).not.toContain('export credentials from');
            },
          );

          then('the render matches snapshot (visual vibecheck)', () => {
            expect(result.output).toMatchSnapshot();
          });
        },
      );

      when('[t5] provision.database applies to prod with no grant', () => {
        // the prod gate runs after the verb sourced its operator nest peer, and before any
        // credential or database act; with no grant it refuses
        const result = useBeforeAll(async () =>
          runRhx({
            cmd: 'provision.database --which livedb --env prod --mode apply',
            cwd: scene.tempDir,
          }),
        );

        then('it reached its nest peer and the gate refuses (exit 2)', () => {
          expectExitWithRender({ result, exitCode: 2 });
          expect(result.output).toContain('provision.uses');
          expect(result.output).not.toContain('export credentials from');
        });

        then('the render matches snapshot (visual vibecheck)', () => {
          expect(result.output).toMatchSnapshot();
        });
      });
    },
  );
});
