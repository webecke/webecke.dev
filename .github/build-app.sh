#!/usr/bin/env bash
# Builds and bundles one app for the deploy, in the sandbox (.github/sandbox.sh), from
# the current checkout. test.yml runs it once per app, each in its own job, after
# `npm ci --ignore-scripts` and the app checks. See "Deploy" in docs/platform-spec.md.
#
#   .github/build-app.sh <slug> <build> <assets> <out>
#
# <build> and <assets> are "true" or "false", from the app checks' plan. In the
# sandbox: the app's `npm run build` (if it has one; when that's "npm run typecheck && …",
# as the template's is, only the rest, since test.yml's test job typechecks the app and
# nothing merges or deploys unless it passes), then `wrangler deploy --dry-run`
# to bundle it. Then, outside it:
#   - every tracked file in the sandbox's copy must be unchanged, so the bundle was made
#     from the files the app checks passed;
#   - the bundle and dist/ must be plain files and folders (no symlinks, which could
#     point at the runner's own files);
#   - only those are copied to <out>, as <out>/bundle/ and <out>/dist/.
set -euo pipefail

if [ $# -ne 4 ]; then
  echo "usage: $0 <slug> <build> <assets> <out>" >&2
  exit 2
fi
slug=$1
build=$2
assets=$3
out=$4
case "$slug" in
  '' | -* | *[!a-z0-9-]*)
    echo "not an app slug: $slug" >&2
    exit 2
    ;;
esac

here=$(cd "$(dirname "$0")" && pwd -P)
fail() {
  echo "::error::apps/$slug: $1" >&2
  exit 1
}

work=$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/sandbox-$slug.XXXXXX")
work=$(cd "$work" && pwd -P)

# The script expands $1 and $2 inside the sandbox, so single quotes.
# shellcheck disable=SC2016
"$here/sandbox.sh" "$work" '
  if [ "$2" = true ]; then
    script=$(node -p "require(process.argv[1]).scripts.build" "./apps/$1/package.json")
    rest=${script#"npm run typecheck && "}
    if [ "$rest" = "$script" ]; then
      npm run build --workspace "apps/$1"
    else
      echo "> $rest (the test job runs the typecheck)"
      npm exec --offline --workspace "apps/$1" -c "$rest"
    fi
  fi
  node node_modules/wrangler/bin/wrangler.js deploy --dry-run --config "apps/$1/wrangler.jsonc" --outdir /work/.app-build/bundle
' "$slug" "$build"

# From here on, $work is untrusted: only read it, never run anything from it.

# No symlinks outside node_modules folders: one could send the checks below to a file
# outside the copy.
links=$(find "$work" -name node_modules -prune -o -type l -print)
[ -z "$links" ] || fail "the build left symlinks: ${links//$work\//}"

changed=()
while IFS= read -r -d '' file; do
  if [ ! -f "$work/$file" ] || ! cmp -s -- "$file" "$work/$file"; then changed+=("$file"); fi
done < <(git ls-files -z)
if [ ${#changed[@]} -gt 0 ]; then
  fail "the build changed files in git, so it isn't what the app checks passed: ${changed[*]}"
fi

# Copies one folder of build output, if it holds only plain files and folders.
collect() {
  local from=$work/$1 to=$out/$2
  [ -d "$from" ] && [ ! -L "$from" ] || fail "the build didn't make $1"
  local odd
  odd=$(find "$from" ! -type f ! -type d -print)
  [ -z "$odd" ] || fail "$1 may only hold plain files and folders: ${odd//$work\//}"
  cp -R "$from" "$to"
}

rm -rf "$out"
mkdir -p "$out"
collect .app-build/bundle bundle
[ -f "$out/bundle/index.js" ] || fail "the bundle has no index.js"
if [ "$assets" = true ]; then collect "apps/$slug/dist" dist; fi

rm -rf "$work"
echo "apps/$slug: built, bundled and checked; output in $out"
