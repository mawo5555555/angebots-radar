// Angebots-Radar · App
const VERSION = 'v1.1.3';
const $ = s => document.querySelector(s);
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('radar.' + k)) ?? d } catch { return d } }, set: (k, v) => { try { localStorage.setItem('radar.' + k, JSON.stringify(v)) } catch { } } };
const wenigBewegung = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Logbuch ----------
const logbuch = LS.get('log', []);
function log(txt, art = 'info') {
  logbuch.unshift(`${new Date().toLocaleString('de-DE')} [${art}] ${txt}`);
  logbuch.length = Math.min(logbuch.length, 200); LS.set('log', logbuch);
}
window.addEventListener('error', e => log(e.message + ' @' + (e.lineno || '?'), 'fehler'));
window.addEventListener('unhandledrejection', e => log(String(e.reason), 'fehler'));
if (LS.get('ver') !== VERSION) { log('Update auf ' + VERSION + ': Offline-Speicher löscht nur noch eigene Caches, andere Apps bleiben unberührt'); LS.set('ver', VERSION); }

// ---------- Zustand & Datum (lokale Zeit = Europe/Berlin auf dem Gerät) ----------
let D = null, PROG = [], seite = 'woche';
const opt = { nurRegion: LS.get('nurRegion', true), marke: LS.get('marke', 'alle'), haendler: 'alle' };
const tag = s => new Date(s + 'T00:00:00');
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x };
const isoTag = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const montag = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x };
let heute, W;
function setzeHeute() {
  heute = new Date(); heute.setHours(0, 0, 0, 0);
  const mo = montag(heute);
  W = { mo, so: plus(mo, 6), nmo: plus(mo, 7), nso: plus(mo, 13) };
}
setzeHeute();
const fmtD = (d, o = { weekday: 'short', day: '2-digit', month: '2-digit' }) => d.toLocaleDateString('de-DE', o);
const fmt = s => fmtD(tag(s));
const kurz = d => fmtD(d, { day: '2-digit', month: '2-digit' });
const tageBis = s => Math.round((tag(s) - heute) / 864e5);
const euro = p => p == null || p === '' ? '–' : Number(p).toFixed(2).replace('.', ',') + ' €';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inRegion = h => (D.haendler_region || []).includes(h);
const filialenVon = h => (D.filialen || []).filter(f => f.haendler === h).sort((a, b) => (a.km ?? 99) - (b.km ?? 99));

// Händler-Farben fürs Logo (nur Kennfarbe, keine Markenlogos)
const HF = { 'EDEKA': ['#1f4fa8', 'E'], 'ALDI Nord': ['#1a3e8c', 'AN'], 'ALDI Süd': ['#00205b', 'AS'], 'REWE': ['#cc071e', 'R'], 'Penny': ['#d0101a', 'P'],
  'Netto Marken-Discount': ['#e2001a', 'N'], 'Netto (Dansk)': ['#f3c300', 'N', '#111'], 'Lidl': ['#0050aa', 'L'], 'Kaufland': ['#e10915', 'K'], 'Norma': ['#c8102e', 'No'], 'Nahkauf': ['#a3080f', 'nk'], 'HIT': ['#e30613', 'H'] };
const logo = h => { const [f, k, t] = HF[h] || ['#4a505b', (h || '?').slice(0, 2)]; return `<span class="logo" style="--hf:${f};${t ? 'color:' + t : ''}">${esc(k)}</span>` };

function gefiltert() {
  return D.angebote.filter(a =>
    tag(a.bis) >= heute &&
    (!opt.nurRegion || inRegion(a.haendler)) &&
    (opt.marke === 'alle' || a.marke === opt.marke) &&
    (opt.haendler === 'alle' || a.haendler === opt.haendler));
}
const ueberlappt = (a, mo, so) => tag(a.von) <= so && tag(a.bis) >= mo;

// ---------- Rhythmus / Prognose (Schätzung) ----------
function berechneRhythmus() {
  const gr = {};
  D.archiv.filter(x => (!opt.nurRegion || inRegion(x.haendler)) && (opt.marke === 'alle' || x.marke === opt.marke) && (opt.haendler === 'alle' || x.haendler === opt.haendler))
    .forEach(x => ((gr[x.marke + '|' + x.haendler] ??= new Set()).add(isoTag(montag(tag(x.von))))));
  PROG = Object.entries(gr).map(([k, set]) => {
    const [marke, haendler] = k.split('|');
    const wochen = [...set].sort();
    const abst = [];
    for (let i = 1; i < wochen.length; i++) abst.push(Math.round((tag(wochen[i]) - tag(wochen[i - 1])) / 864e5));
    let schnitt = null;
    if (abst.length) { const s = [...abst].sort((a, b) => a - b); schnitt = s[Math.floor(s.length / 2)]; } // Median: robust gegen Ausreißer
    const letzte = wochen[wochen.length - 1];
    let naechste = null;
    if (schnitt) { let n = tag(letzte); while (n < W.mo) n = plus(n, schnitt); naechste = n; }
    return { marke, haendler, wochen, schnitt, letzte, naechste, sicher: abst.length >= 3 ? 'mittel' : 'gering' };
  }).sort((a, b) => (a.naechste || 9e15) - (b.naechste || 9e15));
}

// ---------- Wochen-Übersicht (Startseite) ----------
function zeile(a, j, mo) {
  const laeuft = tageBis(a.von) <= 0;
  const d = laeuft ? `<span class="heute">läuft</span> · bis ${fmt(a.bis)}${tageBis(a.bis) === 0 ? ' (letzter Tag)' : ''}` : `${fmt(a.von)} – ${fmt(a.bis)}`;
  return `<a class="zl" style="--j:${j}" href="${esc(a.url)}" target="_blank" rel="noopener" data-log="Angebot geöffnet: ${esc(a.titel)}">
    <img loading="lazy" src="${esc(a.bild)}" alt="" onerror="this.style.visibility='hidden'">
    <div class="mitte"><div class="t">${esc(a.titel)}</div><div class="d">${d}</div></div>
    <div class="pr"><b>${euro(a.preis)}</b>${a.statt ? `<s>${euro(a.statt)}</s>` : ''}</div></a>`;
}
function schaetzZeile(z, j) {
  return `<div class="zl schaetz" style="--j:${j}"><div class="mitte"><div class="t">${esc(z.marke)}-Aktion möglich</div>
    <div class="d"><span class="pill schaetz">Schätzung</span> Woche ab ${fmtD(montag(z.naechste))} · etwa alle ${z.schnitt} Tage, aus ${z.wochen.length} Aktionswochen · Sicherheit ${z.sicher}</div></div>
    <div class="pr"><b style="color:var(--blau);font-size:14px">?</b></div></div>`;
}
function wochenBlock(titel, mo, so, liste, schaetz) {
  const gr = {};
  liste.forEach(a => (gr[a.haendler] ??= []).push(a));
  schaetz.forEach(z => { if (!gr[z.haendler]) gr[z.haendler] = []; });
  const hs = Object.keys(gr).sort((a, b) => (gr[b].length - gr[a].length) || a.localeCompare(b));
  const zeit = `${kurz(mo)} – ${kurz(so)}`;
  if (!hs.length) return `<div class="woche-kopf"><h2>${titel}</h2><small>${zeit}</small></div>` +
    `<div class="leer glas">Keine Frosta-Aktion bei den Händlern der Region bekannt.<br><small>Prospekte für die Folgewoche erscheinen meist ab Donnerstag bis Sonntag.</small></div>`;
  return `<div class="woche-kopf"><h2>${titel}</h2><small>${zeit}</small></div><div class="wgitter">` + hs.map((h, i) => {
    const arr = gr[h].sort((a, b) => a.von.localeCompare(b.von) || Number(a.preis) - Number(b.preis));
    const fil = filialenVon(h), naechst = fil[0];
    const ort = naechst ? `${esc(naechst.ort.replace(/^\d{5}\s*/, ''))}${naechst.km != null ? ' · ' + String(naechst.km).replace('.', ',') + ' km' : ''}${fil.length > 1 ? ` · +${fil.length - 1} weitere` : ''}` : 'keine Filiale in der Nähe bekannt';
    const sz = schaetz.filter(z => z.haendler === h);
    // Laufzeit-Balken: Anteil der Woche, in dem mindestens ein Angebot gilt
    let von = 7, bis = -1;
    arr.forEach(a => { von = Math.min(von, Math.max(0, Math.round((tag(a.von) - mo) / 864e5))); bis = Math.max(bis, Math.min(6, Math.round((tag(a.bis) - mo) / 864e5))); });
    const balken = arr.length ? `<div class="balken-woche"><i style="left:${von / 7 * 100}%;width:${(bis - von + 1) / 7 * 100}%"></i></div>` : '';
    return `<div class="hd glas" style="--i:${i}">
      <button class="hd-kopf" data-filialen="${esc(h)}">${logo(h)}<span class="hd-name"><b>${esc(h)}</b><small>${ort}</small>${balken}</span>
        <svg class="hd-pfeil" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></button>
      ${arr.map((a, j) => zeile(a, j, mo)).join('')}${sz.map((z, j) => schaetzZeile(z, arr.length + j)).join('')}</div>`;
  }).join('') + '</div>';
}
function zeigeWoche() {
  const l = gefiltert();
  const diese = l.filter(a => ueberlappt(a, heute, W.so));
  const naechste = l.filter(a => ueberlappt(a, W.nmo, W.nso));
  const hatD = new Set(diese.map(a => a.haendler)), hatN = new Set(naechste.map(a => a.haendler));
  const sD = PROG.filter(z => z.naechste && z.naechste >= W.mo && z.naechste <= W.so && !hatD.has(z.haendler));
  const sN = PROG.filter(z => z.naechste && z.naechste >= W.nmo && z.naechste <= W.nso && !hatN.has(z.haendler));
  const billig = [...diese, ...naechste].filter(a => a.preis).sort((a, b) => a.preis - b.preis)[0];
  const marke = opt.marke === 'alle' ? D.marken.join(' / ') : opt.marke;
  const alt = (Date.now() - new Date(D.stand)) / 864e5;
  const antwort = diese.length || naechste.length
    ? `${marke} gibt es ${hatD.size ? `<em>jetzt bei ${[...hatD].join(', ')}</em>` : 'diese Woche nirgends in der Region'}${hatN.size ? ` und <em>kommende Woche bei ${[...hatN].join(', ')}</em>` : ''}.`
    : `Gerade keine bekannte ${esc(marke)}-Aktion in der Region.`;
  $('#s-woche').innerHTML = `<div class="held glas"><div class="frage">Wo ist ${esc(marke)} im Angebot?</div>
      <div class="antwort">${antwort}</div>
      <div class="zahlen"><div class="zahl jetzt"><b data-zahl="${diese.length}">0</b><span>Angebote diese Woche</span></div>
        <div class="zahl bald"><b data-zahl="${naechste.length}">0</b><span>kommende Woche (bekannt)</span></div>
        ${billig ? `<div class="zahl"><b style="color:var(--gelb)">${euro(billig.preis)}</b><span>günstigstes · ${esc(billig.haendler)}</span></div>` : ''}</div></div>
    ${alt > 3 ? `<div class="hinweis glas" style="border-color:#ffc54260"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="color:var(--gelb)"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg><span>Daten sind ${Math.floor(alt)} Tage alt – bitte <code>abruf.py</code> neu laufen lassen.</span></div>` : ''}
    ${wochenBlock('Diese Woche', W.mo, W.so, diese, sD)}
    ${wochenBlock('Kommende Woche', W.nmo, W.nso, naechste, sN)}
    <div class="hinweis glas"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>
      <span>Prospektpreise gelten für die <b>Händlerregion</b>, nicht filialgenau – im Laden kann es abweichen. „Kommende Woche“ zeigt nur bereits veröffentlichte Prospekte; Einträge mit <span class="pill schaetz">Schätzung</span> sind nur aus dem bisherigen Rhythmus hochgerechnet, nicht angekündigt. Tipp auf einen Händler zeigt die Filialen.</span></div>`;
  zaehlen($('#s-woche'));
}
function zaehlen(root) {
  root.querySelectorAll('[data-zahl]').forEach(el => {
    const z = +el.dataset.zahl; if (wenigBewegung() || !z) { el.textContent = z; return }
    const t0 = performance.now(), dauer = 700;
    const f = t => { const p = Math.min(1, (t - t0) / dauer); el.textContent = Math.round(z * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f) };
    requestAnimationFrame(f);
  });
}

// ---------- Alle Angebote (Karten) ----------
function karte(a, i) {
  const rab = a.statt && a.preis ? Math.round((1 - a.preis / a.statt) * 100) : null;
  const zeit = tageBis(a.von) > 0 ? `<span class="pill bald">ab ${fmt(a.von)}</span>` :
    `<span>bis ${fmt(a.bis)}${tageBis(a.bis) === 0 ? ' · letzter Tag' : ''}</span>`;
  const top = /deutlich unter|attraktiv/i.test(a.einschaetzung || '') ? '<span class="pill top">Top-Preis</span>' : '';
  return `<a class="karte glas" style="--i:${i}" href="${esc(a.url)}" target="_blank" rel="noopener" data-log="Angebot geöffnet: ${esc(a.titel)}">
    <img loading="lazy" src="${esc(a.bild)}" alt="" onerror="this.style.visibility='hidden'">
    <div class="txt"><div class="t">${esc(a.titel)}</div>
      <div class="h"><span class="pill ${inRegion(a.haendler) ? 'region' : ''}">${esc(a.haendler)}</span>${zeit}${top}</div>
      <div class="preis"><b>${euro(a.preis)}</b>${a.statt ? `<s>${euro(a.statt)}</s>` : ''}${rab > 0 ? `<span class="pz">−${rab} %</span>` : ''}</div>
    </div></a>`;
}
const leer = t => `<div class="leer glas">${t}</div>`;
function zeigeAngebote() {
  const l = gefiltert();
  const jetzt = l.filter(a => tageBis(a.von) <= 0).sort((a, b) => a.bis.localeCompare(b.bis));
  const bald = l.filter(a => tageBis(a.von) > 0).sort((a, b) => a.von.localeCompare(b.von));
  let h = `<h2>${jetzt.length} jetzt gültig</h2>` + (jetzt.length ? `<div class="gitter">${jetzt.map(karte).join('')}</div>` : leer('Gerade keine Aktion bei den gewählten Händlern.'));
  const gruppen = {}; bald.forEach(a => (gruppen[a.von] ??= []).push(a));
  let i = jetzt.length;
  for (const [von, arr] of Object.entries(gruppen)) h += `<h2>ab ${fmt(von)} · in ${tageBis(von)} Tag${tageBis(von) === 1 ? '' : 'en'}</h2><div class="gitter">${arr.map(a => karte(a, i++)).join('')}</div>`;
  if (!bald.length) h += `<h2>Angekündigt</h2>` + leer('Noch keine angekündigten Angebote.<br>Prospekte erscheinen meist ab Donnerstag/Sonntag für die Folgewoche.');
  $('#s-angebote').innerHTML = h;
}

// ---------- Läden ----------
function filialListe(fs, j0 = 0) {
  return fs.map((f, j) => {
    const q = encodeURIComponent(f.name), adr = encodeURIComponent(`${f.strasse}, ${f.ort}`);
    const url = `https://maps.apple.com/?q=${q}&address=${adr}${f.lat ? `&ll=${f.lat},${f.lon}` : ''}`;
    return `<a class="laden" style="--j:${j + j0}" href="${url}" target="_blank" rel="noopener" data-log="Karte: ${esc(f.name)} ${esc(f.ort)}">
      <span class="karte-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg></span>
      <span class="mitte"><b>${esc(f.name)}</b><small>${esc(f.strasse)}, ${esc(f.ort)}</small>
        <small>${f.bestaetigt ? '' : '<span class="pill unsicher">unbestätigt</span> '}${esc(f.hinweis || '')}</small></span>
      ${f.km != null ? `<span class="km">${String(f.km).replace('.', ',')} km</span>` : ''}</a>`;
  }).join('');
}
function zeigeLaeden() {
  const hs = [...new Set((D.filialen || []).map(f => f.haendler))].sort((a, b) => (filialenVon(a)[0].km ?? 99) - (filialenVon(b)[0].km ?? 99));
  $('#s-laeden').innerHTML = `<h2>Märkte in Gransee &amp; Umgebung</h2>` + (hs.length ? hs.map(h => `<div class="laeden-gruppe glas hd" style="--i:0;opacity:1">
      <div class="hd-kopf" style="cursor:default">${logo(h)}<span class="hd-name"><b>${esc(h)}</b><small>${filialenVon(h).length} Filiale${filialenVon(h).length > 1 ? 'n' : ''}</small></span></div>
      ${filialListe(filialenVon(h))}</div>`).join('') : leer('Keine Filialdaten (filialen.json fehlt).')) +
    `<div class="hinweis glas"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>
      <span>Adressen recherchiert am ${D.filialen_stand || '04.12.2026'}; jede Adresse aus mindestens 2 Quellen, sonst „unbestätigt“. km = Luftlinie ab Gransee-Mitte. Tipp öffnet Apple Karten.</span></div>`;
}
function oeffneFilialen(h) {
  const fs = filialenVon(h);
  $('#blatt-titel').innerHTML = `${logo(h)}${esc(h)}`;
  $('#blatt-inhalt').innerHTML = (fs.length ? filialListe(fs) : leer('Keine Filiale in der Nähe bekannt.')) +
    `<div class="hinweis glas"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg><span>Prospektpreise gelten für die Händlerregion, nicht filialgenau.</span></div>`;
  const b = $('#blatt'), hg = $('#blatt-hg');
  b.hidden = hg.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => { b.classList.add('an'); hg.classList.add('an'); }));
  $('#blatt-zu').focus({ preventScroll: true });
  log('Filialen geöffnet: ' + h);
}
function schliesseBlatt() {
  const b = $('#blatt'), hg = $('#blatt-hg');
  if (b.hidden) return;
  b.classList.remove('an'); hg.classList.remove('an');
  setTimeout(() => { b.hidden = hg.hidden = true; }, wenigBewegung() ? 0 : 450);
}
$('#blatt-zu').onclick = schliesseBlatt; $('#blatt-hg').onclick = schliesseBlatt;
addEventListener('keydown', e => { if (e.key === 'Escape') schliesseBlatt() });
// Wischen nach unten schließt das Blatt
(() => { let y0 = null; const b = $('#blatt');
  b.addEventListener('touchstart', e => { y0 = $('#blatt-inhalt').scrollTop > 0 ? null : e.touches[0].clientY }, { passive: true });
  b.addEventListener('touchmove', e => { if (y0 == null) return; const dy = Math.max(0, e.touches[0].clientY - y0); b.style.transition = 'none'; b.style.transform = `translate(-50%,${dy}px)` }, { passive: true });
  b.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; b.style.transition = b.style.transform = ''; y0 = null; if (dy > 90) schliesseBlatt() });
})();

// ---------- Rhythmus ----------
function zeigeRhythmus() {
  const min = plus(heute, -90), max = plus(heute, 35);
  const pos = d => Math.max(0, Math.min(100, (d - min) / (max - min) * 100));
  $('#s-rhythmus').innerHTML = `<h2>Aktionswochen je Händler (90 Tage zurück + Schätzung 5 Wochen)</h2>` +
    (PROG.length ? PROG.map((z, i) => `<div class="rh glas" style="--i:${i}">
      <div class="kopf"><span>${esc(z.haendler)} <small style="color:var(--dim);font-weight:400">· ${esc(z.marke)}</small></span>
        <span class="pill ${z.naechste ? 'schaetz' : ''}">${z.naechste ? 'Schätzung: Woche ab ' + kurz(montag(z.naechste)) : 'zu wenig Daten'}</span></div>
      <div class="info">${z.wochen.length} Aktionswoche${z.wochen.length > 1 ? 'n' : ''} gesehen · zuletzt Woche ab ${fmt(z.letzte)}${z.schnitt ? ` · etwa alle ${z.schnitt} Tage (Median) · Sicherheit ${z.sicher}` : ''}</div>
      <div class="zeitstrahl">${z.wochen.map((x, j) => `<span class="p" style="left:${pos(tag(x))}%;animation-delay:${j * 70 + i * 50}ms"></span>`).join('')}
        ${z.naechste ? `<span class="p erw" style="left:${pos(z.naechste)}%"></span>` : ''}<span class="heute" style="left:${pos(heute)}%"></span></div>
    </div>`).join('') + `<div class="leer">Schätzung = mittlerer Abstand (Median) bisheriger Aktionswochen. Keine Ankündigung! Wird mit jedem Abruf genauer (Archiv wächst).</div>`
      : leer('Noch keine Verlaufsdaten.'));
}

// ---------- Mehr ----------
function zeigeMehr() {
  $('#s-mehr').innerHTML = `<h2>Einstellungen</h2><div class="glas">
    <div class="zeile"><span>Nur Händler in der Region<br><small>${esc(D.region)}</small></span><button class="schalter ${opt.nurRegion ? 'an' : ''}" id="sw-region" aria-label="Nur Region"></button></div>
    <div class="zeile"><span>Beobachtete Marken</span><small>${esc(D.marken.join(', '))}</small></div>
    <div class="zeile"><span>Datenstand</span><small>${new Date(D.stand).toLocaleString('de-DE')}</small></div>
    <div class="zeile"><span>Quelle</span><small>${esc(D.quelle)} (öffentliche Prospektdaten)</small></div>
    <div class="zeile"><span>Version App / Abruf</span><small>${VERSION} / ${esc(D.version ? 'v' + D.version : '–')}</small></div></div>
    <h2>Abruf-Protokoll</h2><div class="glas log">${esc((D.log || []).join('\n'))}</div>
    <h2>Logbuch</h2><div class="glas log">${esc(logbuch.join('\n')) || '–'}</div>
    <p style="margin:12px 4px"><button class="knopf" id="log-leeren">Logbuch leeren</button></p>`;
  $('#sw-region').onclick = () => { opt.nurRegion = !opt.nurRegion; LS.set('nurRegion', opt.nurRegion); log('Nur Region: ' + opt.nurRegion); alles(); };
  $('#log-leeren').onclick = () => { logbuch.length = 0; LS.set('log', []); zeigeMehr(); };
}

// ---------- Filter-Chips ----------
function zeigeFilter() {
  const hs = [...new Set(D.angebote.map(a => a.haendler))].filter(h => !opt.nurRegion || inRegion(h)).sort();
  if (!hs.includes(opt.haendler)) opt.haendler = 'alle';
  if (opt.marke !== 'alle' && !D.marken.includes(opt.marke)) opt.marke = 'alle';
  const ms = D.marken.length > 1 ? ['alle', ...D.marken].map(m => `<button class="chip ${opt.marke === m ? 'an' : ''}" data-m="${esc(m)}">${m === 'alle' ? 'Alle Marken' : esc(m)}</button>`).join('') : '';
  $('#filter').innerHTML = ms + ['alle', ...hs].map(h => `<button class="chip ${opt.haendler === h ? 'an' : ''}" data-h="${esc(h)}">${h === 'alle' ? 'Alle Händler' : esc(h)}</button>`).join('');
}
$('#filter').onclick = e => {
  const b = e.target.closest('.chip'); if (!b) return;
  if (b.dataset.h) opt.haendler = b.dataset.h; else { opt.marke = b.dataset.m; LS.set('marke', opt.marke); }
  alles();
};
function alles() { if (!D) return; zeigeFilter(); berechneRhythmus(); zeigeWoche(); zeigeAngebote(); zeigeLaeden(); zeigeRhythmus(); zeigeMehr(); }

// Klicks: Händler → Filialen, Links → Logbuch
document.addEventListener('click', e => {
  const h = e.target.closest('[data-filialen]'); if (h) { oeffneFilialen(h.dataset.filialen); return }
  const l = e.target.closest('[data-log]'); if (l) log(l.dataset.log);
});

// ---------- Leiste ----------
const REIHE = ['woche', 'angebote', 'laeden', 'rhythmus', 'mehr'];
const titel = { woche: 'Diese & kommende Woche', angebote: 'Alle Angebote', laeden: 'Läden in der Nähe', rhythmus: 'Rhythmus & Schätzung', mehr: 'Mehr' };
function zeiger() { const b = $('#leiste button.an'), z = $('#leiste .zeiger'); if (!b || !b.offsetWidth) return; z.style.left = b.offsetLeft + 'px'; z.style.width = b.offsetWidth + 'px'; }
function wechsle(s) {
  if (s === seite) return;
  const richtung = REIHE.indexOf(s) > REIHE.indexOf(seite) ? 'vor' : 'zurueck';
  const tausch = () => {
    seite = s;
    document.querySelectorAll('#leiste button, .seite').forEach(x => x.classList.toggle('an', x.dataset.s === s));
    $('#titel').textContent = titel[s];
    $('#filter').style.display = s === 'mehr' || s === 'laeden' ? 'none' : '';
    zeiger();
  };
  if (document.startViewTransition && !wenigBewegung()) {
    document.documentElement.dataset.richtung = richtung;
    document.startViewTransition(tausch).finished.finally(() => delete document.documentElement.dataset.richtung);
  } else tausch();
  log('Reiter: ' + s);
}
$('#leiste').onclick = e => { const b = e.target.closest('button'); if (b) wechsle(b.dataset.s); };
addEventListener('resize', zeiger);
// Neuer Tag (App über Nacht offen) → Wochen neu berechnen
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; const alt = heute.getTime(); setzeHeute(); if (heute.getTime() !== alt) { log('Neuer Tag – Ansicht neu berechnet'); alles(); } });

// ---------- Start ----------
$('#ver').textContent = VERSION;
async function laden() {
  const st = $('#status');
  try {
    const r = await fetch('daten.json?t=' + Date.now());
    if (!r.ok) throw new Error('HTTP ' + r.status);
    D = await r.json();
    if (!Array.isArray(D.angebote) || !Array.isArray(D.archiv)) throw new Error('daten.json unvollständig');
    D.filialen ||= []; D.marken ||= []; D.haendler_region ||= [];
    const alt = (Date.now() - new Date(D.stand)) / 36e5;
    st.className = 'status ' + (alt < 30 ? 'ok' : 'warte');
    st.querySelector('span').textContent = 'Stand ' + new Date(D.stand).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
    log(`Daten geladen: ${D.angebote.length} Angebote, ${D.filialen.length} Filialen`);
    alles(); requestAnimationFrame(zeiger);
  } catch (e) {
    st.className = 'status'; st.querySelector('span').textContent = 'keine Daten';
    log('Laden fehlgeschlagen: ' + e, 'fehler');
    $('#s-woche').innerHTML = leer('Daten konnten nicht geladen werden.<br><small>' + esc(e.message || e) + '</small>');
  }
}
laden();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => log('SW: ' + e, 'fehler'));
