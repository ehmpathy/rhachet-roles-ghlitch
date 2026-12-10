import { given, then, when } from 'test-fns';

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * .what = clamp: the testdb compose file pins its own project name
 * .why  = unnamed, compose names the project after the dir (`testdb`), which every repo's
 *         `provision/docker/testdb/` shares. two repos on one host then share a project, and
 *         one repo's self-heal `down` removes the other's container mid-start — the
 *         `No such container` flake seen in the use.testdb acceptance run. a declapract
 *         upgrade that rewrites this file must not drop the name unseen
 */
const COMPOSE_PATH: string = join(
  __dirname,
  '..',
  'provision/docker/testdb/docker-compose.yml',
);

describe('testdb compose file', () => {
  given('[case1] the repo testdb compose file', () => {
    when('[t0] its top-level keys are read', () => {
      then('it pins a project name unique to this repo', () => {
        const compose = readFileSync(COMPOSE_PATH, 'utf-8');
        expect(compose).toMatch(/^name: ghlitch-testdb$/m);
      });
    });

    when('[t1] compose itself resolves the project', () => {
      // the text above could be right while compose reads it otherwise (an override file, a
      // key it ignores); this asks compose which project name it would actually use
      then('compose resolves the project name ghlitch-testdb', () => {
        const result = spawnSync(
          'docker',
          ['compose', '-f', COMPOSE_PATH, 'config', '--format', 'json'],
          { env: { ...process.env, COMPOSE_PROJECT_NAME: '' } },
        );
        expect({
          exitCode: result.status,
          stderr: result.stderr?.toString() ?? '',
        }).toEqual({ exitCode: 0, stderr: '' });
        const config = JSON.parse(result.stdout.toString()) as {
          name?: string;
        };
        expect(config.name).toEqual('ghlitch-testdb');
      });
    });
  });
});
