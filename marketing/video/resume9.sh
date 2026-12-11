#!/bin/bash
# Fortsetzung nach Neustart: Wochenende + Nachaufnahmen
cd "$(dirname "$0")"
enc() { ffmpeg -loglevel error -y -i "$1" -i "$2" -filter_complex "[0:v][1:v]concat=n=2:v=1:a=0[v]" -map "[v]" -c:v libx264 -preset slow -crf 16 -r 60 -pix_fmt yuv420p -movflags +faststart "$3"; }
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
part() { echo "== $1 $2 $(date +%T)"; ./r9.sh "$@" > log9-$1-$2.txt 2>&1; tail -1 log9-$1-$2.txt; }
part wochenende body $(dur v9-wochenende-hookA.mp4)
part wochenende hookB
part wochenende short
cp v9-wochenende-short.mp4 out9/Video5_wochenende_V1_kurz.mp4
enc v9-wochenende-hookA.mp4 v9-wochenende-body.mp4 out9/Video5_wochenende_V2_POV.mp4
enc v9-wochenende-hookB.mp4 v9-wochenende-body.mp4 out9/Video5_wochenende_V3_Provokation.mp4
part tor body $(dur v9-tor-hookA.mp4)
part tor short
cp v9-tor-short.mp4 out9/Video1_tor_V1_kurz.mp4
for v in tor:1 aufstellung:2 ankuendigung:3 ergebnis:4; do n=${v#*:}; v=${v%:*}
  [ $v != tor ] && part $v body $(dur v9-$v-hookA.mp4)
  enc v9-$v-hookA.mp4 v9-$v-body.mp4 out9/Video${n}_${v}_V2_POV.mp4
  enc v9-$v-hookB.mp4 v9-$v-body.mp4 out9/Video${n}_${v}_V3_Provokation.mp4
done
rm -rf profil && cp -a profil.bak9 profil
echo ALLES_FERTIG
