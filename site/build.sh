#!/usr/bin/env bash
# Assemble the static landing page from the repo's brand assets, GIFs and proof screenshots.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist && mkdir -p dist/brand dist/media dist/proof dist/video
cp index.html install.html get-started.html try.html try-shim.js journey.html privacy.html 404.html motion.css motion.js dist/
cp ../docs/brand/*.png dist/brand/
# photoreal 3D renders (black backgrounds); tolerate the folder being empty while they are generated
mkdir -p dist/brand/3d
if compgen -G "../docs/brand/3d/*.webp" >/dev/null; then cp ../docs/brand/3d/*.webp dist/brand/3d/; fi
cp ../docs/media/*.gif dist/media/
cp ../docs/proof/*.jpg dist/proof/
# pictures and GIFs shown in the Devpost story
mkdir -p dist/devpost && cp ../docs/devpost/*.jpg ../docs/devpost/*.gif dist/devpost/
# try.html runs the app's own engine files, copied unchanged
mkdir -p dist/engine && cp ../src/engine/*.js ../src/core/sample.js dist/engine/
mkdir -p dist/samples
cp ../docs/samples/sample-late-logger.csv dist/samples/
cp video/* dist/video/
cp ../docs/media/cold-tab-judge-demo.mp4 dist/video/
mkdir -p dist/vendor && cp vendor/lenis.min.js dist/vendor/
