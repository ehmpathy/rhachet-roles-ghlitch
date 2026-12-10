import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import { expectNoStrayLines } from '@src/domain.roles/.test/expectNoStrayLines';
import {
  genStubBinPath,
  PATH_WITHOUT_RHX,
} from '@src/domain.roles/.test/runRoleSkill';

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DEPLOYER_FIXTURE, runDeployerSkill } from './.test/runDeployerSkill';

/**
 * .what = render clamps for every critipath of the `aws.cloudformation.status` contract
 * .why  = this skill had NO integration suite at all — not one render of it had ever been
 *         observed by a test. it is also the skill every kin belay points a human at
 *         (`hint: rhx aws.cloudformation.status --stack ...`), so its render is the one a
 *         human reads at the worst moment, and it was the least clamped in the role.
 *
 *         what the absence hid, all found by a structural sweep rather than by a failure:
 *           1. `   status` and `   failed events` wore NO branch glyph — neither blank,
 *              nor mascot, nor header, nor tree item
 *           2. the header closed on its FIRST item (`└─ stack:`), so every later block
 *              printed beneath a tree that had already ended
 *           3. the two credential belays exited 1 with the tree open and no `└─` close
 *           4. the terminal `🐈 smooth sailin!` carried no artifact block, so the run
 *              ended on a cat with no verdict
 *           5. `--env` / `--stack` took `$2` with no guard, so a flag in last position
 *              tripped a cryptic `set -u` crash rather than a belay
 */

const setupRepo = (input: { slug: string }): string =>
  genTempDir({
    slug: input.slug,
    git: true,
    symlink: [
      { at: 'node_modules', to: 'node_modules' },
      { at: '.agent/keyrack.yml', to: `${DEPLOYER_FIXTURE}/keyrack.yml` },
      // the skill derives its stack name from package.json#name — `svc-test` in the
      // fixture, so every stack name below reads `svc-test-<env>`
      { at: 'package.json', to: `${DEPLOYER_FIXTURE}/package.json` },
    ],
  });

const runStatus = (input: {
  args: string;
  cwd: string;
}): { stdout: string; stderr: string; exitCode: number } =>
  runDeployerSkill(
    {
      skill: 'aws.cloudformation.status.sh',
      args: input.args,
      cwd: input.cwd,
    },
    { env: { PATH: PATH_WITHOUT_RHX } },
  );

/**
 * .what = assert a render that OPENS the header tree also CLOSES it
 * .why  = the credential read sits INSIDE the header tree, between `├─ stack` and the
 *         `└─ failed events` close. an exit taken between the two must close the tree, or
 *         it leaves items under no close — the half-drawn shape a `toContain` cannot see
 *         (rule.require.nest-subskill-output-in-buckets).
 */
const expectHeaderTreeClosed = (input: { out: string }): void => {
  // the header must be there: a render that never opens its tree is itself the regression
  const headerAt = input.out.indexOf('⛵ aws.cloudformation.status --');
  expect(headerAt).toBeGreaterThan(-1);

  // the header's own tree runs to the first blank line; its close must sit inside it, not
  // in the belay that follows
  const tree = input.out.slice(headerAt).split('\n\n')[0];
  expect(tree).toMatch(/\n {3}└─ /);
};

/**
 * .what = run status with the stub bin first on PATH, against a declared set of stacks
 * .why  = the removed-stack read and the prep-stage probe both need an account that holds
 *         some stacks and not others. STUB_CFN_STACKS declares exactly which, so each case
 *         names its account rather than inherit one (rule.require.hermetic-tests).
 */
const runStatusWithStubs = (input: {
  args: string;
  cwd: string;
  env: Record<string, string>;
}) =>
  runDeployerSkill(
    {
      skill: 'aws.cloudformation.status.sh',
      args: input.args,
      cwd: input.cwd,
    },
    { env: { PATH: genStubBinPath({ cwd: input.cwd }), ...input.env } },
  );

/**
 * .what = a render with each event's clock masked as `[time]`
 * .why  = check.timestamps forbids a clock in any tracked file, snapshots included. the
 *         event order and the date stay visible; only the time of day is masked
 */
const asTimesMasked = (out: string): string =>
  out.replace(
    /([0-9]{4}-[0-9]{2}-[0-9]{2}) [0-9]{2}:[0-9]{2}:[0-9]{2}Z/g,
    '$1 [time]',
  );

/**
 * .what = the aws calls a run made, one argv per line, from the stub's log
 */
const getAllAwsCalls = (input: { cwd: string }): string[] =>
  existsSync(join(input.cwd, '.stub.aws.calls'))
    ? readFileSync(join(input.cwd, '.stub.aws.calls'), 'utf-8')
        .split('\n')
        .filter(Boolean)
    : [];

describe('aws.cloudformation.status (contract renders)', () => {
  given('[case1] help is requested', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'cfn-status-help' });
      return {
        bare: runStatus({ args: 'help', cwd: dir }),
        long: runStatus({ args: '--help', cwd: dir }),
        short: runStatus({ args: '-h', cwd: dir }),
        helpLate: runStatus({ args: '--env prep --help', cwd: dir }),
      };
    });

    when('[t0] help is the first token', () => {
      then('it exits 0', () => {
        expect(scene.bare.exitCode).toBe(0);
      });

      then('the full help stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.bare.stdout).toMatchSnapshot();
      });
    });

    when('[t1] help arrives as a flag, in either form', () => {
      then('--help and -h render identically to the bare form', () => {
        expect(scene.long.stdout).toEqual(scene.bare.stdout);
        expect(scene.short.stdout).toEqual(scene.bare.stdout);
        expect(scene.long.exitCode).toBe(0);
        expect(scene.short.exitCode).toBe(0);
      });
    });

    when('[t2] help arrives AFTER another flag', () => {
      // help is read in the parse loop, so its position must not matter: rhx prepends
      // --skill/--repo/--role, and a help that only fired as $1 would never fire there
      then('it still renders the same help and exits 0', () => {
        expect(scene.helpLate.exitCode).toBe(0);
        expect(scene.helpLate.stdout).toEqual(scene.bare.stdout);
      });
    });
  });

  given('[case2] argument constraints belay before any work is done', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'cfn-status-args' });
      return {
        absent: runStatus({ args: '', cwd: dir }),
        // `test` is a real env on kin skills but not on this one — the transposition a
        // human actually makes, not a nonsense token
        badEnv: runStatus({ args: '--env test', cwd: dir }),
        unknown: runStatus({ args: '--stak svc-test-dev', cwd: dir }),
      };
    });

    when('[t0] neither --env nor --stack is passed', () => {
      then('it is a constraint (exit 2) and matches snapshot', () => {
        expect(scene.absent.exitCode).toBe(2);
        expect(scene.absent.stdout).toMatchSnapshot();
      });
    });

    when('[t1] --env names an env this skill does not serve', () => {
      then('it names the valid set and matches snapshot', () => {
        expect(scene.badEnv.exitCode).toBe(2);
        expect(scene.badEnv.stdout).toMatchSnapshot();
      });
    });

    when('[t2] an unknown flag is passed', () => {
      then('it is a constraint (exit 2) and matches snapshot', () => {
        expect(scene.unknown.exitCode).toBe(2);
        expect(scene.unknown.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case3] a flag is passed with no value', () => {
    // before require_val, `$2` was read unguarded under `set -u`. a flag in last position
    // tripped `unbound variable` — a crash, not a belay — and `--env --stack x` silently
    // set ENV='--stack' and ate the next flag whole.
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'cfn-status-absent-value' });
      return {
        envLast: runStatus({ args: '--env', cwd: dir }),
        stackLast: runStatus({ args: '--stack', cwd: dir }),
        envSwallows: runStatus({
          args: '--env --stack svc-test-dev',
          cwd: dir,
        }),
      };
    });

    when('[t0] --env is the last token', () => {
      then('it belays with the valid set, never a set -u crash', () => {
        expect(scene.envLast.exitCode).toBe(2);
        expect(scene.envLast.stdout).toMatchSnapshot();
      });

      // the negative control. a `set -u` crash also exits non-zero, so the exit code alone
      // cannot tell a belay from the crash this guard exists to prevent.
      then('it does NOT crash on an unbound variable', () => {
        expect(scene.envLast.stderr).not.toContain('unbound variable');
      });
    });

    when('[t1] --stack is the last token', () => {
      then('it belays with no fabricated value set', () => {
        expect(scene.stackLast.exitCode).toBe(2);
        expect(scene.stackLast.stdout).toMatchSnapshot();
      });
    });

    when('[t2] --env would swallow the flag that follows it', () => {
      then('it belays about --env, not about --stack', () => {
        expect(scene.envSwallows.exitCode).toBe(2);
        expect(scene.envSwallows.stdout).toContain('absent value for --env');
        expect(scene.envSwallows.stdout).not.toContain('--stack');
      });
    });
  });

  given('[case4] the credential read finds no profile', () => {
    // rhx is off PATH, so `rhx keyrack get ... || echo ""` yields empty and the skill takes
    // its absent-credential path — the one a human hits with a locked keyrack. this exit
    // happens with the header tree OPEN, so it is the case that clamps the `halted:` close.
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'cfn-status-no-creds' });
      return {
        byEnv: runStatus({ args: '--env prep', cwd: dir }),
        byStack: runStatus({ args: '--stack custom-stack', cwd: dir }),
        byProdStack: runStatus({ args: '--stack svc-test-prod', cwd: dir }),
        byStackWithEnv: runStatus({
          args: '--stack custom-stack --env prod',
          cwd: dir,
        }),
      };
    });

    when('[t0] the run reaches the credential read', () => {
      then('it is a malfunction (exit 1)', () => {
        expect(scene.byEnv.exitCode).toBe(1);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.byEnv.stdout).toMatchSnapshot();
      });

      then('the open tree is closed before the belay', () => {
        expectHeaderTreeClosed({ out: scene.byEnv.stdout });
      });

      // the close-line word is keyed to the exit code: `halted:` for 1, `blocked:` for 2
      // (rule.require.consistent-skill-contracts). the negative control is what has teeth
      // — the wrong word would still contain the right one's neighbours.
      then('the close names the outcome with the exit-1 word', () => {
        expect(scene.byEnv.stdout).toContain(
          '   └─ halted: absent credentials',
        );
        expect(scene.byEnv.stdout).not.toContain('   └─ blocked:');
      });

      then('no line falls outside the tree vocabulary', () => {
        expectNoStrayLines({ out: scene.byEnv.stdout, artifact: '⛵' });
      });
    });

    when('[t1] --stack overrides --env', () => {
      then('the header carries the explicit stack name', () => {
        expect(scene.byStack.exitCode).toBe(1);
        expect(scene.byStack.stdout).toContain(
          '⛵ aws.cloudformation.status --stack custom-stack',
        );
        expect(scene.byStack.stdout).toMatchSnapshot();
      });
    });

    // a named stack is read with the keys of its own account: prep keys on a prod stack
    // read it as absent and blame the name
    when('[t2] --stack names a stack of one account', () => {
      then('an unsuffixed stack reads with prep keys', () => {
        expect(scene.byStack.stdout).toContain(
          'absent AWS_PROFILE from keyrack for env=prep',
        );
      });

      then('a -prod stack reads with prod keys', () => {
        expect(scene.byProdStack.exitCode).toBe(1);
        expect(scene.byProdStack.stdout).toContain(
          'absent AWS_PROFILE from keyrack for env=prod',
        );
      });

      then('--env beside --stack names the account', () => {
        expect(scene.byStackWithEnv.exitCode).toBe(1);
        expect(scene.byStackWithEnv.stdout).toContain(
          'absent AWS_PROFILE from keyrack for env=prod',
        );
      });

      // one snapshot per render: the repo's render contract grades each entry as one render
      then('the -prod stack render matches snapshot (visual vibecheck)', () => {
        expect(scene.byProdStack.stdout).toMatchSnapshot();
      });

      then(
        'the --stack with --env render matches snapshot (visual vibecheck)',
        () => {
          expect(scene.byStackWithEnv.stdout).toMatchSnapshot();
        },
      );
    });
  });

  given('[case5] the status runs to completion with no failed events', () => {
    // the happy path, and the coverage this suite most lacked: every case above belays at
    // or before the credential read, so the whole tail — the status block, the event
    // block, the terminal artifact block — had never been rendered by a test. the stub bin
    // answers the credential export and both cloudformation calls, so the branch is
    // reachable with no aws account (rule.require.hermetic-tests).
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'cfn-status-clean' });
      return runDeployerSkill(
        {
          skill: 'aws.cloudformation.status.sh',
          args: '--env prep',
          cwd: dir,
        },
        {
          env: {
            PATH: genStubBinPath({ cwd: dir }),
            STUB_CFN_STATUS: 'UPDATE_COMPLETE',
            STUB_CFN_REASON: '',
            // the prep stage this repo deployed is `dev` alone, as svc-app-usage-events's
            // is; `--env prep` finds it rather than assume it (F07)
            STUB_CFN_STACKS: 'svc-test-dev=UPDATE_COMPLETE',
          },
        },
      );
    });

    when('[t0] the stack is healthy', () => {
      // the guard on this whole case. if a belay ever creeps back in ahead of the status
      // read, this reddens instead of the tree controls below quietly held over a render
      // that never happened.
      then('the run REACHES the status read (exit 0)', () => {
        expect(scene.exitCode).toBe(0);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.stdout).toMatchSnapshot();
      });

      then('no line falls outside the tree vocabulary', () => {
        expectNoStrayLines({ out: scene.stdout, artifact: '⛵' });
      });

      // the two strays, each with its glyph-less form as the negative control. that form
      // is exactly what the defect emitted, so it is the assertion with teeth.
      // in the prep tree, a stack's fields are children of its `├─ stack:` branch, behind
      // the `│` gutter of the tree that continues below them
      then('the status fields are tree items, never a glyph-less block', () => {
        expect(scene.stdout).toContain('   │  ├─ status: UPDATE_COMPLETE');
        expect(scene.stdout).not.toContain('   status\n');
      });

      then(
        'the event block is the branch close, never a glyph-less block',
        () => {
          expect(scene.stdout).toContain('   │  └─ failed events');
          expect(scene.stdout).not.toContain('   failed events\n');
        },
      );

      // the OTHER arm of the reason branch, which case6 covers in its populated form.
      // this arm was skipped on the first pass: the stub read STUB_CFN_REASON with `:-`,
      // so an explicit empty value fell through to the default and a healthy stack
      // rendered a failure reason. the snapshot showed it; no assertion would have.
      then('an absent stack reason renders as (none)', () => {
        expect(scene.stdout).toContain('   │  ├─ status reason: (none)');
        expect(scene.stdout).not.toContain('├─ status reason: update failed');
      });

      // a `└─` item hosts its children 3 deeper — no gutter, because no item follows
      // (rule.require.nest-subskill-output-in-buckets, the indent rule). at the same depth
      // the `(none)` would read as a peer of `failed events`, not as its child.
      then('the empty event list nests under the item that opened it', () => {
        expect(scene.stdout).toContain('   │     └─ (none)');
        expect(scene.stdout).not.toMatch(/^ {3}│ {2}└─ \(none\)$/m);
      });

      // one ⛵ header per mascot (render.contract): each known stack is a branch of the
      // probe tree, never a header of its own
      then('one probe tree, one branch per known stack, one verdict', () => {
        const headers = scene.stdout
          .split('\n')
          .filter((line) => line.startsWith('⛵ aws.cloudformation.status'));
        expect(headers).toEqual([
          '⛵ aws.cloudformation.status --env prep',
          '⛵ aws.cloudformation.status --env prep',
        ]);
        expect(scene.stdout).toContain('   ├─ stack: svc-test-dev\n');
        expect(scene.stdout).toContain('   └─ read: 1 stack\n');
      });

      // the terminal mascot used to stand alone, so the run ended on a cat and no verdict.
      then('the terminal mascot carries an artifact block', () => {
        expect(scene.stdout).toContain(
          '🐈 smooth sailin!\n\n⛵ aws.cloudformation.status --env prep\n   └─ svc-test-dev: UPDATE_COMPLETE',
        );
      });
    });
  });

  given('[case6] the stack holds failed events', () => {
    // the OTHER arm of the event block — the jq that draws the nested list. under the
    // default stub no event carries a FAILED status, so that jq would never run and the
    // `(none)` arm alone would stand for both. two events, so both the `├─` and the `└─`
    // arm of the jq are observed in one render.
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'cfn-status-failed' });
      return runDeployerSkill(
        {
          skill: 'aws.cloudformation.status.sh',
          args: '--env prod',
          cwd: dir,
        },
        {
          env: {
            PATH: genStubBinPath({ cwd: dir }),
            STUB_CFN_STATUS: 'UPDATE_ROLLBACK_FAILED',
            STUB_CFN_EVENTS: 'failed',
          },
        },
      );
    });

    when('[t0] the event list is rendered', () => {
      then('the run REACHES the event read (exit 0)', () => {
        expect(scene.exitCode).toBe(0);
      });

      then(
        'the header echoes the flag the caller passed, not a --stack',
        () => {
          expect(scene.stdout).toContain(
            '⛵ aws.cloudformation.status --env prod\n   ├─ stack: svc-test-prod\n',
          );
          expect(scene.stdout).not.toContain('--stack svc-test-prod');
        },
      );

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(asTimesMasked(scene.stdout)).toMatchSnapshot();
      });

      then('no line falls outside the tree vocabulary', () => {
        expectNoStrayLines({ out: scene.stdout, artifact: '⛵' });
      });

      // each event nests under `└─ failed events` at 6 spaces, and each event's reason
      // nests under IT. the depths are the whole claim here — a flat list at 3 spaces
      // would read as siblings of the tree's own items, which is what it used to render.
      //
      // the order is the api's own, newest first — this skill does NOT reverse, where its
      // kin aws.cloudformation.rollback does. the snapshot records that divergence rather
      // than let it pass unseen.
      then('the events nest under the item that opened them', () => {
        expect(scene.stdout).toMatch(/^ {6}├─ .* TheStackItself /m);
        expect(scene.stdout).toMatch(
          /^ {6}│ {2}└─ resource did not stabilize$/m,
        );
        expect(scene.stdout).toMatch(/^ {6}└─ .* ApiHandlerLambdaFunction /m);
        expect(scene.stdout).toMatch(/^ {9}└─ handler\.zip absent /m);
      });

      then('no event renders at the tree own depth', () => {
        expect(scene.stdout).not.toMatch(/^ {3}├─ .* UPDATE_FAILED/m);
      });

      // the reason carried by the stack itself, distinct from the per-event reasons.
      then('the stack reason is a tree item', () => {
        expect(scene.stdout).toContain('   ├─ status reason: update failed on');
      });
    });
  });

  given('[case7] a stack name with no live stack and removed stacks', () => {
    // a failed first create rolls back and DELETES the stack (app-marketplace-web prep,
    // SsrLambdaFunction, run 46429896817). describe by name then answers `does not exist`,
    // and the reason the create failed was lost. the removed stack is still readable by
    // its stack id, and that read is the whole point of the verb on a failed create.
    const scene = useBeforeAll(async () => {
      const one = setupRepo({ slug: 'cfn-status-removed' });
      const many = setupRepo({ slug: 'cfn-status-removed-many' });
      const cascade = setupRepo({ slug: 'cfn-status-removed-cascade' });
      return {
        cascade: runStatusWithStubs({
          args: '--stack svc-test-prep',
          cwd: cascade,
          env: {
            STUB_CFN_STACKS: 'svc-test-prep=DELETE_COMPLETE@2026-12-01',
            STUB_CFN_REMOVED_CASCADE: '1',
          },
        }),
        one: {
          result: runStatusWithStubs({
            args: '--stack svc-test-prep',
            cwd: one,
            env: {
              STUB_CFN_STACKS: 'svc-test-prep=DELETE_COMPLETE@2026-12-01',
            },
          }),
          calls: () => getAllAwsCalls({ cwd: one }),
        },
        many: {
          result: runStatusWithStubs({
            args: '--stack svc-test-prep',
            cwd: many,
            env: {
              STUB_CFN_STACKS:
                'svc-test-prep=DELETE_COMPLETE@2026-12-01,svc-test-prep=DELETE_COMPLETE@2026-11-01',
            },
          }),
        },
      };
    });

    when('[t0] status runs', () => {
      then('it exits 0', () => {
        expect({
          exitCode: scene.one.result.exitCode,
          stderr: scene.one.result.stderr,
        }).toEqual({ exitCode: 0, stderr: '' });
      });

      then('it reads the removed stack by its stack id', () => {
        expect(scene.one.result.stdout).toContain(
          '   ├─ removed: read by its stack id arn:aws:cloudformation:us-east-1:000000000000:stack/svc-test-prep/stub-id-1',
        );
        expect(scene.one.result.stdout).toContain(
          '   ├─ status: DELETE_COMPLETE',
        );
      });

      then('stdout names the failed resource and its reason', () => {
        expect(scene.one.result.stdout).toMatch(
          /^ {6}└─ .* SsrLambdaFunction \(CREATE_FAILED\)$/m,
        );
        expect(scene.one.result.stdout).toContain(
          '         └─ Resource handler returned message: Unzipped size must be smaller than 262144000 bytes',
        );
      });

      then('the events are read in full, never capped at 50 (F03)', () => {
        const eventReads = scene.one
          .calls()
          .filter((call) =>
            call.startsWith('cloudformation describe-stack-events'),
          );
        expect(eventReads).toHaveLength(1);
        expect(eventReads[0]).toContain('--stack-name arn:');
        expect(eventReads[0]).not.toContain('--max-items');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(asTimesMasked(scene.one.result.stdout)).toMatchSnapshot();
      });

      then('no line falls outside the tree vocabulary', () => {
        expectNoStrayLines({ out: scene.one.result.stdout, artifact: '⛵' });
      });
    });

    when('[t1] several removed stacks carry the name', () => {
      then('it reads the latest, by deletion time', () => {
        expect(scene.many.result.exitCode).toBe(0);
        expect(scene.many.result.stdout).toContain(
          'stack/svc-test-prep/stub-id-1',
        );
        expect(scene.many.result.stdout).not.toContain(
          'stack/svc-test-prep/stub-id-2',
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(asTimesMasked(scene.many.result.stdout)).toMatchSnapshot();
      });
    });

    when(
      '[t2] the failed create cascaded "Resource creation cancelled" across its peers',
      () => {
        // the shape a real failed create leaves: one original failure, buried under a
        // cancellation per peer. the clamp is order-agnostic on purpose: it asserts the
        // original is rendered at all, and leaves its place in the list to the
        // root-cause-first dream, which will reorder it
        then('the original failure and its reason are rendered', () => {
          expect(scene.cascade.exitCode).toBe(0);
          expect(scene.cascade.stdout).toMatch(
            /SsrLambdaFunction \(CREATE_FAILED\)$/m,
          );
          expect(scene.cascade.stdout).toContain(
            'Resource handler returned message: Unzipped size must be smaller than 262144000 bytes',
          );
        });

        then('every cancelled peer is rendered too, none dropped', () => {
          for (const peer of [
            'ApiGatewayRestApi',
            'IamRoleLambdaExecution',
            'ServerlessDeploymentBucket',
          ])
            expect(scene.cascade.stdout).toMatch(
              new RegExp(`${peer} \\(CREATE_FAILED\\)$`, 'm'),
            );
        });

        then('the render matches snapshot (times masked)', () => {
          // the snapshot pins today's order too; when the root-cause-first dream lifts the
          // original to the top, this snapshot is the diff a reviewer reads
          expect(asTimesMasked(scene.cascade.stdout)).toMatchSnapshot();
        });
      },
    );
  });

  given('[case8] a stack name with no live and no removed stack', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'cfn-status-never' });
      return runStatusWithStubs({
        args: '--stack svc-test-ghost',
        cwd: dir,
        env: { STUB_CFN_STACKS: 'svc-test-other=UPDATE_COMPLETE' },
      });
    });

    when('[t0] status runs', () => {
      then(
        'it exits 1, names the absent stack, and hints --env or --stack',
        () => {
          expect(scene.exitCode).toBe(1);
          expect(scene.stdout).toContain(
            'no live stack and no removed stack named svc-test-ghost',
          );
          expect(scene.stdout).toContain(
            'hint: check --env, or name the stack with --stack <name>',
          );
          expectHeaderTreeClosed({ out: scene.stdout });
        },
      );

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.stdout).toMatchSnapshot();
      });
    });
  });

  given(
    '[case9] describe-stacks fails for another reason (expired token)',
    () => {
      const scene = useBeforeAll(async () => {
        const dir = setupRepo({ slug: 'cfn-status-denied' });
        return {
          result: runStatusWithStubs({
            args: '--stack svc-test-prep',
            cwd: dir,
            env: { STUB_CFN_DENIED: '1' },
          }),
          calls: () => getAllAwsCalls({ cwd: dir }),
        };
      });

      when('[t0] status runs', () => {
        then('it exits 1 and surfaces the aws error as is', () => {
          expect(scene.result.exitCode).toBe(1);
          expect(scene.result.stderr).toContain('ExpiredToken');
        });

        then('it never reads the failure as a removed stack', () => {
          expect(scene.result.stdout).not.toContain('removed:');
          expect(
            scene.calls().filter((call) => call.includes('list-stacks')),
          ).toEqual([]);
          expectHeaderTreeClosed({ out: scene.result.stdout });
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.result.stdout).toMatchSnapshot();
        });
      });
    },
  );

  given('[case10] a live stack, named', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'cfn-status-live' });
      return {
        result: runStatusWithStubs({
          args: '--stack svc-test-prep',
          cwd: dir,
          env: { STUB_CFN_STACKS: 'svc-test-prep=UPDATE_COMPLETE' },
        }),
        calls: () => getAllAwsCalls({ cwd: dir }),
      };
    });

    when('[t0] status runs', () => {
      then('no list-stacks call is made, and no removed line renders', () => {
        expect(scene.result.exitCode).toBe(0);
        expect(scene.result.stdout).not.toContain('removed:');
        expect(
          scene.calls().filter((call) => call.includes('list-stacks')),
        ).toEqual([]);
      });

      then('its events are the latest 50, as before', () => {
        const eventReads = scene
          .calls()
          .filter((call) =>
            call.startsWith('cloudformation describe-stack-events'),
          );
        expect(eventReads).toEqual([
          'cloudformation describe-stack-events --stack-name svc-test-prep --max-items 50 --output json',
        ]);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(asTimesMasked(scene.result.stdout)).toMatchSnapshot();
      });
    });
  });

  given(
    '[case11] --env prep reads the prep stacks the repo deployed (F07)',
    () => {
      // each repo declares its prep stage in shell: app-marketplace-web#439 deploys
      // `-prep`, svc-app-usage-events `-dev`, svc-jobs both. the verb reads whichever
      // cloudformation knows, rather than assume `-dev`.
      const scene = useBeforeAll(async () => {
        const prepOnly = setupRepo({ slug: 'cfn-status-prep-only' });
        const both = setupRepo({ slug: 'cfn-status-prep-both' });
        const neither = setupRepo({ slug: 'cfn-status-prep-neither' });
        return {
          prepOnly: runStatusWithStubs({
            args: '--env prep',
            cwd: prepOnly,
            env: { STUB_CFN_STACKS: 'svc-test-prep=UPDATE_COMPLETE' },
          }),
          both: runStatusWithStubs({
            args: '--env prep',
            cwd: both,
            env: {
              STUB_CFN_STACKS:
                'svc-test-dev=UPDATE_COMPLETE,svc-test-prep=UPDATE_COMPLETE',
            },
          }),
          neither: runStatusWithStubs({
            args: '--env prep',
            cwd: neither,
            env: { STUB_CFN_STACKS: 'svc-test-other=UPDATE_COMPLETE' },
          }),
          devRemoved: runStatusWithStubs({
            args: '--env prep',
            cwd: setupRepo({ slug: 'cfn-status-prep-dev-removed' }),
            env: {
              STUB_CFN_STACKS:
                'svc-test-prep=UPDATE_COMPLETE,svc-test-dev=DELETE_COMPLETE@2026-12-01',
            },
          }),
          prepRemoved: runStatusWithStubs({
            args: '--env prep',
            cwd: setupRepo({ slug: 'cfn-status-prep-prep-removed' }),
            env: {
              STUB_CFN_STACKS:
                'svc-test-dev=UPDATE_COMPLETE,svc-test-prep=DELETE_COMPLETE@2026-12-01',
            },
          }),
        };
      });

      when('[t2] a live -prep beside a removed -dev (F08)', () => {
        // the removed stage still renders: a crew that moved from `-dev` to `-prep` sees
        // the old stage's last failure beside the new one, and judges it for themselves
        then(
          'both branches render, -prep first, -dev read by its stack id',
          () => {
            expect(scene.devRemoved.exitCode).toBe(0);
            const prepAt = scene.devRemoved.stdout.indexOf(
              '   ├─ stack: svc-test-prep\n',
            );
            const devAt = scene.devRemoved.stdout.indexOf(
              '   ├─ stack: svc-test-dev\n',
            );
            expect(prepAt).toBeGreaterThan(-1);
            expect(devAt).toBeGreaterThan(prepAt);
            expect(scene.devRemoved.stdout).toContain(
              '   │  ├─ removed: read by its stack id arn:aws:cloudformation:us-east-1:000000000000:stack/svc-test-dev/',
            );
            expect(scene.devRemoved.stdout).toContain(
              '   └─ svc-test-dev: DELETE_COMPLETE',
            );
          },
        );

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(asTimesMasked(scene.devRemoved.stdout)).toMatchSnapshot();
        });

        then('no line falls outside the tree vocabulary', () => {
          expectNoStrayLines({ out: scene.devRemoved.stdout, artifact: '⛵' });
        });
      });

      when('[t3] a removed -prep beside a live -dev', () => {
        then(
          'both branches render, -prep first, -prep read by its stack id',
          () => {
            expect(scene.prepRemoved.exitCode).toBe(0);
            const prepAt = scene.prepRemoved.stdout.indexOf(
              '   ├─ stack: svc-test-prep\n',
            );
            const devAt = scene.prepRemoved.stdout.indexOf(
              '   ├─ stack: svc-test-dev\n',
            );
            expect(prepAt).toBeGreaterThan(-1);
            expect(devAt).toBeGreaterThan(prepAt);
            expect(scene.prepRemoved.stdout).toContain(
              '   │  ├─ removed: read by its stack id arn:aws:cloudformation:us-east-1:000000000000:stack/svc-test-prep/',
            );
          },
        );

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(asTimesMasked(scene.prepRemoved.stdout)).toMatchSnapshot();
        });
      });

      when('[t4] only the -prep stack is known', () => {
        then('it reads svc-test-prep, and never svc-test-dev', () => {
          expect(scene.prepOnly.exitCode).toBe(0);
          expect(scene.prepOnly.stdout).toContain(
            '   ├─ stack: svc-test-prep\n',
          );
          expect(scene.prepOnly.stdout).not.toContain('svc-test-dev');
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.prepOnly.stdout).toMatchSnapshot();
        });
      });

      when('[t6] both are known', () => {
        then('one branch per stack, svc-test-prep first', () => {
          expect(scene.both.exitCode).toBe(0);
          const prepAt = scene.both.stdout.indexOf(
            '   ├─ stack: svc-test-prep\n',
          );
          const devAt = scene.both.stdout.indexOf(
            '   ├─ stack: svc-test-dev\n',
          );
          expect(prepAt).toBeGreaterThan(-1);
          expect(devAt).toBeGreaterThan(prepAt);
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.both.stdout).toMatchSnapshot();
        });

        then('no line falls outside the tree vocabulary', () => {
          expectNoStrayLines({ out: scene.both.stdout, artifact: '⛵' });
        });
      });

      when('[t1] neither is known', () => {
        then('it exits 1 and names both stacks, with a hint to --stack', () => {
          expect(scene.neither.exitCode).toBe(1);
          expect(scene.neither.stdout).toContain('svc-test-prep');
          expect(scene.neither.stdout).toContain('svc-test-dev');
          expect(scene.neither.stdout).toContain(
            'hint: check --env, or name the stack with --stack <name>',
          );
          expectHeaderTreeClosed({ out: scene.neither.stdout });
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.neither.stdout).toMatchSnapshot();
        });
      });
    },
  );

  given('[case12] an aws read past the first describe faults', () => {
    // the first describe is not the only read: a removed stack is read again by its id,
    // and every stack's events are read. a fault in either must halt with the tree
    // closed and a semantic exit 1, never a raw aws exit with the tree left open
    const scene = useBeforeAll(async () => ({
      events: runStatusWithStubs({
        args: '--stack svc-test-prep',
        cwd: setupRepo({ slug: 'cfn-status-events-denied' }),
        env: {
          STUB_CFN_STACKS: 'svc-test-prep=UPDATE_COMPLETE',
          STUB_CFN_EVENTS_DENIED: '1',
        },
      }),
      byId: runStatusWithStubs({
        args: '--stack svc-test-prep',
        cwd: setupRepo({ slug: 'cfn-status-byid-denied' }),
        env: {
          STUB_CFN_STACKS: 'svc-test-prep=DELETE_COMPLETE@2026-12-01',
          STUB_CFN_BYID_DENIED: '1',
        },
      }),
    }));

    when('[t0] the event read faults', () => {
      then('it exits 1, the aws error surfaced, the tree closed', () => {
        expect(scene.events.exitCode).toBe(1);
        expect(scene.events.stderr).toContain('ExpiredToken');
        expect(scene.events.stdout).toContain('   └─ halted: aws error');
        expect(scene.events.stdout).toContain(
          '💥 MalfunctionError: describe-stack-events failed for svc-test-prep (the aws error is above)',
        );
        expectHeaderTreeClosed({ out: scene.events.stdout });
      });

      then('no status line prints before the halt', () => {
        expect(scene.events.stdout).not.toContain('├─ status:');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.events.stdout).toMatchSnapshot();
      });
    });

    when('[t1] the read of a removed stack by its id faults', () => {
      then('it exits 1, the aws error surfaced, the tree closed', () => {
        expect(scene.byId.exitCode).toBe(1);
        expect(scene.byId.stderr).toContain('ExpiredToken');
        expect(scene.byId.stdout).toContain(
          '💥 MalfunctionError: describe-stacks failed for the removed svc-test-prep (the aws error is above)',
        );
        expectHeaderTreeClosed({ out: scene.byId.stdout });
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.byId.stdout).toMatchSnapshot();
      });
    });
  });

  given(
    '[case13] --env prep, and an aws read faults inside a stack branch',
    () => {
      const scene = useBeforeAll(async () =>
        runStatusWithStubs({
          args: '--env prep',
          cwd: setupRepo({ slug: 'cfn-status-prep-events-denied' }),
          env: {
            STUB_CFN_STACKS:
              'svc-test-prep=UPDATE_COMPLETE,svc-test-dev=UPDATE_COMPLETE',
            STUB_CFN_EVENTS_DENIED: '1',
          },
        }),
      );

      when('[t0] the first branch halts', () => {
        then('the branch closes, then the root, and the run exits 1', () => {
          expect(scene.exitCode).toBe(1);
          expect(scene.stdout).toContain(
            '   ├─ stack: svc-test-prep\n   │  └─ halted: aws error\n   └─ halted: aws error at stack svc-test-prep\n',
          );
          expect(scene.stdout).not.toContain('stack: svc-test-dev');
          expectHeaderTreeClosed({ out: scene.stdout });
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.stdout).toMatchSnapshot();
        });
      });
    },
  );

  given(
    '[case14] --env prep, and list-stacks answers a reply jq cannot read',
    () => {
      // a jq fault on the summaries must halt loud, never read as "stack known" or "not known"
      const scene = useBeforeAll(async () =>
        runStatusWithStubs({
          args: '--env prep',
          cwd: setupRepo({ slug: 'cfn-status-list-garbled' }),
          env: { STUB_CFN_LIST_GARBLED: '1' },
        }),
      );

      when('[t0] the known-stack read faults', () => {
        then('it exits 1, the tree closed, and no stack is described', () => {
          expect(scene.exitCode).toBe(1);
          expect(scene.stdout).toContain('   └─ halted: aws reply unreadable');
          expect(scene.stdout).toContain(
            '💥 MalfunctionError: list-stacks returned a reply jq could not read',
          );
          expect(scene.stdout).not.toContain('stack: svc-test-');
          expectHeaderTreeClosed({ out: scene.stdout });
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.stdout).toMatchSnapshot();
        });
      });
    },
  );

  given('[case15] the repo root holds no usable package.json', () => {
    // the service name comes from package.json; its absence or a broken file must belay
    // with the fix, never die raw on jq under set -e
    const scene = useBeforeAll(async () => {
      const absentDir = genTempDir({ slug: 'cfn-status-no-pkg', git: true });
      const brokenDir = genTempDir({
        slug: 'cfn-status-bad-pkg',
        git: true,
        symlink: [
          {
            at: 'package.json',
            to: `${DEPLOYER_FIXTURE}/package.unparseable.json`,
          },
        ],
      });
      // the belay names the repo root by its real path, new on every run: mask it
      const asRepoMasked = (input: { out: string; dir: string }): string =>
        input.out.split(realpathSync(input.dir)).join('<repo>');
      const absent = runStatus({ args: '--env prep', cwd: absentDir });
      const broken = runStatus({ args: '--env prep', cwd: brokenDir });
      return {
        absent: {
          ...absent,
          stdout: asRepoMasked({ out: absent.stdout, dir: absentDir }),
        },
        broken: {
          ...broken,
          stdout: asRepoMasked({ out: broken.stdout, dir: brokenDir }),
        },
      };
    });

    when('[t0] package.json is absent', () => {
      then('it belays (exit 2) and names the fix', () => {
        expect(scene.absent.exitCode).toBe(2);
        expect(scene.absent.stdout).toContain(
          'no package.json at the repo root',
        );
        expect(scene.absent.stdout).toContain(
          'fix: run from the service repo whose package.json names the service',
        );
      });

      then('the render matches snapshot', () => {
        expect(scene.absent.stdout).toMatchSnapshot();
      });
    });

    when('[t1] package.json is not json', () => {
      then('it belays (exit 2) and names the fix', () => {
        expect(scene.broken.exitCode).toBe(2);
        expect(scene.broken.stdout).toContain(
          'package.json at the repo root is not valid json',
        );
      });

      then('the render matches snapshot', () => {
        expect(scene.broken.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case16] the verb runs outside a git repo', () => {
    // the temp dir may sit inside this repo's tree; git's search bound stops its upward
    // walk at the parent, so the verb sees no repo at all
    const scene = useBeforeAll(async () => {
      const dir = genTempDir({ slug: 'cfn-status-no-git-repo' });
      return runStatusWithStubs({
        args: '--env prep',
        cwd: dir,
        env: { GIT_CEILING_DIRECTORIES: dirname(dir) },
      });
    });

    when('[t0] status runs', () => {
      then('it belays (exit 2) on the absent repo, not on package.json', () => {
        expect(scene.exitCode).toBe(2);
        expect(scene.stdout).toContain('not in a git repo');
        expect(scene.stdout).not.toContain('no package.json at the repo root');
      });

      then('the render matches snapshot', () => {
        expect(scene.stdout).toMatchSnapshot();
      });
    });
  });
});
