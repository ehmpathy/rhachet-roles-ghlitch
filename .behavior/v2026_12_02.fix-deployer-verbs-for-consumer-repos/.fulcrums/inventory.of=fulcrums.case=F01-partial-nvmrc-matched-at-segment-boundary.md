# F01 — a partial `.nvmrc` is satisfied by a host node at a segment boundary

- fork: the #441 patch compares `node -v` to `.nvmrc` exactly, so `.nvmrc` = `14` never matches a host `v14.21.3` and always calls fnm. alternative: treat the declared version as a prefix at a `.` boundary
- taken: prefix at a segment boundary (`v14` admits `v14.21.3`, not `v140.0.0`); aliases (`lts/*`) always go to fnm
- why: the repo declared "any 14"; an fnm call there adds a host dependency for no gain
- rework: clean — one comparison in one paragraph of `deploy.sh`
- confidence 85%: ahbode repos seen pin full versions, so the partial case is untested in the field
- where: `1.vision.yield.md` `.evaluation`
- verdict: open
