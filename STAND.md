# Angebots-Radar – Stand 04.12.2026 (v1.1.0, nur lokal)

Ziel: Auf einen Blick sehen, wo in Gransee und Umgebung Frosta (erweiterbar: weitere Marken) diese und kommende Woche im Angebot ist.

## Dateien
- `abruf.py` (v1.1.0) – holt discounto.de: Hauptliste + Datumsfilter aus `marken.json` → `filter` (z. B. `Angebot-Datum:naechste-woche`), Detailseiten (schema.org: Gültigkeit, Preisverlauf). Drossel ≥ 1,2 s je Anfrage, 3 Versuche bei Netzfehlern, Datum in Europe/Berlin, atomares Schreiben, bei 0 Karten bleibt alte daten.json. Schreibt `app/daten.json` (inkl. Filialen), sammelt `archiv.json`. Aufruf: `python3 -I abruf.py` (~1–2 Min.)
- `marken.json` – Marken, Händler der Region, discounto-Filter. Neue Marke = Zeile ergänzen.
- `filialen.json` – Märkte Gransee, Löwenberger Land, Zehdenick, Fürstenberg, Lindow (+ Kaufland Neuruppin/Oranienburg, Norma Rheinsberg). `bestaetigt:true` = Adresse aus ≥ 2 Quellen (meinprospekt, OpenStreetMap, EDEKA-Presse, REWE-Marktseite, Stadt Zehdenick, oeffnungszeitenbuch). Unbestätigt: nah und gut Gransee (Hausnr.), Netto + Netto Scottie Fürstenberg, Norma Rheinsberg. Kein Lidl in Gransee (nächster Zehdenick), Kaufland erst Neuruppin (~25 km).
- `app/` – PWA (Maggie-Design, View-Transitions, Bottom-Sheet, reduced-motion): Reiter Woche (Startseite: „Diese Woche“ / „Kommende Woche“ je Händler, Schätzungen klar markiert) / Angebote / Läden (Apple-Karten-Links) / Rhythmus (Median der Aktionswochen) / Mehr (Einstellungen, Abruf-Protokoll, Logbuch). Tipp auf Händler → Filialen.
- Backups v1.0.0: `*.bak-110`.
- Test lokal: Server „radar“ (Port 8791). Nach Änderungen SW-Cache leeren (Cache `radar-1.1.0`).

## Getestet 04.12.
- Abruf ok: 54 Karten Hauptliste + 1 naechste-woche (schon enthalten), 13 gültige/kommende Angebote.
- Browser: alle 5 Reiter, Filial-Blatt, Konsole fehlerfrei, Handybreite 375 px (Kopfzeile umgebaut, kein Überlauf).

## Grenzen
- discounto ist bundesweit, nicht filialgenau; Prospektpreise gelten für die Händlerregion (Hinweis in der App). EDEKA-Prospekte regional verschieden.
- Prognose = Schätzung aus wenigen Aktionen, wird mit jedem Abruf genauer.
- marktguru/kaufDA-API nicht genutzt (Schlüssel müssten aus Webseite gezogen werden).

## Offen (braucht OK)
- Täglicher Abruf automatisch (launchd auf Mac oder GitHub Action)
- Veröffentlichung auf GitHub Pages
- Weitere Marken/Produkte eintragen; Nahkauf aus Region genommen (keine Filiale in der Nähe gefunden)

## Live seit 04.12.2026 (v1.1.0)
- https://mawo5555555.github.io/angebots-radar/ · Repo mawo5555555/angebots-radar
- GitHub Action ruft täglich ~5 Uhr + Do 16 Uhr ab und veröffentlicht neu.
