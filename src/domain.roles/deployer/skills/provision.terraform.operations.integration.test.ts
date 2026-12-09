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

const OPERATIONS_PATH = join(__dirname, 'provision.terraform.operations.sh');

/**
 * .what = run `is_terraform_version_admitted` in a hermetic bash, return its exit code
 */
const runAdmits = (input: { version: string; constraints: string[] }) => {
  const quoted = [input.version, ...input.constraints]
    .map((arg) => `'${arg}'`)
    .join(' ');
  const result = spawnSync(
    'bash',
    [
      '--noprofile',
      '--norc',
      '-c',
      `source "${OPERATIONS_PATH}" && is_terraform_version_admitted ${quoted}`,
    ],
    { encoding: 'utf-8', env: asEnvHermetic() },
  );
  return { exitCode: result.status, stderr: result.stderr };
};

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
  // ~>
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
  {
    description: 'a prerelease host version compares on its release triple',
    given: { version: '1.8.0-beta1', constraints: ['>= 1.7'] },
    expect: { admitted: true },
  },
];

describe('is_terraform_version_admitted', () => {
  given('[case1] each operator, set, and host shape terraform reads', () => {
    TEST_CASES.map((thisCase) =>
      when(`[t] ${thisCase.description}`, () => {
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
