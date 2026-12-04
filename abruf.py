#!/usr/bin/env python3
"""Angebots-Radar · Abruf v1.1.0
Holt Angebote je Marke von discounto.de (öffentliche Seiten): Hauptliste plus
Datumsfilter (z. B. 'Angebot-Datum:naechste-woche'), liest je Angebot Gültigkeit +
Preisverlauf (schema.org-Daten) und schreibt app/daten.json (inkl. filialen.json).
Archiv (archiv.json) sammelt alle je gesehenen Aktionen für die Rhythmus-Schätzung.
Aufruf: python3 -I abruf.py   (nur Standardbibliothek, Pause ≥ 1,2 s je Anfrage)"""
import json, re, time, html, datetime, urllib.request, urllib.error, pathlib, sys, os
from zoneinfo import ZoneInfo

VERSION = "1.1.0"
HIER = pathlib.Path(__file__).resolve().parent
TZ = ZoneInfo("Europe/Berlin")
UA = {"User-Agent": f"Mozilla/5.0 (Macintosh) AngebotsRadar/{VERSION} (privat)",
      "Accept-Language": "de-DE,de;q=0.9"}
PAUSE = 1.2          # Sekunden zwischen ALLEN Anfragen: Server schonen
BASIS = "https://www.discounto.de"
_letzte = [0.0]


def hole(url, versuche=3):
    """GET mit Drossel (≥ PAUSE) und Wiederholung bei Netz-/Serverfehlern. 404 → None."""
    for n in range(versuche):
        warte = PAUSE - (time.monotonic() - _letzte[0])
        if warte > 0: time.sleep(warte)
        _letzte[0] = time.monotonic()
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read().decode("utf-8", "replace")
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if e.code < 500 and e.code != 429: raise
            fehler = e
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            fehler = e
        time.sleep(2 * (n + 1))
    raise fehler


def norm_haendler(n):
    n = html.unescape(n or "").strip()
    k = n.lower().replace("_", " ").replace("-", " ")
    if k in ("aldi", "aldi nord") or k.startswith("aldi nord"): return "ALDI Nord"
    if k.startswith("aldi s"): return "ALDI Süd"
    if k.startswith("edeka"): return "EDEKA"        # discounto-Kürzel "Edeka-Direkt" = Filial-EDEKA
    if k.startswith("rewe"): return "REWE"
    if k.startswith("netto marken") or k == "netto": return "Netto Marken-Discount"
    if k.startswith("netto"): return "Netto (Dansk)"  # "NETTO Supermarkt" = Netto mit dem Scottie
    if k.startswith("penny"): return "Penny"
    if k.startswith("kaufland"): return "Kaufland"
    if k.startswith("lidl"): return "Lidl"
    if k.startswith("norma"): return "Norma"
    if k.startswith("nahkauf"): return "Nahkauf"
    if k.startswith("mytime"): return "myTime (online)"
    return n or "?"


def liste(url):
    s = hole(url)
    if s is None: return None
    karten = re.findall(r'<article class="dcn-card dcn-card-offer.*?</article>', s, re.S)
    aus = []
    for k in karten:
        h = re.search(r'data-retailer="([^"]*)"', k)
        u = re.search(r'href="(https://www\.discounto\.de/Angebot/[^"]+)"', k)
        t = re.search(r'card-title[^>]*>\s*(.*?)\s*</a>', k, re.S)
        b = re.search(r'class="img-fluid"[^>]*src="([^"]+)"', k)
        p = re.search(r'text-danger[^>]*>([\d.,]+)\s*€', k)
        a = re.search(r'line-through[^>]*>([\d.,]+)\s*€', k)
        if not u: continue
        titel = re.sub(r"<[^>]+>", "", html.unescape(t.group(1))).strip() if t else ""
        aus.append({
            "url": u.group(1), "titel": titel,
            "haendler": norm_haendler(h.group(1)) if h else "?",
            "bild": b.group(1) if b else "",
            "preis": zahl(p.group(1)) if p else None,
            "statt": zahl(a.group(1)) if a else None,
        })
    return aus


def zahl(s):
    """'1,99' / '1.234,50' / '1.99' → '1.99' (String, 2 Stellen) oder None."""
    s = (s or "").strip()
    if not s: return None
    if "," in s: s = s.replace(".", "").replace(",", ".")
    try: return f"{float(s):.2f}"
    except ValueError: return None


def iso(d):
    m = re.match(r"(\d{4}-\d{2}-\d{2})", d or "")
    return m.group(1) if m else None


def detail(url):
    s = hole(url)
    if s is None: return [], "", None
    off, gesehen = [], set()
    # JSON-LD der Seite ist nicht immer gültiges JSON: Angebote einzeln herauslesen
    for blk in re.findall(r'\{[^{}]*"@type":\s*"Offer"[^{}]*\}', s):
        g = lambda f: (re.search(r'"%s":\s*"([^"]*)"' % f, blk) or [None, None])[1]
        von = iso(g("validFrom"))
        if not von: continue
        bis = iso(g("validThrough")) or iso(g("priceValidUntil")) or von
        if bis < von: bis = von
        haendler = norm_haendler(g("seller"))
        key = (von, bis, haendler)
        if key in gesehen: continue
        gesehen.add(key)
        pr = zahl(g("price"))
        off.append({"von": von, "bis": bis, "haendler": haendler, "preis": float(pr) if pr else None})
    off.sort(key=lambda o: o["von"], reverse=True)
    ein = re.search(r'Unsere Einschätzung</[^>]+>\s*(?:<[^>]+>\s*)*([^<]{10,240})', s)
    tief = re.search(r'Tiefster Preis:\s*(?:<[^>]+>\s*)*([\d.,]+)', s)
    return off, (html.unescape(ein.group(1)).strip() if ein else ""), (zahl(tief.group(1)) if tief else None)


def aktuelle_aktion(verlauf, heute):
    """Laufende oder nächste Aktion; sonst die jüngste."""
    offen = [v for v in verlauf if v["bis"] >= heute]
    if offen: return min(offen, key=lambda v: v["von"])
    return max(verlauf, key=lambda v: v["von"])


def schreibe(p, obj, **kw):
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, **kw))
    os.replace(tmp, p)


def main():
    cfg = json.loads((HIER / "marken.json").read_text())
    filter_ = cfg.get("filter", ["Angebot-Datum:naechste-woche"])
    archiv_p = HIER / "archiv.json"
    try:
        archiv = json.loads(archiv_p.read_text()) if archiv_p.exists() else {}
    except ValueError:
        archiv = {}
    fil_p = HIER / "filialen.json"
    filialen = json.loads(fil_p.read_text()).get("filialen", []) if fil_p.exists() else []
    jetzt = datetime.datetime.now(TZ)
    heute = jetzt.date().isoformat()
    log, angebote, gesamt_karten = [], [], 0
    for m in cfg["marken"]:
        karten, urls = [], set()
        for sub in [""] + [f + "/" for f in filter_]:
            url = f"{BASIS}/Aktuelle-Angebote/{m['tag']}/{sub}"
            try:
                l = liste(url)
            except Exception as e:
                log.append(f"{m['tag']} {sub or 'Hauptliste'}: nicht abrufbar ({e})"); continue
            if l is None:
                log.append(f"{m['tag']} {sub or 'Hauptliste'}: Seite gibt es nicht (404)"); continue
            neu = [k for k in l if k["url"] not in urls]
            for k in neu: urls.add(k["url"])
            for k in neu: k["filter"] = sub.strip("/") or "liste"
            karten += neu
            log.append(f"{m['tag']} {sub.strip('/') or 'Hauptliste'}: {len(l)} Karten, {len(neu)} neu")
        gesamt_karten += len(karten)
        for k in karten:
            try:
                verlauf, einsch, tief = detail(k["url"])
            except Exception as e:
                log.append(f"Detail fehlgeschlagen: {k['titel']} ({e})"); continue
            if not verlauf:  # reine Online-Shops ohne Filialaktion überspringen
                continue
            akt = aktuelle_aktion(verlauf, heute)
            k["haendler"] = akt["haendler"]
            if akt["preis"] is not None: k["preis"] = f"{akt['preis']:.2f}"
            if k["statt"] and k["preis"] and float(k["statt"]) <= float(k["preis"]): k["statt"] = None
            for v in verlauf:  # Archiv: Schlüssel Marke|Händler|Titel|von
                key = f"{m['name']}|{v['haendler']}|{k['titel']}|{v['von']}"
                archiv.setdefault(key, {"marke": m["name"], "haendler": v["haendler"], "titel": k["titel"],
                                        "von": v["von"], "bis": v["bis"], "preis": v["preis"], "gesehen": heute})
            if akt["bis"] < heute: continue  # abgelaufen: nur noch im Archiv
            angebote.append({**k, "marke": m["name"], "einschaetzung": einsch, "tiefstpreis": tief,
                             "von": akt["von"], "bis": akt["bis"], "verlauf": verlauf[:12]})
    if gesamt_karten == 0:
        print("\n".join(log)); print("Keine Karten gelesen – daten.json bleibt unverändert.")
        return 1
    angebote.sort(key=lambda a: (a["von"], a["haendler"]))
    schreibe(archiv_p, archiv, indent=1)
    aus = {"version": VERSION, "stand": jetzt.isoformat(timespec="minutes"), "heute": heute,
           "quelle": "discounto.de", "region": cfg["region"], "haendler_region": cfg["haendler_region"],
           "marken": [m["name"] for m in cfg["marken"]], "angebote": angebote,
           "archiv": sorted(archiv.values(), key=lambda x: x["von"]), "filialen": filialen, "log": log}
    schreibe(HIER / "app" / "daten.json", aus)
    print("\n".join(log)); print(f"{len(angebote)} gültige/kommende Angebote, {len(archiv)} Aktionen im Archiv")
    return 0


if __name__ == "__main__":
    sys.exit(main())
