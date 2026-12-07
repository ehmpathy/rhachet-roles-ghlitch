import { asKeyrackDeclaredKeys } from './asKeyrackDeclaredKeys';

const TEST_CASES = [
  {
    description: 'takes env.all plus the named env, ignores extends',
    given: {
      manifestText: [
        'org: ehmpathy',
        'extends:',
        '  - .agent/repo=ehmpathy/role=mechanic/keyrack.yml',
        'env.all:',
        '  - SHARED_KEY',
        'env.test:',
        '  - AWS_PROFILE',
        'env.prep:',
        '  - PREP_ONLY_KEY',
      ].join('\n'),
      env: 'test',
    },
    expect: { output: ['SHARED_KEY', 'AWS_PROFILE'] },
  },
  {
    description: 'yields no keys for null or comment-only sections',
    given: {
      manifestText: ['org: ehmpathy', 'env.all: null', 'env.test:', '  # - none'].join('\n'),
      env: 'test',
    },
    expect: { output: [] },
  },
  {
    description: 'dedupes a key declared in both env.all and the env',
    given: {
      manifestText: ['env.all:', '  - AWS_PROFILE', 'env.test:', '  - AWS_PROFILE'].join('\n'),
      env: 'test',
    },
    expect: { output: ['AWS_PROFILE'] },
  },
  {
    description: 'yields no keys for an empty manifest',
    given: { manifestText: '', env: 'test' },
    expect: { output: [] },
  },
];

describe('asKeyrackDeclaredKeys', () => {
  TEST_CASES.map((thisCase) =>
    test(thisCase.description, () => {
      expect(asKeyrackDeclaredKeys(thisCase.given)).toEqual(thisCase.expect.output);
    }),
  );
});
