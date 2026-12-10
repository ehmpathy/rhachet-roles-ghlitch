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
#   - exit 2 = constraint (absent args, bad env, outside a git repo, a node drift with no
#     fnm, no deploy command declared for the env)
#   - prep runs `deploy:prep` if package.json declares it, else `deploy:dev`; prod runs
#     `deploy:prod`, and belays when package.json does not declare it
#   - the build runs on the node the repo's `.nvmrc` declares: direct when the host
#     node satisfies it, else via `fnm exec`; no `.nvmrc` runs on the host node
######################################################################
set -euo pipefail

# .what = the help render, one copy, called from the arg loop
# .why  = rhx prepends --skill/--repo/--role, so help is read in the loop, never as $1
show_help() {
  echo "🐈 heres the deal..."
  echo ""
  echo "⛵ deploy"
  echo ""
  echo "deploy the repo's service to aws for one env, via the repo's declared deploy command"
  echo ""
  echo "usage:"
  echo "  rhx deploy --env <env>"
  echo ""
  echo "options:"
  echo "  --env    environment: prep or prod"
  echo ""
  echo "reads, from the repo root:"
  echo "  package.json  prep runs deploy:prep, else deploy:dev; prod runs deploy:prod"
  echo "  .nvmrc        the build runs on this node: the host's when it fits, else via fnm"
  echo ""
  echo "example:"
  echo "  rhx deploy --env prep"
  exit 0
}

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
# reads named args: want=<the .nvmrc declaration> host=<the host's `node --version`, or empty>
is_node_declared_by_host() {
  local want='' host='' arg
  for arg in "$@"; do
    case "$arg" in
      want=*) want="${arg#want=}" ;;
      host=*) host="${arg#host=}" ;;
    esac
  done
  want="${want#v}"
  host="${host#v}"
  [[ -z "$host" ]] && return 1
  [[ ! "$want" =~ ^[0-9]+(\.[0-9]+){0,2}$ ]] && return 1
  [[ "$host" == "$want" || "$host" == "$want".* ]]
}

# .what = the commands a deploy reads for an env, one per line, in the order it tries them
# .why  = prep reads the current practice's `deploy:prep`, else the prior one's `deploy:dev`;
#         prod reads `deploy:prod`. one list feeds both the read and the belay that names it
# reads named args: env=<prep|prod>
get_all_deploy_command_candidates() {
  local env='' arg
  for arg in "$@"; do
    case "$arg" in
      env=*) env="${arg#env=}" ;;
    esac
  done
  if [[ "$env" == prod ]]; then
    echo "deploy:prod"
    return 0
  fi
  echo "deploy:prep"
  echo "deploy:dev"
}

# .what = the first candidate command a package.json declares for an env, or empty if none
# .why  = the deploy command is read from the repo's own command table, never assumed
# reads named args: file=<package.json path> env=<prep|prod>
# .return = 0 read · 1 the file is not valid json (jq's error stays on stderr)
get_one_deploy_command_declared() {
  local file='' env='' arg
  for arg in "$@"; do
    case "$arg" in
      file=*) file="${arg#file=}" ;;
      env=*) env="${arg#env=}" ;;
    esac
  done
  jq -r --arg candidates "$(get_all_deploy_command_candidates env="$env")" '
    (.scripts // {}) as $declared
    | [$candidates | split("\n")[] | select($declared[.] != null)]
    | .[0] // ""' "$file"
}

# .what = the candidate commands for an env as one label: `deploy:prep, deploy:dev`
# reads named args: env=<prep|prod>
as_deploy_command_candidates_label() {
  get_all_deploy_command_candidates "$@" | paste -sd, - | sed 's/,/, /g'
}

# .what = the fix a belay names when a package.json declares no deploy command for an env
# reads named args: env=<prep|prod>
as_deploy_command_fix() {
  local env='' arg
  for arg in "$@"; do
    case "$arg" in
      env=*) env="${arg#env=}" ;;
    esac
  done
  if [[ "$env" == prod ]]; then
    echo 'add a `deploy:prod` command'
    return 0
  fi
  echo 'add a `deploy:prep` command (or `deploy:dev`, which older repos still declare)'
}

# .what = close the open tree as blocked, then a self-contained belay under its qualified header
# .why  = the caller must fix it (exit 2); the class, the cause, and the fix are all named,
#         and the ⛵ tree never stays half-drawn
# reads named args: close=<the └─ line> error=<the ConstraintError line>
#                   detail=<a ├─ line, repeatable> fix=<the next move>
belay_deploy() {
  local close='a constraint' error='a constraint' fix='rhx deploy help' arg detail
  local details=()
  for arg in "$@"; do
    case "$arg" in
      close=*) close="${arg#close=}" ;;
      error=*) error="${arg#error=}" ;;
      detail=*) details+=("${arg#detail=}") ;;
      fix=*) fix="${arg#fix=}" ;;
    esac
  done
  echo "   └─ blocked: $close"
  echo ""
  echo "🐈 belay that..."
  echo ""
  echo "✋ ConstraintError: $error"
  for detail in ${details[@]+"${details[@]}"}; do
    echo "   ├─ $detail"
  done
  echo "   └─ fix: $fix"
  exit 2
}

# .what = close the open tree as halted, then a self-contained wet-paws belay
# .why  = the system must be repaired (exit 1); a fault never reads as a clean result
# reads named args: close=<the └─ line> error=<the MalfunctionError line> fix=<the next move>
halt_deploy() {
  local close='a fault' error='a fault' fix='retry' arg
  for arg in "$@"; do
    case "$arg" in
      close=*) close="${arg#close=}" ;;
      error=*) error="${arg#error=}" ;;
      fix=*) fix="${arg#fix=}" ;;
    esac
  done
  echo "   └─ halted: $close"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "💥 MalfunctionError: $error"
  echo "   └─ fix: $fix"
  exit 1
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
      show_help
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

# every read below, up to the prod gate, is pure: a belay there spends no prod use.
# the gate sits after them and before the first side effect (fnm install, credentials)

# the repo root holds the command table and the node pin. outside a git repo there is no
# root to read: git's own error stays on stderr, and the belay names the fix
if ! GIT_ROOT="$(git rev-parse --show-toplevel)"; then
  belay_deploy close='not inside a service repo' \
    error='deploy must run from inside the service repo (git found no repo root here)' \
    fix='cd into the service repo, then retry'
fi

# ── command ─────────────────────────────────────────────────────────────────────────
# the deploy command is read from the repo's own package.json, never assumed: prep tries
# `deploy:prep`, then the prior practice's `deploy:dev`; prod reads `deploy:prod`. none
# declared → a constraint, decided before the gate, node, or credentials.
DEPLOY_CANDIDATES_LABEL="$(as_deploy_command_candidates_label env="$ENV")"
if [[ ! -f "$GIT_ROOT/package.json" ]]; then
  belay_deploy close="no $ENV deploy command" \
    error="no package.json at the repo root ($GIT_ROOT)" \
    detail="checked: $DEPLOY_CANDIDATES_LABEL" \
    fix="run from the service repo whose package.json declares one of $DEPLOY_CANDIDATES_LABEL"
fi
# jq's parse error stays on stderr; the belay closes the tree and names the fix
DEPLOY_CMD="$(get_one_deploy_command_declared file="$GIT_ROOT/package.json" env="$ENV")" || belay_deploy \
  close="no $ENV deploy command" \
  error='package.json at the repo root is not valid json (the jq error is above)' \
  fix="repair $GIT_ROOT/package.json, then retry"
if [[ -z "$DEPLOY_CMD" ]]; then
  belay_deploy close="no $ENV deploy command" \
    error="package.json declares no $ENV deploy command" \
    detail="checked: $DEPLOY_CANDIDATES_LABEL" \
    fix="$(as_deploy_command_fix env="$ENV")"
fi
echo "   ├─ command: $DEPLOY_CMD (declared in package.json)"

# ── node ────────────────────────────────────────────────────────────────────────────
# the build must run on the node the repo's `.nvmrc` declares, never the host's: a repo
# pinned to one node and built on another dies deep in the build with no fix named.
# decided BEFORE the gate and the credential read, so a host that cannot serve the declared
# node stops before a prod use is spent or a credential is touched. the fnm fetch, a side
# effect, waits until after the gate. (`--using` is fnm's own flag name.)
NODE_RUNNER=()
NODE_VIA_FNM="false"
if [[ -f "$GIT_ROOT/.nvmrc" ]]; then
  NODE_WANT="$(tr -d '[:space:]' < "$GIT_ROOT/.nvmrc")" || halt_deploy close='.nvmrc unreadable' \
    error="could not read $GIT_ROOT/.nvmrc (the error is above)" \
    fix="repair the read access of $GIT_ROOT/.nvmrc, then retry"

  # an empty .nvmrc declares no node; never hand fnm an empty version
  if [[ -z "$NODE_WANT" ]]; then
    belay_deploy close='empty .nvmrc' \
      error="the repo's .nvmrc declares no node" \
      fix="write one node version into .nvmrc (e.g. 18.20.4), or delete it to build on the host node"
  fi

  # no node on PATH reads as an empty host; a node that is present but fails is a fault
  NODE_HOST=""
  if command -v node >/dev/null; then
    NODE_HOST="$(node --version)" || halt_deploy close='node --version failed' \
      error='the node on PATH failed to report its version (its error is above)' \
      fix='repair the node on PATH (try: node --version), then retry'
  fi

  NODE_HOST_FITS="false"
  if is_node_declared_by_host want="$NODE_WANT" host="$NODE_HOST"; then NODE_HOST_FITS="true"; fi

  if [[ "$NODE_HOST_FITS" == "true" ]]; then
    echo "   ├─ node: $NODE_WANT (from .nvmrc; host matches)"
  fi
  if [[ "$NODE_HOST_FITS" != "true" ]]; then
    NODE_HOST_LABEL="${NODE_HOST:-no node}"

    # a drift with no fnm cannot be served; name both versions and the fix
    if ! command -v fnm >/dev/null; then
      belay_deploy close='node drift' \
        error="the build must run on node $NODE_WANT (.nvmrc); the host has $NODE_HOST_LABEL" \
        fix="install fnm, or put node $NODE_WANT on the PATH"
    fi
    NODE_VIA_FNM="true"
  fi
fi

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

# fetch the declared node once, only when fnm serves it and does not yet hold it
if [[ "$NODE_VIA_FNM" == "true" ]]; then
  if ! fnm exec --using "$NODE_WANT" node --version >/dev/null 2>&1; then
    echo "   ├─ install node $NODE_WANT via fnm..."
    run_sub_bucket "   │  " fnm install "$NODE_WANT" || halt_deploy \
      close="fnm could not install node $NODE_WANT" \
      error="fnm could not install node $NODE_WANT (.nvmrc)" \
      fix="fnm install $NODE_WANT, then retry"
  fi

  echo "   ├─ node: $NODE_WANT (from .nvmrc; host has $NODE_HOST_LABEL, run via fnm)"
  NODE_RUNNER=(fnm exec --using "$NODE_WANT")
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
if ! AWS_CREDS="$(aws configure export-credentials --profile "$AWS_PROFILE" --format env)" || ! eval "$AWS_CREDS"; then
  echo "   └─ halted: absent credentials"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "⛵ deploy"
  echo "   ├─ absent credentials from profile $AWS_PROFILE"
  echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env $ENV"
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
# the command runs at the git root, where package.json and the .nvmrc above were read,
# so a call from a subdirectory deploys the same repo
cd "$GIT_ROOT"
# `${NODE_RUNNER[@]+...}` expands to naught when no fnm prefix is owed, safe under set -u
run_sub_bucket "      " ${NODE_RUNNER[@]+"${NODE_RUNNER[@]}"} npm run "$DEPLOY_CMD" || exit $?

echo ""
echo "🐈 smooth sailin!"
echo ""
echo "⛵ deploy --env $ENV"
echo "   └─ deployed to $ENV"
