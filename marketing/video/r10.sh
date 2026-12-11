#!/bin/bash
cd "$(dirname "$0")"
rm -rf profil && cp -a profil.bak9 profil
timeout 1500 node record10.js "$@"
