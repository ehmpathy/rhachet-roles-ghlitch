import { genTempDir, given, then, useBeforeAll, when } from 'test-fns';

import { genStubBinPath } from '@src/domain.roles/.test/runRoleSkill';

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEPLOYER_FIXTURE, runDeployerSkill } from './.test/runDeployerSkill';

/**
 * .what = every fix a skill prints for a credential fault is a keyrack command, never a raw
 *         aws cli act
 * .why  = credentials reach a skill only via keyrack. a fix that names `aws sso login` (or any
 *         raw `aws <service>` act) sends the crew around keyrack, to a profile keyrack owns,
 *         and teaches a path the role forbids. the runtime cases walk each deployer verb down
 *         the lapsed-session path; the source sweep holds every role's skills to the same bar
 */

// a raw aws cli act: `aws` then a service or session verb, as the crew would type it.
// `rhx aws.cloudformation.status` (a skill name) and prose such as `aws session` stay clear
const RAW_AWS_ACT =
  /(^|[\s`'"(:;])aws\s+(sso|login|configure|sts|cloudformation|s3|s3api|ssm|logs|lambda|rds|ec2|iam|cloudwatch|sqs|sns|dynamodb|secretsmanager|ecs|eks)\b/;

// a line a human reads as the next move: a hint, a fix, a try, or a run
const FIX_LINE = /\b(hint|fix|try|run)\s*:/i;

/**
 * .what = the lines of a text that name a raw aws act as the fix
 * .why  = one judgment, shared by the runtime and the source cases, so the two never disagree
 */
const getAllRawAwsFixLines = (input: { text: string }): string[] =>
  input.text
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .filter((line) => FIX_LINE.test(line) && RAW_AWS_ACT.test(line));

const setupRepo = (input: {
  slug: string;
  packageJson: string;
  envDirs: string[];
}): string =>
  genTempDir({
    slug: input.slug,
    git: true,
    symlink: [
      { at: 'node_modules', to: 'node_modules' },
      { at: '.agent/keyrack.yml', to: `${DEPLOYER_FIXTURE}/keyrack.yml` },
      { at: 'package.json', to: `${DEPLOYER_FIXTURE}/${input.packageJson}` },
      ...input.envDirs.map((name) => ({
        at: `provision/aws/environments/${name}`,
        to: `${DEPLOYER_FIXTURE}/tf.env`,
      })),
    ],
  });

// each deployer verb that reads aws credentials, with args that reach that read
const VERBS = [
  {
    skill: 'deploy.sh',
    args: '--env prep',
    env: 'prep',
    packageJson: 'package.deploy-prep.json',
    envDirs: [],
  },
  {
    skill: 'provision.terraform.sh',
    args: 'plan --env prep',
    env: 'prep',
    packageJson: 'package.json',
    envDirs: ['prep'],
  },
  {
    skill: 'aws.cloudformation.status.sh',
    args: '--env prod',
    env: 'prod',
    packageJson: 'package.json',
    envDirs: [],
  },
  {
    skill: 'aws.cloudformation.rollback.sh',
    args: '--env prep',
    env: 'prep',
    packageJson: 'package.json',
    envDirs: [],
  },
];

describe('credentials via keyrack (no raw aws cli fix)', () => {
  VERBS.map((verb) =>
    given(`[${verb.skill}] the aws session has lapsed`, () => {
      const scene = useBeforeAll(async () => {
        const dir = setupRepo({
          slug: `creds-keyrack-${verb.skill.replace(/\.sh$/, '')}`,
          packageJson: verb.packageJson,
          envDirs: verb.envDirs,
        });
        return runDeployerSkill(
          { skill: verb.skill, args: verb.args, cwd: dir },
          {
            env: {
              PATH: genStubBinPath({ cwd: dir }),
              STUB_AWS_EXPORT_FAILS: '1',
            },
          },
        );
      });

      when(`[t0] ${verb.skill} ${verb.args} reads its credentials`, () => {
        then('it halts and names the keyrack unlock as the fix', () => {
          expect(scene.exitCode).toBe(1);
          expect(scene.stdout).toContain('absent credentials');
          expect(scene.stdout).toContain(
            `hint: rhx keyrack unlock --owner ehmpath --env ${verb.env}\n`,
          );
        });

        then('no line it prints names a raw aws cli act as the fix', () => {
          expect(
            getAllRawAwsFixLines({ text: `${scene.stdout}\n${scene.stderr}` }),
          ).toEqual([]);
        });
      });
    }),
  );

  given('[source] every role skill file', () => {
    const rolesDir = join(__dirname, '..', '..');
    const skillFiles = readdirSync(rolesDir, { recursive: true })
      .map(String)
      .filter((rel) => /\/skills\/.*\.sh$/.test(rel))
      .filter((rel) => !rel.includes('/.test/'));

    when('[t0] its printed hints and fixes are read', () => {
      then('the sweep reads the skills it guards', () => {
        expect(skillFiles).toContain('deployer/skills/deploy.sh');
        expect(skillFiles).toContain('observer/skills/aws.s3.list.sh');
        expect(skillFiles).toContain('operator/skills/invoke.command.sh');
      });

      then('no hint or fix names a raw aws cli act', () => {
        const offenders = skillFiles.flatMap((rel) =>
          getAllRawAwsFixLines({
            text: readFileSync(join(rolesDir, rel), 'utf8'),
          }).map((line) => `${rel}: ${line.trim()}`),
        );
        expect(offenders).toEqual([]);
      });

      then('no skill evals the credential export inline', () => {
        // `eval "$(aws configure export-credentials ...)"` returns 0 when the export fails,
        // so a lapsed session runs on with no credentials and the keyrack fix never prints
        const offenders = skillFiles.filter((rel) =>
          readFileSync(join(rolesDir, rel), 'utf8').includes(
            'eval "$(aws configure export-credentials',
          ),
        );
        expect(offenders).toEqual([]);
      });
    });
  });

  given('[judge] the raw-aws-act reader itself', () => {
    when('[t0] it reads known lines', () => {
      then('it flags a raw aws act offered as the fix', () => {
        expect(
          getAllRawAwsFixLines({
            text: 'echo "   └─ hint: aws sso login --profile prod"',
          }),
        ).toHaveLength(1);
        expect(
          getAllRawAwsFixLines({
            text: "item='fix: run aws configure export-credentials'",
          }),
        ).toHaveLength(1);
      });

      then('it passes keyrack fixes, skill names, and prose', () => {
        expect(
          getAllRawAwsFixLines({
            text: [
              'echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env prod"',
              'echo "   └─ hint: rhx aws.cloudformation.status --stack svc-prod"',
              "item='hint: if the aws session lapsed, rhx keyrack unlock --owner ehmpath --env prep'",
              "item='hint: rerun; if it repeats, check the aws cli version'",
              '# a comment: aws sso login is how a session is made by hand',
            ].join('\n'),
          }),
        ).toEqual([]);
      });
    });
  });
});
