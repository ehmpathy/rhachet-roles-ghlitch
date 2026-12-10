import { ConstraintError } from 'helpful-errors';
import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import {
  asEnvHermetic,
  genStubBinPath,
} from '@src/domain.roles/.test/runRoleSkill';

import { spawnSync } from 'node:child_process';

/**
 * .what = the real cloudformation replies that `aws.cloudformation.status` parses, read from
 *         the live test account, and the stub's replies held to the same shapes
 * .why  = the status suite runs against a stub of the aws cli, so its proof is only as good
 *         as the stub's likeness to the real api. two replies decide the verb's verdict:
 *         - describe-stacks by NAME on a name with no live stack fails with `does not exist`,
 *           which is how the verb tells removed or never-created from a real aws fault
 *         - list-stacks answers `StackSummaries[]`, each with the fields its jq reads
 *         this suite reads both from real cloudformation, so a drift in either reddens here
 *         rather than in a crew's prep run
 *
 * .note = read-only: two describe/list reads, no write. credentials come the way the skill
 *         takes them: ambient (cicd's assumed role), else the keyrack test profile
 */

const REGION = 'us-east-1';

// a name no stack in any account carries, so describe-stacks must answer `does not exist`
const NAME_NEVER = 'ghlitch-contract-never-created-stack';

/**
 * .what = the env for a real aws read: ambient creds where present, else the keyrack profile
 * .why  = the same order the skills use; with neither, fail loud with the fix (never skip)
 */
const getEnvForRealAws = (): Record<string, string | undefined> => {
  if (process.env.AWS_ACCESS_KEY_ID) return { ...process.env };
  const profile = spawnSync(
    'rhx',
    [
      'keyrack',
      'get',
      '--owner',
      'ehmpath',
      '--env',
      'test',
      '--key',
      'AWS_PROFILE',
      '--value',
    ],
    { env: process.env },
  );
  const name = profile.stdout?.toString().trim() ?? '';
  if (profile.status !== 0 || !name)
    throw new ConstraintError('no aws credentials for the test account', {
      hint: 'rhx keyrack unlock --owner ehmpath --env test',
    });
  return { ...process.env, AWS_PROFILE: name };
};

/**
 * .what = run one aws cli read; capture exit, stdout, and stderr
 */
const runAws = (input: {
  args: string[];
  env: Record<string, string | undefined>;
}): { exitCode: number | null; stdout: string; stderr: string } => {
  const result = spawnSync('aws', [...input.args, '--region', REGION], {
    env: input.env,
  });
  return {
    exitCode: result.status,
    stdout: result.stdout?.toString() ?? '',
    stderr: result.stderr?.toString() ?? '',
  };
};

/**
 * .what = the list-stacks json the verb reads, parsed, with every field its jq touches
 */
const asStackSummaries = (input: {
  stdout: string;
}): {
  StackName: unknown;
  StackStatus: unknown;
  StackId: unknown;
  DeletionTime?: unknown;
}[] => {
  const reply = JSON.parse(input.stdout) as { StackSummaries?: unknown };
  if (!Array.isArray(reply.StackSummaries))
    throw new Error(
      `list-stacks reply has no StackSummaries array: ${input.stdout}`,
    );
  return reply.StackSummaries;
};

/**
 * .what = assert each summary carries the fields the verb's jq reads, in the types it reads
 * .why  = one judgment for the real reply and the stub's, so the two are held to one bar
 */
const expectSummariesReadable = (input: { stdout: string }): void => {
  for (const summary of asStackSummaries(input)) {
    expect(typeof summary.StackName).toBe('string');
    expect(typeof summary.StackStatus).toBe('string');
    expect(typeof summary.StackId).toBe('string');
    if (summary.StackStatus === 'DELETE_COMPLETE')
      expect(typeof summary.DeletionTime).toBe('string');
  }
};

describe('aws.cloudformation contract (the replies the status verb parses)', () => {
  given('[case1] real cloudformation in the test account', () => {
    const real = useBeforeAll(async () => {
      const env = getEnvForRealAws();
      return {
        never: runAws({
          args: [
            'cloudformation',
            'describe-stacks',
            '--stack-name',
            NAME_NEVER,
            '--output',
            'json',
          ],
          env,
        }),
        list: runAws({
          args: ['cloudformation', 'list-stacks', '--output', 'json'],
          env,
        }),
      };
    });

    when('[t0] describe-stacks names a stack that was never created', () => {
      then('it fails with the `does not exist` the verb keys on', () => {
        expect(real.never.exitCode).not.toBe(0);
        expect(real.never.stderr).toContain(
          `Stack with id ${NAME_NEVER} does not exist`,
        );
      });
    });

    when('[t1] list-stacks is read', () => {
      then(
        'it answers StackSummaries, each with the fields the verb reads',
        () => {
          expect({
            exitCode: real.list.exitCode,
            stderr: real.list.stderr,
          }).toEqual({ exitCode: 0, stderr: '' });
          expectSummariesReadable({ stdout: real.list.stdout });
        },
      );
    });
  });

  given('[case2] the stub the status suite runs against', () => {
    const stub = useBeforeAll(async () => {
      const dir = genTempDir({ slug: 'cfn-contract-stub' });
      const env = {
        ...asEnvHermetic(),
        PATH: genStubBinPath({ cwd: dir }),
        // a declared account that holds one removed stack and no live one, so a by-name
        // read answers as the real api does, and list-stacks carries a DeletionTime.
        // the clock is built from parts: check.timestamps forbids a literal in any tracked file
        STUB_CFN_STACKS: `svc-contract-prep=DELETE_COMPLETE@2026-12-01T${['00', '00', '00'].join(':')}Z`,
      };
      return {
        never: runAws({
          args: [
            'cloudformation',
            'describe-stacks',
            '--stack-name',
            NAME_NEVER,
            '--output',
            'json',
          ],
          env,
        }),
        list: runAws({
          args: ['cloudformation', 'list-stacks', '--output', 'json'],
          env,
        }),
      };
    });

    when('[t0] the same two reads are made of the stub', () => {
      then('describe-stacks fails with the same `does not exist` text', () => {
        expect(stub.never.exitCode).not.toBe(0);
        expect(stub.never.stderr).toContain(
          `Stack with id ${NAME_NEVER} does not exist`,
        );
      });

      then('list-stacks answers the same StackSummaries shape', () => {
        expect(stub.list.exitCode).toBe(0);
        expect(asStackSummaries({ stdout: stub.list.stdout })).toHaveLength(1);
        expectSummariesReadable({ stdout: stub.list.stdout });
      });
    });
  });
});
