#!/bin/sh
# Puts the finished map in street/public, so that the viewer runs without building a neighbourhood. Run it again at any time: it fetches what is missing.
#
#   ./map.sh                    downloads the archive of the latest published map (about 270 MB)
#   ./map.sh ~/Downloads/x.gz   takes an archive that is on this machine
set -eu
if [ "$#" -gt 0 ]; then
  case "$1" in /*) ;; *) set -- "$PWD/$1" ;; esac
fi
cd "$(dirname "$0")"
site=https://montreal3d.org
archive=https://github.com/peich-technologies/montreal-3d/releases/download/map/map-plateau-3.tar.gz

# A map that somebody built here stays as it is.
if [ ! -s street/public/district/homes.bin ] || [ ! -s street/public/plots/le-plateau-mont-royal-2/district/homes.bin ] || [ ! -s street/public/plots/le-plateau-mont-royal-1/district/homes.bin ]; then
  if [ $# = 0 ]; then
    echo "Downloading the map, about 270 MB"
    if ! curl --fail --location --retry 3 --progress-bar -o street/public/map.tar.gz.part "$archive"; then
      rm -f street/public/map.tar.gz.part
      echo "The map did not arrive from $archive"
      exit 1
    fi
    set -- street/public/map.tar.gz.part
  fi
  if [ -s street/public/district/homes.bin ]; then
    # A checkout can already contain work on one of the two areas.
    for area in le-plateau-mont-royal-1 le-plateau-mont-royal-2; do
      for folder in "plots/$area" "areas/$area/district"; do
        if [ ! -d "street/public/$folder" ]; then
          tar -xzf "$1" -C street/public "$folder"
        fi
      done
    done
  else
    tar -xzf "$1" -C street/public
  fi
  rm -f street/public/map.tar.gz.part
fi

# These may be shown on the map but not handed out in a repository, so they come from the site itself.
# It takes a data centre for a robot now and then (403). What it refuses does not hold up the rest: run this again.
refused=
fetch() {
  [ -s "street/public/$1" ] && return
  [ "${REQUIRE_ASSETS:-0}" = 1 ] || sleep 1
  if curl --fail --retry 3 --silent --show-error --create-dirs -o "street/public/$1.part" "$site/$1"; then
    mv "street/public/$1.part" "street/public/$1"
  else
    rm -f "street/public/$1.part"
    refused="$refused $1"
  fi
}
for name in models models-phone more more-phone; do fetch "cars/$name.bin"; done
for name in chains chains-phone; do fetch "signs/$name.webp"; done
for name in 985 995 beat bpm cibl cism cjlo ckac ckoi ckut ckvl cpam k103 kic mike rythme vm; do fetch "radio/$name.webp"; done
[ -z "$refused" ] || echo "montreal3d.org refused$refused. Run ./map.sh again later."
[ -z "$refused" ] || [ "${REQUIRE_ASSETS:-0}" != 1 ] || exit 1
