#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
out=dist/haptick-blind-c529
mkdir -p "$out"
cp lab/index.html lab/lab.css LICENSE "$out/"
node_modules/.bin/esbuild lab/app.js --bundle --minify --outfile="$out/lab.js"
