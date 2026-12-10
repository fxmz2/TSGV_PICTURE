cd "$(dirname "$0")"
rm -f erg-*.mp4
bash run6.sh
for v in A B; do ffmpeg -loglevel error -y -i erg-hook$v.mp4 -i erg-body.mp4 -filter_complex "[0:v][1:v]concat=n=2:v=1:a=0[v]" -map "[v]" -c:v libx264 -preset slow -crf 16 -r 60 -pix_fmt yuv420p -movflags +faststart erg-version-$v.mp4; done
cp erg-short.mp4 Video4_V1_kurz.mp4; cp erg-version-A.mp4 Video4_V2_POV.mp4; cp erg-version-B.mp4 Video4_V3_Provokation.mp4
echo V4 > progress.txt
timeout 1500 node record5.js > logr5.txt 2>&1; echo V3 >> progress.txt
timeout 1500 node record3.js > logr3.txt 2>&1; echo V2 >> progress.txt
timeout 1500 node record2.js > logr2.txt 2>&1; echo V1 >> progress.txt
timeout 1500 node record4.js > logr4.txt 2>&1; echo COMIC >> progress.txt
rm -rf /tmp/ms-reel-frames-*
echo FERTIG >> progress.txt
