# F02: sort derived names under LC_ALL=C

## the fork

the wish did not ask about order. the extant `sort -u` follows the caller's locale, and `.` vs `/` order differs between `C` and `en_US`, so a snapshot that mixes slashed and dotted names would differ by machine.

## taken

`LC_ALL=C sort -u` on the derived names: one order everywhere; slashed names list first (`/` 0x2F < letters).

## rework

clean: one pipe. extant case7 order unchanged (two dotted refs, same order in any locale) — confirmed, no extant snapshot moved.

## confidence

95%: inside the `--from` bound, proven by the clamp snapshot.
