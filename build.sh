#!/bin/sh
set -eu
cd "$(dirname "$0")"
node server.js --build
printf '\nZIP created at dist/six-agent-software-studio.zip\n'
