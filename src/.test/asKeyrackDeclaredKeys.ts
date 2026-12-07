import { parse } from 'yaml';

/**
 * .what = the keys a repo's own `.agent/keyrack.yml` declares for one env: `env.all` + `env.<env>`
 * .why  = strict keyrack mode should demand the keys this repo declares, never the keys of the
 *         role manifests it `extends` — those feed role tools, not a suite
 * .note = pure; the manifest text is passed in. `extends` is ignored on purpose. a null or a
 *         comment-only env section yields no keys
 */
export const asKeyrackDeclaredKeys = (input: {
  manifestText: string;
  env: string;
}): string[] => {
  const manifest: unknown = parse(input.manifestText) ?? {};
  if (typeof manifest !== 'object' || manifest === null) return [];
  const sections = manifest as Record<string, unknown>; // .note = yaml parse at an external boundary yields unknown; narrowed above
  const keys = [sections['env.all'], sections[`env.${input.env}`]]
    .flatMap((section) => (Array.isArray(section) ? section : []))
    .filter((key): key is string => typeof key === 'string');
  return [...new Set(keys)];
};
