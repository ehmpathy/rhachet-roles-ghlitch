#!/usr/bin/env bash
######################################################################
# .what = run the dpdm cycle check with the .dpdmrc.yaml exclude list
#         ignored, so every cycle shows, masked or not
#
# .why  = `npm run test:lint:cycles` passes the exclude list to dpdm, so
#         a cycle inside an excluded package never shows. an exclude is
#         a debt, never a proof; this run reveals what the list hides,
#         so each entry can be checked against a fresh upgrade
#
# usage:
#   rhx lint.cycles.unmasked
#   rhx lint.cycles.unmasked --help
#
# guarantee:
#   - reads naught from .dpdmrc.yaml; same glob + flags as test:lint:cycles
#   - exit 0 = no cycle at all
#   - exit 1 = dpdm malfunction
#   - exit 2 = a cycle found (caller must fix or keep it excluded on purpose)
######################################################################
set -euo pipefail

show_help() {
  echo "🐈 heres the deal..."
  echo ""
  echo "🔮 lint.cycles.unmasked"
  echo "   ├─ usage"
  echo "   │  └─ rhx lint.cycles.unmasked"
  echo "   ├─ options"
  echo "   │  ├─ --exclude <regex>   probe one exclude regex (default: '^\$', matches no path)"
  echo "   │  └─ --help              show this help"
  echo "   └─ note"
  echo "      └─ same check as npm run test:lint:cycles, minus the .dpdmrc.yaml excludes"
  exit 0
}

# parse args
EXCLUDE='^$'
while [[ $# -gt 0 ]]; do
  case $1 in
    help|--help|-h) show_help ;;
    --exclude) EXCLUDE="${2-}"; shift 2 ;;
    --skill|--role|--repo) shift 2 ;; # rhx passthrough
    *)
      echo "✋ ConstraintError: unknown option: $1" >&2
      echo "   └─ see: rhx lint.cycles.unmasked --help" >&2
      exit 2
      ;;
  esac
done

# run dpdm with an exclude that matches naught; capture output so a cycle and a malfunction read apart
# .note = dpdm's DEFAULT exclude skips node_modules. an absent --exclude would walk only local files,
#         and prove naught about deps. '^$' matches no path, so every dep is walked
echo "🐈 tail's twitchin..."
echo ""
echo "🔮 lint.cycles.unmasked --exclude '$EXCLUDE'"
set +e
OUTPUT=$(npx dpdm --no-warning --no-tree --transform --exit-code circular:1 --exclude "$EXCLUDE" 'src/**/!(*.test).ts' 2>&1)
STATUS=$?
set -e

# report the outcome
echo "$OUTPUT" | sed 's/^/   │  /'
if [[ $STATUS -eq 0 ]]; then
  echo "   └─ ✨ no cycle, excludes or not"
  exit 0
fi
if echo "$OUTPUT" | grep -q 'Circular Dependencies'; then
  echo "   └─ ✋ cycles found behind the exclude list (see above)"
  exit 2
fi
echo "   └─ 💥 MalfunctionError: dpdm failed with exit $STATUS" >&2
exit 1
