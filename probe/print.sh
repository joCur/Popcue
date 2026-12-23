# Prints pictures into the log, which is the only place they can be read from.
find "$1" -name '*.png' | sort | while read -r file; do
  if command -v sips > /dev/null; then
    sips -Z 700 -s format jpeg -s formatOptions 55 "$file" --out /tmp/shot.jpg > /dev/null
  else
    convert "$file" -resize 700x700 -quality 55 /tmp/shot.jpg
  fi
  echo "PICTURE $(basename "$file") $(base64 < /tmp/shot.jpg | tr -d '\n')"
done
