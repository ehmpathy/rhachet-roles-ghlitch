import { given, then, when } from 'test-fns';

import { asEnvHermetic } from '@src/domain.roles/.test/runRoleSkill';

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

/**
 * .what = the data-driven clamp for the terraform `required_version` parser
 * .why  = `provision.terraform` refuses to run a terraform the root's pin does not admit.
 *         terraform parses that grammar itself, but the verb must judge it BEFORE terraform
 *         runs, so the verb carries its own parser. each case below states what terraform
 *         would decide, so a parser that drifts from terraform's grammar reddens here
 *         rather than on a crew's host.
 *
 * .note = an integration test, not a unit test: it spawns bash to run the operation, a
 *         process boundary (rule.forbid.unit.remote-boundaries).
 */

const OPERATIONS_PATH: string = join(
  __dirname,
  'provision.terraform.operations.sh',
);

/**
 * .what = run one operation of the library in a hermetic bash, with its named args
 * .why  = each operation reads `key=value` args; one runner quotes them the same way for all
 */
const runOperation = (input: {
  operation: string;
  args: string[];
}): { exitCode: number | null; stdout: string; stderr: string } => {
  const quoted = input.args.map((arg) => `'${arg}'`).join(' ');
  const result = spawnSync(
    'bash',
    [
      '--noprofile',
      '--norc',
      '-c',
      `source "${OPERATIONS_PATH}" && ${input.operation} ${quoted}`,
    ],
    { encoding: 'utf-8', env: asEnvHermetic() },
  );
  return {
    exitCode: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
};

/**
 * .what = run `is_terraform_version_admitted`, return its exit code
 */
const runAdmits = (input: {
  version: string;
  constraints: string[];
}): { exitCode: number | null; stderr: string } =>
  runOperation({
    operation: 'is_terraform_version_admitted',
    args: [
      `version=${input.version}`,
      ...input.constraints.map((pin) => `pin=${pin}`),
    ],
  });

const TEST_CASES: {
  description: string;
  given: { version: string; constraints: string[] };
  expect: { admitted: boolean };
}[] = [
  // >=
  {
    description: '>= admits a higher minor',
    given: { version: '1.9.8', constraints: ['>= 1.7'] },
    expect: { admitted: true },
  },
  {
    description: '>= admits the exact bound',
    given: { version: '1.7.0', constraints: ['>= 1.7'] },
    expect: { admitted: true },
  },
  {
    description: '>= refuses a lower major',
    given: { version: '0.14.11', constraints: ['>= 1.7'] },
    expect: { admitted: false },
  },
  {
    description: '>= compares numerically, not as text (1.10 > 1.9)',
    given: { version: '1.10.0', constraints: ['>= 1.9'] },
    expect: { admitted: true },
  },
  // >
  {
    description: '> refuses the bound itself',
    given: { version: '1.7.0', constraints: ['> 1.7.0'] },
    expect: { admitted: false },
  },
  {
    description: '> admits a higher patch',
    given: { version: '1.7.1', constraints: ['> 1.7.0'] },
    expect: { admitted: true },
  },
  // <=, <
  {
    description: '<= admits the bound',
    given: { version: '1.5.7', constraints: ['<= 1.5.7'] },
    expect: { admitted: true },
  },
  {
    description: '< refuses the bound',
    given: { version: '2.0.0', constraints: ['< 2.0.0'] },
    expect: { admitted: false },
  },
  // =, bare, !=
  {
    description: '= admits the exact version',
    given: { version: '1.7.5', constraints: ['= 1.7.5'] },
    expect: { admitted: true },
  },
  {
    description: 'a bare version is an exact match',
    given: { version: '1.7.5', constraints: ['1.7.5'] },
    expect: { admitted: true },
  },
  {
    description: 'a bare version refuses another',
    given: { version: '1.7.6', constraints: ['1.7.5'] },
    expect: { admitted: false },
  },
  {
    description: '!= refuses the named version',
    given: { version: '1.7.5', constraints: ['!= 1.7.5'] },
    expect: { admitted: false },
  },
  {
    description: '!= admits all else',
    given: { version: '1.7.6', constraints: ['!= 1.7.5'] },
    expect: { admitted: true },
  },
  // prerelease: terraform admits one only by a clause that names a prerelease of its core
  {
    description: '>= 1.8.0 refuses the prerelease 1.8.0-rc1',
    given: { version: '1.8.0-rc1', constraints: ['>= 1.8.0'] },
    expect: { admitted: false },
  },
  {
    description: '>= 1.7 refuses the prerelease 1.9.0-beta1',
    given: { version: '1.9.0-beta1', constraints: ['>= 1.7'] },
    expect: { admitted: false },
  },
  {
    description: '= 1.8.0-rc1 admits the prerelease it names',
    given: { version: '1.8.0-rc1', constraints: ['= 1.8.0-rc1'] },
    expect: { admitted: true },
  },
  {
    description: '= 1.8.0-rc1 refuses another prerelease of its core',
    given: { version: '1.8.0-rc2', constraints: ['= 1.8.0-rc1'] },
    expect: { admitted: false },
  },
  // ~>
  {
    description: '~> 1 (one segment) admits any later 1.x',
    given: { version: '1.9.8', constraints: ['~> 1'] },
    expect: { admitted: true },
  },
  {
    description: '~> 1 (one segment) refuses the next major',
    given: { version: '2.0.0', constraints: ['~> 1'] },
    expect: { admitted: false },
  },
  {
    description: '~> 1 (one segment) refuses a lower major',
    given: { version: '0.14.11', constraints: ['~> 1'] },
    expect: { admitted: false },
  },
  {
    description: '~> 1.7 admits a later minor',
    given: { version: '1.9.8', constraints: ['~> 1.7'] },
    expect: { admitted: true },
  },
  {
    description: '~> 1.7 refuses the next major',
    given: { version: '2.0.0', constraints: ['~> 1.7'] },
    expect: { admitted: false },
  },
  {
    description: '~> 1.7.3 admits a later patch',
    given: { version: '1.7.9', constraints: ['~> 1.7.3'] },
    expect: { admitted: true },
  },
  {
    description: '~> 1.7.3 refuses the next minor',
    given: { version: '1.8.0', constraints: ['~> 1.7.3'] },
    expect: { admitted: false },
  },
  {
    description: '~> 1.7.3 refuses a lower patch',
    given: { version: '1.7.2', constraints: ['~> 1.7.3'] },
    expect: { admitted: false },
  },
  // sets
  {
    description: 'a comma-joined set admits a version inside every clause',
    given: { version: '1.8.0', constraints: ['>= 1.7, < 2.0'] },
    expect: { admitted: true },
  },
  {
    description: 'a comma-joined set refuses a version outside one clause',
    given: { version: '2.1.0', constraints: ['>= 1.7, < 2.0'] },
    expect: { admitted: false },
  },
  {
    description: 'several required_version declarations must all hold',
    given: { version: '1.6.0', constraints: ['>= 1.5', '>= 1.7'] },
    expect: { admitted: false },
  },
  // host shapes
  {
    description: 'a v-prefixed host version reads the same',
    given: { version: 'v1.9.8', constraints: ['>= 1.7'] },
    expect: { admitted: true },
  },
];

describe('is_terraform_version_admitted', () => {
  given('[case1] each operator, set, and host shape terraform reads', () => {
    TEST_CASES.map((thisCase, index) =>
      when(`[t${index}] ${thisCase.description}`, () => {
        then(
          thisCase.expect.admitted
            ? 'it admits (exit 0)'
            : 'it refuses (exit 1)',
          () => {
            const result = runAdmits(thisCase.given);
            expect({
              exitCode: result.exitCode,
              stderr: result.stderr,
            }).toEqual({
              exitCode: thisCase.expect.admitted ? 0 : 1,
              stderr: '',
            });
          },
        );
      }),
    );
  });

  given('[case2] a constraint outside terraform grammar', () => {
    when('[t0] the clause is not a version', () => {
      then('it exits 2, never a silent admit or refuse', () => {
        const result = runAdmits({
          version: '1.9.8',
          constraints: ['>= latest'],
        });
        expect(result.exitCode).toBe(2);
      });
    });
  });
});

describe('get_one_terraform_pin_verdict', () => {
  const VERDICT_CASES: {
    description: string;
    given: { found: string; pins: string[] };
    expect: { verdict: string };
  }[] = [
    {
      description: 'a host the pin admits',
      given: { found: '1.9.8', pins: ['>= 1.7'] },
      expect: { verdict: 'admitted' },
    },
    {
      description: 'a host the pin refuses',
      given: { found: '0.14.11', pins: ['>= 1.7'] },
      expect: { verdict: 'refused' },
    },
    {
      description: 'no terraform on PATH',
      given: { found: '', pins: ['>= 1.7'] },
      expect: { verdict: 'absent' },
    },
    {
      description: 'a pin outside the grammar, a terraform on PATH',
      given: { found: '1.9.8', pins: ['approx 1.7'] },
      expect: { verdict: 'unreadable' },
    },
    {
      description:
        'a pin outside the grammar and no terraform: the grammar fault first',
      given: { found: '', pins: ['approx 1.7'] },
      expect: { verdict: 'unreadable' },
    },
  ];

  // case labels run on across the three operations, so each [caseN] names one given in the file
  given('[case3] each verdict the skill branches on', () => {
    VERDICT_CASES.map((thisCase, index) =>
      when(`[t${index}] ${thisCase.description}`, () => {
        then(`it reads ${thisCase.expect.verdict}`, () => {
          const result = runOperation({
            operation: 'get_one_terraform_pin_verdict',
            args: [
              `found=${thisCase.given.found}`,
              ...thisCase.given.pins.map((pin) => `pin=${pin}`),
            ],
          });
          expect({
            stdout: result.stdout.trim(),
            exitCode: result.exitCode,
          }).toEqual({ stdout: thisCase.expect.verdict, exitCode: 0 });
        });
      }),
    );
  });
});

describe('get_all_terraform_root_constraints', () => {
  given('[case4] a root whose pin is split across two .tf files', () => {
    when('[t0] the root is read', () => {
      then('it returns every pin, file by file', () => {
        const result = runOperation({
          operation: 'get_all_terraform_root_constraints',
          args: [`dir=${join(__dirname, '.test/assets/tf.env.split')}`],
        });
        expect({
          stdout: result.stdout,
          exitCode: result.exitCode,
        }).toEqual({ stdout: '< 1.9\n>= 1.7\n', exitCode: 0 });
      });

      then('the files that declare them, in the same order', () => {
        const result = runOperation({
          operation: 'get_all_terraform_root_constraint_files',
          args: [`dir=${join(__dirname, '.test/assets/tf.env.split')}`],
        });
        expect({
          stdout: result.stdout,
          exitCode: result.exitCode,
        }).toEqual({ stdout: 'main.tf\nversions.tf\n', exitCode: 0 });
      });
    });
  });

  given('[case5] a pin declared on one line, beside commented-out pins', () => {
    // `terraform { required_version = "…" }` on one line is valid hcl; a read anchored at
    // the line start would miss it and run the root as if unpinned. a commented line is no pin
    when('[t0] the root is read', () => {
      then('it returns the one-line pin, and no commented pin', () => {
        const result = runOperation({
          operation: 'get_all_terraform_root_constraints',
          args: [`dir=${join(__dirname, '.test/assets/tf.env.oneline')}`],
        });
        expect({
          stdout: result.stdout,
          exitCode: result.exitCode,
        }).toEqual({ stdout: '>= 1.7\n', exitCode: 0 });
      });

      then('it names the file that declares it', () => {
        const result = runOperation({
          operation: 'get_all_terraform_root_constraint_files',
          args: [`dir=${join(__dirname, '.test/assets/tf.env.oneline')}`],
        });
        expect({
          stdout: result.stdout,
          exitCode: result.exitCode,
        }).toEqual({ stdout: 'versions.tf\n', exitCode: 0 });
      });
    });
  });
});
