#!/usr/bin/env bash
######################################################################
# ⛵ provision.terraform — run terraform with SSO credential export
#
# .what = wraps terraform with AWS SSO credential export
#
# .why  = terraform versions lack native AWS SSO sso_session support.
#         this skill exports SSO credentials to env vars so terraform
#         uses the credential chain properly.
#
# usage:
#   rhx provision.terraform init --env prep
#   rhx provision.terraform plan --env prep
#   rhx provision.terraform apply --env prep --approve
#   rhx provision.terraform plan --env prod
#   rhx provision.terraform apply --env prod --approve
#   rhx provision.terraform help
#
# options:
#   --env ENV     environment: test, prep, or prod (required)
#   --approve     auto-approve terraform apply (no prompt)
#   <tf-args>     terraform arguments (init, plan, apply, etc.)
#
# guarantee:
#   - exit 0 = terraform completed
#   - exit 1 = malfunction (aws error, terraform error)
#   - exit 2 = constraint (absent args, bad env, absent dir, a PATH terraform the
#     root's required_version does not admit, judged before any credential export)
######################################################################
set -euo pipefail

# .what = the help render, one copy, called from the arg loop
# .why  = rhx prepends --skill/--repo/--role, so help is read in the loop, never as $1
show_help() {
  echo "🐈 heres the deal..."
  echo ""
  echo "⛵ provision.terraform"
  echo ""
  echo "run terraform in the env's root, with aws credentials from keyrack"
  echo ""
  echo "usage:"
  echo "  rhx provision.terraform <command> --env <env> [--approve]"
  echo ""
  echo "options:"
  echo "  <command>  the terraform subcommand and its args, passed through (init, plan, apply, ...)"
  echo "  --env      environment: test, prep, or prod"
  echo "  --approve  auto-approve terraform apply (no prompt)"
  echo ""
  echo "pin check:"
  echo "  the root's required_version must admit the terraform on PATH, judged from the"
  echo "  root dir (so a tfenv .terraform-version there counts) before any credential export"
  echo ""
  echo "examples:"
  echo "  rhx provision.terraform init --env prep"
  echo "  rhx provision.terraform plan --env prep"
  echo "  rhx provision.terraform apply --env prod --approve"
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
#   2. a FLAG token — `--env --approve` would otherwise set ENV='--approve' and eat the
#      next flag whole, so the run belays about the WRONG flag
require_val() {
  # $1 = flag name, $2 = the candidate value (pass "${2:-}" from the case),
  # $3 = optional comma-joined valid set, for flags whose values are a closed enum
  if [[ -z "$2" || "$2" == --* ]]; then
    echo "🐈 belay that..."
    echo ""
    echo "⛵ provision.terraform"
    echo "   ├─ absent value for $1"
    [[ -n "${3:-}" ]] && echo "   ├─ fix: pass one of $3"
    echo "   └─ hint: rhx provision.terraform help"
    exit 2
  fi
}

# parse arguments (filter out rhachet passthrough and --env)
ENV=""
APPROVE=false
TERRAFORM_ARGS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --env)
      require_val --env "${2:-}" "test,prep,prod"
      ENV="$2"
      shift 2
      ;;
    --approve)
      APPROVE=true
      shift
      ;;
    -auto-approve)
      echo "🐈 belay that..."
      echo ""
      echo "⛵ provision.terraform"
      echo "   ├─ invalid flag: -auto-approve"
      echo "   └─ hint: use --approve instead"
      exit 2
      ;;
    --skill|--repo|--role)
      # rhachet passthrough args - skip with value
      shift 2
      ;;
    --)
      shift
      ;;
    help|--help|-h)
      show_help
      ;;
    *)
      TERRAFORM_ARGS+=("$1")
      shift
      ;;
  esac
done

# validate env
if [[ -z "$ENV" ]]; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ provision.terraform"
  echo "   ├─ absent required arg: --env"
  echo "   └─ must be: test, prep, or prod"
  exit 2
fi

if [[ "$ENV" == "dev" ]]; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ provision.terraform"
  echo "   ├─ invalid env: dev"
  echo "   └─ hint: use --env prep instead (supports dev/ directory for backcompat)"
  exit 2
fi

if [[ "$ENV" != "test" && "$ENV" != "prep" && "$ENV" != "prod" ]]; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ provision.terraform"
  echo "   ├─ invalid env: $ENV"
  echo "   └─ must be: test, prep, or prod"
  exit 2
fi

# validate terraform args
if [[ ${#TERRAFORM_ARGS[@]} -eq 0 ]]; then
  echo "🐈 belay that..."
  echo ""
  echo "⛵ provision.terraform"
  echo "   ├─ absent terraform command"
  echo "   └─ example: rhx provision.terraform plan --env prep"
  exit 2
fi

# ── nest ────────────────────────────────────────────────────────────────────────────
# sourced ONCE, unconditionally, because this skill frames TWO children: the prod gate
# below and the terraform run at the end. it used to be sourced inside the gate branch
# alone, so a non-prod run reached `run_sub_bucket` undefined.
#
# reach the nest helper PACKAGE-relatively, via BASH_SOURCE — never through
# `git rev-parse --show-toplevel`, which resolves to the CONSUMER's repo root.
DEPLOYER_SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OPERATOR_SKILL_DIR="$(cd "$DEPLOYER_SKILL_DIR/../../operator/skills" && pwd)"
source "$OPERATOR_SKILL_DIR/_.nest.sh"

# output header — its `env` and `cmd` fields are known from parsed args alone, so they
# render HERE, above the gate, to give the gate's bucket a parent tree to nest under
# (rule.require.nest-subskill-output-in-buckets). only `dir` waits on the directory
# resolution below, so only `dir` renders late.
echo "🐈 chartin course..."
echo ""
echo "⛵ provision.terraform --env $ENV ${TERRAFORM_ARGS[*]}"
echo "   ├─ env: $ENV"
echo "   ├─ cmd: terraform ${TERRAFORM_ARGS[*]}"

# find repo root and environments directory. outside a git repo there is no root to
# find the layout under, so say so rather than blame the layout of the cwd
if ! REPO_ROOT="$(git rev-parse --show-toplevel)"; then
  echo "   └─ blocked: not in a git repo"
  echo ""
  echo "🐈 belay that..."
  echo ""
  echo "✋ ConstraintError: provision.terraform runs from inside a git repo (its error is above)"
  echo "   └─ fix: cd into the repo that holds provision/aws/environments, then retry"
  exit 2
fi
# the layout, declared once: every path this skill prints is relative to the repo root
ENVIRONMENTS_DIR_REL="provision/aws/environments"
ENVIRONMENTS_DIR="$REPO_ROOT/$ENVIRONMENTS_DIR_REL"

# map env to directory name
# for prep: accept either dev/ or prep/ directory (dev is legacy alias)
case "$ENV" in
  test) ENV_DIR="test" ;;
  prep)
    HAS_DEV_DIR=$([[ -d "$ENVIRONMENTS_DIR/dev" ]] && echo "true" || echo "false")
    HAS_PREP_DIR=$([[ -d "$ENVIRONMENTS_DIR/prep" ]] && echo "true" || echo "false")

    # failfast if both exist (ambiguous). a SELF-CONTAINED belay, seamed off the header
    # tree above — it carries its own mascot rather than inherit `chartin course...`,
    # which would read as a run that started fine.
    #
    # it CLOSES the header tree first. `dir` is this header's `└─`, so a belay that skips
    # it leaves the ⛵ tree half-drawn — items with no close — which is the same defect
    # `run_sub_bucket_or_belay` exists to prevent at the gate. the close names the
    # OUTCOME, with `blocked:` for a constraint and `halted:` for a malfunction — the
    # same words every kin deployer skill uses
    # (rule.require.consistent-skill-contracts, at the render layer).
    if [[ "$HAS_DEV_DIR" == "true" && "$HAS_PREP_DIR" == "true" ]]; then
      echo "   └─ blocked: ambiguous environment directory"
      echo ""
      echo "🐈 belay that..."
      echo ""
      echo "⛵ provision.terraform"
      echo "   ├─ ambiguous: both dev/ and prep/ directories exist"
      echo "   └─ remove one to resolve"
      exit 2
    fi

    # use whichever exists
    if [[ "$HAS_DEV_DIR" == "true" ]]; then
      ENV_DIR="dev"
    elif [[ "$HAS_PREP_DIR" == "true" ]]; then
      ENV_DIR="prep"
    else
      echo "   └─ blocked: absent environment directory"
      echo ""
      echo "🐈 belay that..."
      echo ""
      echo "⛵ provision.terraform"
      echo "   ├─ directory not found: $ENVIRONMENTS_DIR/prep (or dev)"
      echo "   └─ ensure terraform environment is configured"
      exit 2
    fi
    ;;
  prod) ENV_DIR="prod" ;;
esac

if [[ ! -d "$ENVIRONMENTS_DIR/$ENV_DIR" ]]; then
  echo "   └─ blocked: absent environment directory"
  echo ""
  echo "🐈 belay that..."
  echo ""
  echo "⛵ provision.terraform"
  echo "   ├─ directory not found: $ENVIRONMENTS_DIR/$ENV_DIR"
  echo "   └─ ensure terraform environment is configured"
  exit 2
fi

# the header's late field: `dir` could only be stated once the directory resolution
# above settled which of dev/ or prep/ this env maps to.
#
# it is a `├─`, NOT the tree's close. the credential export and the terraform run are
# both real steps that follow, and they used to render as 3-space-indented lines AFTER
# this tree had already closed — orphans that carry a tree's indent while they hang off
# no tree. the tree therefore stays OPEN through them, and every belay between here and
# the close pays for that by closing it on the way out.
echo "   ├─ dir: $ENV_DIR"

# ── terraform pin ───────────────────────────────────────────────────────────────────
# the root's `required_version` must admit the terraform on PATH. judged HERE, before the
# credential export, so a stale host stops with the pin and the fix before any state is
# touched — never deep in terraform init. a root that declares no pin runs as before.
source "$DEPLOYER_SKILL_DIR/provision.terraform.operations.sh"
ROOT_DIR="$ENVIRONMENTS_DIR/$ENV_DIR"
ROOT_DIR_REL="$ENVIRONMENTS_DIR_REL/$ENV_DIR"

# .what = close the open tree as halted, then a self-contained wet-paws belay
# .why  = a read that faults is the system's to fix, and must never read as "no pin"
# reads named args: reason=<the close> error=<the MalfunctionError line> fix=<the next move>
halt_terraform_read() {
  local reason='a fault' error='a fault' fix='retry' arg
  for arg in "$@"; do
    case "$arg" in
      reason=*) reason="${arg#reason=}" ;;
      error=*) error="${arg#error=}" ;;
      fix=*) fix="${arg#fix=}" ;;
    esac
  done
  echo "   └─ halted: $reason"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "💥 MalfunctionError: $error"
  echo "   └─ fix: $fix"
  exit 1
}

# a json pin is one this check cannot parse; refuse it rather than run as if unpinned
TF_JSON_PIN_FILES="$(get_all_terraform_root_json_pin_files dir="$ROOT_DIR")" || halt_terraform_read \
  reason='unreadable terraform root' \
  error="could not read the .tf.json files of $ROOT_DIR_REL (the error is above)" \
  fix="make the .tf.json files under $ROOT_DIR_REL readable, then retry"
if [[ -n "$TF_JSON_PIN_FILES" ]]; then
  echo "   └─ blocked: json terraform pin"
  echo ""
  echo "🐈 belay that..."
  echo ""
  echo "✋ ConstraintError: the root declares required_version in json, which the pin check cannot read"
  echo "   ├─ in: $ROOT_DIR_REL/$(echo "$TF_JSON_PIN_FILES" | head -n 1)"
  echo "   └─ fix: declare required_version in a .tf file (terraform { required_version = \"...\" })"
  exit 2
fi

# read every pin the root declares. read loops, not mapfile: mapfile is absent from the
# bash 3.2 a macos host ships
TF_PINS_TEXT="$(get_all_terraform_root_constraints dir="$ROOT_DIR")" || halt_terraform_read \
  reason='unreadable terraform root' \
  error="could not read the .tf files of $ROOT_DIR_REL (the error is above)" \
  fix="make the .tf files under $ROOT_DIR_REL readable, then retry"
TF_PIN_ARGS=()
while IFS= read -r TF_PIN; do
  if [[ -n "$TF_PIN" ]]; then TF_PIN_ARGS+=("pin=$TF_PIN"); fi
done <<< "$TF_PINS_TEXT"
TF_FILES_TEXT="$(get_all_terraform_root_constraint_files dir="$ROOT_DIR")" || halt_terraform_read \
  reason='unreadable terraform root' \
  error="could not read the .tf files of $ROOT_DIR_REL (the error is above)" \
  fix="make the .tf files under $ROOT_DIR_REL readable, then retry"

# a file that declares required_version yet yields no pin is a pin this check cannot
# parse (e.g. not a double-quoted literal); refuse it rather than run as if unpinned
if [[ -n "$TF_FILES_TEXT" && ${#TF_PIN_ARGS[@]} -eq 0 ]]; then
  echo "   └─ blocked: unreadable terraform pin"
  echo ""
  echo "🐈 belay that..."
  echo ""
  echo "✋ ConstraintError: the root declares required_version in a form the pin check cannot read"
  echo "   ├─ in: $ROOT_DIR_REL/$(echo "$TF_FILES_TEXT" | head -n 1)"
  echo "   └─ fix: write it as a double-quoted literal (required_version = \">= 1.7\")"
  exit 2
fi

# a root with a pin: judge the PATH terraform against it
if [[ ${#TF_PIN_ARGS[@]} -gt 0 ]]; then
  TF_FILE_ARGS=()
  while IFS= read -r TF_PIN_FILE; do
    if [[ -n "$TF_PIN_FILE" ]]; then TF_FILE_ARGS+=("file=$TF_PIN_FILE"); fi
  done <<< "$TF_FILES_TEXT"

  TF_PIN_LABEL="$(as_terraform_pin_label "${TF_PIN_ARGS[@]}")"
  TF_PIN_FILES_LABEL="$(as_terraform_pin_files_label "${TF_FILE_ARGS[@]}")"
  TF_PIN_PATHS_LABEL="$(as_terraform_pin_paths_label root="$ROOT_DIR_REL" "${TF_FILE_ARGS[@]}")"
  # probed from the root dir terraform will run in: a version manager shim (tfenv) picks its
  # terraform from a `.terraform-version` found upward of the cwd, so a probe from elsewhere
  # would judge a terraform other than the one that runs
  if ! TF_FOUND="$(cd "$ROOT_DIR" && get_one_terraform_path_version)"; then
    # a tfenv shim with no version selected is the host's config, so the caller fixes it
    if is_terraform_path_a_tfenv_shim; then
      echo "   └─ blocked: tfenv has no terraform selected"
      echo ""
      echo "🐈 belay that..."
      echo ""
      echo "✋ ConstraintError: the terraform on PATH is a tfenv shim with no version to run (its error is above); the root's required_version is $TF_PIN_LABEL"
      echo "   ├─ pin: $TF_PIN_LABEL ($TF_PIN_PATHS_LABEL)"
      echo "   └─ fix: tfenv install a version that admits $TF_PIN_LABEL, then tfenv use it (or name it in .terraform-version)"
      exit 2
    fi
    halt_terraform_read \
      reason='terraform version failed' \
      error='the terraform on PATH failed to report its version (its error is above)' \
      fix='repair the terraform on PATH (try: terraform version), then retry'
  fi
  TF_VERDICT="$(get_one_terraform_pin_verdict found="$TF_FOUND" "${TF_PIN_ARGS[@]}")"
  TF_FIX="fix: put a terraform that admits $TF_PIN_LABEL on the PATH (tfenv: check for a stale .terraform-version, then tfenv install)"

  # a pin outside terraform's grammar cannot be judged; say so rather than guess
  if [[ "$TF_VERDICT" == unreadable ]]; then
    echo "   └─ blocked: unreadable terraform pin"
    echo ""
    echo "🐈 belay that..."
    echo ""
    echo "✋ ConstraintError: the root's required_version is outside terraform's grammar"
    echo "   ├─ pin: $TF_PIN_LABEL ($TF_PIN_PATHS_LABEL)"
    echo "   └─ fix: write each clause as <op> <version>, op one of = != > >= < <= ~>"
    exit 2
  fi

  # no terraform on PATH: name the pin and the fix
  if [[ "$TF_VERDICT" == absent ]]; then
    echo "   └─ blocked: no terraform on PATH"
    echo ""
    echo "🐈 belay that..."
    echo ""
    echo "✋ ConstraintError: no terraform on PATH; the root's required_version is $TF_PIN_LABEL"
    echo "   ├─ pin: $TF_PIN_LABEL ($TF_PIN_PATHS_LABEL)"
    echo "   ├─ found: none (no terraform on PATH)"
    echo "   └─ $TF_FIX"
    exit 2
  fi

  # "not admitted", never "below": an upper bound (`~> 1.7`, `< 1.9`) refuses a version above it
  if [[ "$TF_VERDICT" == refused ]]; then
    echo "   └─ blocked: terraform not admitted by the root's pin"
    echo ""
    echo "🐈 belay that..."
    echo ""
    echo "✋ ConstraintError: terraform $TF_FOUND on PATH does not admit the root's required_version $TF_PIN_LABEL"
    echo "   ├─ pin: $TF_PIN_LABEL ($TF_PIN_PATHS_LABEL)"
    echo "   ├─ found: $TF_FOUND (terraform on PATH)"
    echo "   └─ $TF_FIX"
    exit 2
  fi

  echo "   ├─ terraform: $TF_FOUND (admits $TF_PIN_LABEL, from $TF_PIN_FILES_LABEL)"
fi

# ── prod gate ───────────────────────────────────────────────────────────────────────
# only writer subcommands against prod are gated; reads stay open. the read-only
# allowlist passes through; every other subcommand counts as a writer (fail-closed), so
# a new mutation verb cannot slip past ungated.
#
# it runs AFTER every pure read above and BEFORE the credential read and the terraform
# run: the gate spends a grant use, so a belay a pure read can raise (layout, pin) must
# fire first, or a refused run burns a use for naught — the same order deploy.sh keeps.
if [[ "$ENV" == "prod" ]]; then
  TF_CMD="${TERRAFORM_ARGS[0]}"
  TF_READONLY=" plan validate show output fmt init get providers version graph "
  if [[ "$TF_READONLY" != *" $TF_CMD "* ]]; then
    echo "   ├─ check the gate..."
    # _or_belay, not `|| exit $?`: a blocked gate must close THIS tree and state the
    # verdict at column 0, never exit mid-frame and leave the ⛵ tree half-drawn.
    run_sub_bucket_or_belay "   │  " "⛵ provision.terraform" "blocked at the gate" \
      bash "$DEPLOYER_SKILL_DIR/uses._.check.sh" --meter provision.uses --env prod
  fi
fi

# get AWS profile from keyrack
AWS_PROFILE_NAME=$(rhx keyrack get --key AWS_PROFILE --env "$ENV" --owner ehmpath --value || echo "")
if [[ -z "$AWS_PROFILE_NAME" ]]; then
  echo "   └─ halted: absent credentials"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "⛵ provision.terraform"
  echo "   ├─ absent AWS_PROFILE from keyrack for env=$ENV"
  echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env $ENV"
  exit 1
fi

# export credentials from AWS SSO profile
echo "   ├─ export credentials from: $AWS_PROFILE_NAME"
# captured, then eval'd under the same guard as the kin verbs: an `|| echo ""` would hide
# the exit code, and an eval of a failed export would run on with no credentials
if ! AWS_CREDS="$(aws configure export-credentials --profile "$AWS_PROFILE_NAME" --format env)" || ! eval "$AWS_CREDS"; then
  echo "   └─ halted: absent credentials"
  echo ""
  echo "🐈 wet paws..."
  echo ""
  echo "⛵ provision.terraform"
  echo "   ├─ absent credentials from profile $AWS_PROFILE_NAME"
  echo "   └─ hint: rhx keyrack unlock --owner ehmpath --env $ENV"
  exit 1
fi

unset AWS_PROFILE AWS_DEFAULT_PROFILE

# add -auto-approve if --approve was passed
if [[ "$APPROVE" == "true" ]]; then
  TERRAFORM_ARGS+=("-auto-approve")
fi

# run terraform in a treestruct sub.bucket, under the tree's closing item.
#
# it carried a forward-contract exemption — output a caller greps, hence left at column
# 0. that claim went unverified until it was checked, and it is false: NO caller reads
# this skill's stdout. the org-wide search found not one workflow, command, or consumer
# that pipes it, and the one schema-adjacent workflow that does grep a plan log
# (.sql-schema-control.yml) runs its tool directly instead. an exemption with no consumer
# protects nothing, and costs the delineation the frame exists to give
# (rule.require.nest-subskill-output-in-buckets, `.verify the contract`).
#
# `|| exit $?` is mandatory: the child runs in a pipe, so a bare call would not trip
# set -e and a failed apply would read as a success.
cd "$ENVIRONMENTS_DIR/$ENV_DIR"
echo "   └─ run terraform..."
run_sub_bucket "      " terraform "${TERRAFORM_ARGS[@]}" || exit $?

echo ""
echo "🐈 smooth sailin!"
echo ""
echo "⛵ provision.terraform --env $ENV ${TERRAFORM_ARGS[*]}"
echo "   └─ provisioned"
