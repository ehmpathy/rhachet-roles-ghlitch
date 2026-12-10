# F22 — the event time of day masks in status snapshots, under check.timestamps

## .the fork
- a: pin the literal event clock (`hh:mm:ssZ`) in the stub and the snapshot, and exempt both files from the repo's `check.timestamps` hook
- b: build each stamp through `stub_stamp`, mask only the time of day via `asTimesMasked`, and keep the date and the event order pinned

## .taken
b. `check.timestamps` forbids clock strings in tracked files, and option a is not on the table: the hook's own header forbids any exemption ("NEVER ADD AN EXEMPTION TO THIS HOOK. NOT A PATH, NOT A DIR, NOT A FILE, NOT A PATTERN"), prescribes the two moves b makes ("a file that \"needs\" a timestamp removes it or masks it (e.g. `[timestamp]`)", "code that needs a clock value builds it from parts at runtime"), and `check.timestamps.lock.sh` halts every commit if the hook differs from the practice's copy. what the time of day proved was the event ORDER, and the order is still pinned: each event renders in the line order the stub emits, and the snapshot holds that order. the date stays literal (`2026-08-12 [time]`).

## .rework
clean: if the council prefers literal clocks, add the two files to the hook's allowlist and drop `asTimesMasked` from the status suite. no skill code depends on the mask.

## .confidence
80%. low because a render that printed the WRONG time (not the wrong order) would pass b; status echoes the aws stamp verbatim, so the risk is a reformat, which the date half still catches.

## .where
- `src/domain.roles/.test/stub.bin/aws` (`stub_stamp`)
- `src/domain.roles/deployer/skills/aws.cloudformation.status.integration.test.ts` (`asTimesMasked`)
- r012 blocker.2 (enroll-verif-test-intent, 5.3.verification i004)

## .verdict
open — disputed to the council.
