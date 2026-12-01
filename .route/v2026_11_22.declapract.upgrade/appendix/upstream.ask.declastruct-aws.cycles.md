## .what

declastruct-aws@1.13.1 (latest) ships import cycles into every consumer. seen via dpdm with an exclude list that matches no path, in ehmpathy/rhachet-roles-ghlitch:

- `dist/contract/sdks/index.js` <-> `dist/domain.operations/provider/getDeclastructAwsProvider.js` (own)
- pins `helpful-errors@1.5.3`, whose `HelpfulError.js` <-> `withHelpfulError.js` cycle is gone in 1.7.x
- pins `@aws-sdk/*@3.943.0`: `STSClient.js` <-> `auth/httpAuthSchemeProvider.js`; and `@aws-crypto/crc32(c)` index <-> impl

## .why

consumers must list `declastruct-aws`, `helpful-errors`, `aws-sdk`, `aws-crypto` in `.dpdmrc.yaml` excludes to pass `test:lint:cycles`. that list then hides any new cycle in those packages too.

## .ask

1. break the `sdks/index` <-> `getDeclastructAwsProvider` cycle (inject the sdk map, or move the shared piece to a leaf module)
2. bump `helpful-errors` to >=1.7.5
3. bump `@aws-sdk/*` if a newer release drops the STS cycle

## .repro

in a repo that imports declastruct-aws:

```sh
npx dpdm --no-warning --no-tree --transform --exit-code circular:1 --exclude '^$' 'src/**/!(*.test).ts'
```
