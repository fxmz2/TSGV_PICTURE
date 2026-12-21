# Januar-Paket 1 (Reels, Karussells, Highlights)

- `export.js` – exportiert die Grafiken des erfundenen Demo-Vereins SC Lilaheim aus der App (Profil-Kopie aus `video2/profil.bak9`, Port 8940) nach `gfx/`.
- `reel1–3.html` + `base.css` + `engine.js` – Animationen (360 × 640, Faktor 3). Alle CSS-Animationen haben absolute Startzeiten; `seek(t)` setzt sie auf Sekunde t, Untertitel kommen aus den Wort-Zeitmarken von ElevenLabs.
- `render.js reelN [--preview 1,2,3]` – Bild für Bild rendern (30 fps) → `reelN_stumm.mp4`; `mix.py reelN` – Stimme + Geräusche dazu, Lautheit ca. −15 LUFS → `out/`.
- `k_*.html`, `hl.html` + `slides.css` – Karussells (1080 × 1350) und Story-Highlights (1080 × 1920); `shoot.js <seite> <Name>`.
- Stimmen und Geräusche: ElevenLabs-Projekt „Match-Shot Reels Januar 2027“ (Stadium Stefan, Fiete Waterkant, Barbara Brave). Audiodateien, `gfx/` und `out/` liegen nicht im Repository (KI-Spielerfotos des Demo-Vereins).
