#!/usr/bin/env bash
######################################################################
# .what = the terraform root-pin operations `provision.terraform` sources
#
# .why  = a root pins its terraform in `required_version`. terraform judges that pin
#         itself, but only once it runs — on a stale host, deep inside init, after the
#         credentials are exported. the verb judges it first, so a host whose PATH
#         terraform the root refuses stops before any state is touched.
#
# operations:
#   get_terraform_root_constraints <dir>               # each required_version, one per line
#   get_terraform_root_constraint_files <dir>          # each .tf file that declares one
#   get_terraform_path_version                         # the PATH terraform's version, or empty
#   is_terraform_version_admitted <version> <c>...     # 0 admits · 1 refuses · 2 unreadable
#
# guarantee:
#   - pure reads; no terraform run beyond `terraform version`
#   - the grammar is terraform's: =, !=, >, >=, <, <=, ~>, a bare version, comma-joined
#     clauses, and every declaration must hold
######################################################################

# .what = every `required_version` string declared across a root's `.tf` files
# .why  = a root may split its `terraform {}` block across files; terraform requires all
get_terraform_root_constraints() {
  local dir="$1"
  local tf
  for tf in "$dir"/*.tf; do
    [[ -f "$tf" ]] || continue
    sed -nE 's/^[[:space:]]*required_version[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' "$tf"
  done
}

# .what = the files that declare a `required_version`, relative to the root dir
# .why  = the belay names where the pin lives, so the crew can read or fix it
get_terraform_root_constraint_files() {
  local dir="$1"
  local tf
  for tf in "$dir"/*.tf; do
    [[ -f "$tf" ]] || continue
    grep -qE '^[[:space:]]*required_version[[:space:]]*=' "$tf" && basename "$tf"
  done
  return 0
}

# .what = the version of the terraform on PATH, or empty when none is there
# .why  = the plain `terraform version` first line (`Terraform v1.9.8`) is printed by every
#         terraform; `-json` is not — it arrived in 0.13, so a stale host older than that
#         would read as absent. stderr is left visible: a terraform that errors says why
get_terraform_path_version() {
  command -v terraform >/dev/null || return 0
  terraform version | sed -nE 's/^Terraform v([0-9][^[:space:]]*).*/\1/p' | head -n 1
}

# .what = a version as three numeric segments; absent segments read 0, a prerelease is cut
# .why  = terraform orders versions by major.minor.patch; a short pin (`1.7`) compares as 1.7.0
get_terraform_version_triple() {
  local version="${1#v}"
  version="${version%%-*}"
  local major minor patch
  IFS=. read -r major minor patch _ <<< "$version"
  echo "${major:-0} ${minor:-0} ${patch:-0}"
}

# .what = the order of two versions; echoes -1 (first is lower), 0 (equal), or 1 (higher)
# .why  = every clause operator reads off one order, so each operator is one comparison
get_terraform_version_order() {
  local a b
  read -ra a <<< "$(get_terraform_version_triple "$1")"
  read -ra b <<< "$(get_terraform_version_triple "$2")"
  local i
  for i in 0 1 2; do
    (( 10#${a[i]} < 10#${b[i]} )) && { echo -1; return; }
    (( 10#${a[i]} > 10#${b[i]} )) && { echo 1; return; }
  done
  echo 0
}

# .what = the exclusive upper bound of a `~>` clause
# .why  = `~> 1.7` admits up to 2.0; `~> 1.7.3` admits up to 1.8.0: the second-to-last
#         segment the clause names is bumped, and those after it reset
get_terraform_pessimistic_ceiling() {
  local bound="${1#v}"
  bound="${bound%%-*}"
  local segments
  IFS=. read -ra segments <<< "$bound"
  local count="${#segments[@]}"
  if (( count == 1 )); then
    echo "$(( 10#${segments[0]} + 1 )).0.0"
    return
  fi
  local bump_at=$(( count - 2 ))
  local out=() i
  for (( i = 0; i < 3; i++ )); do
    if (( i < bump_at )); then out+=("${segments[i]:-0}")
    elif (( i == bump_at )); then out+=("$(( 10#${segments[i]} + 1 ))")
    else out+=("0")
    fi
  done
  local IFS=.
  echo "${out[*]}"
}

# .what = whether one clause (`>= 1.7`, `~> 1.7.3`, `1.7.5`) admits a version
# .why  = a pin is a comma-joined list of clauses; each is judged alone, then all must hold
# .return = 0 admits · 1 refuses · 2 the clause is outside terraform's grammar
is_terraform_version_admitted_by_clause() {
  local version="$1" clause="$2"
  local pattern='^[[:space:]]*(~>|>=|<=|!=|=|>|<)?[[:space:]]*v?([0-9]+(\.[0-9]+){0,2}(-[0-9A-Za-z.]+)?)[[:space:]]*$'
  [[ "$clause" =~ $pattern ]] || return 2
  local op="${BASH_REMATCH[1]:-=}" bound="${BASH_REMATCH[2]}"
  local cmp
  cmp="$(get_terraform_version_order "$version" "$bound")"
  case "$op" in
    "=") [[ "$cmp" == 0 ]] ;;
    "!=") [[ "$cmp" != 0 ]] ;;
    ">") [[ "$cmp" == 1 ]] ;;
    ">=") [[ "$cmp" != -1 ]] ;;
    "<") [[ "$cmp" == -1 ]] ;;
    "<=") [[ "$cmp" != 1 ]] ;;
    "~>")
      [[ "$cmp" != -1 ]] || return 1
      [[ "$(get_terraform_version_order "$version" "$(get_terraform_pessimistic_ceiling "$bound")")" == -1 ]]
      ;;
  esac
}

# .what = whether a version satisfies every given constraint string
# .why  = terraform itself requires every `required_version` of a root to hold; an unreadable
#         clause wins over a refusal, so the belay names the grammar fault, not a false verdict
# .return = 0 admits · 1 refuses · 2 a clause is outside terraform's grammar
is_terraform_version_admitted() {
  local version="$1"
  shift
  local constraint clause verdict refused=false
  for constraint in "$@"; do
    IFS=',' read -ra clauses <<< "$constraint"
    for clause in "${clauses[@]}"; do
      verdict=0
      is_terraform_version_admitted_by_clause "$version" "$clause" || verdict=$?
      (( verdict == 2 )) && return 2
      (( verdict == 1 )) && refused=true
    done
  done
  [[ "$refused" == false ]]
}
