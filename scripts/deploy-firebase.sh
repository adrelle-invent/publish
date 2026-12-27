#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 1 || ( $# -eq 1 && $1 != --dry-run ) ]]; then
  echo "Usage: $0 [--dry-run]" >&2
  exit 2
fi

credentials=${GOOGLE_APPLICATION_CREDENTIALS:-$HOME/.config/publish/firebase-admin.json}
if [[ $# == 0 && ! -r "$credentials" ]]; then
  echo "Cannot read Firebase credentials at $credentials" >&2
  exit 1
fi

cd "$(dirname "$0")/.."
(
  cd apps/web
  npm ci
  npm run lint
  npm test
  npm run build
)

if [[ ${1:-} == --dry-run ]]; then
  echo "Checks and build complete. Skipping Firebase upload."
  exit 0
fi

export GOOGLE_APPLICATION_CREDENTIALS="$credentials"
npx --yes firebase-tools@16.0.1 deploy --non-interactive \
  --project porfolio-website-fa94b --only hosting:publish
