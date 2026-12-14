#!/usr/bin/env bash
# Waits until one exact package version is INSTALLABLE from the public registry.
#
# npm accepts a publish asynchronously: bun prints "your package is being
# processed and may take a few minutes to become available" and exits 0 while the
# registry still answers 404 for the version. Measured on this repository: kabmo
# 0.69.0 was reported published at 13:10:34 and resolved at 13:20:47 (10m13s),
# and v0.70.0 was reported `+ @kabmo-labs/kabmo@0.70.0` while the registry
# answered 404 for it 40 minutes later. A publish job that trusts the upload's
# exit code therefore goes green for a release nobody can `bun add -g`.
#
# npm confirms the cause (npm/cli#9889): new versions of public packages are held
# for a short automated review before they appear, and a second publish of the
# same version is refused with `409 Cannot publish over previously staged
# version` — so a re-run must WAIT here, not fail or bump the version.
#
# `--check` answers "is it there right now" without waiting (exit 0 = yes,
# 1 = no), which is what makes a re-run of a cut-off publish idempotent instead
# of failing on npm's "cannot publish over the previously published version".
#
# env: NPM_REGISTRY   registry base URL. Defaulted and never set by a workflow;
#                     it exists so the tests can point this at a stub registry.
# usage:
#   verify-npm-publish.sh <name> <version> [attempts] [interval-seconds]
#   verify-npm-publish.sh --check <name> <version>
set -euo pipefail

REGISTRY="${NPM_REGISTRY:-https://registry.npmjs.org}"
REGISTRY="${REGISTRY%/}"

usage() {
  echo "usage: verify-npm-publish.sh [--check] <name> <version> [attempts] [interval-seconds]" >&2
  exit 2
}

if [ "$#" -lt 2 ]; then usage; fi

check_only=""
if [ "$1" = "--check" ]; then
  check_only=1
  shift
fi

name="${1:-}"
version="${2:-}"
# 60 minutes: npm's own guidance is that a version is live within the review,
# and that a version still missing an hour later needs npm support (npm/cli#9889).
attempts="120"
interval="30"
if [ -z "$check_only" ]; then
  if [ "$#" -ge 3 ]; then attempts="$3"; fi
  if [ "$#" -ge 4 ]; then interval="$4"; fi
fi
if [ -z "$name" ] || [ -z "$version" ]; then usage; fi

# `@scope/name` -> `@scope%2Fname`, the form the registry's version endpoint
# takes. Only the first slash is a scope separator; an unscoped name has none.
encoded="${name/\//%2F}"

# One attempt returns 0 when the version endpoint answers 2xx. A unique query
# string keeps a CDN's cached 404 for the same URL from answering for a version
# that has since been finalized.
resolves() {
  curl -fs --max-time 20 --connect-timeout 5 -o /dev/null \
    "${REGISTRY}/${encoded}/${version}?probe=${RANDOM}${1:-0}"
}

if [ -n "$check_only" ]; then
  if resolves 0; then
    exit 0
  fi
  exit 1
fi

echo "waiting for $name@$version on $REGISTRY (up to $((attempts * interval))s)"
for ((attempt = 1; attempt <= attempts; attempt++)); do
  if resolves "$attempt"; then
    echo "$name@$version is installable from $REGISTRY"
    exit 0
  fi
  if [ "$attempt" -lt "$attempts" ]; then
    sleep "$interval"
  fi
done

echo "::error::$name@$version did not resolve on $REGISTRY after $((attempts * interval))s."
echo "::error::npm accepted the upload but its automated review never finalized the version. Do NOT publish the same version again (npm answers 409); check the package's Versions tab on npmjs.com, and contact npm support if it is still missing an hour later (npm/cli#9889)."
exit 1
