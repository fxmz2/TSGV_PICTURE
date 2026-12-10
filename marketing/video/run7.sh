cd "$(dirname "$0")"
rm -f out/erg7-*.mp4
timeout 900 node record7.js hookA > log7a.txt 2>&1
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 out/erg7-hookA.mp4)
timeout 1500 node record7.js body $D > log7body.txt 2>&1
ffmpeg -loglevel error -y -i out/erg7-hookA.mp4 -i out/erg7-body.mp4 -filter_complex "[0:v][1:v]concat=n=2:v=1:a=0[v]" -map "[v]" -c:v libx264 -preset slow -crf 16 -r 60 -pix_fmt yuv420p -movflags +faststart out/Video4_V2_POV_neuesIntro.mp4
echo FERTIG > done7.txt
