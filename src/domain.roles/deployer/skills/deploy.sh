#!/usr/bin/env bash
######################################################################
# ⛵ deploy — deploy service to aws via SSO credentials
#
# .what = deploys service via serverless with SSO credential support
#
# .why  = serverless v2 + AWS SDK v2 lack native SSO profile support.
#         this skill exports SSO credentials to env vars and unsets
#         AWS_PROFILE so serverless uses the credential chain properly.
#
# usage:
#   rhx deploy --env prep
#   rhx deploy --env prod
#   rhx deploy help
#
# options:
#   --env ENV    environment: prep or prod (required)
#
# guarantee:
#   - exit 0 = deploy completed
#   - exit 1 = malfunction (aws error, deploy failure)
#   - exit 2 = constraint (absent args, bad env, a node drift with no fnm, no prep
#     deploy command declared)
#   - prep runs `deploy:prep` if package.json declares it, else `deploy:dev`
#   - the build runs on the node the repo's `.nvmrc` declares: direct when the host
#     node satisfies it, else via `fnm exec`; no `.nvmrc` runs on the host node
######################################################################
set -euo pipefail

# help
if [[ "${1:-}" == "help" || "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  echo "🐈 heres the deal..."
  echo ""
  echo "⛵ deploy"
  echo ""
  echo "usage:"
  echo "  rhx deploy --env <env>"
  echo ""
  echo "options:"
  echo "  --env    environment: prep or prod"
  exit 0
fi

# clear extant AWS_PROFILE to avoid interference
unset AWS_PROFILE 2>/dev/null || true

# require a value for a flag — belay fast when the next token cannot serve as the value.
# the same helper, message and value-set hint as every kin deployer skill
# (rule.require.consistent-skill-contracts): a caller who learns this belay on
# provision.declastruct has learned it here too.
#
# it rejects TWO shapes, and the second is the subtle one:
#   1. absent — the flag was the last arg. without this, set -u trips a cryptic
#      unbound-variable crash instead of a helpful message
#   2. a FLAG token — `--env --mode` would otherwise set ENV='--mode' and eat the next
#      flag whole, so the run belays about the WRONG flag
require_val() {
  # $1 = flag name, $2 = the candidate value (pass "${2:-}" from the case),
  # $3 = optional comma-joined valid set, for flags whose values are a closed enum
  if [[ -z "$2" || "$2" == --* ]]; then
    echo "🐈 belay that..."
    echo ""
    echo "⛵ deploy"
    echo "   ├─ absent value for $1"
    [[ -n "${3:-}" ]] && echo "   ├─ fix: pass one of $3"
    echo "   └─ hint: rhx deploy help"
    exit 2
  fi
}

# .what = whether the host node satisfies the node a `.nvmrc` declares
# .why  = a partial declaration (`22`, `22.21`) names a family, so a host `v22.21.3`
#         satisfies `22.21`. the match must sit at a segment boundary: `22.2` is not
#         satisfied by `22.21.0`, which a bare prefix test would accept. an alias
#         (`lts/*`, `node`) cannot be expanded here, so it never matches and goes to fnm.
is_node_declared_by_host() {
  local want="${1#v}" host="${2#v}"
  [[ -z "$host" ]] && return 1
  [[ ! "$want" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] && return 1
  [[ "$host" == "$want" || "$host" == "$want".* ]]
}

# parse arguments
ENV=""
while [[ $# -gt 0 ]]; do
  case $1 in
    --env)
      require_val --env "${2:-}" "prep,prod"
      ENV="$2"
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
      echo "⛵ deploy"
      echo ""
      echo "usage:"
      echo "  rhx deploy --env <env>"
      echo ""
      echo "options:"
      echo "  --env    environment: prep or prod"
      exit 0
      ;;
    *)
      echo "🐈 belay that..."
      echo ""
      echo "⛵ deploy"
      echo "   ├─ unknown argument: $1"
      echo "   └─ use --help for usage"
      exit 2
      ;;
  esac
done

# validate env
if [[ -z "$ENV" ]]; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ deploy"
  echo "   ├─ absent required arg: --env"
  echo "   └─ must be: prep or prod"
  exit 2
fi

if [[ "$ENV" != "prep" && "$ENV" != "prod" ]]; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ deploy"
  echo "   ├─ invalid env: $ENV"
  echo "   └─ must be: prep or prod"
  exit 2
fi

# ── nest ────────────────────────────────────────────────────────────────────────────
# sourced ONCE, unconditionally, because this skill frames TWO children: the prod gate
# below and the serverless deploy at the end. it used to be sourced inside the gate
# branch alone, so a prep run reached `run_sub_bucket` undefined.
#
# reach the nest helper PACKAGE-relatively, via BASH_SOURCE — never through
# `git rev-parse --show-toplevel`, which resolves to the CONSUMER's repo root.
DEPLOYER_SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OPERATOR_SKILL_DIR="$(cd "$DEPLOYER_SKILL_DIR/../../operator/skills" && pwd)"
source "$OPERATOR_SKILL_DIR/_.nest.sh"

echo "🐈 chartin course..."
echo ""
echo "⛵ deploy --env $ENV"
echo "   ├─ env: $ENV"

# prod gate: deploys to prod require an explicit deploy.uses grant. framed in this
# skill's own treestruct sub.bucket, under a labeled item, so the gate's two-header
# block reads as a child of this run rather than a wall at column 0
# (rule.require.nest-subskill-output-in-buckets).
if [[ "$ENV" == "prod" ]]; then
  echo "   ├─ check the gate..."
  # _or_belay, not `|| exit $?`: a blocked gate must close THIS tree and state the
  # verdict at column 0, never exit mid-frame and leave the ⛵ tree half-drawn.
  run_sub_bucket_or_belay "   │  " "⛵ deploy" "blocked at the gate" \
    bash "$DEPLOYER_SKILL_DIR/uses._.check.sh" --meter deploy.uses --env prod
fi

GIT_ROOT="$(git rev-parse --show-toplevel)"

# ── command ─────────────────────────────────────────────────────────────────────────
# the prep deploy command is read from the repo's own package.json, never assumed: the
# current practice names it `deploy:prep`, the prior one `deploy:dev`. `deploy:prep` wins
# when both are declared. neither → a constraint, decided before node or credentials.
if [[ "$ENV" == "prep" && ! -f "$GIT_ROOT/package.json" ]]; then
  # no command table at all: a raw jq "could not open file" would leave the tree open
  echo "   └─ blocked: no prep deploy command"
  echo ""
  echo "🐈 belay that..."
  echo ""
  echo "⛵ deploy"
  echo "   ├─ no package.json at the repo root ($GIT_ROOT)"
  echo "   └─ fix: run from the service repo whose package.json declares \`deploy:prep\`"
  exit 2
fi
if [[ "$ENV" == "prod" ]]; then
  DEPLOY_CMD="deploy:prod"
else
  # jq's parse error stays on stderr; the belay closes the tree and names the fix
  if ! DEPLOY_CMD="$(jq -r '
    if (.scripts["deploy:prep"] // null) != null then "deploy:prep"
    elif (.scripts["deploy:dev"] // null) != null then "deploy:dev"
    else "" end' "$GIT_ROOT/package.json")"; then
    echo "   └─ blocked: no prep deploy command"
    echo ""
    echo "🐈 belay that..."
    echo ""
    echo "⛵ deploy"
    echo "   ├─ package.json at the repo root is not valid json (the jq error is above)"
    echo "   └─ fix: repair $GIT_ROOT/package.json, then retry"
    exit 2
  fi
  if [[ -z "$DEPLOY_CMD" ]]; then
    echo "   └─ blocked: no prep deploy command"
    echo ""
    echo "🐈 belay that..."
    echo ""
    echo "⛵ deploy"
    echo "   ├─ package.json declares no prep deploy command"
    echo "   ├─ checked: deploy:prep, deploy:dev"
    echo "   └─ fix: add a \`deploy:prep\` command (or \`deploy:dev\` on the prior practice)"
    exit 2
  fi
fi
echo "   ├─ command: $DEPLOY_CMD (declared in package.json)"

# ── node ────────────────────────────────────────────────────────────────────────────
# the build must run on the node the repo's `.nvmrc` declares, never the host's: a repo
# pinned to one node and built on another dies deep in the build with no fix named.
# decided BEFORE the credential read, so a host that cannot serve the declared node stops
# before any credential is touched. (`--using` is fnm's own flag name.)
NODE_RUNNER=()
if [[ -f "$GIT_ROOT/.nvmrc" ]]; then
  NODE_WANT="$(tr -d '[:space:]' < "$GIT_ROOT/.nvmrc")"
  NODE_HOST="$(node --version 2>/dev/null || echo "")"
  if is_node_declared_by_host "$NODE_WANT" "$NODE_HOST"; then
    echo "   ├─ node: $NODE_WANT (from .nvmrc; host matches)"
  else
    NODE_HOST_LABEL="${NODE_HOST:-no node}"

    # a drift with no fnm cannot be served; name both versions and the fix
    if ! command -v fnm >/dev/null; then
      echo "   └─ blocked: node drift"
      echo ""
      echo "🐈 belay that..."
      echo ""
      echo "⛵ deploy"
      echo "   ├─ the build must run on node $NODE_WANT (.nvmrc); the host has $NODE_HOST_LABEL"
      echo "   └─ fix: install fnm, or put node $NODE_WANT on the PATH"
      exit 2
    fi

    # fetch the declared node once, only when fnm does not yet hold it
    if ! fnm exec --using "$NODE_WANT" node --version >/dev/null 2>&1; then
      echo "   ├─ install node $NODE_WANT via fnm..."
      if ! run_sub_bucket "   │  " fnm install "$NODE_WANT"; then
        echo "   └─ halted: fnm could not install node $NODE_WANT"
        echo ""
        echo "🐈 wet paws..."
        echo ""
        echo "⛵ deploy"
        echo "   ├─ fnm could not install node $NODE_WANT (.nvmrc)"
        echo "   └─ hint: fnm install $NODE_WANT"
        exit 1
      fi
    fi

    echo "   ├─ node: $NODE_WANT (from .nvmrc; host has $NODE_HOST_LABEL, run via fnm)"
    NODE_RUNNER=(fnm exec --using "$NODE_WANT")
  fi
fi

# source aws credentials from keyrack
#
# every belay from here down CLOSES the header tree first, with `halted:` for a
# malfunction and `blocked:` for a constraint. a belay that skips the close leaves the
# ⛵ tree half-drawn — items with no `└─` — the same defect
# `run_sub_bucket_or_belay` exists to prevent at the gate. each belay is then
# SELF-CONTAINED, seamed off by a blank line and carrying its own mascot, so it never
# inherits `chartin course...` and read as a run that started fine
# (rule.require.nest-subskill-output-in-buckets, `.the two costs a split imposes`).
AWS_PROFILE=$(rhx keyrack get --owner ehmpath --env "$ENV" --key AWS_PROFILE --value || echo "")
if [[ -z "$AWS_PROFILE" ]]; then
  echo "   └─ halted: absent credentials"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "⛵ deploy"
  echo "   ├─ absent AWS_PROFILE from keyrack for env=$ENV"
  echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env $ENV"
  exit 1
fi

# export credentials from SSO profile
echo "   ├─ export credentials from: $AWS_PROFILE"
if ! eval "$(aws configure export-credentials --profile "$AWS_PROFILE" --format env)"; then
  echo "   └─ halted: absent credentials"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "⛵ deploy"
  echo "   ├─ absent credentials from profile $AWS_PROFILE"
  echo "   └─ hint: aws sso login --profile $AWS_PROFILE"
  exit 1
fi

# unset AWS_PROFILE to prevent serverless profile resolution
# (serverless v2 lacks SSO profile support)
unset AWS_PROFILE AWS_DEFAULT_PROFILE

# set ACCESS for config resolution
export ACCESS="$ENV"
echo "   ├─ access: $ACCESS"

# the serverless deploy, framed in this skill's own sub.bucket under a labeled item.
#
# it is NOT a forward-contract payload. that exemption is only real when a named caller
# reads THIS skill's stdout and would break under an indent — and no such caller exists:
# not one workflow or command in this repo invokes `rhx deploy` and parses its output.
# an exemption backed by a comment is backed by no contract at all
# (rule.require.nest-subskill-output-in-buckets, `.verify the contract`).
#
# `|| exit $?` is mandatory: the child runs in a pipe, so a bare call would not trip
# set -e and a failed deploy would read as a success.
echo "   └─ eyes on target..."
# `${NODE_RUNNER[@]+...}` expands to naught when no fnm prefix is owed, safe under set -u
run_sub_bucket "      " ${NODE_RUNNER[@]+"${NODE_RUNNER[@]}"} npm run "$DEPLOY_CMD" || exit $?

echo ""
echo "🐈 smooth sailin!"
echo ""
echo "⛵ deploy --env $ENV"
echo "   └─ deployed to $ENV"
