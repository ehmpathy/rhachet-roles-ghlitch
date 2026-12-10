import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import {
  genStubBinPath,
  PATH_WITHOUT_RHX,
} from '@src/domain.roles/.test/runRoleSkill';

import { mkdirSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEPLOYER_FIXTURE,
  runDeployerSkill,
  sliceThroughGate,
} from './.test/runDeployerSkill';

/**
 * .what = render clamps for every critipath of the `deploy` contract
 * .why  = this skill had NO integration suite. its only two clamped renders lived in
 *         `uses.play` — the prod-gate frame, added when the gate was bucketed. its help,
 *         its four belays, and its non-prod header had never been observed by a test, so
 *         the header split this branch applied could have broken any of them unseen.
 */

const setupRepo = (input: {
  slug: string;
  // the `.nvmrc` fixture to place at the repo root, by its asset suffix; absent → none
  nvmrc?: string;
  // which prep deploy command the repo's package.json declares; the prior practice's
  // `deploy:dev` by default, so the cases written before gap 5 keep their path.
  // `absent` places no package.json at all; `unparseable` places one that is not json;
  // `deploy-noprod` declares a prep command and no `deploy:prod`
  declares?:
    | 'deploy-dev'
    | 'deploy-prep'
    | 'deploy-both'
    | 'deploy-none'
    | 'deploy-noprod'
    | 'unparseable'
    | 'absent';
  // false places the repo outside git, so no repo root can be read; true by default
  git?: boolean;
}): string =>
  genTempDir({
    slug: input.slug,
    git: input.git ?? true,
    symlink: [
      { at: 'node_modules', to: 'node_modules' },
      { at: '.agent/keyrack.yml', to: `${DEPLOYER_FIXTURE}/keyrack.yml` },
      ...(input.declares === 'absent'
        ? []
        : [
            {
              at: 'package.json',
              to: `${DEPLOYER_FIXTURE}/package.${input.declares ?? 'deploy-dev'}.json`,
            },
          ]),
      ...(input.nvmrc
        ? [{ at: '.nvmrc', to: `${DEPLOYER_FIXTURE}/nvmrc.${input.nvmrc}` }]
        : []),
    ],
  });

/**
 * .what = run deploy past the credential read, with the stub bin first on PATH
 * .why  = the node choice only matters once a deploy command runs, so each node case
 *         must reach the payload. `withoutFnm` drops the fnm stub from the staged bin, the
 *         one host shape where a drift cannot be served (rule.require.hermetic-tests:
 *         the host's own fnm never leaks in, present or absent).
 */
const runDeployWithStubs = (input: {
  args: string;
  cwd: string;
  env?: Record<string, string>;
  withoutFnm?: boolean;
}) => {
  const path = genStubBinPath({ cwd: input.cwd });
  if (input.withoutFnm) rmSync(join(input.cwd, '.stub.bin', 'fnm'));
  return runDeployerSkill(
    { skill: 'deploy.sh', args: input.args, cwd: input.cwd },
    { env: { PATH: path, ...(input.env ?? {}) } },
  );
};

const runDeploy = (input: { args: string; cwd: string }) =>
  runDeployerSkill(
    { skill: 'deploy.sh', args: input.args, cwd: input.cwd },
    { env: { PATH: PATH_WITHOUT_RHX } },
  );

/**
 * .what = a stdout with each genTempDir root replaced by `<repo>`
 * .why  = a belay names the repo root it read, and that root is new on every run; a
 *         snapshot that held it would never match twice
 */
const asStdoutMasked = (input: { stdout: string }): string =>
  input.stdout.replace(/\/\S*?\/\.temp\/[^/\s)]+/g, '<repo>');

/**
 * .what = assert a render that OPENS the header tree also CLOSES it
 * .why  = the gate now sits INSIDE the header tree, between the `├─ env` item and the
 *         `└─ eyes on target...` close. any exit taken between the two must close the
 *         tree on its way out, or it leaves items dangling under no close — the
 *         half-drawn shape `run_sub_bucket_or_belay` exists to prevent. a `toContain`
 *         cannot see an absent line, so the invariant is asserted directly.
 */
const expectHeaderTreeClosed = (out: string): void => {
  // the header must be there: a render that never opens its tree is itself the regression
  const headerAt = out.indexOf('⛵ deploy --env');
  expect(headerAt).toBeGreaterThan(-1);

  // the header's own tree runs to the first blank line; its close must sit inside it
  const tree = out.slice(headerAt).split('\n\n')[0];
  expect(tree).toMatch(/\n {3}└─ /);
};

describe('deploy (contract renders)', () => {
  given('[case1] help is requested', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'deploy-help' });
      return {
        bare: runDeploy({ args: 'help', cwd: dir }),
        long: runDeploy({ args: '--help', cwd: dir }),
        short: runDeploy({ args: '-h', cwd: dir }),
        trailing: runDeploy({ args: '--env prep --help', cwd: dir }),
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

    when('[t1] the --help and -h aliases are used', () => {
      then('all three entrypoints render the identical help', () => {
        expect(scene.long.stdout).toEqual(scene.bare.stdout);
        expect(scene.short.stdout).toEqual(scene.bare.stdout);
      });
    });

    when('[t2] --help arrives AFTER other args', () => {
      then('the parse loop still reaches it and exits 0', () => {
        // rhx passes --skill/--repo/--role ahead of the caller's args, so a help flag
        // that is never first is the normal shape (rule.require.skill-help).
        expect(scene.trailing.exitCode).toBe(0);
        expect(scene.trailing.stdout).toEqual(scene.bare.stdout);
      });
    });
  });

  given('[case2] argument constraints belay before any work is done', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'deploy-arg-constraints' });
      return {
        absentEnv: runDeploy({ args: '', cwd: dir }),
        invalidEnv: runDeploy({ args: '--env test', cwd: dir }),
        unknownArg: runDeploy({ args: '--env prep --turbo', cwd: dir }),
      };
    });

    when('[t0] --env is absent', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.absentEnv.exitCode).toBe(2);
      });

      then('the belay stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.absentEnv.stdout).toMatchSnapshot();
      });
    });

    when('[t1] --env is outside the value set', () => {
      then('it is a constraint error (exit 2)', () => {
        // `test` is a real env elsewhere in this package but NOT here — deploy targets
        // prep and prod only. a near-miss value is the realistic caller mistake.
        expect(scene.invalidEnv.exitCode).toBe(2);
      });

      then('the belay stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.invalidEnv.stdout).toMatchSnapshot();
      });
    });

    when('[t2] an unknown flag is passed', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.unknownArg.exitCode).toBe(2);
      });

      then('the belay stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.unknownArg.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case3] a valued flag is handed no usable value', () => {
    // set -u would trip a raw `$2: unbound variable` crash here — a render that names
    // neither the cause nor the fix. the kin `require_val` guard is what turns it into a
    // belay, and it must read the SAME on every deployer skill
    // (rule.require.consistent-skill-contracts).
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'deploy-value-reads' });
      return {
        lastToken: runDeploy({ args: '--env', cwd: dir }),
        eatsFlag: runDeploy({ args: '--env --skill deploy', cwd: dir }),
      };
    });

    when('[t0] --env is the last token, with no value', () => {
      then('it is a constraint error (exit 2), never a bash crash', () => {
        expect(scene.lastToken.exitCode).toBe(2);
        expect(scene.lastToken.stderr).not.toContain('unbound variable');
      });

      then('the belay names the valid set, not just the symptom', () => {
        // rule.require.errors-name-the-fix: rejecting a value without a note of the
        // valid ones is the difference between one keystroke and a trip to `help`.
        expect(scene.lastToken.stdout).toContain('fix: pass one of prep,prod');
        expect(scene.lastToken.stdout).toMatchSnapshot();
      });
    });

    when('[t1] --env is handed the NEXT FLAG as its value', () => {
      then('it belays about --env, never about the flag it ate', () => {
        // the subtle half: without the guard, ENV='--skill' and the run belays about an
        // invalid env named `--skill` — a wrong-but-specific hint that points the caller
        // at the wrong flag entirely (rule.forbid.surprises).
        expect(scene.eatsFlag.exitCode).toBe(2);
        expect(scene.eatsFlag.stdout).toContain('absent value for --env');
        expect(scene.eatsFlag.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case4] a non-prod deploy skips the gate entirely', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'deploy-prep' });
      return { prep: runDeploy({ args: '--env prep', cwd: dir }) };
    });

    when('[t0] --env prep is run', () => {
      then('the gate branch is never entered', () => {
        expect(scene.prep.stdout).not.toContain('check the gate...');
        expect(scene.prep.stdout).not.toContain('prod is locked');
      });

      then('the header tree still closes properly', () => {
        // the negative control on the header split: with the gate skipped, the `env`
        // item and the `eyes on target...` close must still compose into ONE well-formed
        // tree — no orphan `├─`, no absent `└─`.
        expectHeaderTreeClosed(scene.prep.stdout);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        // header through the absent-credential belay, which proves the wet-paws block is
        // SELF-CONTAINED — its own mascot, seamed off the header tree, rather than bare
        // leaves that inherit `chartin course...` and read as a clean start.
        expect(scene.prep.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case5] the prod gate decides whether a prod deploy proceeds', () => {
    const scene = useBeforeAll(async () => {
      const blocked = setupRepo({ slug: 'deploy-gate-blocked' });
      const cleared = setupRepo({ slug: 'deploy-gate-cleared' });
      runDeployerSkill({
        skill: 'deploy.uses.sh',
        args: 'allow --env prod',
        cwd: cleared,
      });
      return {
        blocked: runDeploy({ args: '--env prod', cwd: blocked }),
        cleared: runDeploy({ args: '--env prod', cwd: cleared }),
      };
    });

    when('[t0] a prod deploy runs with no grant', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.blocked.exitCode).toBe(2);
      });

      then('the blocked frame CLOSES the parent tree at column 0', () => {
        expectHeaderTreeClosed(scene.blocked.stdout);
        expect(scene.blocked.stdout).toContain('   └─ blocked at the gate');
        // the belay mascot takes an ARTIFACT BLOCK, as every kin render's does. it used
        // to end on the bare cat, so a blocked run's final word was a mascot and the
        // outcome was stated only inside the tree the reader had just been told to skip.
        expect(scene.blocked.stdout).toMatch(
          /\n🐈 belay that\.\.\.\n\n⛵ deploy\n {3}└─ blocked at the gate\n?$/,
        );
      });

      then('the credential work below the gate is NEVER reached', () => {
        // the safety order the header split had to preserve: a blocked prod write must
        // exit before any credential is read.
        expect(scene.blocked.stdout).not.toContain('eyes on target');
        expect(scene.blocked.stdout).not.toContain('export credentials from');
      });

      then(
        'the FULL blocked stdout matches snapshot (visual vibecheck)',
        () => {
          expect(scene.blocked.stdout).toMatchSnapshot();
        },
      );
    });

    when('[t1] a prod deploy runs with an unlimited grant', () => {
      then('the gate is cleared and the bucket is NOT empty', () => {
        expect(scene.cleared.stdout).toContain(
          '   │  │     └─ authorized via local unlimited grant',
        );
        expect(scene.cleared.stdout).not.toContain(
          '   │  ├─\n   │  │\n   │  │\n   │  └─',
        );
      });

      then('the child never renders at column 0', () => {
        expect(scene.cleared.stdout).not.toMatch(/^🦺 /m);
      });

      then('the run proceeds PAST the gate to the credential work', () => {
        // this case has no keyrack, so the proof of "past the gate" is that the run
        // reached the CREDENTIAL read and belayed there — not at the gate. it used to
        // assert `└─ eyes on target...`, which the run never reaches without creds; that
        // held only because `eyes on target` was then printed unconditionally, right
        // after the gate, as the header's close. now it is the deploy bucket's label and
        // sits past the credential read, so the credential belay is the honest marker.
        expect(scene.cleared.stdout).toContain(
          '   └─ halted: absent credentials',
        );
        expect(scene.cleared.stdout).toContain(
          '   ├─ absent AWS_PROFILE from keyrack for env=prod',
        );
        // and it is NOT a gate belay — the gate cleared, which is the whole point
        expect(scene.cleared.stdout).not.toContain('blocked at the gate');
      });

      then(
        'the cleared frame matches snapshot (sliced at the bucket close)',
        () => {
          expect(sliceThroughGate(scene.cleared.stdout)).toMatchSnapshot();
        },
      );
    });
  });

  given('[case6] the serverless deploy is FRAMED in a bucket', () => {
    // this case once asserted the OPPOSITE — that serverless output reaches column 0
    // verbatim under the forward-contract exemption. the exemption was claimed in a
    // comment and never checked, and the check found no caller: not one workflow or
    // command in this repo pipes `rhx deploy` and parses its stdout. an exemption with
    // no consumer protects a contract that does not exist, so the frame went back on
    // (rule.require.nest-subskill-output-in-buckets, `.verify the contract`).
    //
    // it stayed un-observed because every OTHER case here belays at the credential
    // read, so no test had seen one line of the passthrough. the stub bin makes it
    // reachable.
    //
    // it also clamps the env→command branch, which had NO coverage at all — prod must
    // route to deploy:prod and non-prod to deploy:dev, and the two were only ever read,
    // never run.
    const scene = useBeforeAll(async () => {
      const prep = setupRepo({ slug: 'deploy-payload-prep' });
      const prod = setupRepo({ slug: 'deploy-payload-prod' });
      runDeployerSkill({
        skill: 'deploy.uses.sh',
        args: 'allow --env prod',
        cwd: prod,
      });
      return {
        prep: runDeployerSkill(
          { skill: 'deploy.sh', args: '--env prep', cwd: prep },
          { env: { PATH: genStubBinPath({ cwd: prep }) } },
        ),
        prod: runDeployerSkill(
          { skill: 'deploy.sh', args: '--env prod', cwd: prod },
          { env: { PATH: genStubBinPath({ cwd: prod }) } },
        ),
      };
    });

    when('[t0] a non-prod deploy reaches the payload', () => {
      then('the run reaches the tool at all (exit 0)', () => {
        // asserted as a PAIR so a failure names its own cause. `expect(exitCode).toBe(0)`
        // alone reports "expected 0, received 127" and leaves the reader to guess which
        // command was absent; the stderr beside it says so outright
        // (rule.require.errors-name-the-fix, applied to the test's own output).
        expect({
          exitCode: scene.prep.exitCode,
          stderr: scene.prep.stderr,
        }).toEqual({ exitCode: 0, stderr: '' });
        expect(scene.prep.stdout).toContain('npm-run:');
      });

      then('non-prod routes to the dev command', () => {
        expect(scene.prep.stdout).toContain('npm-run: deploy:dev');
      });

      then('every payload line sits BEHIND the bucket gutter', () => {
        // the positive: the payload carries the frame's `      │  ` prefix.
        expect(scene.prep.stdout).toContain(
          '      │  serverless: deploy underway',
        );

        // the negative control: and it does NOT survive at column 0. without this, a
        // double-render would satisfy the positive above and still be wrong.
        expect(scene.prep.stdout).not.toMatch(/^serverless: deploy underway$/m);
      });

      then('the frame is drawn, and it is NOT empty', () => {
        // an empty frame — open, blank, blank, close — promises work that never
        // happened. assert the open and close exist AND that content sits between.
        expect(scene.prep.stdout).toContain('   └─ eyes on target...');
        expect(scene.prep.stdout).toContain('      ├─\n');
        expect(scene.prep.stdout).toContain('      └─\n');
        expect(scene.prep.stdout).not.toMatch(/ {6}├─\n {6}│\n {6}│\n {6}└─/);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.prep.stdout).toMatchSnapshot();
      });
    });

    when('[t1] a prod deploy clears the gate and reaches the payload', () => {
      then('prod routes to the prod command', () => {
        expect(scene.prod.exitCode).toBe(0);
        expect(scene.prod.stdout).toContain('npm-run: deploy:prod');
      });

      then('BOTH children are bucketed, each in its own frame', () => {
        // one run holds two children, and neither is exempt: the ghlitch gate (own 🦺
        // vibes) and the third-party serverless run each get their own frame. the two
        // sit at DIFFERENT depths — the gate under a `├─` item at `   │  `, the deploy
        // under the tree's `└─` at `      ` — which is what proves they are separate
        // frames rather than one merged bucket.
        expect(scene.prod.stdout).toContain(
          '   │  │     └─ authorized via local unlimited grant',
        );
        expect(scene.prod.stdout).toContain(
          '      │  serverless: deploy underway',
        );
        expect(scene.prod.stdout).not.toMatch(/^serverless: deploy underway$/m);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.prod.stdout).toMatchSnapshot();
      });
    });

    when('[t2] the repo declares no .nvmrc', () => {
      then('no node line renders and no fnm runs, as before', () => {
        expect(scene.prep.stdout).not.toContain('node:');
        expect(scene.prep.stdout).not.toContain('fnm-exec:');
      });
    });
  });

  given('[case7] a repo whose .nvmrc declares v22.21.0', () => {
    // the deploy must build on the node the repo declares, never the host's. a repo pinned
    // to one major and built on another dies deep in the build with no fix named (next 12
    // on node 22: `error:0308010C:digital envelope routines::unsupported`).
    const scene = useBeforeAll(async () => {
      const drift = setupRepo({ slug: 'deploy-node-drift', nvmrc: 'v22.21.0' });
      const noFnm = setupRepo({ slug: 'deploy-node-nofnm', nvmrc: 'v22.21.0' });
      const match = setupRepo({ slug: 'deploy-node-match', nvmrc: 'v22.21.0' });
      const offline = setupRepo({
        slug: 'deploy-node-offline',
        nvmrc: 'v22.21.0',
      });
      const prod = setupRepo({ slug: 'deploy-node-prod', nvmrc: 'v22.21.0' });
      const broken = setupRepo({
        slug: 'deploy-node-broken',
        nvmrc: 'v22.21.0',
      });
      // the densest critipath: node drift in a repo upgraded to `deploy:prep` (gaps 1 + 5)
      const driftPrep = setupRepo({
        slug: 'deploy-node-drift-prep',
        nvmrc: 'v22.21.0',
        declares: 'deploy-prep',
      });
      runDeployerSkill({
        skill: 'deploy.uses.sh',
        args: 'allow --env prod',
        cwd: prod,
      });
      const hostDrift = { STUB_NODE_VERSION: 'v22.11.0' };
      return {
        drift: runDeployWithStubs({
          args: '--env prep',
          cwd: drift,
          env: hostDrift,
        }),
        noFnm: runDeployWithStubs({
          args: '--env prep',
          cwd: noFnm,
          env: hostDrift,
          withoutFnm: true,
        }),
        match: runDeployWithStubs({
          args: '--env prep',
          cwd: match,
          env: { STUB_NODE_VERSION: 'v22.21.0' },
        }),
        offline: runDeployWithStubs({
          args: '--env prep',
          cwd: offline,
          env: { ...hostDrift, STUB_FNM_INSTALL_FAIL: '1' },
        }),
        prod: runDeployWithStubs({
          args: '--env prod',
          cwd: prod,
          env: hostDrift,
        }),
        broken: runDeployWithStubs({
          args: '--env prep',
          cwd: broken,
          env: { STUB_NODE_VERSION_FAIL: '1' },
        }),
        driftPrep: runDeployWithStubs({
          args: '--env prep',
          cwd: driftPrep,
          env: hostDrift,
        }),
      };
    });

    when('[t9] the host node drifts and the repo declares deploy:prep', () => {
      then('it exits 0 and runs deploy:prep via fnm at v22.21.0', () => {
        expect({
          exitCode: scene.driftPrep.exitCode,
          stderr: scene.driftPrep.stderr,
        }).toEqual({ exitCode: 0, stderr: '' });
        expect(scene.driftPrep.stdout).toContain('fnm-exec: node v22.21.0');
        expect(scene.driftPrep.stdout).toContain('npm-run: deploy:prep');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.driftPrep.stdout).toMatchSnapshot();
      });
    });

    when('[t8] the node on PATH fails to report its version', () => {
      then('it exits 1 before any credential or build', () => {
        expect(scene.broken.exitCode).toBe(1);
        expect(scene.broken.stderr).toContain('libstdc++.so.6');
        expect(scene.broken.stdout).not.toContain('export credentials from');
        expect(scene.broken.stdout).not.toContain('npm-run:');
      });

      then('the tree closes halted, never read as a host with no node', () => {
        expect(scene.broken.stdout).toContain(
          '   └─ halted: node --version failed',
        );
        expect(scene.broken.stdout).toContain(
          '💥 MalfunctionError: the node on PATH failed to report its version (its error is above)',
        );
        expect(scene.broken.stdout).not.toContain('the host has no node');
        expectHeaderTreeClosed(scene.broken.stdout);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.broken.stdout).toMatchSnapshot();
      });
    });

    when('[t0] the host node is v22.11.0 and fnm is on PATH', () => {
      then('it exits 0', () => {
        expect({
          exitCode: scene.drift.exitCode,
          stderr: scene.drift.stderr,
        }).toEqual({ exitCode: 0, stderr: '' });
      });

      then('the deploy command runs via fnm at v22.21.0', () => {
        expect(scene.drift.stdout).toContain('fnm-exec: node v22.21.0');
        expect(scene.drift.stdout).toContain('npm-run: deploy:');
      });

      then(
        'stdout names the declared node, its source, and the host node',
        () => {
          expect(scene.drift.stdout).toContain(
            '   ├─ node: v22.21.0 (from .nvmrc; host has v22.11.0, run via fnm)',
          );
        },
      );

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.drift.stdout).toMatchSnapshot();
      });
    });

    when('[t2] the host node is v22.11.0 and fnm is absent', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.noFnm.exitCode).toBe(2);
      });

      then('it stops before any credential or build', () => {
        expect(scene.noFnm.stdout).not.toContain('export credentials from');
        expect(scene.noFnm.stdout).not.toContain('npm-run:');
      });

      then('stdout names both versions and the fix', () => {
        expect(scene.noFnm.stdout).toContain(
          'the build must run on node v22.21.0 (.nvmrc); the host has v22.11.0',
        );
        expect(scene.noFnm.stdout).toContain(
          'fix: install fnm, or put node v22.21.0 on the PATH',
        );
        expectHeaderTreeClosed(scene.noFnm.stdout);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.noFnm.stdout).toMatchSnapshot();
      });
    });

    when('[t3] the host node is v22.21.0', () => {
      then('the deploy command runs direct, no fnm', () => {
        expect(scene.match.exitCode).toBe(0);
        expect(scene.match.stdout).toContain(
          '   ├─ node: v22.21.0 (from .nvmrc; host matches)',
        );
        expect(scene.match.stdout).not.toContain('fnm-exec:');
        expect(scene.match.stdout).toContain('npm-run: deploy:');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.match.stdout).toMatchSnapshot();
      });
    });

    when('[t5] fnm cannot install v22.21.0', () => {
      then('it exits 1 before any build', () => {
        expect(scene.offline.exitCode).toBe(1);
        expect(scene.offline.stdout).not.toContain('npm-run:');
      });

      then('the tree closes halted, and the fix names fnm install', () => {
        expect(scene.offline.stdout).toContain(
          '   └─ halted: fnm could not install node v22.21.0',
        );
        expect(scene.offline.stdout).toContain(
          '💥 MalfunctionError: fnm could not install node v22.21.0 (.nvmrc)',
        );
        expect(scene.offline.stdout).toContain(
          'fix: fnm install v22.21.0, then retry',
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.offline.stdout).toMatchSnapshot();
      });
    });

    when('[t7] the same drifted host, with --env prod and the grant', () => {
      then('npm run deploy:prod runs via fnm at v22.21.0', () => {
        expect(scene.prod.exitCode).toBe(0);
        expect(scene.prod.stdout).toContain('fnm-exec: node v22.21.0');
        expect(scene.prod.stdout).toContain('npm-run: deploy:prod');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.prod.stdout).toMatchSnapshot();
      });
    });
  });

  given(
    '[case9] deploy --env prep runs the prep command the repo declares',
    () => {
      // the current practice names its prep deploy `deploy:prep` (svc-app-usage-events); the
      // prior one `deploy:dev`. a hardcoded `deploy:dev` failed on every upgraded repo with
      // `ERR_PNPM_NO_SCRIPT`, so the verb reads the command table instead.
      const scene = useBeforeAll(async () => {
        const prep = setupRepo({
          slug: 'deploy-cmd-prep',
          declares: 'deploy-prep',
        });
        const dev = setupRepo({
          slug: 'deploy-cmd-dev',
          declares: 'deploy-dev',
        });
        const both = setupRepo({
          slug: 'deploy-cmd-both',
          declares: 'deploy-both',
        });
        const none = setupRepo({
          slug: 'deploy-cmd-none',
          declares: 'deploy-none',
        });
        const absent = setupRepo({
          slug: 'deploy-cmd-absent',
          declares: 'absent',
        });
        const unparseable = setupRepo({
          slug: 'deploy-cmd-unparseable',
          declares: 'unparseable',
        });
        const noprod = setupRepo({
          slug: 'deploy-cmd-noprod',
          declares: 'deploy-noprod',
        });
        runDeployerSkill({
          skill: 'deploy.uses.sh',
          args: 'allow --env prod',
          cwd: noprod,
        });
        const ungit = setupRepo({ slug: 'deploy-cmd-ungit', git: false });
        return {
          noprod: runDeployWithStubs({ args: '--env prod', cwd: noprod }),
          ungit: runDeployWithStubs({ args: '--env prep', cwd: ungit }),
          prep: runDeployWithStubs({ args: '--env prep', cwd: prep }),
          dev: runDeployWithStubs({ args: '--env prep', cwd: dev }),
          both: runDeployWithStubs({ args: '--env prep', cwd: both }),
          none: runDeployWithStubs({ args: '--env prep', cwd: none }),
          absent: runDeployWithStubs({ args: '--env prep', cwd: absent }),
          unparseable: runDeployWithStubs({
            args: '--env prep',
            cwd: unparseable,
          }),
        };
      });

      when('[t0] the repo declares deploy:prep', () => {
        then('npm run deploy:prep runs', () => {
          expect(scene.prep.exitCode).toBe(0);
          expect(scene.prep.stdout).toContain('npm-run: deploy:prep');
          expect(scene.prep.stdout).toContain(
            '   ├─ command: deploy:prep (declared in package.json)',
          );
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.prep.stdout).toMatchSnapshot();
        });
      });

      when('[t1] the repo declares only deploy:dev', () => {
        then('npm run deploy:dev runs', () => {
          expect(scene.dev.exitCode).toBe(0);
          expect(scene.dev.stdout).toContain('npm-run: deploy:dev');
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.dev.stdout).toMatchSnapshot();
        });
      });

      when('[t2] the repo declares both (F02)', () => {
        then('deploy:prep wins', () => {
          expect(scene.both.exitCode).toBe(0);
          expect(scene.both.stdout).toContain('npm-run: deploy:prep');
          expect(scene.both.stdout).not.toContain('npm-run: deploy:dev');
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.both.stdout).toMatchSnapshot();
        });
      });

      when('[t3] the repo declares neither (F04)', () => {
        then(
          'it is a constraint error (exit 2) before any credential read',
          () => {
            expect(scene.none.exitCode).toBe(2);
            expect(scene.none.stdout).not.toContain('export credentials from');
            expect(scene.none.stdout).not.toContain('npm-run:');
          },
        );

        then('the belay names both commands and the fix', () => {
          expect(scene.none.stdout).toContain(
            'package.json declares no prep deploy command',
          );
          expect(scene.none.stdout).toContain(
            'fix: add a `deploy:prep` command (or `deploy:dev`, which older repos still declare)',
          );
          expectHeaderTreeClosed(scene.none.stdout);
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.none.stdout).toMatchSnapshot();
        });
      });

      when('[t4] the repo holds no package.json at its root', () => {
        // a raw jq "could not open file" under set -e would leave the tree open and name no fix
        then(
          'it belays (exit 2) before credentials, the tree closed, the fix named',
          () => {
            expect(scene.absent.exitCode).toBe(2);
            expect(scene.absent.stdout).not.toContain(
              'export credentials from',
            );
            expect(scene.absent.stdout).toContain(
              '   └─ blocked: no prep deploy command',
            );
            expect(scene.absent.stdout).toContain(
              '✋ ConstraintError: no package.json at the repo root',
            );
            expectHeaderTreeClosed(scene.absent.stdout);
          },
        );

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(
            asStdoutMasked({ stdout: scene.absent.stdout }),
          ).toMatchSnapshot();
        });
      });

      when('[t5] the repo holds a package.json that is not json', () => {
        // jq's parse error exits 5 under set -e: no semantic code, the tree left open
        then(
          'it belays (exit 2) before credentials, the tree closed, the fix named',
          () => {
            expect(scene.unparseable.exitCode).toBe(2);
            expect(scene.unparseable.stdout).not.toContain(
              'export credentials from',
            );
            expect(scene.unparseable.stdout).toContain(
              '   └─ blocked: no prep deploy command',
            );
            expect(scene.unparseable.stdout).toContain(
              '✋ ConstraintError: package.json at the repo root is not valid json',
            );
            expectHeaderTreeClosed(scene.unparseable.stdout);
          },
        );

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(
            asStdoutMasked({ stdout: scene.unparseable.stdout }),
          ).toMatchSnapshot();
        });
      });

      when(
        '[t6] a prod deploy, where package.json declares no deploy:prod',
        () => {
          // the run names `deploy:prod` as the command it read; a run that never read it
          // would print a claim the repo does not back, then fail inside npm
          then(
            'it belays (exit 2) before credentials, the tree closed, the fix named',
            () => {
              expect(scene.noprod.exitCode).toBe(2);
              expect(scene.noprod.stdout).not.toContain(
                'export credentials from',
              );
              expect(scene.noprod.stdout).not.toContain('npm-run:');
              expect(scene.noprod.stdout).toContain(
                '   └─ blocked: no prod deploy command',
              );
              expect(scene.noprod.stdout).toContain(
                '✋ ConstraintError: package.json declares no prod deploy command',
              );
              expect(scene.noprod.stdout).toContain(
                'fix: add a `deploy:prod` command',
              );
              expectHeaderTreeClosed(scene.noprod.stdout);
            },
          );

          then('the FULL stdout matches snapshot (visual vibecheck)', () => {
            expect(scene.noprod.stdout).toMatchSnapshot();
          });
        },
      );

      when('[t7] the deploy runs outside any git repo', () => {
        // a bare `git rev-parse` under set -e would exit 128 with the tree left open
        then('it belays (exit 2), the tree closed, the fix named', () => {
          expect(scene.ungit.exitCode).toBe(2);
          expect(scene.ungit.stdout).toContain(
            '   └─ blocked: not inside a service repo',
          );
          expect(scene.ungit.stdout).toContain(
            '✋ ConstraintError: deploy must run from inside the service repo',
          );
          expect(scene.ungit.stdout).toContain(
            'fix: cd into the service repo, then retry',
          );
          expectHeaderTreeClosed(scene.ungit.stdout);
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.ungit.stdout).toMatchSnapshot();
        });
      });
    },
  );

  given(
    '[case8] a partial .nvmrc is matched at a segment boundary (F01)',
    () => {
      const scene = useBeforeAll(async () => {
        const major = setupRepo({ slug: 'deploy-node-major', nvmrc: '22' });
        const minor = setupRepo({ slug: 'deploy-node-minor', nvmrc: '22.2' });
        return {
          major: runDeployWithStubs({
            args: '--env prep',
            cwd: major,
            env: { STUB_NODE_VERSION: 'v22.11.0' },
          }),
          minor: runDeployWithStubs({
            args: '--env prep',
            cwd: minor,
            env: { STUB_NODE_VERSION: 'v22.21.0' },
          }),
        };
      });

      when('[t0] .nvmrc is `22` and the host is v22.11.0', () => {
        then('the host satisfies it, so no fnm runs', () => {
          expect(scene.major.exitCode).toBe(0);
          expect(scene.major.stdout).toContain(
            '   ├─ node: 22 (from .nvmrc; host matches)',
          );
          expect(scene.major.stdout).not.toContain('fnm-exec:');
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.major.stdout).toMatchSnapshot();
        });
      });

      when('[t1] .nvmrc is `22.2` and the host is v22.21.0', () => {
        then('22.21 is not 22.2, so the drift runs via fnm', () => {
          // a bare prefix test would read `22.21.0` as a match for `22.2`; only a match at
          // the segment boundary keeps the two apart
          expect(scene.minor.exitCode).toBe(0);
          expect(scene.minor.stdout).toContain('fnm-exec: node 22.2');
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.minor.stdout).toMatchSnapshot();
        });
      });
    },
  );

  given('[case10] an alias .nvmrc (`lts/*`) is always handed to fnm', () => {
    // an alias names no version this skill can compare, so no host node ever satisfies it:
    // fnm alone can expand it. with no fnm, the drift belays like any other.
    const scene = useBeforeAll(async () => {
      const withFnm = setupRepo({ slug: 'deploy-node-alias', nvmrc: 'lts' });
      const sansFnm = setupRepo({
        slug: 'deploy-node-alias-nofnm',
        nvmrc: 'lts',
      });
      return {
        withFnm: runDeployWithStubs({
          args: '--env prep',
          cwd: withFnm,
          env: { STUB_NODE_VERSION: 'v22.11.0' },
        }),
        sansFnm: runDeployWithStubs({
          args: '--env prep',
          cwd: sansFnm,
          env: { STUB_NODE_VERSION: 'v22.11.0' },
          withoutFnm: true,
        }),
      };
    });

    when('[t0] fnm is on PATH', () => {
      then('the deploy runs via fnm at the alias', () => {
        expect(scene.withFnm.exitCode).toBe(0);
        expect(scene.withFnm.stdout).toContain(
          '   ├─ node: lts/* (from .nvmrc; host has v22.11.0, run via fnm)',
        );
        expect(scene.withFnm.stdout).toContain('fnm-exec: node lts/*');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.withFnm.stdout).toMatchSnapshot();
      });
    });

    when('[t1] fnm is absent', () => {
      then(
        'it belays (exit 2) and names the alias, the host node, and the fix',
        () => {
          expect(scene.sansFnm.exitCode).toBe(2);
          expect(scene.sansFnm.stdout).toContain(
            'the build must run on node lts/* (.nvmrc); the host has v22.11.0',
          );
          expect(scene.sansFnm.stdout).toContain(
            'fix: install fnm, or put node lts/* on the PATH',
          );
          expect(scene.sansFnm.stdout).not.toContain('export credentials from');
        },
      );

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.sansFnm.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case12] the deploy is called from a subdirectory of the repo', () => {
    // package.json and .nvmrc are read at the git root, so the command must run there too
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'deploy-from-subdir' });
      const subdir = join(dir, 'src', 'deep');
      mkdirSync(subdir, { recursive: true });
      return {
        root: realpathSync(dir),
        result: runDeployWithStubs({
          args: '--env prep',
          cwd: subdir,
          env: { STUB_NPM_ECHO_CWD: '1' },
        }),
      };
    });

    when('[t0] --env prep is run from src/deep', () => {
      then('the deploy command runs at the git root', () => {
        expect(scene.result.exitCode).toBe(0);
        // the whole line: the subdir path starts with the root path, so a prefix proves naught
        expect(scene.result.stdout).toContain(`npm-cwd: ${scene.root}\n`);
      });

      then('the render matches snapshot (repo root masked)', () => {
        expect(
          scene.result.stdout.split(scene.root).join('<repo>'),
        ).toMatchSnapshot();
      });
    });
  });

  given('[case13] a prod belay on a repo read spends no prod use', () => {
    // the gate decrements a quota grant (and revokes it at zero); every pure read of the
    // repo runs before it, so a belay there must leave the one granted use in place
    const scene = useBeforeAll(async () => {
      const run = (input: {
        slug: string;
        declares: 'deploy-noprod' | 'deploy-dev';
        nvmrc?: string;
      }): {
        deploy: ReturnType<typeof runDeploy>;
        after: ReturnType<typeof runDeployerSkill>;
      } => {
        const dir = setupRepo({
          slug: input.slug,
          declares: input.declares,
          nvmrc: input.nvmrc,
        });
        runDeployerSkill({
          skill: 'deploy.uses.sh',
          args: 'set --quant 1 --env prod',
          cwd: dir,
        });
        const deploy = runDeploy({ args: '--env prod', cwd: dir });
        const after = runDeployerSkill({
          skill: 'uses._.check.sh',
          args: '--meter deploy.uses --env prod',
          cwd: dir,
        });
        return { deploy, after };
      };
      return {
        noProd: run({ slug: 'deploy-quota-noprod', declares: 'deploy-noprod' }),
        emptyNvmrc: run({
          slug: 'deploy-quota-empty-nvmrc',
          declares: 'deploy-dev',
          nvmrc: 'empty',
        }),
      };
    });

    when('[t0] package.json declares no deploy:prod', () => {
      then('the deploy belays (exit 2) before the gate', () => {
        expect(scene.noProd.deploy.exitCode).toBe(2);
        expect(scene.noProd.deploy.stdout).not.toContain('check the gate...');
      });

      then('the granted use is still there to spend', () => {
        expect(scene.noProd.after.exitCode).toBe(0);
      });
    });

    when('[t1] the .nvmrc is empty', () => {
      then('the deploy belays (exit 2) before the gate', () => {
        expect(scene.emptyNvmrc.deploy.exitCode).toBe(2);
        expect(scene.emptyNvmrc.deploy.stdout).not.toContain(
          'check the gate...',
        );
      });

      then('the granted use is still there to spend', () => {
        expect(scene.emptyNvmrc.after.exitCode).toBe(0);
      });
    });
  });

  given('[case11] an .nvmrc that holds only whitespace', () => {
    // an empty declaration names no node: fnm must never receive an empty version
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'deploy-node-empty', nvmrc: 'empty' });
      return runDeployWithStubs({
        args: '--env prep',
        cwd: dir,
        env: { STUB_NODE_VERSION: 'v22.11.0' },
      });
    });

    when('[t0] the deploy reads it', () => {
      then(
        'it belays (exit 2) and names the fix, before any credential read',
        () => {
          expect(scene.exitCode).toBe(2);
          expect(scene.stdout).toContain('.nvmrc declares no node');
          expect(scene.stdout).toContain(
            'write one node version into .nvmrc (e.g. 18.20.4), or delete it',
          );
          expect(scene.stdout).not.toContain('fnm-exec:');
          expect(scene.stdout).not.toContain('export credentials from');
        },
      );

      then('the open tree is closed before the belay', () => {
        expectHeaderTreeClosed(scene.stdout);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.stdout).toMatchSnapshot();
      });
    });
  });
});
