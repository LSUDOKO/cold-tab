#!/usr/bin/env bash
# Assemble the static landing page from the repo's brand assets, GIFs and proof screenshots.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist/brand dist/media dist/proof
cp index.html 404.html dist/
cp ../docs/brand/*.svg ../docs/brand/*.png dist/brand/
cp ../docs/media/*.gif dist/media/
cp ../docs/proof/*.jpg dist/proof/
