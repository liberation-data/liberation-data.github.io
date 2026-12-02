#!/bin/sh
# Cuts a video into the HLS stream a blog post's `stream:` video block plays: 1080p and 720p at 30 frames a second, in
# segments of 4 seconds, with a playlist, index.m3u8, that names both. About 25 MB a minute in all.
#   scripts/stream.sh ~/Downloads/talk.mp4 src/content/blog/my-post/video
# It re-encodes, so it takes a few minutes of every core.
# Made in a folder of its own, then moved, so a half-made stream is never left in the post.
set -eu
if [ $# -ne 2 ] || [ ! -f "$1" ]; then echo "usage: scripts/stream.sh <video> <post folder>/<stream folder>" >&2; exit 2; fi
src=$1
out=${2%/}
part=$out.part
rm -rf "$part"
# A failed or interrupted run leaves no .part folder in the post, to be committed by mistake.
trap 'rm -rf "$part"' EXIT
trap 'exit 130' INT TERM
mkdir -p "$part"
ffmpeg -v error -stats -y -i "$src" \
  -filter_complex "[0:v]fps=30,split=2[a][b];[a]scale=1920:1080:flags=lanczos[v0];[b]scale=1280:720:flags=lanczos[v1]" \
  -map "[v0]" -map 0:a -map "[v1]" -map 0:a \
  -c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -g 60 -keyint_min 60 -sc_threshold 0 \
  -crf:v:0 22 -maxrate:v:0 3500k -bufsize:v:0 7000k \
  -crf:v:1 23 -maxrate:v:1 1800k -bufsize:v:1 3600k \
  -c:a aac -b:a 128k -ac 2 \
  -f hls -hls_time 4 -hls_playlist_type vod -hls_segment_type fmp4 \
  -hls_fmp4_init_filename init.mp4 -hls_segment_filename "$part/%v/%03d.m4s" \
  -master_pl_name index.m3u8 -var_stream_map "v:0,a:0,name:1080 v:1,a:1,name:720" "$part/%v/index.m3u8"
rm -rf "$out"
mv "$part" "$out"
du -sh "$out"
