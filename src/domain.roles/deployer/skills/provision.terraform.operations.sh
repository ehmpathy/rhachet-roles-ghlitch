#!/usr/bin/env bash
######################################################################
# .what = the terraform root-pin operations `provision.terraform` sources
#
# .why  = a root pins its terraform in `required_version`. terraform judges that pin
#         itself, but only once it runs — on a stale host, deep inside init, after the
#         credentials are exported. the verb judges it first, so a host whose PATH
#         terraform the root refuses stops before any state is touched.
#
# .note = one sourced library, the repo's paved shape for a skill's operations
#         (uses._.operations.sh beside the uses skills): each operation stays small and
#         named, and the skill sources one file rather than eight
#
# operations (every one reads named args, `key=value`):
#   get_all_terraform_root_constraints dir=<root>          # each required_version, one per line
#   get_all_terraform_root_constraint_files dir=<root>     # each .tf file that declares one
#   get_all_terraform_root_json_pin_files dir=<root>       # each .tf.json file that names one
#   get_one_terraform_path_version                         # the PATH terraform's version, or empty
#   is_terraform_path_a_tfenv_shim                         # 0 when the PATH terraform is tfenv's shim
#   get_one_terraform_pin_verdict found=<v> pin=<c>...     # admitted · refused · unreadable · absent
#   as_terraform_pin_label pin=<c>...                      # `>= 1.5; >= 1.7`
#   as_terraform_pin_paths_label root=<r> file=<f>...       # `<r>/<f>, ...`
#   as_terraform_pin_files_label file=<f>...               # `versions.tf, main.tf`
#   is_terraform_version_admitted version=<v> pin=<c>...   # 0 admits · 1 refuses · 2 unreadable
#
# guarantee:
#   - pure reads; no terraform run beyond `terraform version`
#   - a read that faults returns non-zero, so the caller halts; a fault never reads as
#     "no pin" or "no terraform"
#   - the grammar is terraform's: =, !=, >, >=, <, <=, ~>, a bare version, comma-joined
#     clauses, and every declaration must hold
#
# known bound:
#   - the hcl read is line-wise: a `required_version` line inside a multi-line `/* */`
#     block comment reads as a live pin. that errs toward a stricter check, never an
#     unpinned run; a json pin (`.tf.json`) is listed so the caller refuses it
######################################################################

# .what = every `required_version` string declared across a root's `.tf` files
# .why  = a root may split its `terraform {}` block across files; terraform requires all
# .return = 1 when a `.tf` file cannot be read, so the caller halts rather than run bare
get_all_terraform_root_constraints() {
  local dir='' arg tf
  for arg in "$@"; do
    case "$arg" in
      dir=*) dir="${arg#dir=}" ;;
    esac
  done
  for tf in "$dir"/*.tf; do
    # skip only the unmatched glob; a broken link or odd entry is read, so it faults loud
    [[ -e "$tf" || -L "$tf" ]] || continue
    # the pin may open its line or follow a `{` on one (`terraform { required_version = … }`);
    # a line whose text before it holds `#` or `/` is a comment, so it is no pin
    sed -nE 's/^([^#/]*[{[:space:]])?required_version[[:space:]]*=[[:space:]]*"([^"]*)".*/\2/p' "$tf" || return 1
  done
}

# .what = the files that declare a `required_version`, relative to the root dir
# .why  = the belay names where the pin lives, so the crew can read or fix it
# .return = 1 when a `.tf` file cannot be read (grep exits 2), never a silent skip
get_all_terraform_root_constraint_files() {
  local dir='' arg tf found
  for arg in "$@"; do
    case "$arg" in
      dir=*) dir="${arg#dir=}" ;;
    esac
  done
  for tf in "$dir"/*.tf; do
    # skip only the unmatched glob; a broken link or odd entry is read, so it faults loud
    [[ -e "$tf" || -L "$tf" ]] || continue
    found=0
    # the same line shape the pin read accepts, minus the literal: a file listed here that
    # yields no pin holds a pin the check cannot parse, and the caller belays on it
    grep -qE '^([^#/]*[{[:space:]])?required_version[[:space:]]*=' "$tf" || found=$?
    (( found == 2 )) && return 1
    (( found == 0 )) && basename "$tf"
  done
  return 0
}

# .what = the `.tf.json` files of a root that name `required_version`, relative to the root
# .why  = terraform reads json config too, but the pin read here parses only hcl; a json pin
#         left unread would let the verb run unpinned, so the caller refuses it instead
# .return = 1 when a `.tf.json` file cannot be read (grep exits 2), never a silent skip
get_all_terraform_root_json_pin_files() {
  local dir='' arg tf found
  for arg in "$@"; do
    case "$arg" in
      dir=*) dir="${arg#dir=}" ;;
    esac
  done
  for tf in "$dir"/*.tf.json; do
    # skip only the unmatched glob; a broken link or odd entry is read, so it faults loud
    [[ -e "$tf" || -L "$tf" ]] || continue
    found=0
    grep -q '"required_version"' "$tf" || found=$?
    (( found == 2 )) && return 1
    (( found == 0 )) && basename "$tf"
  done
  return 0
}

# .what = the version of the terraform on PATH, or empty when none is there
# .why  = the plain `terraform version` first line (`Terraform v1.9.8`) is printed by every
#         terraform; `-json` is not — it arrived in 0.13, so a stale host older than that
#         would read as absent. stderr is left visible: a terraform that errors says why
# .return = 1 when terraform is on PATH but its `version` fails, or says no version this
#           can read; either way the caller halts, since a present terraform never reads as none
get_one_terraform_path_version() {
  command -v terraform >/dev/null || return 0
  local said found
  said="$(terraform version)" || return 1
  found="$(echo "$said" | sed -nE 's/^Terraform v([0-9][^[:space:]]*).*/\1/p' | head -n 1)"
  if [[ -z "$found" ]]; then
    echo "terraform version said no 'Terraform v<version>' line; it said: $(echo "$said" | head -n 1)" >&2
    return 1
  fi
  echo "$found"
}

# .what = whether the terraform on PATH is a tfenv shim
# .why  = a shim whose `version` fails has no terraform selected: the host's config to fix
#         (`tfenv install`), not a broken binary. the shim is known by its place, never by
#         its error text: tfenv installs `terraform` beside its own `tfenv` executable
# .return = 0 for a tfenv shim, 1 otherwise (or no terraform on PATH)
is_terraform_path_a_tfenv_shim() {
  local found
  found="$(command -v terraform)" || return 1
  [[ -x "$(dirname "$found")/tfenv" ]]
}

# .what = a version as three numeric segments; absent segments read 0, a prerelease is cut
# .why  = terraform orders versions by major.minor.patch; a short pin (`1.7`) compares as 1.7.0
# reads named args: version=<the version>
as_terraform_version_triple() {
  local version='' arg
  for arg in "$@"; do
    case "$arg" in
      version=*) version="${arg#version=}" ;;
    esac
  done
  version="${version#v}"
  version="${version%%-*}"
  local major minor patch
  IFS=. read -r major minor patch _ <<< "$version"
  echo "${major:-0} ${minor:-0} ${patch:-0}"
}

# .what = the order of two versions; echoes -1 (left is lower), 0 (equal), or 1 (higher)
# .why  = every clause operator reads off one order, so each operator is one comparison
# reads named args: left=<a version> right=<a version>
get_one_terraform_version_order() {
  local left='' right='' arg
  for arg in "$@"; do
    case "$arg" in
      left=*) left="${arg#left=}" ;;
      right=*) right="${arg#right=}" ;;
    esac
  done
  local a b i
  read -ra a <<< "$(as_terraform_version_triple version="$left")"
  read -ra b <<< "$(as_terraform_version_triple version="$right")"
  for i in 0 1 2; do
    (( 10#${a[i]} < 10#${b[i]} )) && { echo -1; return; }
    (( 10#${a[i]} > 10#${b[i]} )) && { echo 1; return; }
  done
  echo 0
}

# .what = the exclusive upper bound of a `~>` clause
# .why  = `~> 1.7` admits up to 2.0; `~> 1.7.3` admits up to 1.8.0: the second-to-last
#         segment the clause names is bumped, and those after it reset
# reads named args: bound=<the version the clause names>
get_one_terraform_pessimistic_ceiling() {
  local bound='' arg
  for arg in "$@"; do
    case "$arg" in
      bound=*) bound="${arg#bound=}" ;;
    esac
  done
  bound="${bound#v}"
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
    if (( i < bump_at )); then out+=("${segments[i]:-0}"); continue; fi
    if (( i == bump_at )); then out+=("$(( 10#${segments[i]} + 1 ))"); continue; fi
    out+=("0")
  done
  local IFS=.
  echo "${out[*]}"
}

# .what = whether one clause (`>= 1.7`, `~> 1.7.3`, `1.7.5`) admits a version
# .why  = a pin is a comma-joined list of clauses; each is judged alone, then all must hold
# .return = 0 admits · 1 refuses · 2 the clause is outside terraform's grammar
# reads named args: version=<the host version> clause=<one clause>
is_terraform_version_admitted_by_clause() {
  local version='' clause='' arg
  for arg in "$@"; do
    case "$arg" in
      version=*) version="${arg#version=}" ;;
      clause=*) clause="${arg#clause=}" ;;
    esac
  done
  local pattern='^[[:space:]]*(~>|>=|<=|!=|=|>|<)?[[:space:]]*v?([0-9]+(\.[0-9]+){0,2}(-[0-9A-Za-z.]+)?)[[:space:]]*$'
  [[ "$clause" =~ $pattern ]] || return 2
  local op="${BASH_REMATCH[1]:-=}" bound="${BASH_REMATCH[2]}"

  # terraform's own rule: a prerelease host is admitted only by a clause that names a
  # prerelease of the same core, so `>= 1.8.0` refuses 1.8.0-rc1 and `= 1.8.0-rc1` admits it
  local version_bare="${version#v}"
  if [[ "$version_bare" == *-* ]]; then
    [[ "$bound" == *-* ]] || return 1
    [[ "$(get_one_terraform_version_order left="$version" right="$bound")" == 0 ]] || return 1
    if [[ "$op" == "=" ]]; then [[ "$version_bare" == "$bound" ]]; return; fi
    if [[ "$op" == "!=" ]]; then [[ "$version_bare" != "$bound" ]]; return; fi
  fi

  local cmp
  cmp="$(get_one_terraform_version_order left="$version" right="$bound")"
  case "$op" in
    "=") [[ "$cmp" == 0 ]] ;;
    "!=") [[ "$cmp" != 0 ]] ;;
    ">") [[ "$cmp" == 1 ]] ;;
    ">=") [[ "$cmp" != -1 ]] ;;
    "<") [[ "$cmp" == -1 ]] ;;
    "<=") [[ "$cmp" != 1 ]] ;;
    "~>")
      [[ "$cmp" != -1 ]] || return 1
      [[ "$(get_one_terraform_version_order left="$version" right="$(get_one_terraform_pessimistic_ceiling bound="$bound")")" == -1 ]]
      ;;
  esac
}

# .what = whether a version satisfies every given pin
# .why  = terraform itself requires every `required_version` of a root to hold; an unreadable
#         clause wins over a refusal, so the belay names the grammar fault, not a false verdict
# .return = 0 admits · 1 refuses · 2 a clause is outside terraform's grammar
# reads named args: version=<the host version> pin=<one required_version, repeatable>
is_terraform_version_admitted() {
  local version='' pins=() arg
  for arg in "$@"; do
    case "$arg" in
      version=*) version="${arg#version=}" ;;
      pin=*) pins+=("${arg#pin=}") ;;
    esac
  done
  local pin clauses clause verdict refused=false
  for pin in "${pins[@]}"; do
    IFS=',' read -ra clauses <<< "$pin"
    for clause in "${clauses[@]}"; do
      verdict=0
      is_terraform_version_admitted_by_clause version="$version" clause="$clause" || verdict=$?
      (( verdict == 2 )) && return 2
      (( verdict == 1 )) && refused=true
    done
  done
  [[ "$refused" == false ]]
}

# .what = the verdict of the root's pins on the PATH terraform, as one word
# .why  = the skill branches its render on the verdict; a word reads at the call site where
#         an exit code would need a key
# .return = echoes `admitted`, `refused`, `unreadable` (a clause outside the grammar), or
#         `absent` (no terraform on PATH)
# reads named args: found=<the PATH version, or empty> pin=<one required_version, repeatable>
get_one_terraform_pin_verdict() {
  local found='' pins=() arg
  for arg in "$@"; do
    case "$arg" in
      found=*) found="${arg#found=}" ;;
      pin=*) pins+=("pin=${arg#pin=}") ;;
    esac
  done
  local code=0
  is_terraform_version_admitted version="${found:-0.0.0}" "${pins[@]}" || code=$?
  # an unreadable pin is named first: with no terraform on PATH, a grammar fault is still
  # the one fix the crew must make before any install would help
  (( code == 2 )) && { echo unreadable; return; }
  [[ -z "$found" ]] && { echo absent; return; }
  (( code == 1 )) && { echo refused; return; }
  echo admitted
}

# .what = the root's pins as one label, joined by `; ` (`>= 1.5; >= 1.7`)
# reads named args: pin=<one required_version, repeatable>
as_terraform_pin_label() {
  local pins=() arg
  for arg in "$@"; do
    case "$arg" in
      pin=*) pins+=("${arg#pin=}") ;;
    esac
  done
  local IFS=';'
  echo "${pins[*]}" | sed 's/;/; /g'
}

# .what = the files that declare a pin, as one label (`versions.tf, main.tf`)
# reads named args: file=<a file name, repeatable>
as_terraform_pin_files_label() {
  local files=() arg
  for arg in "$@"; do
    case "$arg" in
      file=*) files+=("${arg#file=}") ;;
    esac
  done
  local IFS=','
  echo "${files[*]}" | sed 's/,/, /g'
}

# .what = the repo-relative path of each file that declares a pin, as one label
# .why  = the belay names where to read or fix the pin, from the repo root a crew stands in
# .note = the layout is the caller's to know; this library takes the root path as given
# reads named args: root=<the root's repo-relative path> file=<a file name, repeatable>
as_terraform_pin_paths_label() {
  local root='' paths=() arg
  for arg in "$@"; do
    case "$arg" in
      root=*) root="${arg#root=}" ;;
    esac
  done
  for arg in "$@"; do
    case "$arg" in
      file=*) paths+=("file=$root/${arg#file=}") ;;
    esac
  done
  as_terraform_pin_files_label "${paths[@]}"
}
