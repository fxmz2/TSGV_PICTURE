#!/bin/bash
cd "$(dirname "$0")"
enc() { ffmpeg -loglevel error -y -i "$1" -i "$2" -filter_complex "[0:v][1:v]concat=n=2:v=1:a=0[v]" -map "[v]" -c:v libx264 -preset slow -crf 16 -r 60 -pix_fmt yuv420p -movflags +faststart "$3"; }
for v in tor:1 aufstellung:2 ankuendigung:3 ergebnis:4 wochenende:5; do n=${v#*:}; v=${v%:*}
  echo "== $v $(date +%T)"; ./r10.sh $v > log10-$v.txt 2>&1; tail -1 log10-$v.txt
  enc comic-$v.mp4 v9-$v-body.mp4 out9/Video${n}_${v}_V4_Comic.mp4
done
rm -rf profil && cp -a profil.bak9 profil
echo ALLES_FERTIG
