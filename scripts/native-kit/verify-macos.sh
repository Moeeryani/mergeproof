#!/bin/sh
set -eu
cd "$(dirname "$0")"
exec node ./verify.mjs darwin
