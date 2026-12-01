## .what

rhachet@1.54.0 (latest) ships import cycles into every consumer. seen via dpdm with an exclude list that matches no path, in ehmpathy/rhachet-roles-ghlitch:

- `dist/domain.operations/weave/enweaveOneStitcher.js` <-> `enweaveOneChoice.js`
- `enweaveOneStitcher.js` <-> `enweaveOneCycle.js`
- `enweaveOneStitcher.js` <-> `enweaveOneFanout.js`
- `enweaveOneStitcher.js` <-> `enweaveOneRoute.js`

## .why

every consumer must list `rhachet` in `.dpdmrc.yaml` excludes to pass `test:lint:cycles`. that list then hides any new cycle in rhachet too.

## .ask

break the dispatcher cycle: `enweaveOneStitcher` dispatches to each `enweaveOne*` variant, and each variant recurses back through it. inject the dispatcher into the variants (e.g. a `context.enweaveOneStitcher` arg), or move the dispatch table to a leaf module the variants do not import.

## .repro

in a repo that imports rhachet:

```sh
npx dpdm --no-warning --no-tree --transform --exit-code circular:1 --exclude '^$' 'src/**/!(*.test).ts'
```
