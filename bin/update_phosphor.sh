#!/bin/bash
set -e

# Target directory
BASE_DIR="assets/vendor/phosphor"

echo "Rebuilding and updating Phosphor Icons Local Cache..."

# Map of weights and their corresponding font file names
declare -A FONT_NAMES=(
  ["regular"]="Phosphor"
  ["thin"]="Phosphor-Thin"
  ["light"]="Phosphor-Light"
  ["bold"]="Phosphor-Bold"
  ["fill"]="Phosphor-Fill"
  ["duotone"]="Phosphor-Duotone"
)

for weight in regular thin light bold fill duotone; do
  echo "Processing weight: $weight..."
  
  # Ensure the subdirectory exists
  mkdir -p "$BASE_DIR/$weight"
  
  FONT_NAME="${FONT_NAMES[$weight]}"
  
  # 1. Download style.css
  echo "  Downloading style.css..."
  curl -s -o "$BASE_DIR/$weight/style.css" "https://unpkg.com/@phosphor-icons/web@2.1.1/src/$weight/style.css"
  
  # 2. Download correct woff2 font file
  echo "  Downloading $FONT_NAME.woff2..."
  curl -s -fo "$BASE_DIR/$weight/$FONT_NAME.woff2" "https://unpkg.com/@phosphor-icons/web@2.1.1/src/$weight/$FONT_NAME.woff2"
  
  # 3. Optimize style.css to ONLY use woff2
  echo "  Optimizing style.css for local offline woff2 delivery..."
  # Clean up src url to only have woff2 format to prevent 404s for .woff, .ttf, .svg
  # We will rewrite the src attribute path in the first match block (font-face)
  # to: src: url("./FONT_NAME.woff2") format("woff2");
  # Using python script to cleanly rewrite the font-face block of style.css
  python3 -c "
import re
path = '$BASE_DIR/$weight/style.css'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

# Replace any src: ... block in @font-face with just the woff2 file
pattern = r'(src\s*:\s*)[^;]+(;)'
modified = re.sub(pattern, r'\1url(\"./$FONT_NAME.woff2\") format(\"woff2\")\2', content, count=1)

with open(path, 'w', encoding='utf-8') as f:
    f.write(modified)
"
  
  echo "  $weight optimization complete."
done

echo "Deleting temporary script..."
rm -- "$0"

echo "All Phosphor Icons have been successfully restored and optimized!"
