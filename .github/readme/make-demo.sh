#!/usr/bin/env bash
# Records .github/readme/demo.gif: a walk through Studio on the invented sample.
#
# Needs agent-browser (npm i -g agent-browser) and ffmpeg. Start the dev server on the
# sample first, from frontend/:
#   VITE_DATA_SOURCE=fixture pnpm exec vite --port 5199 --strictPort
# then run this from the repo root: bash .github/readme/make-demo.sh
# Never record it on real data.
set -euo pipefail
cd "$(dirname "$0")"
URL=${STUDIO_URL:-http://localhost:5199/}
F=$(mktemp -d); n=0
export AGENT_BROWSER_SESSION=studio-demo
ab() { agent-browser "$@" >/dev/null; }
# Waits until a thing is on the screen, by role and name, then presses it once: a second
# press would close what the first one opened.
press() {
  for _ in $(seq 1 60); do
    if agent-browser snapshot -i 2>/dev/null | grep -qF "$1 \"$2"; then
      ab find role "$1" click --name "$2" || true
      return
    fi
    sleep 1
  done
  echo "Not on the screen: $1 \"$2\"" >&2; exit 1
}
# A caption pill over the map, drawn into the page so it uses the app's font.
cap() {
  agent-browser eval "(()=>{let d=document.getElementById('demo-cap');if(!d){d=document.createElement('div');d.id='demo-cap';document.body.appendChild(d)}
  d.style.cssText='position:fixed;left:50%;top:56px;transform:translateX(-50%);z-index:99999;background:#0f1d24;color:#fff;font:500 15px/20px Inter Variable,Inter,sans-serif;padding:9px 16px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.25);white-space:nowrap;pointer-events:none';
  d.innerHTML='<span style=\"display:inline-block;background:#4f6bff;border-radius:999px;padding:0 8px;margin-right:10px;font-weight:600\">$1</span><b>$2</b><span style=\"opacity:.75\"> · $3</span>'})()" >/dev/null
  sleep 0.4; n=$((n+1)); agent-browser screenshot "$F/$(printf %02d $n).png" >/dev/null
  agent-browser eval "document.getElementById('demo-cap')?.remove()" >/dev/null
}
row() { press button "Go to $1 on the map"; sleep 2.5; }
ab set viewport 1440 900
ab open "$URL"
ab eval "localStorage.clear();localStorage.setItem('studio.tour-seen','1')"; ab reload
# The map's own buttons come with the map; then its tiles need a moment.
press button "Zoom in"; press button "Zoom out"; sleep 10
cap "1 Preview" "The traced network" "heavy in a pipeline, thin in none, dotted where something is Unknown"
press button "Calder Valley, 7 sections"; sleep 3
cap "2 Choose" "Pick a pipeline" "what is known about it opens on the right"
press button "Table"; sleep 2
cap "3 Compare" "Every section in a table" "filter, group, search, and type a value in its cell"
row "Harlow to Brecken"
cap "4 Read" "Every claim is cited or Unknown" "never a guess"
press tab "History"; sleep 1.5
cap "5 History" "What was recorded, and when" "newest first"
press tab "Details"
press button "Agent, waiting for you"; sleep 2.5
cap "6 Ask" "Ask the Agent" "it answers from what is saved and changes nothing until you approve"
agent-browser close >/dev/null || true

# The frames, 2.6 s each, with a short fade between them.
D=2.6; X=0.35; IN=(); FC=""; prev="[0:v]"; off=0
for i in $(seq 1 "$n"); do IN+=(-loop 1 -t $D -i "$F/$(printf %02d "$i").png"); done
for i in $(seq 1 $((n - 1))); do
  off=$(echo "$off + $D - $X" | bc)
  FC="${FC}${prev}[${i}:v]xfade=transition=fade:duration=${X}:offset=${off}[v${i}];"; prev="[v${i}]"
done
FC="${FC}${prev}fps=12,scale=1200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle"
ffmpeg -hide_banner -loglevel error -y "${IN[@]}" -filter_complex "$FC" demo.gif
rm -rf "$F"
echo "wrote .github/readme/demo.gif"
