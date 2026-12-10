import { MalfunctionError } from 'helpful-errors';
import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import {
  genStubBinPath,
  PATH_WITHOUT_RHX,
} from '@src/domain.roles/.test/runRoleSkill';

import {
  chmodSync,
  existsSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import {
  DEPLOYER_FIXTURE,
  runDeployerSkill,
  sliceThroughGate,
} from './.test/runDeployerSkill';

/**
 * .what = render clamps for every critipath of the `provision.terraform` contract
 * .why  = this skill had NO integration suite. its only two clamped renders lived in
 *         `uses.play` — the prod-gate frame, added when the gate was bucketed. every
 *         other render it emits had never been observed by a test.
 *
 *         that gap is not theoretical here. the same change that bucketed the gate also
 *         split this skill's header (`env` and `cmd` above the gate, `dir` below) and
 *         re-seamed its three directory belays so they no longer inherit the header's
 *         `chartin course...` success mascot. three renders were edited, and zero of
 *         them had a clamp. a `toContain` cannot see a mascot that leaked or a tree left
 *         half-drawn — only a snapshot can
 *         (rule.require.nest-subskill-output-in-buckets, `.clamp the frame with a
 *         SNAPSHOT`).
 */

/**
 * .what = a temp git repo, optionally carrying terraform environment directories
 * .why  = the skill looks its directory up under `<gitroot>/provision/aws/environments`,
 *         so directory PRESENCE is the variable that drives its three belays. each case
 *         symlinks the one `tf.env` fixture in under whichever env names it needs, which
 *         keeps presence test-controlled and adhoc-mkdir free
 *         (rule.forbid.adhoc-gentempdir-reimpl).
 */
const setupRepo = (input: {
  slug: string;
  envDirs: string[];
  // `tf.env.pinned` declares `required_version = ">= 1.7"`; the default declares none
  envFixture?:
    | 'tf.env'
    | 'tf.env.pinned'
    | 'tf.env.ceiling'
    | 'tf.env.unreadable'
    | 'tf.env.split'
    | 'tf.env.stale-tfenv'
    | 'tf.env.json-pin'
    | 'tf.env.unquoted-pin';
}): string =>
  genTempDir({
    slug: input.slug,
    git: true,
    symlink: [
      { at: 'node_modules', to: 'node_modules' },
      { at: '.agent/keyrack.yml', to: `${DEPLOYER_FIXTURE}/keyrack.yml` },
      { at: 'package.json', to: `${DEPLOYER_FIXTURE}/package.json` },
      ...input.envDirs.map((name) => ({
        at: `provision/aws/environments/${name}`,
        to: `${DEPLOYER_FIXTURE}/${input.envFixture ?? 'tf.env'}`,
      })),
    ],
  });

const runTf = (input: { args: string; cwd: string }) =>
  runDeployerSkill(
    { skill: 'provision.terraform.sh', args: input.args, cwd: input.cwd },
    { env: { PATH: PATH_WITHOUT_RHX } },
  );

/**
 * .what = assert a render that OPENS the header tree also CLOSES it
 * .why  = the header split put `env` and `cmd` above the gate and left `dir` as the
 *         tree's only `└─`. every belay that fires between the two must therefore close
 *         the tree on its way out, or it leaves items dangling under no close — the same
 *         half-drawn shape `run_sub_bucket_or_belay` exists to prevent at the gate.
 *
 *         the three directory belays did exactly that when this suite first ran. a
 *         `toContain` could not see it: every line it would have looked for was present,
 *         and the missing thing was a line that was not there. so the invariant is
 *         asserted directly, on every render, rather than trusted to the snapshots alone.
 */
const expectHeaderTreeClosed = (out: string): void => {
  // the header must be there: a render that never opens its tree is itself the regression
  const headerAt = out.indexOf('⛵ provision.terraform --env');
  expect(headerAt).toBeGreaterThan(-1);

  // the header's own tree runs to the first blank line; its close must sit inside it
  const tree = out.slice(headerAt).split('\n\n')[0];
  expect(tree).toMatch(/\n {3}└─ /);
};

describe('provision.terraform (contract renders)', () => {
  given('[case1] help is requested', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'tf-help', envDirs: [] });
      return {
        bare: runTf({ args: 'help', cwd: dir }),
        long: runTf({ args: '--help', cwd: dir }),
        short: runTf({ args: '-h', cwd: dir }),
        trailing: runTf({ args: 'plan --env prep --help', cwd: dir }),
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
        // rule.require.skill-help demands all three forms; a divergence between them is
        // the drift this clamps.
        expect(scene.long.stdout).toEqual(scene.bare.stdout);
        expect(scene.short.stdout).toEqual(scene.bare.stdout);
      });
    });

    when('[t2] --help arrives AFTER other args', () => {
      then('the parse loop still reaches it and exits 0', () => {
        // the pre-loop `$1` check cannot see a trailing --help; only the case statement
        // can. rhx passes --skill/--repo/--role ahead of the caller's args, so a
        // help-flag that is never first is the normal shape, not the edge one.
        expect(scene.trailing.exitCode).toBe(0);
        expect(scene.trailing.stdout).toEqual(scene.bare.stdout);
      });
    });
  });

  given('[case2] argument constraints belay before any work is done', () => {
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'tf-arg-constraints', envDirs: ['prep'] });
      return {
        absentEnv: runTf({ args: 'plan', cwd: dir }),
        legacyDev: runTf({ args: 'plan --env dev', cwd: dir }),
        invalidEnv: runTf({ args: 'plan --env sandbox', cwd: dir }),
        absentCmd: runTf({ args: '--env prep', cwd: dir }),
        rawAutoApprove: runTf({
          args: 'apply --env prep -auto-approve',
          cwd: dir,
        }),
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

    when('[t1] --env is the retired dev alias', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.legacyDev.exitCode).toBe(2);
      });

      then('the belay names the replacement, not just the symptom', () => {
        // rule.require.errors-name-the-fix: a caller who typed the OLD word needs the
        // migration, and the dev/ directory backcompat note is the part that saves them
        // a second guess.
        expect(scene.legacyDev.stdout).toMatchSnapshot();
      });
    });

    when('[t2] --env is outside the value set', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.invalidEnv.exitCode).toBe(2);
      });

      then('the belay stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.invalidEnv.stdout).toMatchSnapshot();
      });
    });

    when('[t3] no terraform subcommand is passed', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.absentCmd.exitCode).toBe(2);
      });

      then('the belay stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.absentCmd.stdout).toMatchSnapshot();
      });
    });

    when(
      "[t4] terraform's own -auto-approve is passed instead of --approve",
      () => {
        then('it is a constraint error (exit 2)', () => {
          expect(scene.rawAutoApprove.exitCode).toBe(2);
        });

        then('the belay stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.rawAutoApprove.stdout).toMatchSnapshot();
        });
      },
    );
  });

  given('[case3] the prep environment directory has two accepted names', () => {
    // prep accepts either `prep/` or the legacy `dev/`. that is three renders — one per
    // arm, plus the ambiguity belay when BOTH are present — and none had ever been seen.
    const scene = useBeforeAll(async () => {
      const onlyPrep = setupRepo({ slug: 'tf-dir-prep', envDirs: ['prep'] });
      const onlyDev = setupRepo({ slug: 'tf-dir-dev', envDirs: ['dev'] });
      const both = setupRepo({
        slug: 'tf-dir-both',
        envDirs: ['prep', 'dev'],
      });
      const neither = setupRepo({ slug: 'tf-dir-neither', envDirs: [] });
      return {
        onlyPrep: runTf({ args: 'plan --env prep', cwd: onlyPrep }),
        onlyDev: runTf({ args: 'plan --env prep', cwd: onlyDev }),
        both: runTf({ args: 'plan --env prep', cwd: both }),
        neither: runTf({ args: 'plan --env prep', cwd: neither }),
      };
    });

    when('[t0] only prep/ exists', () => {
      then('the header renders with dir: prep', () => {
        // a `├─`, NOT the tree's close. the credential export and the terraform bucket
        // are real steps that follow, so the tree stays open through them; whatever
        // ends the run must close it on the way out.
        expect(scene.onlyPrep.stdout).toContain('   ├─ dir: prep');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        // the whole render, header through the absent-credential belay. it proves three
        // things at once: `env`/`cmd` land ABOVE where the gate would sit, `dir` lands
        // BELOW the directory lookup that settles it, and the wet-paws belay that
        // follows is SELF-CONTAINED — its own mascot, seamed off the header tree, with
        // the tree closed by a `└─ halted:` line before the seam.
        expect(scene.onlyPrep.stdout).toMatchSnapshot();
      });
    });

    when('[t1] only the legacy dev/ exists', () => {
      then('the header renders with dir: dev', () => {
        expect(scene.onlyDev.stdout).toContain('   ├─ dir: dev');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.onlyDev.stdout).toMatchSnapshot();
      });
    });

    when('[t2] BOTH prep/ and dev/ exist', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.both.exitCode).toBe(2);
      });

      then('the header tree is CLOSED before the belay', () => {
        expectHeaderTreeClosed(scene.both.stdout);
        expect(scene.both.stdout).toContain(
          '   └─ blocked: ambiguous environment directory',
        );
      });

      then('the ambiguity belay is SELF-CONTAINED, never in-tree', () => {
        // the defect this guards: a post-header belay rendered as bare leaves inherits
        // `chartin course...` and reads as a run that started fine, with the exit code
        // as the only clue it failed
        // (rule.require.nest-subskill-output-in-buckets, `.the two costs a split
        // imposes`). so it must carry its own mascot AND its own artifact header.
        expect(scene.both.stdout).toContain('🐈 belay that...');
        expect(scene.both.stdout).toMatch(
          /\n\n🐈 belay that\.\.\.\n\n⛵ provision\.terraform\n/,
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.both.stdout).toMatchSnapshot();
      });
    });

    when('[t3] NEITHER prep/ nor dev/ exists', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.neither.exitCode).toBe(2);
      });

      then('the header tree is CLOSED before the belay', () => {
        expectHeaderTreeClosed(scene.neither.stdout);
        expect(scene.neither.stdout).toContain(
          '   └─ blocked: absent environment directory',
        );
      });

      then(
        'the absent-directory belay is SELF-CONTAINED, never in-tree',
        () => {
          expect(scene.neither.stdout).toMatch(
            /\n\n🐈 belay that\.\.\.\n\n⛵ provision\.terraform\n/,
          );
        },
      );

      then('the FULL stdout matches snapshot (temp path masked)', () => {
        // the belay names the absolute path it looked for, so the temp dir is masked —
        // an unmasked absolute path is a hermeticity leak that reddens on every host
        // (rule.require.hermetic-tests).
        expect(
          scene.neither.stdout.replace(
            /directory not found: \S+/,
            'directory not found: <DIR>',
          ),
        ).toMatchSnapshot();
      });
    });
  });

  given('[case4] a non-prep environment directory is absent', () => {
    // test/ and prod/ take the single-name arm, which belays through a DIFFERENT branch
    // than prep's two-name arm above. same message, different code path — and the third
    // of the three belays this branch re-seamed.
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'tf-dir-absent-test', envDirs: [] });
      return { absent: runTf({ args: 'plan --env test', cwd: dir }) };
    });

    when('[t0] --env test is run with no test/ directory', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.absent.exitCode).toBe(2);
      });

      then('the header tree is CLOSED before the belay', () => {
        expectHeaderTreeClosed(scene.absent.stdout);
        expect(scene.absent.stdout).toContain(
          '   └─ blocked: absent environment directory',
        );
      });

      then('the belay is SELF-CONTAINED, never in-tree', () => {
        expect(scene.absent.stdout).toMatch(
          /\n\n🐈 belay that\.\.\.\n\n⛵ provision\.terraform\n/,
        );
      });

      then('the FULL stdout matches snapshot (temp path masked)', () => {
        expect(
          scene.absent.stdout.replace(
            /directory not found: \S+/,
            'directory not found: <DIR>',
          ),
        ).toMatchSnapshot();
      });
    });
  });

  given('[case5] the prod gate decides whether a prod write proceeds', () => {
    const scene = useBeforeAll(async () => {
      const blocked = setupRepo({ slug: 'tf-gate-blocked', envDirs: ['prod'] });
      const cleared = setupRepo({ slug: 'tf-gate-cleared', envDirs: ['prod'] });
      runDeployerSkill({
        skill: 'provision.uses.sh',
        args: 'allow --env prod',
        cwd: cleared,
      });
      return {
        blocked: runTf({ args: 'apply --env prod', cwd: blocked }),
        cleared: runTf({ args: 'apply --env prod', cwd: cleared }),
        readonly: runTf({ args: 'plan --env prod', cwd: blocked }),
      };
    });

    when('[t0] a prod write runs with no grant', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.blocked.exitCode).toBe(2);
      });

      then('the blocked frame CLOSES the parent tree at column 0', () => {
        expectHeaderTreeClosed(scene.blocked.stdout);
        // the property `run_sub_bucket_or_belay` exists to hold. a bare `|| exit $?`
        // would leave the ⛵ tree half-drawn — no `└─`, the verdict buried three gutters
        // deep, under a mascot that already said the run was fine.
        expect(scene.blocked.stdout).toContain('   └─ blocked at the gate');
        // and the belay mascot takes an ARTIFACT BLOCK, as every kin render's does — a
        // bare cat is a phase opened and never answered.
        expect(scene.blocked.stdout).toMatch(
          /\n🐈 belay that\.\.\.\n\n⛵ provision\.terraform\n {3}└─ blocked at the gate\n?$/,
        );
      });

      then(
        'the FULL blocked stdout matches snapshot (visual vibecheck)',
        () => {
          expect(scene.blocked.stdout).toMatchSnapshot();
        },
      );
    });

    when('[t1] a prod write runs with an unlimited grant', () => {
      then('the gate is cleared and the bucket is NOT empty', () => {
        expect(scene.cleared.stdout).toContain(
          '   │  │     └─ authorized via local unlimited grant',
        );
        // a frame around no output is worse than the un-bucketed shape it replaced
        expect(scene.cleared.stdout).not.toContain(
          '   │  ├─\n   │  │\n   │  │\n   │  └─',
        );
      });

      then('the child never renders at column 0', () => {
        expect(scene.cleared.stdout).not.toMatch(/^🦺 /m);
      });

      then(
        'the cleared frame matches snapshot (sliced at the bucket close)',
        () => {
          expect(sliceThroughGate(scene.cleared.stdout)).toMatchSnapshot();
        },
      );
    });

    when('[t2] a READ-ONLY prod subcommand runs with no grant', () => {
      then('the gate is skipped entirely — reads stay open', () => {
        expect(scene.readonly.stdout).not.toContain('check the gate...');
        expect(scene.readonly.stdout).not.toContain('prod is locked');
      });

      then('the header still closes properly, past its dir line', () => {
        // the negative control on the header split: with the gate branch skipped, the
        // `env`/`cmd` half and the `dir` half must still compose into ONE well-formed
        // tree — no orphan `├─`, no absent `└─`.
        //
        // `dir` is an `├─` here, not the close. this run belays at the credential read,
        // so the `└─` is the `halted:` line that belay prints on its way out — which is
        // exactly the property this control exists to catch: a belay that skips the
        // close would leave the tree half-drawn, and expectHeaderTreeClosed reddens.
        expectHeaderTreeClosed(scene.readonly.stdout);
        expect(scene.readonly.stdout).toContain('   ├─ dir: prod');
        expect(scene.readonly.stdout).toContain(
          '   └─ halted: absent credentials',
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.readonly.stdout).toMatchSnapshot();
      });
    });
  });

  given(
    '[case6] a writer subcommand is unknown to the read-only allowlist',
    () => {
      // fail-closed: the allowlist names the reads, and EVERYTHING else is treated as a
      // write. a new terraform mutation verb must not be able to slip past ungated, so the
      // clamp is on a verb the allowlist has never heard of.
      const scene = useBeforeAll(async () => {
        const dir = setupRepo({
          slug: 'tf-gate-failclosed',
          envDirs: ['prod'],
        });
        return { unknown: runTf({ args: 'taint --env prod', cwd: dir }) };
      });

      when(
        '[t0] an unlisted subcommand runs against prod with no grant',
        () => {
          then('it is gated, not waved through (exit 2)', () => {
            expect(scene.unknown.exitCode).toBe(2);
            expect(scene.unknown.stdout).toContain('   ├─ check the gate...');
            expectHeaderTreeClosed(scene.unknown.stdout);
          });

          then('the FULL stdout matches snapshot (visual vibecheck)', () => {
            expect(scene.unknown.stdout).toMatchSnapshot();
          });
        },
      );
    },
  );

  given('[case7] the terraform run is FRAMED in a bucket', () => {
    // this case once asserted the OPPOSITE — that terraform's output reaches column 0
    // verbatim under the forward-contract exemption. the exemption was claimed in a
    // comment and never checked, and the check found no caller: not one workflow or
    // command in this repo pipes `rhx provision.terraform` and parses its stdout. an
    // exemption with no consumer protects a contract that does not exist, so the frame
    // went back on (rule.require.nest-subskill-output-in-buckets, `.verify the contract`).
    //
    // it stayed un-observed for as long as it did because every OTHER case in this suite
    // belays before the credential read, so no test had ever seen one line of the
    // passthrough. the stub bin makes the tool reachable; the controls pin the frame.
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({ slug: 'tf-passthrough', envDirs: ['prep'] });
      return {
        result: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: dir,
          },
          { env: { PATH: genStubBinPath({ cwd: dir }) } },
        ),
      };
    });

    when('[t0] the terraform payload reaches the caller', () => {
      then('the run reaches the tool at all (exit 0)', () => {
        // the guard on this whole case. if the credential read ever belays again, this
        // reddens instead of the controls below quietly held over a render that was
        // never produced.
        expect(scene.result.exitCode).toBe(0);
        expect(scene.result.stdout).toContain('terraform-argv:');
      });

      then('every payload line sits BEHIND the bucket gutter', () => {
        // the positive: each line carries the frame's `      │  ` prefix.
        for (const line of [
          'Plan: 0 to add, 0 to change, 0 to destroy.',
          'terraform-argv:',
        ])
          expect(scene.result.stdout).toContain(`      │  ${line}`);

        // the negative control: and NOT one of them survives at column 0. without this,
        // a double-render would satisfy the positive above and still be wrong.
        expect(scene.result.stdout).not.toMatch(
          /^Plan: 0 to add, 0 to change, 0 to destroy\.$/m,
        );
      });

      then('the frame is drawn, and it is NOT empty', () => {
        // an empty frame — open, blank, blank, close — passes every `toContain` above's
        // kin and still promises work that never happened. assert the open and close
        // exist AND that a content line sits between them.
        expect(scene.result.stdout).toContain('   └─ run terraform...');
        expect(scene.result.stdout).toContain('      ├─\n');
        expect(scene.result.stdout).toContain('      └─\n');
        expect(scene.result.stdout).not.toMatch(/ {6}├─\n {6}│\n {6}│\n {6}└─/);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.result.stdout).toMatchSnapshot();
      });
    });

    when('[t1] the root declares no required_version', () => {
      // the same run as [t0]: this root holds no pin, so [t0]'s snapshot is this render
      then('no pin line renders and terraform is asked no version', () => {
        expect(scene.result.stdout).not.toContain('├─ terraform:');
        expect(scene.result.stdout).toContain('terraform-argv: plan');
      });
    });
  });

  given('[case8] a root that requires terraform >= 1.7', () => {
    // a bare PATH terraform picks the root's pin only on a tfenv host. a host whose PATH
    // yields a stale terraform must stop BEFORE the credential export, with the pin, the
    // version found, and the fix — not deep inside terraform init.
    const scene = useBeforeAll(async () => {
      const admits = setupRepo({
        slug: 'tf-pin-admits',
        envDirs: ['prep'],
        envFixture: 'tf.env.pinned',
      });
      const refuses = setupRepo({
        slug: 'tf-pin-refuses',
        envDirs: ['prep'],
        envFixture: 'tf.env.pinned',
      });
      const absent = setupRepo({
        slug: 'tf-pin-absent',
        envDirs: ['prep'],
        envFixture: 'tf.env.pinned',
      });
      const legacy = setupRepo({
        slug: 'tf-pin-legacy',
        envDirs: ['prep'],
        envFixture: 'tf.env.pinned',
      });

      // the absent case drops the terraform stub; the system dirs must then hold none, or
      // the case would read a host terraform and fork by host (rule.require.hermetic-tests)
      const hostTerraform = PATH_WITHOUT_RHX.split(':')
        .map((dir) => join(dir, 'terraform'))
        .filter((at) => existsSync(at));
      if (hostTerraform.length)
        throw new MalfunctionError(
          'a host terraform in a system dir shadows the absent case',
          {
            found: hostTerraform,
            hint: 'run on a host whose system dirs hold no terraform (tfenv keeps its shims under ~/.tfenv, off the system dirs)',
          },
        );
      const absentPath = genStubBinPath({ cwd: absent });
      rmSync(join(absent, '.stub.bin', 'terraform'));

      return {
        admits: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: admits,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: admits }),
              STUB_TERRAFORM_VERSION: '1.9.8',
            },
          },
        ),
        refuses: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: refuses,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: refuses }),
              STUB_TERRAFORM_VERSION: '0.14.11',
            },
          },
        ),
        absent: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: absent,
          },
          { env: { PATH: absentPath } },
        ),
        legacy: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: legacy,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: legacy }),
              STUB_TERRAFORM_VERSION: '0.12.31',
              STUB_TERRAFORM_NO_JSON: '1',
            },
          },
        ),
      };
    });

    when('[t0] PATH terraform is 1.9.8', () => {
      then('it exits 0 and terraform runs, as before', () => {
        expect({
          exitCode: scene.admits.exitCode,
          stderr: scene.admits.stderr,
        }).toEqual({ exitCode: 0, stderr: '' });
        expect(scene.admits.stdout).toContain('terraform-argv: plan');
      });

      then('stdout names 1.9.8 and the pin it admits', () => {
        expect(scene.admits.stdout).toContain(
          '   ├─ terraform: 1.9.8 (admits >= 1.7, from versions.tf)',
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.admits.stdout).toMatchSnapshot();
      });
    });

    when('[t1] PATH terraform is 0.14.11', () => {
      then('it is a constraint error (exit 2)', () => {
        expect(scene.refuses.exitCode).toBe(2);
      });

      then(
        'it stops before the credential export, and terraform never runs',
        () => {
          expect(scene.refuses.stdout).not.toContain('export credentials from');
          expect(scene.refuses.stdout).not.toContain('terraform-argv:');
        },
      );

      then(
        'the belay is a ConstraintError that names the pin, the found version, and the fix',
        () => {
          expect(scene.refuses.stdout).toContain(
            "✋ ConstraintError: terraform 0.14.11 on PATH does not admit the root's required_version >= 1.7",
          );
          expect(scene.refuses.stdout).toContain(
            '   ├─ pin: >= 1.7 (provision/aws/environments/prep/versions.tf)',
          );
          expect(scene.refuses.stdout).toContain(
            '   ├─ found: 0.14.11 (terraform on PATH)',
          );
          expect(scene.refuses.stdout).toContain(
            '   └─ fix: put a terraform that admits >= 1.7 on the PATH',
          );
          expectHeaderTreeClosed(scene.refuses.stdout);
        },
      );

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.refuses.stdout).toMatchSnapshot();
      });
    });

    when('[t2] PATH holds no terraform', () => {
      then('it exits 2 with found: none and the same fix', () => {
        expect(scene.absent.exitCode).toBe(2);
        expect(scene.absent.stdout).toContain(
          '   ├─ found: none (no terraform on PATH)',
        );
        expect(scene.absent.stdout).toContain(
          '   └─ fix: put a terraform that admits >= 1.7 on the PATH',
        );
        expect(scene.absent.stdout).not.toContain('export credentials from');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.absent.stdout).toMatchSnapshot();
      });
    });

    when('[t3] PATH terraform is 0.12.31, older than `version -json`', () => {
      // the stalest host is the one this check exists for. it must be named by its version,
      // never reported as absent because it predates a flag
      then('the belay names 0.12.31 as found, never none', () => {
        expect(scene.legacy.exitCode).toBe(2);
        expect(scene.legacy.stdout).toContain(
          '   ├─ found: 0.12.31 (terraform on PATH)',
        );
        expect(scene.legacy.stdout).not.toContain('no terraform on PATH');
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.legacy.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case9] a root whose pin has a ceiling (~> 1.7)', () => {
    // a refusal can sit ABOVE the pin: `~> 1.7` refuses 2.x. the close must name the
    // refusal for what it is, never as "below" — a host one major too new must not be
    // told to look for an older terraform it does not need.
    const scene = useBeforeAll(async () => {
      const above = setupRepo({
        slug: 'tf-pin-above',
        envDirs: ['prep'],
        envFixture: 'tf.env.ceiling',
      });
      return {
        above: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: above,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: above }),
              STUB_TERRAFORM_VERSION: '2.1.0',
            },
          },
        ),
      };
    });

    when('[t0] PATH terraform is 2.1.0', () => {
      then(
        'it is a constraint error (exit 2) before the credential export',
        () => {
          expect(scene.above.exitCode).toBe(2);
          expect(scene.above.stdout).not.toContain('export credentials from');
          expect(scene.above.stdout).not.toContain('terraform-argv:');
        },
      );

      then('the close names the refusal, not a direction', () => {
        expect(scene.above.stdout).toContain(
          "   └─ blocked: terraform not admitted by the root's pin",
        );
        expect(scene.above.stdout).not.toContain('below');
        expect(scene.above.stdout).toContain(
          "✋ ConstraintError: terraform 2.1.0 on PATH does not admit the root's required_version ~> 1.7",
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.above.stdout).toMatchSnapshot();
      });
    });
  });

  given("[case10] a root whose pin is outside terraform's grammar", () => {
    // a pin the verb cannot read must never be judged: no false admit, no false refuse
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({
        slug: 'tf-pin-unreadable',
        envDirs: ['prep'],
        envFixture: 'tf.env.unreadable',
      });
      return {
        result: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: dir,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: dir }),
              STUB_TERRAFORM_VERSION: '1.9.8',
            },
          },
        ),
      };
    });

    when('[t0] PATH terraform is 1.9.8', () => {
      then(
        'it is a constraint error (exit 2) before the credential export',
        () => {
          expect(scene.result.exitCode).toBe(2);
          expect(scene.result.stdout).not.toContain('export credentials from');
          expect(scene.result.stdout).not.toContain('terraform-argv:');
        },
      );

      then('the belay names the pin, where it lives, and the grammar', () => {
        expect(scene.result.stdout).toContain(
          '   └─ blocked: unreadable terraform pin',
        );
        expect(scene.result.stdout).toContain(
          "✋ ConstraintError: the root's required_version is outside terraform's grammar",
        );
        expect(scene.result.stdout).toContain(
          '   ├─ pin: approx 1.7 (provision/aws/environments/prep/versions.tf)',
        );
        expect(scene.result.stdout).toContain(
          '   └─ fix: write each clause as <op> <version>, op one of = != > >= < <= ~>',
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.result.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case11] a root whose pin is split across two .tf files', () => {
    // `versions.tf` declares `>= 1.7`, `main.tf` declares `< 1.9`. terraform requires
    // both; a reader that took only the first file would admit 1.9.8 and run
    const scene = useBeforeAll(async () => {
      const run = (input: { slug: string; version: string }) => {
        const dir = setupRepo({
          slug: input.slug,
          envDirs: ['prep'],
          envFixture: 'tf.env.split',
        });
        return runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: dir,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: dir }),
              STUB_TERRAFORM_VERSION: input.version,
            },
          },
        );
      };
      return {
        both: run({ slug: 'tf-pin-split-both', version: '1.8.0' }),
        one: run({ slug: 'tf-pin-split-one', version: '1.9.8' }),
      };
    });

    when('[t0] PATH terraform 1.8.0 meets both pins', () => {
      then('it runs, and names both pins and both files', () => {
        expect(scene.both.exitCode).toBe(0);
        expect(scene.both.stdout).toContain(
          '   ├─ terraform: 1.8.0 (admits < 1.9; >= 1.7, from main.tf, versions.tf)',
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.both.stdout).toMatchSnapshot();
      });
    });

    when('[t1] PATH terraform 1.9.8 meets one pin and not the other', () => {
      then('it belays (exit 2), and names both pins with both paths', () => {
        expect(scene.one.exitCode).toBe(2);
        expect(scene.one.stdout).not.toContain('terraform-argv:');
        expect(scene.one.stdout).toContain(
          '   ├─ pin: < 1.9; >= 1.7 (provision/aws/environments/prep/main.tf, provision/aws/environments/prep/versions.tf)',
        );
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.one.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case12] a read of the pin or the version faults', () => {
    // a fault is never "no pin" or "no terraform": either would run a terraform the root
    // may refuse, the very defect the pin check exists to stop
    const scene = useBeforeAll(async () => {
      // a cloned root (a real file, not a symlink into the shared fixtures), so its read
      // bit can be stripped without harm to any other case
      const unreadable = genTempDir({
        slug: 'tf-pin-unreadable-root',
        git: true,
        clone: `${DEPLOYER_FIXTURE}/tf.repo.unreadable`,
        symlink: [
          { at: 'node_modules', to: 'node_modules' },
          { at: '.agent/keyrack.yml', to: `${DEPLOYER_FIXTURE}/keyrack.yml` },
          { at: 'package.json', to: `${DEPLOYER_FIXTURE}/package.json` },
        ],
      });
      // a link whose target is gone fails to read for every uid, root included; a stripped
      // read bit would not, since root reads past it
      const pinPath = join(
        unreadable,
        'provision/aws/environments/prep/versions.tf',
      );
      rmSync(pinPath);
      symlinkSync('versions.tf.gone', pinPath);
      const versionFails = setupRepo({
        slug: 'tf-pin-version-fails',
        envDirs: ['prep'],
        envFixture: 'tf.env.pinned',
      });
      const versionGarbled = setupRepo({
        slug: 'tf-pin-version-garbled',
        envDirs: ['prep'],
        envFixture: 'tf.env.pinned',
      });
      return {
        versionGarbled: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: versionGarbled,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: versionGarbled }),
              STUB_TERRAFORM_VERSION_GARBLED: '1',
            },
          },
        ),
        unreadable: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: unreadable,
          },
          { env: { PATH: genStubBinPath({ cwd: unreadable }) } },
        ),
        versionFails: runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: versionFails,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: versionFails }),
              STUB_TERRAFORM_VERSION_FAIL: '1',
            },
          },
        ),
      };
    });

    when('[t0] a .tf file of the root cannot be read', () => {
      then('it halts (exit 1) before credentials; terraform never runs', () => {
        expect(scene.unreadable.exitCode).toBe(1);
        expect(scene.unreadable.stdout).not.toContain(
          'export credentials from',
        );
        expect(scene.unreadable.stdout).not.toContain('terraform-argv:');
        expect(scene.unreadable.stdout).toContain(
          '   └─ halted: unreadable terraform root',
        );
        expect(scene.unreadable.stdout).toContain(
          '💥 MalfunctionError: could not read the .tf files of provision/aws/environments/prep (the error is above)',
        );
        expectHeaderTreeClosed(scene.unreadable.stdout);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.unreadable.stdout).toMatchSnapshot();
      });
    });

    when('[t1] the PATH terraform fails to report its version', () => {
      then(
        'it halts (exit 1), never reads the host as one with no terraform',
        () => {
          expect(scene.versionFails.exitCode).toBe(1);
          expect(scene.versionFails.stderr).toContain('libc.so.6');
          expect(scene.versionFails.stdout).not.toContain(
            'no terraform on PATH',
          );
          expect(scene.versionFails.stdout).toContain(
            '💥 MalfunctionError: the terraform on PATH failed to report its version (its error is above)',
          );
          expectHeaderTreeClosed(scene.versionFails.stdout);
        },
      );

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.versionFails.stdout).toMatchSnapshot();
      });
    });

    when(
      '[t2] the PATH terraform reports a version line it cannot parse',
      () => {
        then(
          'it halts (exit 1) and names what it said, never reads as no terraform',
          () => {
            expect(scene.versionGarbled.exitCode).toBe(1);
            expect(scene.versionGarbled.stderr).toContain(
              'it said: tfwrap 0.4 (delegates to a pinned terraform)',
            );
            expect(scene.versionGarbled.stdout).not.toContain(
              'no terraform on PATH',
            );
            expect(scene.versionGarbled.stdout).not.toContain(
              'export credentials from',
            );
            expect(scene.versionGarbled.stdout).toContain(
              '💥 MalfunctionError: the terraform on PATH failed to report its version (its error is above)',
            );
            expectHeaderTreeClosed(scene.versionGarbled.stdout);
          },
        );

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.versionGarbled.stdout).toMatchSnapshot();
        });
      },
    );
  });

  given(
    '[case13] a tfenv host whose env dir holds a stale .terraform-version',
    () => {
      // a tfenv shim picks its terraform from the `.terraform-version` found upward of the
      // cwd. terraform runs inside the env dir, so the probe must run there too; a probe from
      // the repo root would judge the shim's default and admit a terraform that never runs
      const scene = useBeforeAll(async () => {
        const dir = setupRepo({
          slug: 'tf-pin-stale-tfenv',
          envDirs: ['prep'],
          envFixture: 'tf.env.stale-tfenv',
        });
        return runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: dir,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: dir }),
              STUB_TERRAFORM_AS_TFENV: '1',
              STUB_TERRAFORM_VERSION: '1.9.8',
            },
          },
        );
      });

      when('[t0] the env dir pins tfenv to 0.14.11', () => {
        then(
          'it judges the 0.14.11 that would run, and refuses (exit 2)',
          () => {
            expect(scene.exitCode).toBe(2);
            expect(scene.stdout).toContain(
              "✋ ConstraintError: terraform 0.14.11 on PATH does not admit the root's required_version >= 1.7",
            );
            expect(scene.stdout).not.toContain('terraform-argv:');
            expect(scene.stdout).not.toContain('export credentials from');
            expectHeaderTreeClosed(scene.stdout);
          },
        );

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.stdout).toMatchSnapshot();
        });
      });
    },
  );

  given('[case15] a tfenv host with no terraform version selected', () => {
    // tfenv's `terraform` shim fails `version` when no version is selected. that is the
    // host's config to fix, so the verb belays with tfenv's fix; a plain terraform whose
    // `version` fails stays a malfunction ([case12][t1])
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({
        slug: 'tf-pin-tfenv-unresolved',
        envDirs: ['prep'],
        envFixture: 'tf.env.pinned',
      });
      const path = genStubBinPath({ cwd: dir });
      // tfenv installs its shim beside its own `tfenv` executable; that place marks the shim
      const tfenv = join(dir, '.stub.bin', 'tfenv');
      writeFileSync(tfenv, '#!/usr/bin/env bash\nexit 0\n');
      chmodSync(tfenv, 0o755);
      return runDeployerSkill(
        { skill: 'provision.terraform.sh', args: 'plan --env prep', cwd: dir },
        { env: { PATH: path, STUB_TERRAFORM_AS_TFENV_UNRESOLVED: '1' } },
      );
    });

    when('[t0] plan runs against the pinned root', () => {
      then(
        'it belays (exit 2) with tfenv as the fix, before terraform runs',
        () => {
          expect(scene.exitCode).toBe(2);
          expect(scene.stderr).toContain('Version could not be resolved');
          expect(scene.stdout).toContain(
            "✋ ConstraintError: the terraform on PATH is a tfenv shim with no version to run (its error is above); the root's required_version is >= 1.7",
          );
          expect(scene.stdout).toContain(
            'fix: tfenv install a version that admits >= 1.7',
          );
          expect(scene.stdout).not.toContain('MalfunctionError');
          expect(scene.stdout).not.toContain('terraform-argv:');
          expect(scene.stdout).not.toContain('export credentials from');
          expectHeaderTreeClosed(scene.stdout);
        },
      );

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case14] a root that pins required_version in a .tf.json file', () => {
    // the pin read parses hcl only; a json pin left unread would let the verb run unpinned
    const scene = useBeforeAll(async () => {
      const dir = setupRepo({
        slug: 'tf-pin-json',
        envDirs: ['prep'],
        envFixture: 'tf.env.json-pin',
      });
      return runDeployerSkill(
        { skill: 'provision.terraform.sh', args: 'plan --env prep', cwd: dir },
        {
          env: {
            PATH: genStubBinPath({ cwd: dir }),
            STUB_TERRAFORM_VERSION: '1.9.8',
          },
        },
      );
    });

    when('[t0] plan runs against it', () => {
      then('it refuses the json pin (exit 2), before terraform runs', () => {
        expect(scene.exitCode).toBe(2);
        expect(scene.stdout).toContain(
          '✋ ConstraintError: the root declares required_version in json, which the pin check cannot read',
        );
        expect(scene.stdout).toContain(
          'in: provision/aws/environments/prep/versions.tf.json',
        );
        expect(scene.stdout).not.toContain('terraform-argv:');
        expect(scene.stdout).not.toContain('export credentials from');
        expectHeaderTreeClosed(scene.stdout);
      });

      then('the FULL stdout matches snapshot (visual vibecheck)', () => {
        expect(scene.stdout).toMatchSnapshot();
      });
    });
  });

  given('[case16] a prod belay on a pure read spends no prod use', () => {
    // the gate decrements a quota grant (and revokes it at zero); every pure read of the
    // root runs before it, so a pin belay must leave the one granted use in place
    const scene = useBeforeAll(async () => {
      const run = (input: {
        slug: string;
        envFixture: 'tf.env.pinned' | 'tf.env.json-pin';
      }) => {
        const dir = setupRepo({
          slug: input.slug,
          envDirs: ['prod'],
          envFixture: input.envFixture,
        });
        runDeployerSkill({
          skill: 'provision.uses.sh',
          args: 'set --quant 1 --env prod',
          cwd: dir,
        });
        const tf = runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'apply --env prod',
            cwd: dir,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: dir }),
              STUB_TERRAFORM_VERSION: '1.5.7',
            },
          },
        );
        const after = runDeployerSkill({
          skill: 'uses._.check.sh',
          args: '--meter provision.uses --env prod',
          cwd: dir,
        });
        return { tf, after };
      };
      return {
        refused: run({ slug: 'tf-quota-refused', envFixture: 'tf.env.pinned' }),
        json: run({ slug: 'tf-quota-json', envFixture: 'tf.env.json-pin' }),
      };
    });

    when('[t0] the PATH terraform is not admitted by the pin', () => {
      then('apply belays (exit 2) before the gate', () => {
        expect(scene.refused.tf.exitCode).toBe(2);
        expect(scene.refused.tf.stdout).toContain(
          'blocked: terraform not admitted',
        );
        expect(scene.refused.tf.stdout).not.toContain('check the gate...');
      });

      then('the granted use is still there to spend', () => {
        expect(scene.refused.after.exitCode).toBe(0);
      });

      then('the prod render matches snapshot', () => {
        expect(scene.refused.tf.stdout).toMatchSnapshot();
      });
    });

    when('[t1] the pin is declared in json', () => {
      then('apply belays (exit 2) before the gate', () => {
        expect(scene.json.tf.exitCode).toBe(2);
        expect(scene.json.tf.stdout).toContain('blocked: json terraform pin');
        expect(scene.json.tf.stdout).not.toContain('check the gate...');
      });

      then('the granted use is still there to spend', () => {
        expect(scene.json.after.exitCode).toBe(0);
      });

      then('the prod render matches snapshot', () => {
        expect(scene.json.tf.stdout).toMatchSnapshot();
      });
    });
  });

  given(
    '[case17] a root that declares required_version in a form the pin read cannot parse',
    () => {
      // the file read lists a file that declares `required_version =`; the pin read needs a
      // double-quoted literal. a file listed with no pin parsed must belay, never run unpinned
      const scene = useBeforeAll(async () => {
        const dir = setupRepo({
          slug: 'tf-pin-unquoted',
          envDirs: ['prep'],
          envFixture: 'tf.env.unquoted-pin',
        });
        return runDeployerSkill(
          {
            skill: 'provision.terraform.sh',
            args: 'plan --env prep',
            cwd: dir,
          },
          {
            env: {
              PATH: genStubBinPath({ cwd: dir }),
              STUB_TERRAFORM_VERSION: '1.9.8',
            },
          },
        );
      });

      when('[t0] plan runs against it', () => {
        then('it refuses the pin (exit 2), before terraform runs', () => {
          expect(scene.exitCode).toBe(2);
          expect(scene.stdout).toContain(
            '✋ ConstraintError: the root declares required_version in a form the pin check cannot read',
          );
          expect(scene.stdout).toContain(
            'in: provision/aws/environments/prep/versions.tf',
          );
          expect(scene.stdout).not.toContain('terraform-argv:');
          expect(scene.stdout).not.toContain('export credentials from');
          expectHeaderTreeClosed(scene.stdout);
        });

        then('the FULL stdout matches snapshot (visual vibecheck)', () => {
          expect(scene.stdout).toMatchSnapshot();
        });
      });
    },
  );

  given('[case18] the verb runs outside a git repo', () => {
    const scene = useBeforeAll(async () => {
      // the temp dir may sit inside this repo's tree; git's search bound stops its upward
      // walk at the parent, so the verb sees no repo at all
      const dir = genTempDir({ slug: 'tf-no-git-repo' });
      return runDeployerSkill(
        { skill: 'provision.terraform.sh', args: 'plan --env prep', cwd: dir },
        {
          env: {
            PATH: PATH_WITHOUT_RHX,
            GIT_CEILING_DIRECTORIES: dirname(dir),
          },
        },
      );
    });

    when('[t0] plan runs', () => {
      then('it belays (exit 2) on the absent repo, not on the layout', () => {
        expect(scene.exitCode).toBe(2);
        expect(scene.stdout).toContain('blocked: not in a git repo');
        expect(scene.stdout).not.toContain('directory not found');
        expectHeaderTreeClosed(scene.stdout);
      });

      then('the render matches snapshot', () => {
        expect(scene.stdout).toMatchSnapshot();
      });
    });
  });
});
