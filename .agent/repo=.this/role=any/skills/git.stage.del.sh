#!/usr/bin/env bash
######################################################################
# .what = unstage paths (the mirror of git.stage.add)
#
# .why  = a path staged by mistake, or one a .gitignore rule now
#         excludes, must leave the index before a commit. the worktree
#         copy stays as is; only the index entry is dropped
#
# usage:
#   rhx git.stage.del --path <path> [--path <path> ...]
#   rhx git.stage.del --help
#
# guarantee:
#   - touches the index only; never the worktree file
#   - idempotent: an unstaged path is a no-op
#   - paths must sit within the repo
#   - exit 0 = done, 1 = git malfunction, 2 = bad input
######################################################################
set -euo pipefail

show_help() {
  echo "🐈 heres the deal..."
  echo ""
  echo "🦺 git.stage.del"
  echo "   ├─ usage"
  echo "   │  └─ rhx git.stage.del --path <path> [--path <path> ...]"
  echo "   └─ effect"
  echo "      └─ drops each path from the index; the worktree file stays"
}

# parse named args
PATHS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --path) PATHS+=("${2:?--path needs a value}"); shift 2 ;;
    --help|-h|help) show_help; exit 0 ;;
    --skill|--repo|--role) shift 2 ;;
    *) echo "✋ ConstraintError: unknown arg '$1'" >&2; echo "   fix: rhx git.stage.del --help" >&2; exit 2 ;;
  esac
done

# reject an empty call
if [[ ${#PATHS[@]} -eq 0 ]]; then
  echo "✋ ConstraintError: no --path supplied" >&2
  echo "   fix: rhx git.stage.del --path <path>" >&2
  exit 2
fi

# reject a path outside the repo
REPO_ROOT="$(git rev-parse --show-toplevel)"
for p in "${PATHS[@]}"; do
  abs="$(realpath -m "$p")"
  if [[ "$abs" != "$REPO_ROOT"* ]]; then
    echo "✋ ConstraintError: path outside repo: $p" >&2
    exit 2
  fi
done

# drop the index entries
if ! git reset -q -- "${PATHS[@]}"; then
  echo "💥 MalfunctionError: git reset failed for: ${PATHS[*]}" >&2
  exit 1
fi

echo "🐈 gotcha!"
echo ""
echo "🦺 git.stage.del"
echo "   └─ unstaged"
for p in "${PATHS[@]}"; do echo "      ├─ $p"; done