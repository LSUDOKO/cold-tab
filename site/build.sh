#!/usr/bin/env bash
# Assemble the static landing page from the repo's brand assets, GIFs and proof screenshots.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist/brand dist/media dist/proof dist/video
cp index.html get-started.html journey.html 404.html painting.webp motion.css motion.js dist/
cp ../docs/brand/*.svg ../docs/brand/*.png dist/brand/
mkdir -p dist/brand/illustrations && cp ../docs/brand/illustrations/*.webp dist/brand/illustrations/
cp ../docs/media/*.gif dist/media/
cp ../docs/proof/*.jpg dist/proof/
cp video/* dist/video/
mkdir -p dist/vendor && cp vendor/lenis.min.js dist/vendor/
