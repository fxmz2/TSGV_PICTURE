# Demo-Videos automatisch aufnehmen

- `record.js` + `stage.html`: einfaches Test-Video mit Beispieldaten → `out/tor-test.mp4`
- `record2.js` + `stage2.html`: Social-Media-Reel (Hook, Kamera-Zoom, Stoppuhr, Konfetti, 3D-Karussell, Logo-Slam) mit einem echten Vereins-Stand. Aufnahme in 8× Zeitlupe, danach beschleunigt → ruckelfrei in 60 fps (dauert ca. 4 Minuten)

Reel mit eigenem Test-Verein:
1. Einmalig laden (Code und Sync-Passwort **nur** als Umgebungsvariable, nie in Dateien):
   `MS_CODE=… MS_PW=… node load.js` → legt den Browser-Ordner `profil/` an (wird nicht eingecheckt)
2. Aufnehmen: `node record2.js` → `out/reel-tor.mp4` (wird nicht eingecheckt, enthält Vereinsfotos)

Hochgeladen wird beim Aufnehmen nichts: Schreibzugriffe auf den Sync-Server sind gesperrt.
Braucht Zugriff auf match-shot.de und sync.match-shot.de sowie ffmpeg.

## Bildqualität (ab 10.12.)
Die Bühne wird in **echter 1080 × 1920-Auflösung** aufgebaut (Fenster 1080 × 1920, Bühne per CSS-`zoom: 3`), damit der Screencast volle Auflösung liefert – vorher kamen nur 360 × 640 an und wurden hochgerechnet (unscharf).
Die App im Handy rechnet dadurch mit Pixeldichte 3. Aufnahme in **16× Zeitlupe**, Einzelbilder gehen sofort auf die Platte, Ausgabe 60 fps.
Positionen auf der Bühne: `stage.pos()` teilt durch den Zoom-Faktor; Finger und Welle sind `position: absolute` (nicht `fixed`).
Damit die volle Auflösung flüssig bleibt: keine Dauer-Weichzeichner/Mischmodi auf ganzer Fläche – Hintergrundbilder werden einmal per Canvas weichgezeichnet (`stage.bg`), Farbwolken sind Verläufe, kein Filmkorn.
