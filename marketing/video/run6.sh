set -e
cd "$(dirname "$0")"
timeout 900 node record6.js hookA > log6a.txt 2>&1
timeout 900 node record6.js hookB > log6b.txt 2>&1
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 out/erg-hookA.mp4)
timeout 1200 node record6.js body $D > log6body.txt 2>&1
timeout 900 node record6.js short > log6short.txt 2>&1
echo FERTIG > done6.txt
