#!/bin/sh
# Prepares a fresh clone, on macOS or Linux. Run it again at any time: it does what is left.
#
#   AREA=outremont ./setup.sh                      programs, packages and shared models
#   AREA=outremont ./setup.sh ~/Downloads/x.zip    the same, and puts an archive from Xavier in its place
set -eu
cd "$(dirname "$0")"

for tool in uv node npm git curl; do
  command -v "$tool" >/dev/null || { echo "Install $tool first. On a Mac: brew install uv node git"; exit 1; }
done

torch=
if [ "$(uname)" = Linux ]; then
  # The usual torch for Linux brings 4 GB for graphics cards that nothing here needs.
  torch="--torch-backend cpu"
  # Signs are set in fonts of macOS. Fonts of the same widths stand in for them.
  if [ "$(id -u)" = 0 ]; then
    apt-get update -qq && apt-get install -y -qq fontconfig fonts-liberation fonts-liberation-sans-narrow fonts-paratype >/dev/null
  else
    fc-list | grep -qi "liberation sans narrow" || echo "Signs need fonts: sudo apt-get install fontconfig fonts-liberation fonts-liberation-sans-narrow fonts-paratype"
  fi
  mkdir -p "$HOME/.config/fontconfig/conf.d"
  cp neighbourhood/fonts-linux.conf "$HOME/.config/fontconfig/conf.d/50-montreal3d.conf"
fi

[ -x .venv/bin/python ] || uv venv --quiet --python 3.12 .venv
uv pip install --quiet --python .venv/bin/python $torch -r requirements.txt
(cd street && npm ci --no-audit --no-fund)
[ -n "${CHROMIUM:-${CHROME_PATH:-}}" ] || [ -x /usr/bin/google-chrome ] || (cd street && npx playwright install --only-shell chromium)

# These may be shown on the map but not handed out in a repository, so they come from the map itself.
# The site takes a data centre for a robot now and then (403). What it refuses does not hold up the rest: run this again.
refused=
fetch() {
  [ -s "street/public/$1" ] && return
  sleep 1
  if curl --fail --retry 3 --silent --show-error --create-dirs -o "street/public/$1.part" "https://montreal3d.com/$1"; then
    mv "street/public/$1.part" "street/public/$1"
  else
    rm -f "street/public/$1.part"
    refused="$refused $1"
  fi
}
for name in models models-phone more more-phone; do fetch "cars/$name.bin"; done
for name in 985 995 beat bpm cibl cism cjlo ckac ckoi ckut ckvl cpam k103 kic mike rythme vm; do fetch "radio/$name.webp"; done

for archive; do .venv/bin/python -m neighbourhood.handover unpack "$archive"; done

[ -z "${AREA:-}" ] || .venv/bin/python -m neighbourhood.ready || true
[ -z "$refused" ] || echo "montreal3d.com refused$refused. Run ./setup.sh again later."
