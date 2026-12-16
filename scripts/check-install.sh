#!/usr/bin/env bash
set -euo pipefail
archive=$1
expected=$(node -p "require('./package.json').version")
npm install -g --prefix "global install" --ignore-scripts --no-audit --no-fund "$archive"
export PATH="$PWD/global install/bin:$PWD/global install:$PATH"
test "$(mergeproof --version)" = "$expected"
for previous in clean 0.3.0 0.3.1-beta.2 0.3.1-rc.1; do
  dir="$previous install"
  install_local() {
    npm install --prefix "$dir" --ignore-scripts --no-audit --no-fund "$1"
  }
  if [[ "$previous" != clean ]]; then
    install_local "@moeeryani/mergeproof@$previous"
    test "$("$dir/node_modules/.bin/mergeproof" --version)" = "$previous"
  fi
  install_local "$archive"
  test "$("$dir/node_modules/.bin/mergeproof" --version)" = "$expected"
  "$dir/node_modules/.bin/mergeproof" demo --html "$dir/demo.html"
  grep -q 'source-constraint' "$dir/demo.html"
  node scripts/check-install.mjs "$dir"
done
