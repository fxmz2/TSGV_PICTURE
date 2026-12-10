#!/bin/bash
# Ein Baustein: Profil frisch aus profil.bak9, dann aufnehmen
cd "$(dirname "$0")"
rm -rf profil && cp -a profil.bak9 profil
timeout 1500 node record9.js "$@"
