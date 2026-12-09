# rule.require.route-a-mode-bit-to-the-director

## severity: blocker

a file mode a clone may not set itself (the exec bit on a new skill) goes to the DIRECTOR, by name and path, at once. it is never a commander gate, and never a reason to halt a stone.

---
---
---

# deets

## .what

when a new skill file needs its exec bit and the clone cannot set it:

1. name it to the director in one line: the path, and the mode it needs (`100755`)
2. drive every other part of the work while it waits
3. once it is staged, commit it and drive on

## .why

- the director sets a mode bit at once; the commander's gates are reviews, approvals, credentials, and prod writes
- a mode bit sent up as a commander gate stalls the build, the acceptance suite, and the stone for a bit flip, and spends the commander's attention on it
- the build refuses a non-executable skill file, so every hour the bit waits is an hour of red CI

## .how

```
👍  director: src/domain.roles/deployer/skills/x.operations.sh needs 100755 (a new skill file the build refuses); all else drives on
👎  --as blocked, ask: the commander runs chmod +x ...
```

## .note

the clone never works around the mode with its own chmod or `git update-index` once that act is refused; it routes the request.

## .enforcement

- a mode bit escalated as a commander gate = blocker
- a stone halted `--as blocked` for a mode bit = blocker
