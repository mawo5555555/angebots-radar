---
projekt: Angebots-Radar
status: fertig
prioritaet: 2
version: 1.1.4 (live auf GitHub, 16.12.)
naechster_schritt: unbekannt, siehe Abschnitt Offen in STAND.md
wartet_auf: –
chat: –
zuletzt: 2026-12-16
---

## 16.12.2026 v1.1.4 iPad-Korrektur
- Ab 700 px Händlerkarten im Spaltenfluss (keine gestreckten Leerflächen), mehr Bodenpolster über der schwebenden Leiste. iPhone 390×844 pixelgleich (nur Versionsmarke). Test: 820×1180 und 1180×820, 0 JS-Fehler, scrollWidth = innerWidth.

# Angebots-Radar – Stand 04.12.2026 (v1.1.1, live auf GitHub Pages: mawo5555555.github.io/angebots-radar)

Ziel: Auf einen Blick sehen, wo in Gransee und Umgebung Frosta (erweiterbar: weitere Marken) diese und kommende Woche im Angebot ist.

## Verlauf (neueste oben)
- 16.12.2026: Verlauf geprüft, nicht umgeschrieben: keine Wohnort-Koordinaten gefunden, nur öffentliche Filial-Adressen/-Koordinaten und Region Gransee/PLZ (steht auch im aktuellen Stand). Sicherung trotzdem ~/Backups/angebots-radar-vor-bereinigung-2026-12-16.bundle. Bericht: projekt-cockpit/BEREINIGUNG-UND-PASSWORT-2026-12-16.md

### 16.12.2026 – Einspielen der Prüf-Fehlerbehebungen
- v1.1.3 live (Commit 47121b5): Service Worker löscht beim Aktivieren nur noch eigene Caches (vorher alle Caches der Adresse, auch fremder Apps); Cache angebots-radar-1.1.3, Logbuch-Eintrag beim Update. Test iPhone 390×844: 0 JS-Fehler, Daten + fremder Cache bleiben, live geprüft. Bericht: projekt-cockpit/EINSPIELEN-2026-12-16.md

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

## 09.12.2026 v1.1.2 lokal
- Tippflächen ≥ 44 px (Händler-Chips, Schließen). Sicherung *.bak-tf. Gepusht 09.12.

## Live seit 04.12.2026 (v1.1.0)
- https://mawo5555555.github.io/angebots-radar/ · Repo mawo5555555/angebots-radar
- GitHub Action ruft täglich ~5 Uhr + Do 16 Uhr ab und veröffentlicht neu.

## Prüfungen
- 2026-12-16 · Opus · SW-Cache-Patch vorbereitet (nicht eingespielt) · SW löscht fremde Caches → Patch Präfix angebots-radar-, Cache angebots-radar-1.1.2-c2; Playwright vorher/nachher bestanden · projekt-cockpit/PATCHES-2026-12-16-B.md
2026-12-16 · Sonnet · Code + iPhone-Format-Test · 0 JS-Fehler, 3× mittel (SW löschen fremde Caches [beide], Kompass S() ohne try/catch, Standortdaten im Repo), Rest niedrig · projekt-cockpit/PRUEFUNG-APPS-2026-12-16-B.md
