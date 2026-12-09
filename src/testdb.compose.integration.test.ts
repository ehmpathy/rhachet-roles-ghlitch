import { given, then, when } from 'test-fns';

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
  });
});
