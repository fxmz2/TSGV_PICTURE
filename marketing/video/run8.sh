cd "$(dirname "$0")"
rm -rf profil.bak && cp -r profil profil.bak
timeout 3000 node record8.js > log8.txt 2>&1
rm -rf profil && mv profil.bak profil
rm -rf /tmp/ms-reel-frames-tutorial
echo FERTIG > done8.txt
