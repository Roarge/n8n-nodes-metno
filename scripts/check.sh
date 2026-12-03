#!/usr/bin/env bash
# Runs every check a change must pass: lint, type check, build and tests.
# Installs dependencies from package-lock.json first when they are missing or out of date.
# Once dependencies are installed, no step needs network access.
# Exits with a non-zero code as soon as any step fails.
set -euo pipefail

cd "$(dirname "$0")/.."

# npm writes node_modules/.package-lock.json on every install. If it is missing, or older than
# package-lock.json, the installed dependencies do not match the lockfile.
if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
	echo "Installing dependencies from package-lock.json"
	npm ci --no-audit --no-fund
fi

npm run check
