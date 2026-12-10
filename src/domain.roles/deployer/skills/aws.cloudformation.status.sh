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

# .what = the usage text, declared once
# .why  = the parse loop's `help|--help|-h` arm is its one call site: rhx prepends
#         --skill/--repo/--role, so a pre-loop `$1` check could never fire (rule.require.skill-help)
show_help() {
  echo "🐈 heres the deal..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo ""
  echo "read a stack's status and its failed events, live or removed (read only)"
  echo ""
  echo "usage:"
  echo "  rhx aws.cloudformation.status --env <env>"
  echo "  rhx aws.cloudformation.status --stack <name>"
  echo ""
  echo "options:"
  echo "  --env    environment: prep or prod (prep reads each of <service>-prep, <service>-dev it finds)"
  echo "  --stack  explicit stack name (overrides --env)"
  echo ""
  echo "reads, from the repo root:"
  echo "  package.json  its name is <service>; --env prod reads <service>-prod"
  echo ""
  echo "example:"
  echo "  rhx aws.cloudformation.status --env prep"
  exit 0
}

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
      show_help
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
# outside a git repo there is no root to read; say so rather than blame the cwd's layout
if ! GIT_ROOT="$(git rev-parse --show-toplevel)"; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo "   ├─ not in a git repo (the git error is above)"
  echo "   └─ fix: run from the service repo whose package.json names the service"
  exit 2
fi
# an absent or broken package.json belays with its fix, never dies raw under set -e;
# jq's own parse error stays on stderr
if [[ ! -f "$GIT_ROOT/package.json" ]]; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo "   ├─ no package.json at the repo root ($GIT_ROOT)"
  echo "   └─ fix: run from the service repo whose package.json names the service"
  exit 2
fi
SERVICE=""
if ! SERVICE=$(jq -r '.name' "$GIT_ROOT/package.json"); then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo "   ├─ package.json at the repo root is not valid json (the jq error is above)"
  echo "   └─ fix: repair $GIT_ROOT/package.json, then retry"
  exit 2
fi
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
  # a named stack is read with the keys of its own account: --env when passed, else the
  # `-prod` suffix. prep keys on a prod stack would read it as absent, and blame the name
  KEYRACK_ENV="prep"
  if [[ "$STACK" == *-prod ]]; then KEYRACK_ENV="prod"; fi
  if [[ -n "$ENV" && "$ENV" != "prep" && "$ENV" != "prod" ]]; then
    echo "🐈 belay that..."
    echo ""
    echo "⛵ aws.cloudformation.status"
    echo "   ├─ invalid env: $ENV"
    echo "   └─ must be: prep or prod"
    exit 2
  fi
  if [[ -n "$ENV" ]]; then KEYRACK_ENV="$ENV"; fi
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
  echo "   ├─ absent required arg: --env or --stack"
  echo "   └─ must be: --env prep|prod, or --stack <name>"
  exit 2
fi

# the aws error text of a failed call lands here, so the skill can tell `does not exist`
# from every other cause, then surface the other causes as is
AWS_ERR_FILE="$(mktemp)"
trap 'rm -f "$AWS_ERR_FILE"' EXIT

# .what = print tree items at one depth, the last closed with `└─`, the rest with `├─`
# .why  = which glyph an item takes depends on whether it is last; one emitter owns that
# reads named args: depth=<the gutter, 3 spaces by default> item=<one line, repeatable>
render_tree_items() {
  local depth='   ' items=() arg
  for arg in "$@"; do
    case "$arg" in
      depth=*) depth="${arg#depth=}" ;;
      item=*) items+=("${arg#item=}") ;;
    esac
  done
  local count=${#items[@]} i
  for (( i = 0; i < count; i++ )); do
    if (( i == count - 1 )); then echo "${depth}└─ ${items[i]}"; continue; fi
    echo "${depth}├─ ${items[i]}"
  done
}

# .what = close the open tree as halted, then a self-contained wet-paws belay
# .why  = an exit 1 never leaves a tree half-drawn: a halt inside a stack's branch closes
#         that branch, then the root; the belay names its class, so a reader knows the
#         system is at fault, not the caller
# reads named args: reason=<the close> error=<the MalfunctionError line> item=<a belay line,
#         repeatable> depth=<the gutter the open items sit at> at=<the stack whose branch halted>
halt_open_tree() {
  local reason='a fault' error='a fault' depth='   ' at='' items=() arg
  for arg in "$@"; do
    case "$arg" in
      reason=*) reason="${arg#reason=}" ;;
      error=*) error="${arg#error=}" ;;
      depth=*) depth="${arg#depth=}" ;;
      at=*) at="${arg#at=}" ;;
      item=*) items+=("item=${arg#item=}") ;;
    esac
  done
  if [[ "$depth" != '   ' ]]; then
    echo "${depth}└─ halted: $reason"
    echo "   └─ halted: $reason at stack $at"
  fi
  if [[ "$depth" == '   ' ]]; then
    echo "   └─ halted: $reason"
  fi
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "💥 MalfunctionError: $error"
  render_tree_items "${items[@]}"
  exit 1
}

# .what = print the aws error text of the last failed call on stderr, as is
# .why  = a cause the skill does not handle is the human's to read, never a guess of ours
surface_aws_error() {
  cat "$AWS_ERR_FILE" >&2
}

# .what = the summaries of every stack cloudformation knows, live and removed
# .why  = a removed stack answers no describe by name; its stack id lives only here
get_all_stack_summaries() {
  aws cloudformation list-stacks --output json 2>"$AWS_ERR_FILE" || { surface_aws_error; return 1; }
}

# .what = the stack id of the latest removed stack of a name, or empty
# .why  = one name can be created and removed many times; the latest removal is the one a
#         crew just watched fail, so it is read by `DeletionTime`, never by list order
# reads named args: summaries=<the list-stacks json> name=<the stack name>
get_one_removed_stack_id() {
  local summaries='' name='' arg
  for arg in "$@"; do
    case "$arg" in
      summaries=*) summaries="${arg#summaries=}" ;;
      name=*) name="${arg#name=}" ;;
    esac
  done
  echo "$summaries" | jq -r --arg name "$name" '
    [.StackSummaries[] | select(.StackName == $name and .StackStatus == "DELETE_COMPLETE")]
    | sort_by(.DeletionTime) | last | .StackId // empty'
}

# .what = whether cloudformation knows a stack of this name, live or removed
# .why  = the prep probe renders only the stage names a repo actually deployed (F07)
# reads named args: summaries=<the list-stacks json> name=<the stack name>
# .return = 0 known · 1 not known · 2 the summaries could not be read (a fault never reads as known)
is_stack_known() {
  local summaries='' name='' arg count
  for arg in "$@"; do
    case "$arg" in
      summaries=*) summaries="${arg#summaries=}" ;;
      name=*) name="${arg#name=}" ;;
    esac
  done
  count="$(echo "$summaries" | jq --arg name "$name" '[.StackSummaries[] | select(.StackName == $name)] | length')" || return 2
  [[ "$count" != "0" ]]
}

# .what = several names as one comma-joined label (`a, b`)
# .why  = the prep tree names every stack it found on one line
# reads named args: item=<a name, repeatable>
as_list_label() {
  local items=() arg
  for arg in "$@"; do
    case "$arg" in
      item=*) items+=("${arg#item=}") ;;
    esac
  done
  local IFS=','
  echo "${items[*]}" | sed 's/,/, /g'
}

# .what = several names as one `or`-joined label (`a or b`)
# .why  = a halt that found none of the prep stages names each it looked for
# reads named args: item=<a name, repeatable>
as_either_label() {
  local items=() arg
  for arg in "$@"; do
    case "$arg" in
      item=*) items+=("${arg#item=}") ;;
    esac
  done
  local label="${items[0]:-}" i
  for (( i = 1; i < ${#items[@]}; i++ )); do label="$label or ${items[i]}"; done
  echo "$label"
}

# .what = a stack count with its noun in the right number (`1 stack`, `2 stacks`)
# reads named args: count=<the number of stacks>
as_stack_count_label() {
  local count=0 arg
  for arg in "$@"; do
    case "$arg" in
      count=*) count="${arg#count=}" ;;
    esac
  done
  if (( count == 1 )); then echo "1 stack"; return; fi
  echo "$count stacks"
}

# .what = the describe-stacks json of one stack, by name or by stack id
# .why  = the raw cloudformation read, apart from what the skill makes of it
# reads named args: which=<a stack name or a stack id>
# .return = 0 read · 1 the call failed; its error text sits in $AWS_ERR_FILE
get_one_stack_json() {
  local which='' arg
  for arg in "$@"; do
    case "$arg" in
      which=*) which="${arg#which=}" ;;
    esac
  done
  aws cloudformation describe-stacks --stack-name "$which" --output json 2>"$AWS_ERR_FILE"
}

# .what = the describe-stack-events json of one stack
# .why  = a live stack reads its latest events; a removed stack reads its full history, since
#         its failed create sits behind the delete events and the aws cli pages on its own
# reads named args: which=<a stack name or a stack id> max=<a cap on the events read, or
#         empty to read every event>
# .return = 0 read · 1 the call failed; its error text sits in $AWS_ERR_FILE
get_all_stack_events_json() {
  local which='' max='' arg
  for arg in "$@"; do
    case "$arg" in
      which=*) which="${arg#which=}" ;;
      max=*) max="${arg#max=}" ;;
    esac
  done
  local args=(--stack-name "$which")
  if [[ -n "$max" ]]; then args+=(--max-items "$max"); fi
  aws cloudformation describe-stack-events "${args[@]}" --output json 2>"$AWS_ERR_FILE"
}

# .what = every fact one stack's render needs, read in full, as one json view
# .why  = a live stack is read by name with its latest 50 events. a name that answers `does
#         not exist` may be a removed stack — a failed create cloudformation rolled back and
#         deleted — which only its stack id still reaches, so its full event history is read
#         by id. any other aws error surfaces as is, and the tree halts closed.
# .note = the caller runs it in a capture and prints the view through `render_stack_view`.
#         a fault prints its halt into the capture and exits 1, so the caller echoes the
#         capture and exits 1 too. errexit does not reach a capture in a `||` list, so each
#         fallible step below carries its own guard
# reads named args: name=<the stack name> summaries=<the list-stacks json, or empty to read
#         it on demand> depth=<the gutter a halt closes at: 3 spaces in a one-stack tree,
#         `   │  ` under a stack's branch in the prep tree>
# .return = { status, reason, removedId, eventsRender }
get_one_stack_view() {
  local name='' summaries='' depth='   ' arg
  for arg in "$@"; do
    case "$arg" in
      name=*) name="${arg#name=}" ;;
      summaries=*) summaries="${arg#summaries=}" ;;
      depth=*) depth="${arg#depth=}" ;;
    esac
  done
  local stack_json='' events_which="$name" events_max='50' removed_id='' found_by_name='false'

  # read the stack by name; a stack absent by name may still be a removed one
  if stack_json="$(get_one_stack_json which="$name")"; then
    found_by_name='true'
  fi
  if [[ "$found_by_name" == 'false' ]]; then
    # a cause other than an absent stack is never read as "removed"
    if ! grep -q 'does not exist' "$AWS_ERR_FILE"; then
      surface_aws_error
      halt_open_tree reason='aws error' depth="$depth" at="$name" \
        error="describe-stacks failed for $name (the aws error is above)" \
        item="hint: if the aws session lapsed, rhx keyrack unlock --owner ehmpath --env $KEYRACK_ENV"
    fi

    # read the summaries once, only when a removed stack is in question
    if [[ -z "$summaries" ]]; then
      summaries="$(get_all_stack_summaries)" || halt_open_tree reason='aws error' depth="$depth" at="$name" \
        error='list-stacks failed (the aws error is above)' \
        item="hint: if the aws session lapsed, rhx keyrack unlock --owner ehmpath --env $KEYRACK_ENV"
    fi

    removed_id="$(get_one_removed_stack_id summaries="$summaries" name="$name")" || halt_open_tree \
      reason='unreadable aws reply' depth="$depth" at="$name" \
      error='list-stacks returned unreadable json' \
      item='hint: rerun; if it repeats, check the aws cli version'
    if [[ -z "$removed_id" ]]; then
      halt_open_tree reason='absent stack' depth="$depth" at="$name" \
        error="no live stack and no removed stack named $name" \
        item='hint: check --env, or name the stack with --stack <name>'
    fi

    stack_json="$(get_one_stack_json which="$removed_id")" || {
      surface_aws_error
      halt_open_tree reason='aws error' depth="$depth" at="$name" \
        error="describe-stacks failed for the removed $name (the aws error is above)" \
        item="hint: if the aws session lapsed, rhx keyrack unlock --owner ehmpath --env $KEYRACK_ENV"
    }
    events_which="$removed_id"
    events_max=''
  fi

  # the status, the reason, and the failed events
  local stack_status stack_reason events_json failed_count events_render=''
  stack_status="$(echo "$stack_json" | jq -r '.Stacks[0].StackStatus')" || halt_open_tree \
    reason='unreadable aws reply' depth="$depth" at="$name" \
    error="describe-stacks for $name returned unreadable json" \
    item='hint: rerun; if it repeats, check the aws cli version'
  # the reason reads the json the status read already parsed, so it cannot be unreadable here
  stack_reason="$(echo "$stack_json" | jq -r '.Stacks[0].StackStatusReason // empty')"
  events_json="$(get_all_stack_events_json which="$events_which" max="$events_max")" || {
    surface_aws_error
    halt_open_tree reason='aws error' depth="$depth" at="$name" \
      error="describe-stack-events failed for $name (the aws error is above)" \
      item="hint: if the aws session lapsed, rhx keyrack unlock --owner ehmpath --env $KEYRACK_ENV"
  }
  failed_count="$(echo "$events_json" | jq '[.StackEvents[] | select(.ResourceStatus | contains("FAILED"))] | length')" || halt_open_tree \
    reason='unreadable aws reply' depth="$depth" at="$name" \
    error="describe-stack-events for $name returned unreadable json" \
    item='hint: rerun; if it repeats, check the aws cli version'

  # the event list nests UNDER the `└─ failed events` item, so every depth here gains 3
  # spaces: the events read as children of that item, never as peers of the tree's items
  if [[ "$failed_count" != "0" ]]; then
    events_render="$(echo "$events_json" | jq -r --argjson total "$failed_count" --arg p "$depth" '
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
    ')" || halt_open_tree reason='unreadable aws reply' depth="$depth" at="$name" \
      error="describe-stack-events for $name returned an event the render cannot read" \
      item='hint: rerun; if it repeats, check the aws cli version'
  fi

  jq -n --arg status "$stack_status" --arg reason "$stack_reason" \
    --arg removedId "$removed_id" --arg eventsRender "$events_render" \
    '{ status: $status, reason: $reason, removedId: $removedId, eventsRender: $eventsRender }'
}

# .what = the status verdict of one stack's view
# reads named args: view=<the json from get_one_stack_view>
as_stack_status() {
  local view='' arg
  for arg in "$@"; do
    case "$arg" in
      view=*) view="${arg#view=}" ;;
    esac
  done
  echo "$view" | jq -r '.status'
}

# .what = render one stack's view as items of the open tree
# .why  = each field is an item of the ONE tree opened above, with its branch glyph; the
#         `└─ failed events` item closes it. no read happens here, so no halt can fire mid-tree
# reads named args: view=<the json from get_one_stack_view> depth=<the gutter its items sit at>
render_stack_view() {
  local view='' depth='   ' arg
  for arg in "$@"; do
    case "$arg" in
      view=*) view="${arg#view=}" ;;
      depth=*) depth="${arg#depth=}" ;;
    esac
  done
  local removed_id reason events_render
  removed_id="$(echo "$view" | jq -r '.removedId')"
  reason="$(echo "$view" | jq -r '.reason')"
  events_render="$(echo "$view" | jq -r '.eventsRender')"

  if [[ -n "$removed_id" ]]; then echo "${depth}├─ removed: read by its stack id $removed_id"; fi
  echo "${depth}├─ status: $(as_stack_status view="$view")"
  echo "${depth}├─ status reason: ${reason:-(none)}"
  echo "${depth}└─ failed events"
  if [[ -z "$events_render" ]]; then
    echo "${depth}   └─ (none)"
    return
  fi
  echo "$events_render"
}

# .what = the prep stage names cloudformation knows, live or removed, one per line
# .why  = the prep probe renders only what a repo actually deployed (F07); a reply jq cannot
#         read halts here, inside the capture, so it never reads as "known" or "not known"
# reads named args: summaries=<the list-stacks json>, then one candidate=<name> per stage
get_all_known_prep_stacks() {
  local summaries='' arg rc name
  local candidates=()
  for arg in "$@"; do
    case "$arg" in
      summaries=*) summaries="${arg#summaries=}" ;;
      candidate=*) candidates+=("${arg#candidate=}") ;;
    esac
  done
  for name in "${candidates[@]}"; do
    rc=0
    is_stack_known summaries="$summaries" name="$name" || rc=$?
    if [[ $rc -eq 2 ]]; then
      halt_open_tree reason='aws reply unreadable' \
        error='list-stacks returned a reply jq could not read' \
        item='hint: rerun; if it repeats, check the aws cli version'
    fi
    if [[ $rc -eq 0 ]]; then echo "$name"; fi
  done
}

# .what = the header line, which echoes the flag the caller passed
# .why  = a run with `--env prod` must not read back a `--stack` it never received
# reads named args: stack=<the --stack value, or empty> name=<the resolved stack> env=<the --env value>
as_status_header() {
  local stack='' name='' env='' arg
  for arg in "$@"; do
    case "$arg" in
      stack=*) stack="${arg#stack=}" ;;
      name=*) name="${arg#name=}" ;;
      env=*) env="${arg#env=}" ;;
    esac
  done
  if [[ -n "$stack" ]]; then
    echo "⛵ aws.cloudformation.status --stack $name"
    return
  fi
  echo "⛵ aws.cloudformation.status --env $env"
}

echo "🐈 chartin course..."
echo ""
# a `├─` continuation, never a `└─`: the credential step, the status block, and the event
# list all still follow, so a close here would print them under a tree already ended
HEADER="$(as_status_header stack="$STACK" name="$STACK_NAME" env="$ENV")"
echo "$HEADER"
if [[ "$PREP_PROBE" == "true" ]]; then
  echo "   ├─ env: prep"
fi
if [[ "$PREP_PROBE" == "false" ]]; then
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
if ! AWS_CREDS="$(aws configure export-credentials --profile "$AWS_PROFILE" --format env)" || ! eval "$AWS_CREDS"; then
  echo "   └─ halted: absent credentials"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "⛵ aws.cloudformation.status"
  echo "   ├─ absent credentials from profile $AWS_PROFILE"
  echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env $KEYRACK_ENV"
  exit 1
fi
unset AWS_PROFILE AWS_DEFAULT_PROFILE

# one named stack: its status renders as items of the tree opened above
if [[ "$PREP_PROBE" == "false" ]]; then
  # a fault halts inside the read: its capture holds the halt, printed as is
  STACK_VIEW="$(get_one_stack_view name="$STACK_NAME" summaries='' depth='   ')" || { echo "$STACK_VIEW"; exit 1; }
  render_stack_view view="$STACK_VIEW" depth='   '

  echo ""
  echo "🐈 smooth sailin!"
  echo ""
  # a terminal mascot takes an artifact block, as every kin skill's does, so the run
  # ends with a verdict (rule.require.consistent-skill-contracts)
  echo "$HEADER"
  echo "   └─ status: $(as_stack_status view="$STACK_VIEW")"
  exit 0
fi

# --env prep: find which prep stacks cloudformation knows, then render each as a branch of
# the one tree opened above — one ⛵ header per mascot, so a second stack never reprints it
SUMMARIES="$(get_all_stack_summaries)" || halt_open_tree reason='aws error' \
  error='list-stacks failed (the aws error is above)' \
  item="hint: if the aws session lapsed, rhx keyrack unlock --owner ehmpath --env $KEYRACK_ENV"
# a fault halts inside the read: its capture holds the halt, printed as is
CANDIDATE_ARGS=()
CANDIDATE_ITEMS=()
for CANDIDATE in "${PREP_CANDIDATES[@]}"; do
  CANDIDATE_ARGS+=("candidate=$CANDIDATE")
  CANDIDATE_ITEMS+=("item=$CANDIDATE")
done
KNOWN_TEXT="$(get_all_known_prep_stacks summaries="$SUMMARIES" "${CANDIDATE_ARGS[@]}")" || { echo "$KNOWN_TEXT"; exit 1; }
# a read loop, not mapfile: mapfile is absent from the bash 3.2 a macos host ships
KNOWN=()
while IFS= read -r KNOWN_NAME; do
  if [[ -n "$KNOWN_NAME" ]]; then KNOWN+=("$KNOWN_NAME"); fi
done <<< "$KNOWN_TEXT"

# neither prep stage is known: name both, never guess one
if [[ ${#KNOWN[@]} -eq 0 ]]; then
  halt_open_tree reason='no prep stack known' \
    error="no live stack and no removed stack named $(as_either_label "${CANDIDATE_ITEMS[@]}")" \
    item='hint: check --env, or name the stack with --stack <name>'
fi

KNOWN_ITEMS=()
for NAME in "${KNOWN[@]}"; do KNOWN_ITEMS+=("item=$NAME"); done
echo "   ├─ prep stacks known: $(as_list_label "${KNOWN_ITEMS[@]}")"

# each stack opens a `├─` branch; its items sit one gutter deeper
VERDICTS=()
for NAME in "${KNOWN[@]}"; do
  echo "   ├─ stack: $NAME"
  # a fault halts inside the read: its capture holds the halt, printed as is
  STACK_VIEW="$(get_one_stack_view name="$NAME" summaries="$SUMMARIES" depth='   │  ')" || { echo "$STACK_VIEW"; exit 1; }
  render_stack_view view="$STACK_VIEW" depth='   │  '
  VERDICTS+=("item=$NAME: $(as_stack_status view="$STACK_VIEW")")
done
echo "   └─ read: $(as_stack_count_label count="${#VERDICTS[@]}")"

echo ""
echo "🐈 smooth sailin!"
echo ""
echo "$HEADER"
render_tree_items "${VERDICTS[@]}"
