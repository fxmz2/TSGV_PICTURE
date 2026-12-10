#!/bin/bash
# Alle Reels im neuen Look: je Video Version 1 (kurz), 2 (POV), 3 (Provokation)
cd "$(dirname "$0")"
mkdir -p out9
enc() { ffmpeg -loglevel error -y -i "$1" -i "$2" -filter_complex "[0:v][1:v]concat=n=2:v=1:a=0[v]" -map "[v]" -c:v libx264 -preset slow -crf 16 -r 60 -pix_fmt yuv420p -movflags +faststart "$3"; }
N=1
for v in ${@:-tor aufstellung ankuendigung ergebnis wochenende}; do
  case $v in tor) N=1;; aufstellung) N=2;; ankuendigung) N=3;; ergebnis) N=4;; wochenende) N=5;; esac
  echo "== $v $(date +%T)"
  ./r9.sh $v hookA > log9-$v-hookA.txt 2>&1; tail -1 log9-$v-hookA.txt
  D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 v9-$v-hookA.mp4)
  ./r9.sh $v body $D > log9-$v-body.txt 2>&1; tail -1 log9-$v-body.txt
  ./r9.sh $v hookB > log9-$v-hookB.txt 2>&1; tail -1 log9-$v-hookB.txt
  ./r9.sh $v short > log9-$v-short.txt 2>&1; tail -1 log9-$v-short.txt
  cp v9-$v-short.mp4 out9/Video${N}_${v}_V1_kurz.mp4
  enc v9-$v-hookA.mp4 v9-$v-body.mp4 out9/Video${N}_${v}_V2_POV.mp4
  enc v9-$v-hookB.mp4 v9-$v-body.mp4 out9/Video${N}_${v}_V3_Provokation.mp4
  echo "fertig $v $(date +%T)"
done
rm -rf profil && cp -a profil.bak9 profil
echo ALLES_FERTIG
