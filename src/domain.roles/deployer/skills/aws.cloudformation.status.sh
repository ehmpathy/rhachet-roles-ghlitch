#!/usr/bin/env bash
######################################################################
# ⛵ aws.cloudformation.status — check cloudformation stack status
#
# .what = shows stack status and failed events with reasons
#
# .why  = diagnose deploy failures by show stack state and
#         recent failed events with their reasons
#
# usage:
#   rhx aws.cloudformation.status --env prep
#   rhx aws.cloudformation.status --env prod
#   rhx aws.cloudformation.status --stack custom-stack-name
#   rhx aws.cloudformation.status help
#
# options:
#   --env ENV      environment: prep or prod
#   --stack NAME   explicit stack name (overrides --env)
#
# guarantee:
#   - exit 0 = status retrieved
#   - exit 1 = malfunction (aws error, stack not found)
#   - exit 2 = constraint (absent args, bad env)
#   - a removed stack (a failed create cloudformation rolled back and deleted) is read by
#     its stack id, the latest by deletion time, with its full event history
#   - --env prep reads each of ${service}-prep, ${service}-dev that cloudformation knows,
#     live or removed, -prep first: each repo declares its prep stage in its own shell
######################################################################
set -euo pipefail

# help
if [[ "${1:-}" == "help" || "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "🐈 heres the deal..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo ""
  echo "usage:"
  echo "  rhx aws.cloudformation.status --env <env>"
  echo "  rhx aws.cloudformation.status --stack <name>"
  echo ""
  echo "options:"
  echo "  --env    environment: prep or prod"
  echo "  --stack  explicit stack name (overrides --env)"
  exit 0
fi

# clear extant AWS_PROFILE to avoid interference
unset AWS_PROFILE 2>/dev/null || true

# require a value for a flag — belay fast when the next token cannot serve as the value.
# the same helper, message and value-set hint as every kin deployer skill
# (rule.require.consistent-skill-contracts).
#
# it rejects TWO shapes, and the second is the subtle one:
#   1. absent — the flag was the last arg. without this, set -u trips a cryptic
#      unbound-variable crash instead of a helpful message
#   2. a FLAG token — `--env --stack x` would otherwise set ENV='--stack' and eat the next
#      flag whole, so the run belays about the WRONG flag
require_val() {
  # $1 = flag name, $2 = the candidate value (pass "${2:-}" from the case),
  # $3 = optional comma-joined valid set, for flags whose values are a closed enum
  if [[ -z "$2" || "$2" == --* ]]; then
    echo "🐈 belay that..."
    echo ""
    echo "⛵ aws.cloudformation.status"
    echo "   ├─ absent value for $1"
    [[ -n "${3:-}" ]] && echo "   ├─ fix: pass one of $3"
    echo "   └─ hint: rhx aws.cloudformation.status help"
    exit 2
  fi
}

# parse arguments
ENV=""
STACK=""
while [[ $# -gt 0 ]]; do
  case $1 in
    --env)
      require_val --env "${2:-}" "prep,prod"
      ENV="$2"
      shift 2
      ;;
    --stack)
      # no value set named: a stack name is free-form, and a fabricated set would mislead
      require_val --stack "${2:-}"
      STACK="$2"
      shift 2
      ;;
    --skill|--repo|--role)
      shift 2  # skip rhx passthrough args
      ;;
    --)
      shift
      ;;
    help|--help|-h)
      echo "🐈 heres the deal..."
      echo ""
      echo "⛵ aws.cloudformation.status"
      echo ""
      echo "usage:"
      echo "  rhx aws.cloudformation.status --env <env>"
      echo "  rhx aws.cloudformation.status --stack <name>"
      echo ""
      echo "options:"
      echo "  --env    environment: prep or prod"
      echo "  --stack  explicit stack name (overrides --env)"
      exit 0
      ;;
    *)
      echo "🐈 belay that..."
      echo ""
      echo "⛵ aws.cloudformation.status"
      echo "   ├─ unknown argument: $1"
      echo "   └─ use --help for usage"
      exit 2
      ;;
  esac
done

# get service name from package.json
GIT_ROOT=$(git rev-parse --show-toplevel 2>/dev/null || echo ".")
SERVICE=$(jq -r '.name' "$GIT_ROOT/package.json")
if [[ -z "$SERVICE" || "$SERVICE" == "null" ]]; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo "   └─ could not read 'name' from package.json"
  exit 2
fi

# determine the stack name(s) and keyrack env
#
# `--stack` and `--env prod` each name ONE stack. `--env prep` names none up front: each
# repo declares its prep stage in shell (app-marketplace-web → `prep`, svc-app-usage-events
# → `dev`, svc-jobs → both), so the stacks cloudformation knows are read after the
# credential export, and every one of `-prep`, `-dev` it knows is rendered (F07).
PREP_PROBE="false"
PREP_CANDIDATES=()
STACK_NAME=""
if [[ -n "$STACK" ]]; then
  STACK_NAME="$STACK"
  KEYRACK_ENV="prep"
elif [[ -n "$ENV" ]]; then
  case "$ENV" in
    prep)
      PREP_PROBE="true"
      PREP_CANDIDATES=("${SERVICE}-prep" "${SERVICE}-dev")
      ;;
    prod) STACK_NAME="${SERVICE}-prod" ;;
    *)
      echo "🐈 belay that..."
      echo ""
      echo "⛵ aws.cloudformation.status"
      echo "   ├─ invalid env: $ENV"
      echo "   └─ must be: prep or prod"
      exit 2
      ;;
  esac
  KEYRACK_ENV="$ENV"
else
  echo "🐈 belay that..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo "   └─ --env or --stack is required"
  exit 2
fi

# the aws error text of a failed call lands here, so the skill can tell `does not exist`
# from every other cause, then surface the other causes as is
AWS_ERR_FILE="$(mktemp)"
trap 'rm -f "$AWS_ERR_FILE"' EXIT

# .what = close the open tree as halted, then a self-contained wet-paws block
# .why  = every exit 1 below follows the same shape as the credential belays: the open
#         tree gets its `└─ halted:` close, and the belay carries its own mascot
halt_open_tree() {
  # $1 = the close reason, $2 = the artifact header, rest = the belay's items (last = └─)
  local reason="$1" header="$2"
  shift 2
  echo "   └─ halted: $reason"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "$header"
  local count=$# i=0 item
  for item in "$@"; do
    i=$((i + 1))
    if (( i == count )); then echo "   └─ $item"; else echo "   ├─ $item"; fi
  done
  exit 1
}

# .what = the summaries of every stack cloudformation knows, live and removed
# .why  = a removed stack answers no describe by name; its stack id lives only here
get_stack_summaries() {
  if ! aws cloudformation list-stacks --output json 2>"$AWS_ERR_FILE"; then
    cat "$AWS_ERR_FILE" >&2
    return 1
  fi
}

# .what = the stack id of the latest removed stack of a name, or empty
# .why  = one name can be created and removed many times; the latest removal is the one a
#         crew just watched fail, so it is read by `DeletionTime`, never by list order
get_removed_stack_id() {
  # $1 = the summaries json, $2 = the stack name
  echo "$1" | jq -r --arg name "$2" '
    [.StackSummaries[] | select(.StackName == $name and .StackStatus == "DELETE_COMPLETE")]
    | sort_by(.DeletionTime) | last | .StackId // empty'
}

# .what = whether cloudformation knows a stack of this name, live or removed
# .why  = the prep probe renders only the stage names a repo actually deployed (F07)
is_stack_known() {
  # $1 = the summaries json, $2 = the stack name
  [[ "$(echo "$1" | jq --arg name "$2" '[.StackSummaries[] | select(.StackName == $name)] | length')" != "0" ]]
}

# .what = render one stack's status, reason, and failed events as items of the open tree
# .why  = a live stack is read by name with its latest 50 events, as before. a name that
#         answers `does not exist` may be a removed stack — a failed create cloudformation
#         rolled back and deleted — which only its stack id still reaches, so its full
#         event history is read by id. any other aws error surfaces as is.
# .note = sets STACK_STATUS for the caller's verdict. $3 is the depth its items sit at:
#         `   ` as items of the one-stack tree, `   │  ` as children of a stack's branch
#         in the prep tree (one ⛵ header per mascot, never a header per stack)
render_stack() {
  local name="$1" summaries="${2:-}" p="${3:-   }"
  local stack_json events_args

  if stack_json="$(aws cloudformation describe-stacks --stack-name "$name" --output json 2>"$AWS_ERR_FILE")"; then
    events_args=(--stack-name "$name" --max-items 50)
  else
    # a cause other than an absent stack is never read as "removed"
    if ! grep -q 'does not exist' "$AWS_ERR_FILE"; then
      cat "$AWS_ERR_FILE" >&2
      halt_open_tree "aws error" "⛵ aws.cloudformation.status --stack $name" \
        "describe-stacks failed for $name (the aws error is above)" \
        "hint: check your aws session, e.g. aws sso login"
    fi

    # read the summaries once, only when a removed stack is in question
    if [[ -z "$summaries" ]]; then
      summaries="$(get_stack_summaries)" || halt_open_tree "aws error" \
        "⛵ aws.cloudformation.status --stack $name" \
        "list-stacks failed (the aws error is above)" \
        "hint: check your aws session, e.g. aws sso login"
    fi

    local stack_id
    stack_id="$(get_removed_stack_id "$summaries" "$name")"
    if [[ -z "$stack_id" ]]; then
      halt_open_tree "absent stack" "⛵ aws.cloudformation.status --stack $name" \
        "no live stack and no removed stack named $name" \
        "hint: check --env, or name the stack with --stack <name>"
    fi

    echo "${p}├─ removed: read by its stack id $stack_id"
    stack_json="$(aws cloudformation describe-stacks --stack-name "$stack_id" --output json)"
    # full history, no --max-items: the failed create sits behind the delete events,
    # and the aws cli pages through every event on its own
    events_args=(--stack-name "$stack_id")
  fi

  STACK_STATUS=$(echo "$stack_json" | jq -r '.Stacks[0].StackStatus')
  local stack_reason
  stack_reason=$(echo "$stack_json" | jq -r '.Stacks[0].StackStatusReason // empty')

  # `   status` used to head this block with no branch glyph at all — a line that is
  # neither blank, nor a mascot, nor a header, nor a tree item, so it read as a second
  # tree with no root. the fields are simply items of the ONE tree opened above.
  echo "${p}├─ status: $STACK_STATUS"
  if [[ -n "$stack_reason" ]]; then
    echo "${p}├─ reason: $stack_reason"
  else
    echo "${p}├─ reason: (none)"
  fi

  # the `└─` close of the tree, so its children sit 3 deeper — no gutter, because no
  # item follows. `   failed events` was the second glyph-less stray line.
  echo "${p}└─ failed events"
  local events_json failed_count
  events_json=$(aws cloudformation describe-stack-events "${events_args[@]}" --output json)
  failed_count=$(echo "$events_json" | jq '[.StackEvents[] | select(.ResourceStatus | contains("FAILED"))] | length')

  # the event list nests UNDER the `└─ failed events` item, so every depth here gains 3
  # spaces. it used to render at the same 3-space depth as the tree's own items, which
  # read as a flat list of peers rather than as the children of the item that opened it.
  if [[ "$failed_count" == "0" ]]; then
    echo "${p}   └─ (none)"
    return
  fi
  echo "$events_json" | jq -r --argjson total "$failed_count" --arg p "$p" '
    [.StackEvents[] | select(.ResourceStatus | contains("FAILED"))]
    | to_entries[]
    | .key as $idx
    | .value as $ev
    | ($ev.Timestamp | split(".")[0] + "Z" | sub("T"; " ")) as $time
    | ($ev.ResourceStatusReason // "(no reason)" | gsub("\n"; " ")) as $reason
    | if $idx == ($total - 1) then
        $p + "   └─ " + $time + " " + $ev.LogicalResourceId + " (" + $ev.ResourceStatus + ")\n" +
        $p + "      └─ " + $reason
      else
        $p + "   ├─ " + $time + " " + $ev.LogicalResourceId + " (" + $ev.ResourceStatus + ")\n" +
        $p + "   │  └─ " + $reason
      end
  '
}

echo "🐈 chartin course..."
echo ""
# a `├─` continuation, never a `└─`: the credential step, the status block, and the event
# list all still follow. this line used to close the tree on its first item, after which
# every later block was printed under a tree that had already ended — and two of those
# blocks (`   status`, `   failed events`) wore no branch glyph at all.
if [[ "$PREP_PROBE" == "true" ]]; then
  HEADER="⛵ aws.cloudformation.status --env prep"
  echo "$HEADER"
  echo "   ├─ env: prep"
else
  HEADER="⛵ aws.cloudformation.status --stack $STACK_NAME"
  echo "$HEADER"
  echo "   ├─ stack: $STACK_NAME"
fi

# a `├─` item for the credential read, the same label its kin
# aws.cloudformation.rollback uses (rule.require.consistent-skill-contracts).
echo "   ├─ eyes on target..."

# source aws credentials from keyrack
AWS_PROFILE=$(rhx keyrack get --owner ehmpath --env "$KEYRACK_ENV" --key AWS_PROFILE --value || echo "")
if [[ -z "$AWS_PROFILE" ]]; then
  # close the open tree before the belay. `halted:` because the exit is 1 — a malfunction,
  # not a caller constraint (rule.require.consistent-skill-contracts).
  echo "   └─ halted: absent credentials"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo "   ├─ absent AWS_PROFILE from keyrack for env=$KEYRACK_ENV"
  echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env $KEYRACK_ENV"
  exit 1
fi

# export credentials
if ! eval "$(aws configure export-credentials --profile "$AWS_PROFILE" --format env)"; then
  echo "   └─ halted: absent credentials"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo "   ├─ absent credentials from profile $AWS_PROFILE"
  echo "   └─ hint: aws sso login --profile $AWS_PROFILE"
  exit 1
fi
unset AWS_PROFILE AWS_DEFAULT_PROFILE

# one named stack: its status renders as items of the tree opened above, as before
if [[ "$PREP_PROBE" == "false" ]]; then
  render_stack "$STACK_NAME"

  echo ""
  echo "🐈 smooth sailin!"
  echo ""
  # a terminal mascot takes an artifact block, as every kin skill's does. this skill
  # closed on the bare mascot, so the run ended with a cat and no verdict
  # (rule.require.consistent-skill-contracts).
  echo "⛵ aws.cloudformation.status --stack $STACK_NAME"
  echo "   └─ status: $STACK_STATUS"
  exit 0
fi

# --env prep: find which prep stacks cloudformation knows, then render each as a branch of
# the one tree opened above — one ⛵ header per mascot, so a second stack never reprints it
SUMMARIES="$(get_stack_summaries)" || halt_open_tree "aws error" "$HEADER" \
  "list-stacks failed (the aws error is above)" \
  "hint: check your aws session, e.g. aws sso login"
KNOWN=()
for CANDIDATE in "${PREP_CANDIDATES[@]}"; do
  if is_stack_known "$SUMMARIES" "$CANDIDATE"; then KNOWN+=("$CANDIDATE"); fi
done

if [[ ${#KNOWN[@]} -eq 0 ]]; then
  echo "   └─ halted: no prep stack known"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "$HEADER"
  echo "   ├─ no live stack and no removed stack named"
  echo "   │  ├─ ${PREP_CANDIDATES[0]}"
  echo "   │  └─ ${PREP_CANDIDATES[1]}"
  echo "   └─ hint: check --env, or name the stack with --stack <name>"
  exit 1
fi

KNOWN_LABEL="$(printf '%s, ' "${KNOWN[@]}")"
echo "   ├─ prep stacks known: ${KNOWN_LABEL%, }"

# each branch opens `├─`, so a halt inside one still closes the tree with its own `└─`
VERDICTS=()
for NAME in "${KNOWN[@]}"; do
  echo "   ├─ stack: $NAME"
  render_stack "$NAME" "$SUMMARIES" "   │  "
  VERDICTS+=("$NAME: $STACK_STATUS")
done
STACK_NOUN="stacks"
(( ${#VERDICTS[@]} == 1 )) && STACK_NOUN="stack"
echo "   └─ read: ${#VERDICTS[@]} $STACK_NOUN"

echo ""
echo "🐈 smooth sailin!"
echo ""
echo "$HEADER"
VERDICT_COUNT=${#VERDICTS[@]}
for ((i = 0; i < VERDICT_COUNT; i++)); do
  if (( i == VERDICT_COUNT - 1 )); then
    echo "   └─ ${VERDICTS[i]}"
  else
    echo "   ├─ ${VERDICTS[i]}"
  fi
done
