#!/usr/bin/env bash
# `bun publish`, with npm's automated-review conflict treated as what it is.
#
# npm holds every new version of a public package for a short automated review.
# Until the review finishes the version is NOT public while npm already HAS it,
# so any second upload of the same version is refused:
#
#   409 Conflict — Cannot publish over previously staged version "x.y.z".
#
# That refusal must not fail a re-run — the publish steps verify the version
# against the registry afterwards, and that wait is what makes the release
# real. Every other failure is the upload's own and is returned unchanged.
# npm documents the behaviour in npm/cli#9889: do not bump the version, wait.
#
# usage: publish-npm.sh [package-dir]   (default: the current directory)
set -euo pipefail

dir="${1:-.}"

set +e
output="$(cd "$dir" && bun publish 2>&1)"
status=$?
set -e

printf '%s\n' "$output"

if [ "$status" -eq 0 ]; then
  exit 0
fi

if printf '%s' "$output" | grep -q 'Cannot publish over previously staged version'; then
  echo "::warning::npm already holds this version for review; waiting for it to go live"
  exit 0
fi

exit "$status"
