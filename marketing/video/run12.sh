#!/bin/bash
# Videos 6–12, je Version 1 (kurz), 2 (POV), 3 (Provokation)
cd "$(dirname "$0")"
enc() { ffmpeg -loglevel error -y -i "$1" -i "$2" -filter_complex "[0:v][1:v]concat=n=2:v=1:a=0[v]" -map "[v]" -c:v libx264 -preset slow -crf 16 -r 60 -pix_fmt yuv420p -movflags +faststart "$3"; }
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }
part() { echo "== $1 $2 $(date +%T)"; ./r9.sh "$@" > log9-$1-$2.txt 2>&1; tail -1 log9-$1-$2.txt; }
for x in potm:6 look:7 sponsor:8 erinnerung:9 neuzugang:10 sync:11 uebersicht:12; do v=${x%:*}; n=${x#*:}
  [ -f out9/Video${n}_${v}_V3_Provokation.mp4 ] && continue
  part $v hookA; part $v body $(dur v9-$v-hookA.mp4); part $v hookB; part $v short
  cp v9-$v-short.mp4 out9/Video${n}_${v}_V1_kurz.mp4
  enc v9-$v-hookA.mp4 v9-$v-body.mp4 out9/Video${n}_${v}_V2_POV.mp4
  enc v9-$v-hookB.mp4 v9-$v-body.mp4 out9/Video${n}_${v}_V3_Provokation.mp4
  echo "fertig $v $(date +%T)"
done
rm -rf profil && cp -a profil.bak9 profil
echo ALLES_FERTIG
