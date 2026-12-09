# Demo-Videos automatisch aufnehmen

- `record.js` + `stage.html`: einfaches Test-Video mit Beispieldaten → `out/tor-test.mp4`
- `record2.js` + `stage2.html`: Social-Media-Reel (Hook, Kamera-Zoom, Stoppuhr, Konfetti, Montage) mit einem echten Vereins-Stand

Reel mit eigenem Test-Verein:
1. Einmalig laden (Code und Sync-Passwort **nur** als Umgebungsvariable, nie in Dateien):
   `MS_CODE=… MS_PW=… node load.js` → legt den Browser-Ordner `profil/` an (wird nicht eingecheckt)
2. Aufnehmen: `node record2.js` → `out/reel-tor.mp4` (wird nicht eingecheckt, enthält Vereinsfotos)

Hochgeladen wird beim Aufnehmen nichts: Schreibzugriffe auf den Sync-Server sind gesperrt.
Braucht Zugriff auf match-shot.de und sync.match-shot.de sowie ffmpeg.
