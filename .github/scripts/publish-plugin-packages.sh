#!/usr/bin/env bash
# Publishes the @kabmo-labs/* packages in release/packages.js to npm.
#
# Publishing is IDEMPOTENT, and that is the whole point of this script rather
# than a bare `bun publish` in the workflow. A run can die between the first
# package and the second (a network blip, a token that expires mid-job, a
# cancelled job), and the retry must finish the job rather than fail on the
# package that already went out. So each package is checked against the registry
# first, and one that is already published at this exact version is skipped.
#
# A version already on npm is never overwritten: npm refuses a republish, and
# republishing would be wrong anyway. To ship a change, bump the version.
#
# A failure STOPS the run rather than moving to the next package. The list is in
# catalog order; `@kabmo-labs/ui` pins the SDK at pack time and the family
# packages pin each other in a cycle, so publishing the rest after a failure
# would put a package on npm whose dependency does not exist there — worse than
# publishing neither.
#
# A published version is VERIFIED against the registry before the run is
# allowed to succeed: npm accepts the upload asynchronously (bun prints "being
# processed" and exits 0) and only minutes later is the version installable —
# see `verify-npm-publish.sh` for the measurements.
#
# usage: publish-plugin-packages.sh <package-dir>...
#   each <package-dir> is relative to the repo root and holds a package.json
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

if [ "$#" -eq 0 ]; then
  echo "usage: publish-plugin-packages.sh <package-dir>..." >&2
  exit 2
fi

published_names=()
published_versions=()

# Which packages are already at this version, asked once.
# `npm view` exits non-zero for a package that does not exist yet, which is the
# expected answer on a first publish — hence the `|| true` rather than a guard.
published_version() {
  local name="$1"
  npm view "$name" version 2>/dev/null || true
}

for dir in "$@"; do
  if [ ! -f "$dir/package.json" ]; then
    echo "::error::$dir has no package.json"
    exit 1
  fi

  name="$(bun -e "console.log((await Bun.file('$dir/package.json').json()).name)")"
  version="$(bun -e "console.log((await Bun.file('$dir/package.json').json()).version)")"

  if [ -z "$name" ] || [ -z "$version" ]; then
    echo "::error::$dir has no name or version"
    exit 1
  fi

  existing="$(published_version "$name")"
  if [ "$existing" = "$version" ]; then
    echo "skip: $name@$version is already on npm"
    continue
  fi

  echo "publishing $name@$version (registry has: ${existing:-<none>})"
  # `npm view` still reports the OLD version while an upload sits in npm's
  # automated review, so a re-run reaches the publish and is refused with a 409
  # that means "npm already has it"; `publish-npm.sh` turns that one refusal
  # into a wait and passes every other failure through. The verification below
  # is what makes the release real.
  if ! bash "$SCRIPT_DIR/publish-npm.sh" "$dir"; then
    echo "::error::failed to publish $name@$version — stopping, later packages depend on it"
    exit 1
  fi
  echo "published $name@$version"
  published_names[${#published_names[@]}]="$name"
  published_versions[${#published_versions[@]}]="$version"
done

for ((i = 0; i < ${#published_names[@]}; i++)); do
  bash "$SCRIPT_DIR/verify-npm-publish.sh" "${published_names[$i]}" "${published_versions[$i]}"
done
