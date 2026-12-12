#!/bin/sh
# Generate smaller transfer sizes for narrow displays. Leave the originals intact.
set -eu
cd "$(dirname "$0")/.."
mkdir -p img/compact
for file in img/orelan-relief*.webp img/orelan-temperature*.webp img/orelan-realms.webp img/tour/*.webp; do
  # Flow encodes wind vectors, not colour.
  [ "$file" = img/tour/flow.webp ] && continue
  cwebp -quiet -resize 960 640 -q 84 "$file" -o "img/compact/$(basename "$file")"
done
