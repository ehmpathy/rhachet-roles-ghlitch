import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { keyrack } from 'rhachet/keyrack';

import { asKeyrackDeclaredKeys } from './asKeyrackDeclaredKeys';

/**
 * .what = source, `strict`, each key this repo's own `.agent/keyrack.yml` declares for the env
 * .why  = a bulk strict source demands every key of every extended role manifest (e.g. the
 *         mechanic's `env.test: OPENROUTER_API_KEY`), though no suite reads them and no test gets
 *         a live-brain key. so the bulk source runs lenient, and this guard keeps fail-fast for the
 *         keys the repo itself declares
 * .note = bridge until ehmpathy/declapract-typescript-ehmpathy scopes strict mode the same way;
 *         the next `declapract.upgrade` replaces the prepare file that calls this
 * .note = skips in CI (keys arrive from secrets) and when the repo declares no manifest, the same
 *         gates as useKeyrack
 */
export const useKeyrackDeclaredKeys = (
  input: { env: 'test' | 'prep' | 'prod'; owner?: string },
  context: { env?: NodeJS.ProcessEnv; cwd?: string } = {},
): void => {
  const processEnv = context.env ?? process.env;
  const cwd = context.cwd ?? process.cwd();

  // skip in CI — credentials arrive from secrets, not from a local keyrack
  if (processEnv.CI) return;

  // skip if the repo declares no keyrack manifest
  const manifestPath = join(cwd, '.agent/keyrack.yml');
  if (!existsSync(manifestPath)) return;

  // source each declared key strictly; keyrack fails fast, with its fix, on an absent grant
  const keys = asKeyrackDeclaredKeys({
    manifestText: readFileSync(manifestPath, 'utf8'),
    env: input.env,
  });
  for (const key of keys)
    keyrack.source({ env: input.env, owner: input.owner ?? 'ehmpath', key, mode: 'strict' });
};
