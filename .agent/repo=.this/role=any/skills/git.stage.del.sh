#!/usr/bin/env bash
######################################################################
# .what = unstage paths (the mirror of git.stage.add)
#
# .why  = a path staged by mistake must leave the index before a commit;
#         a path already committed that a .gitignore rule now excludes must
#         leave the tree (--untrack). the worktree copy stays as is either way
#
# usage:
#   rhx git.stage.del --path <path> [--path <path> ...]            # unstage: index back to HEAD
#   rhx git.stage.del --path <path> [--path <path> ...] --untrack  # untrack: drop from the tree
#   rhx git.stage.del --help
#
# guarantee:
#   - touches the index only; never the worktree file
#   - default unstages (git reset); --untrack removes the index entry so the
#     next commit deletes the path from the tree (git rm --cached)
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
  echo "   │  ├─ rhx git.stage.del --path <path> [--path <path> ...]"
  echo "   │  └─ rhx git.stage.del --path <path> [--path <path> ...] --untrack"
  echo "   └─ effect"
  echo "      ├─ default: unstage each path (the index returns to HEAD)"
  echo "      ├─ --untrack: drop each path from the tree at the next commit"
  echo "      └─ either way, the worktree file stays"
}

# .what = emit one error, in the shape every peer skill uses, then exit
# .why  = a mascot phase answered by the artifact header, the fix as a branch, and the
#         qualified verdict as the tree's close; a constraint (caller fixes) exits 2, a
#         malfunction (git fails) exits 1
emit_error_and_exit() {
  local kind="$1" message="$2" fix="$3"
  if [[ "$kind" == "constraint" ]]; then
    {
      echo "🐈 belay that..."
      echo ""
      echo "🦺 git.stage.del"
      echo "   ├─ fix: $fix"
      echo "   └─ blocked: ✋ ConstraintError: $message"
    } >&2
    exit 2
  fi
  # a malfunction follows git's own words on this same stream, so a blank line seams the
  # mascot phase off from them; a constraint fires before git runs, and needs none
  {
    echo ""
    echo "🐈 wet paws..."
    echo ""
    echo "🦺 git.stage.del"
    echo "   ├─ fix: $fix"
    echo "   └─ halted: 💥 MalfunctionError: $message"
  } >&2
  exit 1
}

# parse named args
PATHS=()
UNTRACK="false"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --path)
      # a bare `--path` (or one followed by a flag) names no path: belay in the paved shape
      if [[ -z "${2:-}" || "${2:-}" == --* ]]; then
        emit_error_and_exit constraint "--path needs a value" "rhx git.stage.del --path <path>"
      fi
      PATHS+=("$2"); shift 2 ;;
    --untrack) UNTRACK="true"; shift ;;
    --help|-h|help) show_help; exit 0 ;;
    --skill|--repo|--role) shift 2 ;;
    *) emit_error_and_exit constraint "unknown arg '$1'" "rhx git.stage.del --help" ;;
  esac
done

# reject an empty call
if [[ ${#PATHS[@]} -eq 0 ]]; then
  emit_error_and_exit constraint "no --path supplied" "rhx git.stage.del --path <path>"
fi

# reject a path outside the repo
REPO_ROOT="$(git rev-parse --show-toplevel)"
for p in "${PATHS[@]}"; do
  abs="$(realpath -m "$p")"
  if [[ "$abs" != "$REPO_ROOT"* ]]; then
    emit_error_and_exit constraint "path outside repo: $p" "name a path inside $REPO_ROOT"
  fi
done

# .what = the paths as the leaves of the verdict branch; the last one closes the tree
render_paths() {
  local last=$(( ${#PATHS[@]} - 1 )) i
  for i in "${!PATHS[@]}"; do
    if [[ $i -eq $last ]]; then echo "      └─ ${PATHS[$i]}"; continue; fi
    echo "      ├─ ${PATHS[$i]}"
  done
}

# untrack: drop the index entries, so the next commit removes the paths from the tree.
# --ignore-unmatch keeps a path never tracked a no-op (idempotent)
if [[ "$UNTRACK" == "true" ]]; then
  if ! git rm -r -q --cached --ignore-unmatch -- "${PATHS[@]}"; then
    emit_error_and_exit malfunction "git rm --cached failed for: ${PATHS[*]}" \
      "clear the cause git names above (e.g. a stale .git/index.lock), then retry"
  fi
  echo "🐈 gotcha!"
  echo ""
  echo "🦺 git.stage.del --untrack"
  echo "   └─ untracked (the worktree copy stays)"
  render_paths
  exit 0
fi

# unstage: return the index entries to HEAD
if ! git reset -q -- "${PATHS[@]}"; then
  emit_error_and_exit malfunction "git reset failed for: ${PATHS[*]}" \
    "clear the cause git names above (e.g. a stale .git/index.lock), then retry"
fi

echo "🐈 gotcha!"
echo ""
echo "🦺 git.stage.del"
echo "   └─ unstaged"
render_paths
