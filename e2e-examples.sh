#!/usr/bin/env bash
set -uo pipefail

root="$(cd "$(dirname "$0")" && pwd)"
examples=("$@")
((${#examples[@]})) || examples=(expo android ios-swift)
failed=()

require() {
  command -v "$1" >/dev/null || { echo "missing $1: $2" >&2; return 1; }
}

prepare() {
  case "$1" in
    expo) require pod "brew install cocoapods" ;;
    ios-swift) require xcodegen "brew install xcodegen" ;;
    android)
      [[ -n "${ANDROID_HOME:-}${ANDROID_SDK_ROOT:-}" || -f local.properties ]] ||
        { echo "set ANDROID_HOME or create local.properties with sdk.dir" >&2; return 1; }
      ;;
  esac
}

link_engine() {
  mkdir -p node_modules/@luke-h1
  ln -sfn ../../../.. node_modules/@luke-h1/e2e-engine
}

run_example() {
  cd "$root/examples/$1" &&
    prepare "$1" &&
    bun install &&
    link_engine &&
    bun run test
}

(cd "$root" && bun install) || exit 1

for name in "${examples[@]}"; do
  echo "==> $name"
  if ! (run_example "$name"); then
    failed+=("$name")
  fi
done

if ((${#failed[@]} > 0)); then
  echo "failed: ${failed[*]}" >&2
  exit 1
fi
