#!/bin/sh
# A throwaway copy of a project, for /boardroom:review --probe. It keeps local secrets, API
# keys and real state away from the code it runs. It is NOT a jail: that code can still reach
# the network and any file you can.
#   probe.sh new <project>          print the path of a new copy; the code is in <copy>/project
#   probe.sh run <copy> <command…>  run in the copy, with an emptied environment
#   probe.sh clean <copy>           delete it
set -eu
die() { echo "probe.sh: $*" >&2; exit 2; }
ours() { # only ever touch a folder `new` made
  case "${1##*/}" in
    boardroom-probe.*) [ ! -f "$1/.made-by-probe" ] || return 0 ;;
  esac
  die "not a copy made by 'new': $1"
}
[ $# -ge 2 ] || die "usage: new <project> | run <copy> <command…> | clean <copy>"
action=$1 target=${2%/}
shift 2

case "$action" in
new)
  src=$(git -C "$target" rev-parse --show-toplevel 2>/dev/null) || die "no git repository, so no probes"
  git -C "$src" rev-parse -q --verify HEAD >/dev/null || die "no commit yet, so no probes"
  dir=$(mktemp -d "${TMPDIR:-/tmp}/boardroom-probe.XXXXXX")
  : > "$dir/.made-by-probe"
  mkdir "$dir/home"
  GIT_LFS_SKIP_SMUDGE=1 git clone -q --shared "$src" "$dir/project"
  cd "$dir/project"
  rm -rf .git # no history, no remote to push to
  # Uncommitted edits to tracked files come along; untracked files stay behind on purpose.
  git -C "$src" -c core.quotePath=false -c core.safecrlf=false diff --name-only HEAD | while IFS= read -r f; do
    if [ -f "$src/$f" ]; then mkdir -p "$(dirname "./$f")" && cp -P "$src/$f" "./$f"; else rm -rf "./$f"; fi
  done
  find . -type f \( -name '.env*' ! -name '.env.example' -o -name '*.pem' -o -name '*.key' \) -exec rm -f {} +
  cd "$dir"
  (pwd -W) 2>/dev/null || pwd # Git Bash: a path Windows tools can open too
  ;;
run)
  ours "$target"
  [ $# -gt 0 ] || die "run what?"
  dir=$(cd "$target" && pwd) home=$dir/home
  pybase=${APPDATA:+$APPDATA/Python} # packages the user installed for themselves
  cd "$dir/project"
  for v in SYSTEMROOT WINDIR COMSPEC PATHEXT LANG; do
    eval "val=\${$v:-}"
    [ -z "$val" ] || set -- "$v=$val" "$@"
  done
  exec env -i PATH="$PATH" HOME="$home" USERPROFILE="$home" APPDATA="$home" LOCALAPPDATA="$home" \
    TMPDIR="$home" TEMP="$home" TMP="$home" PYTHONUSERBASE="${pybase:-$HOME/.local}" "$@"
  ;;
clean)
  ours "$target"
  rm -rf "$target"
  ;;
*) die "unknown action: $action" ;;
esac
