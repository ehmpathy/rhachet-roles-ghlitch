#!/bin/bash

# .what = remind to install when a checkout, merge, or rewrite changed a lockfile
# .why  = a stale node_modules after a lockfile change fails in odd ways, far from the cause
# .how  = read the files changed since the prior HEAD; where the reflog has no prior HEAD (a fresh
#         clone), every present lockfile may be new, so the reminder still shows. any other fault
#         halts as a malfunction, so a broken git never reads as a routine reminder

# .note = locally repaired: the declapract husky template swallows git and grep faults here, and this copy
#         reads them. the repair is caught as a dream for the template (reseed), so the next upgrade may
#         rewrite this file; keep the acceptance test beside it, src/blackbox/husky.check.lockfile.acceptance.test.ts

# fail fast on a fault or an unset var, as every peer hook does
set -eu

# halt when a read or a scan faults; a fault never reads as a reminder or as "not changed"
# reads named args: what=<the step that failed> tool=<the tool that faulted>
lockfile_malfunction() {
  LOCKFILE_MALFUNCTION_WHAT='a step'
  LOCKFILE_MALFUNCTION_TOOL='git'
  for LOCKFILE_MALFUNCTION_ARG in "$@"; do
    case "$LOCKFILE_MALFUNCTION_ARG" in
      what=*) LOCKFILE_MALFUNCTION_WHAT="${LOCKFILE_MALFUNCTION_ARG#what=}" ;;
      tool=*) LOCKFILE_MALFUNCTION_TOOL="${LOCKFILE_MALFUNCTION_ARG#tool=}" ;;
    esac
  done
  printf '💥 MalfunctionError: check.lockfile could not %s\n' "$LOCKFILE_MALFUNCTION_WHAT" >&2
  printf '   ├─ why: a failed read or scan halts, never reads as a reminder or as "not changed"\n' >&2
  printf '   └─ fix: repair %s (its own words print above), then run the hook again\n' "$LOCKFILE_MALFUNCTION_TOOL" >&2
  exit 1
}

# read the reflog first: a prior HEAD exists only where it lists two or more entries, and a fault
# of git itself fails this read, so it halts here and never reads as "no prior HEAD"
LOCKFILE_REFLOG=$(git reflog show --format='%H' HEAD) || lockfile_malfunction what='read the prior HEAD'

# read the changed files; git's own stderr flows to the terminal
LOCKFILE_CHANGED_ALL=''
LOCKFILE_COMPARED='false'

# a newline built by printf, since a hook may run under posix sh, where the bash-only $'...' quote reads literal
LOCKFILE_NEWLINE=$(printf '\nx')
LOCKFILE_NEWLINE="${LOCKFILE_NEWLINE%x}"
case "$LOCKFILE_REFLOG" in
  *"$LOCKFILE_NEWLINE"*) LOCKFILE_COMPARED='true' ;;
esac
if [ "$LOCKFILE_COMPARED" = 'true' ]; then
  LOCKFILE_CHANGED_ALL=$(git diff --name-only 'HEAD@{1}' HEAD) || lockfile_malfunction what='list the changed files'
fi

# .what = whether the named lockfile changed, or may have where no comparison was possible
# reads named args: file=<the lockfile path>
lockfile_changed() {
  LOCKFILE_CHANGED_FILE=''
  for LOCKFILE_CHANGED_ARG in "$@"; do
    case "$LOCKFILE_CHANGED_ARG" in
      file=*) LOCKFILE_CHANGED_FILE="${LOCKFILE_CHANGED_ARG#file=}" ;;
    esac
  done
  if [ "$LOCKFILE_COMPARED" = 'false' ]; then
    [ -f "$LOCKFILE_CHANGED_FILE" ]
    return
  fi

  # grep exits 0 on a match, 1 on none, 2 on a fault; only a fault halts as a malfunction
  LOCKFILE_GREP_STATUS=0
  printf '%s\n' "$LOCKFILE_CHANGED_ALL" | grep -qx -- "$LOCKFILE_CHANGED_FILE" || LOCKFILE_GREP_STATUS=$?
  [ "$LOCKFILE_GREP_STATUS" -le 1 ] || lockfile_malfunction what="scan for $LOCKFILE_CHANGED_FILE" tool='grep'
  [ "$LOCKFILE_GREP_STATUS" -eq 0 ]
}

# name why the reminder shows where no comparison was possible
LOCKFILE_REASON='changed'
[ "$LOCKFILE_COMPARED" = 'true' ] || LOCKFILE_REASON='may have changed (no prior HEAD in the reflog to compare)'

if lockfile_changed file='package-lock.json'; then
  echo "📦 package-lock.json ${LOCKFILE_REASON}. Run 'npm install' to update your locally installed dependencies."
fi

if lockfile_changed file='pnpm-lock.yaml'; then
  echo "📦 pnpm-lock.yaml ${LOCKFILE_REASON}. Run 'pnpm install' to update your locally installed dependencies."
fi
