import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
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

/**
 * .what = the stderr of an rhx call, less rhachet's own runner frame
 * .why  = on a nonzero exit rhachet frames the run on stderr (`🪨 run solid skill …`,
 *         `└─ ✋ blocked by constraints`); that frame is the runner's, not the verb's. what
 *         remains is whatever the verb itself wrote to stderr, which a belay should leave empty
 */
const asStderrBeyondRunner = (stderr: string): string =>
  stderr
    // biome-ignore lint/suspicious/noControlCharactersInRegex: strip ansi color codes
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .filter(
      (line) =>
        !line.startsWith('🪨 run solid skill ') &&
        line.trim() !== '└─ ✋ blocked by constraints',
    )
    .join('\n')
    .trim();

/**
 * .what = mask only the parts of the pin render that name the host's own terraform
 * .why  = the verdict reads a version, none, or a tfenv shim per host. every variant
 *         shares the root's `pin:` line, which stays unmasked; the host-specific text (the
 *         `blocked:` label, the header after its class, the fix) masks in place, and the
 *         `found:` line drops, since a tfenv shim prints none. so one snapshot holds on
 *         every host and still shows the pin and the root it was read from
 */
const asHostTerraformMasked = (output: string): string =>
  output
    .split('\n')
    .filter((line) => !/^\s*├─ found: /.test(line))
    .map((line) =>
      line
        .replace(/^(\s*└─ blocked: ).*$/, '$1<host terraform verdict>')
        .replace(/^(✋ ConstraintError: ).*$/, '$1<host terraform verdict>')
        .replace(/^(\s*└─ fix: ).*$/, '$1<the fix for the host terraform>'),
    )
    .join('\n');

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
            // a terraform root whose pin no real terraform admits, so the verb belays at
            // the pin check on any host — after it sourced its runtime peers, before
            // credentials
            {
              at: 'provision/aws/environments/prep',
              to: 'src/domain.roles/deployer/skills/.test/assets/tf.env.unsatisfiable',
            },
            // a root whose pin the verb cannot read: it belays on a pure read, before any
            // probe of the host's terraform, so its render is the same on every host
            {
              at: 'provision/aws/environments/prod',
              to: 'src/domain.roles/deployer/skills/.test/assets/tf.env.unquoted-pin',
            },
          ],
        });
        const initOutput = execSync(
          'npx rhachet init --roles ghlitch/deployer',
          { cwd: tempDir, encoding: 'utf8', stdio: 'pipe' },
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
            'aws.cloudformation.rollback.sh',
            'provision.terraform.sh',
            'provision.terraform.operations.sh',
            'provision.database.sh',
            'provision.declastruct.sh',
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
          // peer verbs this route touched; their shipped forms are proven here too
          rollback: runRhx({
            cmd: 'aws.cloudformation.rollback help',
            cwd: scene.tempDir,
          }),
          declastruct: runRhx({
            cmd: 'provision.declastruct help',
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
          expect(helps.rollback.exitCode).toBe(0);
          expect(helps.rollback.output).toContain(
            'aws.cloudformation.rollback',
          );
          expect(helps.declastruct.exitCode).toBe(0);
          expect(helps.declastruct.output).toContain('provision.declastruct');
        });

        then('each help render matches snapshot (visual vibecheck)', () => {
          expect({
            deploy: helps.deploy.output,
            status: helps.status.output,
            terraform: helps.terraform.output,
            database: helps.database.output,
            rollback: helps.rollback.output,
            declastruct: helps.declastruct.output,
          }).toMatchSnapshot();
        });
      });

      when('[t2] each verb is called without its required args', () => {
        const belays = useBeforeAll(async () => ({
          deploy: runRhx({ cmd: 'deploy', cwd: scene.tempDir }),
          status: runRhx({
            cmd: 'aws.cloudformation.status',
            cwd: scene.tempDir,
          }),
          rollback: runRhx({
            cmd: 'aws.cloudformation.rollback',
            cwd: scene.tempDir,
          }),
          declastruct: runRhx({
            cmd: 'provision.declastruct',
            cwd: scene.tempDir,
          }),
        }));

        then('each belays (exit 2) and names the arg it lacks', () => {
          expect(belays.deploy.exitCode).toBe(2);
          expect(belays.deploy.output).toContain('--env');
          expect(belays.status.exitCode).toBe(2);
          expect(belays.status.output).toContain('--env');
          expect(belays.rollback.exitCode).toBe(2);
          expect(belays.rollback.output).toContain('--env');
          expect(belays.declastruct.exitCode).toBe(2);
          expect(belays.declastruct.output).toContain('--wish');
        });

        then('none writes to stderr beyond the runner frame', () => {
          expect(asStderrBeyondRunner(belays.deploy.stderr)).toEqual('');
          expect(asStderrBeyondRunner(belays.status.stderr)).toEqual('');
          expect(asStderrBeyondRunner(belays.rollback.stderr)).toEqual('');
          expect(asStderrBeyondRunner(belays.declastruct.stderr)).toEqual('');
        });

        then('each belay render matches snapshot (visual vibecheck)', () => {
          expect({
            deploy: belays.deploy.output,
            status: belays.status.output,
            rollback: belays.rollback.output,
            declastruct: belays.declastruct.output,
          }).toMatchSnapshot();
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

          // no stderr assert here: a tfenv shim on the host writes its own error to stderr,
          // which the verdict cites ("its error is above"), so this stderr varies by host
          then('it never reached the credential export', () => {
            expect(result.output).not.toContain('export credentials from');
          });

          // the verdict names the host's own terraform (a version, none, or a tfenv shim),
          // which differs between hosts, so each line that names it masks whole
          then('the render matches snapshot (visual vibecheck)', () => {
            expect(asHostTerraformMasked(result.output)).toMatchSnapshot();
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
              expect(asStderrBeyondRunner(result.stderr)).toEqual('');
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
          expect(asStderrBeyondRunner(result.stderr)).toEqual('');
        });

        then('the render matches snapshot (visual vibecheck)', () => {
          expect(result.output).toMatchSnapshot();
        });
      });

      when(
        '[t6] provision.terraform plans a root whose pin the verb cannot read',
        () => {
          const result = useBeforeAll(async () =>
            runRhx({
              cmd: 'provision.terraform plan --env prod',
              cwd: scene.tempDir,
            }),
          );

          then('it belays on the pure read (exit 2)', () => {
            expectExitWithRender({ result, exitCode: 2 });
            expect(result.output).toContain('unreadable terraform pin');
            expect(result.output).not.toContain('export credentials from');
            expect(asStderrBeyondRunner(result.stderr)).toEqual('');
          });

          then('the render matches snapshot (visual vibecheck)', () => {
            expect(result.output).toMatchSnapshot();
          });
        },
      );
    },
  );
});
