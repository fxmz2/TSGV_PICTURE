# Demo-Videos automatisch aufnehmen

- `record.js` + `stage.html`: einfaches Test-Video mit Beispieldaten → `out/tor-test.mp4`
- `record2.js` + `stage2.html`: Social-Media-Reel (Hook, Kamera-Zoom, Stoppuhr, Konfetti, 3D-Karussell, Logo-Slam) mit einem echten Vereins-Stand. Aufnahme in 8× Zeitlupe, danach beschleunigt → ruckelfrei in 60 fps (dauert ca. 4 Minuten)

Reel mit eigenem Test-Verein:
1. Einmalig laden (Code und Sync-Passwort **nur** als Umgebungsvariable, nie in Dateien):
   `MS_CODE=… MS_PW=… node load.js` → legt den Browser-Ordner `profil/` an (wird nicht eingecheckt)
2. Aufnehmen: `node record2.js` → `out/reel-tor.mp4` (wird nicht eingecheckt, enthält Vereinsfotos)

Hochgeladen wird beim Aufnehmen nichts: Schreibzugriffe auf den Sync-Server sind gesperrt.
Braucht Zugriff auf match-shot.de und sync.match-shot.de sowie ffmpeg.
