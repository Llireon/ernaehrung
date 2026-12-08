// Logger -- Eintrag oeffnen (v81, Leone 08.12.): Zutaten mit Mengen, Makros und Mikros (je Eintrag und je Zutat);
// bearbeiten: Mengen, Zutat tauschen/dazu/weg, Uhrzeit/Tag, loeschen; "Nochmal essen" (Kopie fuer heute);
// "Claude, korrigier das" (Text/Sprache -> Claude rechnet genau diesen Eintrag neu); kcal: Claudes Zahl oder eigene.
// Gesendet wird append-only: {type: "aenderung", ziel_id, posten|ts_neu|geloescht} bzw. {type: "korrektur", ...};
// scripts/aenderungen.py wendet sie am PC und in der Cloud gleich an. Bis dahin legt tagebuch.js sie lokal darueber (AEK).
"use strict";
let eb = null;   // { orig, ed, kopie, ansicht, i, geaendert:{posten, ts}, neuTs, blatt }
const r1 = v => Math.round((+v || 0) * 10) / 10;
const ebName = q => { const p = q.pr && tsProdukt(q.pr); return p ? kurz(p) : (q.n || q.pr || "Zutat"); };
const ebEinheit = q => { const p = q.pr && tsProdukt(q.pr); return p && p.ml ? "ml" : "g"; };
const ebZeit = ts => `${tbTagText((ts || "").slice(0, 10))} · ${tsUhr(ts)}`;
const VERTRAUEN = { exakt: "exakt", gut: "gut", grob: "grob" };

function oeffneEintrag(e, { kopie = false } = {}){
  const ed = JSON.parse(JSON.stringify(e));
  if (kopie){ ed.ts = nowIso(); delete ed.lokal; delete ed.geaendert; }
  eb = { orig: e, ed, kopie, ansicht: "haupt", i: null, geaendert: {}, neuTs: null };
  eb.blatt = blattAuf(`<div class="eb"></div>`, "blatt-hoch");
  eb.blatt.style.setProperty("--tc", "var(--c-essen)");
  eb.blatt.addEventListener("click", ebKlick);
  ebZeichne();
}
const ebDirty = () => !!(eb.geaendert.posten || (eb.neuTs && eb.neuTs !== eb.orig.ts));
function ebSummen(){
  const ed = eb.ed;
  if ((ed.posten || []).length) Object.assign(ed, tbSumme(ed.posten));
}
function ebNeuG(q, g){
  const p = q.pr && tsProdukt(q.pr);
  if (p) Object.assign(q, { g, kcal: p.kcal * g / 100, p: (p.p || 0) * g / 100, kh: (p.kh || 0) * g / 100, f: (p.f || 0) * g / 100 });
  else {
    const f = q.g > 0 ? g / q.g : 0;
    Object.assign(q, { g, kcal: q.kcal * f, p: q.p * f, kh: q.kh * f, f: q.f * f });
    if (q.z) q.z = q.z.map(([pr, x]) => [pr, x * f]);
  }
}

// ---------- Zeichnen ----------
function ebZeichne(){
  const host = eb.blatt.querySelector(".eb"), ed = eb.ed;
  const a = eb.ansicht;
  if (a === "zutat") host.innerHTML = ebZutatHtml();
  else if (a === "suche") host.innerHTML = ebSucheHtml();
  else if (a === "korr") host.innerHTML = ebKorrHtml();
  else if (a === "zeit") host.innerHTML = ebZeitHtml();
  else if (a === "topf") host.innerHTML = ebTopfHtml();
  else if (a === "topfz") host.innerHTML = ebTopfZutatHtml();
  else host.innerHTML = ebHauptHtml();
  if (a === "zutat") ebZutatWalze();
  if (a === "topf") ebTopfWalze();
  if (a === "topfz") ebTopfZutatWalze();
  if (a === "korr"){ eb.rec = recorder(host.querySelector("#eb-rec")); eb.fot = fotoSammler(host.querySelector("#eb-fot")); }
  if (a === "suche"){ const i = host.querySelector("#eb-such"); i.focus(); ebSucheListe(); }
  const fuss = eb.blatt.querySelector(".eb-fuss");
  if (fuss) fuss.hidden = (a === "haupt" || a === "topf") && !(eb.kopie || ebDirty());   // Zutat-Ansichten: "fertig" immer
}
function ebHauptHtml(){
  const ed = eb.ed, o = eb.orig, ts = eb.neuTs || ed.ts;
  const sub = [ebZeit(ts), ed.v && VERTRAUEN[ed.v], ed.lokal && "noch nicht abgeglichen"].filter(Boolean).join(" · ");
  const titel = eb.kopie ? `${ed.t} – nochmal` : ed.t;
  const posten = ed.posten || [];
  const zeigeClaude = !eb.kopie && (ed.kc != null || ed.ks != null || ed.wartet);
  const claude = zeigeClaude ? `<div class="eb-claude">
      <span>${ed.kc != null ? `Claude ~${rnd(ed.kc)} kcal` : ed.wartet ? "Claude schätzt noch …" : "Claude: –"}
        · ${ed.ks != null ? `du ${rnd(ed.ks)}` : ed.kq === "claude" ? "Claudes Zahl gilt" : ed.wartet ? "noch ohne kcal" : "nicht bestätigt"}</span>
      <span class="row"><button class="chip" type="button" data-a="kc-claude"${ed.kc == null ? " disabled" : ""}>Claudes kcal</button>
      <button class="chip" type="button" data-a="kc-selbst">eigene kcal</button></span></div>` : "";
  const zut = posten.length ? posten.map((q, i) => `<button class="eb-z" type="button" data-z="${i}">
      <span>${esc(ebName(q))}${q.gs ? " <small>geschätzt</small>" : ""}</span>
      <span class="eb-z-g">${zahl(r1(q.g))} ${ebEinheit(q)}</span><span class="eb-z-k">${rnd(q.kcal)}<small>kcal</small></span></button>`).join("")
    : `<p class="sub">${ed.wartet ? "Zutaten kommen, sobald Claude das Essen zerlegt hat." : "Für diesen Eintrag sind keine Zutaten gespeichert."}</p>`;
  const flasche = ed.art === "flasche";
  return `${blattKopf(titel, sub)}
    ${ed.b && !eb.kopie ? `<p class="eb-b">${esc(ed.b)}</p>` : ""}
    <div class="eb-makro">${ed.wartet ? `<span><b>…</b>kcal</span>` : makroZeile(ed)}</div>
    ${claude}
    <h2>Zutaten</h2><div class="eb-zl">${zut}</div>
    ${flasche || ed.wartet ? "" : `<div class="row eb-plusrow"><button class="chip eb-plus" type="button" data-a="dazu">+ Zutat</button>
      ${ebTopfAnteil() ? `<button class="chip eb-plus" type="button" data-a="topf">🍲 Ganzer Topf · ${pct(ebTopfAnteil())} %</button>` : ""}</div>`}
    ${eb.kopie ? "" : `<div class="eb-akt">
      <button class="k" type="button" data-a="zeit">🕒<small>Zeit / Tag</small></button>
      <button class="k" type="button" data-a="nochmal"${posten.length && !flasche ? "" : " disabled"}>↻<small>Nochmal essen</small></button>
      <button class="k" type="button" data-a="korr"${flasche ? " disabled" : ""}>✎<small>Claude korrigiert</small></button>
      <button class="k eb-weg" type="button" data-a="loeschen">🗑<small>Löschen</small></button></div>`}
    <h2 class="eb-nh">Nährstoffe</h2>${naehrHtml(posten, ed.wartet || posten.length ? 0 : 1)}
    <div class="eb-fuss"><button class="go" type="button" data-a="speichern">${eb.kopie ? "Für heute eintragen" : "Änderung speichern"}</button></div>`;
}
function ebZutatHtml(){
  const q = eb.ed.posten[eb.i];
  const p = q.pr && tsProdukt(q.pr);
  return `<div class="blatt-kopf"><button class="link" type="button" data-a="zurueck">‹ zurück</button>
      <b>${esc(ebName(q))}${p && marke(p) ? `<small>${esc(marke(p))}</small>` : ""}</b>
      <button class="icon-btn" type="button" data-blatt-zu aria-label="Schließen">×</button></div>
    ${q.n && !q.pr ? `<p class="eb-b">${esc(q.n)}</p>` : ""}
    <div class="wz-lab"><span>Menge</span><span class="d">Zahl antippen = eintippen</span></div>
    <div id="eb-wz"></div>
    ${p && p.st ? `<div class="quick" id="eb-st">${[1, 2, 3, 4].map(n => `<button class="chip" type="button" data-st="${n}">${n} Stück</button>`).join("")}</div>` : ""}
    <div class="eb-makro" id="eb-zm">${makroZeile(q)}</div>
    ${p ? `<p class="sub">je 100 ${p.ml ? "ml" : "g"}: ${rnd(p.kcal)} kcal · ${komma(p.p)} g Protein · ${komma(p.kh)} g KH · ${komma(p.f)} g Fett${p.ph ? " · Platzhalterwerte" : ""}</p>`
        : q.z ? `<p class="sub">Geschätztes Gericht aus ${q.z.length} Komponenten.</p>` : `<p class="sub">Geschätzt, ohne Produktdaten.</p>`}
    <div class="eb-akt eb-akt2">
      <button class="k" type="button" data-a="tauschen">⇄<small>Tauschen</small></button>
      <button class="k" type="button" data-a="etikett">🏷<small>Etikett</small></button>
      <button class="k eb-weg" type="button" data-a="entfernen">🗑<small>Entfernen</small></button></div>
    <h2>Nährstoffe dieser Zutat</h2><div id="eb-zn">${naehrHtml([q])}</div>
    <div class="eb-fuss"><button class="go" type="button" data-a="zurueck">fertig</button></div>`;
}
function ebZutatWalze(){
  const q = eb.ed.posten[eb.i];
  let init = true;     // die Walze meldet beim Aufbau den gerundeten Startwert -- das ist keine Aenderung
  const w = walze(eb.blatt.querySelector("#eb-wz"), { min: 0, max: 3000, step: 1, einheit: ebEinheit(q), start: Math.round(q.g),
    tipNk: 1, onChange: v => {
      if (init || v == null || Math.abs(v - q.g) < 1e-9 || !eb || eb.ansicht !== "zutat") return;
      ebNeuG(q, v); eb.geaendert.posten = true; ebSummen();
      const zm = eb.blatt.querySelector("#eb-zm"), zn = eb.blatt.querySelector("#eb-zn");
      if (zm) zm.innerHTML = makroZeile(q);
      if (zn) zn.innerHTML = naehrHtml([q]);
    } });
  if (q.g % 1) w.genau(r1(q.g));   // krumme Mengen (Topfanteil) genau zeigen
  init = false;
  eb.blatt.querySelectorAll("[data-st]").forEach(b => b.onclick = () => {
    const p = tsProdukt(q.pr); if (p && p.st) w.set(Math.round(+b.dataset.st * p.st * 10) / 10);
  });
}
function ebSucheHtml(){
  return `<div class="blatt-kopf"><button class="link" type="button" data-a="zurueck">‹ zurück</button>
      <b>${eb.suche === "tauschen" ? "Zutat tauschen" : "Zutat hinzufügen"}</b>
      <button class="icon-btn" type="button" data-blatt-zu aria-label="Schließen">×</button></div>
    <input id="eb-such" type="search" autocomplete="off" placeholder="Produkt suchen …" aria-label="Produkt suchen">
    <div class="se-liste" id="eb-such-l"></div>`;
}
function ebSucheListe(){
  const q = (eb.blatt.querySelector("#eb-such") || {}).value || "";
  const t = seTreffer(q.trim());
  eb.blatt.querySelector("#eb-such-l").innerHTML = t.map(p => `<button class="se-p" type="button" data-p="${esc(p.id)}">
    <span>${esc(kurz(p))}${marke(p) ? ` <small>${esc(marke(p))}</small>` : ""}</span>
    <small>${Math.round(p.kcal)} kcal · ${komma(p.p)} P</small></button>`).join("") || `<p class="hint">Nichts gefunden.</p>`;
}
function ebKorrHtml(){
  return `<div class="blatt-kopf"><button class="link" type="button" data-a="zurueck">‹ zurück</button>
      <b>Claude, korrigier das</b>
      <button class="icon-btn" type="button" data-blatt-zu aria-label="Schließen">×</button></div>
    <p class="sub">Beschreib, was nicht stimmt (z. B. „300 g Thunfisch im Topf statt 250“), oder häng ein Foto an (z. B. das Etikett
      einer Zutat). Claude rechnet genau diesen Eintrag neu, es entsteht kein neues Essen.</p>
    <textarea id="eb-korr-t" aria-label="Korrektur" placeholder="Was soll Claude ändern?" style="margin-top:12px">${esc(eb.korrText || "")}</textarea>
    <div id="eb-fot"></div>
    <div id="eb-rec" class="rec"></div>
    <button class="go" type="button" data-a="korr-senden">an Claude schicken</button>`;
}
// ---------- Ganzer Topf (Leone 08.12.): Topf-Mengen und Anteil in % aendern, der Teller folgt ----------
// Posten mit anteil_topf (at) sind Teller = Topf x Anteil; Posten ohne at liegen nur auf dem Teller (z. B. Kaese).
const pct = a => komma(a * 100, Number.isInteger(+(a * 1000).toFixed(6)) ? 1 : 2);
const ebTopfPosten = () => (eb.ed.posten || []).map((q, i) => ({ q, i })).filter(x => x.q.at > 0);
function ebTopfAnteil(){
  const t = ebTopfPosten(); if (!t.length) return 0;
  const h = {}; t.forEach(x => { const k = x.q.at.toFixed(4); h[k] = (h[k] || 0) + 1; });
  return +Object.entries(h).sort((a, b) => b[1] - a[1])[0][0];      // haeufigster Anteil
}
const ebTopfG = q => { const t = q.g / q.at, r = Math.round(t); return Math.abs(t - r) < 0.25 ? r : t; };   // Teller auf 0,1 g gerundet
function ebTopfHtml(){
  const t = ebTopfPosten(), rest = (eb.ed.posten || []).length - t.length;
  return `<div class="blatt-kopf"><button class="link" type="button" data-a="zurueck">‹ zurück</button>
      <b>Ganzer Topf<small>dein Teller = Topf × Anteil</small></b>
      <button class="icon-btn" type="button" data-blatt-zu aria-label="Schließen">×</button></div>
    <div class="wz-lab"><span>Dein Anteil</span><span class="d">Zahl antippen = eintippen · Teller ÷ Topf</span></div>
    <div id="eb-tw"></div>
    <div class="eb-makro" id="eb-tm">${makroZeile(eb.ed)}</div>
    <h2>Im Topf</h2><div class="eb-zl">${t.map(({ q, i }) => `<button class="eb-z" type="button" data-tz="${i}">
      <span>${esc(ebName(q))}</span><span class="eb-z-g">${zahl(r1(ebTopfG(q)))} ${ebEinheit(q)}</span>
      <span class="eb-z-k">${rnd(q.kcal / q.at)}<small>kcal</small></span></button>`).join("")}</div>
    <p class="sub">Topf gesamt ${rnd(t.reduce((s, x) => s + x.q.kcal / x.q.at, 0))} kcal${rest ? ` · ${rest} Zutat${rest > 1 ? "en" : ""} nur auf deinem Teller` : ""}.</p>
    <div class="eb-fuss"><button class="go" type="button" data-a="speichern">Änderung speichern</button></div>`;
}
function ebTopfWalze(){
  const a0 = +(ebTopfAnteil() * 100).toFixed(2);
  let init = true;
  const w = walze(eb.blatt.querySelector("#eb-tw"), { min: 0, max: 100, step: 0.5, einheit: "%", start: a0, tipNk: 2,
    fmt: v => komma(v, Number.isInteger(v * 10) ? 1 : 2),
    onChange: v => {
      if (init || v == null || !(v > 0) || !eb || eb.ansicht !== "topf" || Math.abs(v - ebTopfAnteil() * 100) < 1e-6) return;
      for (const { q } of ebTopfPosten()){ const topf = ebTopfG(q); q.at = v / 100; ebNeuG(q, topf * q.at); }
      eb.geaendert.posten = true; ebSummen();
      const tm = eb.blatt.querySelector("#eb-tm"); if (tm) tm.innerHTML = makroZeile(eb.ed);
      eb.blatt.querySelectorAll("[data-tz]").forEach(b => { const q = eb.ed.posten[+b.dataset.tz];
        b.querySelector(".eb-z-k").innerHTML = `${rnd(q.kcal / q.at)}<small>kcal</small>`; });
      const f = eb.blatt.querySelector(".eb-fuss"); if (f) f.hidden = !ebDirty();
    } });
  if (Math.abs(a0 * 2 - Math.round(a0 * 2)) > 1e-9) w.genau(a0);
  init = false;
  const f = eb.blatt.querySelector(".eb-fuss"); if (f) f.hidden = !ebDirty();
}
function ebTopfZutatHtml(){
  const q = eb.ed.posten[eb.i];
  return `<div class="blatt-kopf"><button class="link" type="button" data-a="zurueck">‹ zurück</button>
      <b>${esc(ebName(q))}<small>Menge im ganzen Topf</small></b>
      <button class="icon-btn" type="button" data-blatt-zu aria-label="Schließen">×</button></div>
    <div class="wz-lab"><span>Im Topf</span><span class="d">Zahl antippen = eintippen</span></div>
    <div id="eb-tzw"></div>
    <p class="sub" id="eb-tzt">davon auf deinem Teller: ${zahl(r1(q.g))} ${ebEinheit(q)} (${pct(q.at)} %)</p>
    <div class="eb-fuss"><button class="go" type="button" data-a="zurueck">fertig</button></div>`;
}
function ebTopfZutatWalze(){
  const q = eb.ed.posten[eb.i], t0 = r1(ebTopfG(q));
  let init = true;
  const w = walze(eb.blatt.querySelector("#eb-tzw"), { min: 0, max: 5000, step: 1, einheit: ebEinheit(q), start: Math.round(t0), tipNk: 1,
    onChange: v => {
      if (init || v == null || !eb || eb.ansicht !== "topfz" || Math.abs(v - ebTopfG(q)) < 1e-6) return;
      ebNeuG(q, v * q.at); eb.geaendert.posten = true; ebSummen();
      const t = eb.blatt.querySelector("#eb-tzt");
      if (t) t.textContent = `davon auf deinem Teller: ${zahl(r1(q.g))} ${ebEinheit(q)} (${pct(q.at)} %)`;
    } });
  if (t0 % 1) w.genau(t0);
  init = false;
}

function ebZeitHtml(){
  const ts = eb.neuTs || eb.ed.ts;
  return `<div class="blatt-kopf"><button class="link" type="button" data-a="zurueck">‹ zurück</button>
      <b>Zeit und Tag</b>
      <button class="icon-btn" type="button" data-blatt-zu aria-label="Schließen">×</button></div>
    <div class="grid g2" style="margin-top:8px">
      <label class="eb-feld"><span>Tag</span><input type="date" id="eb-datum" value="${ts.slice(0, 10)}" max="${heuteTag()}"></label>
      <label class="eb-feld"><span>Uhrzeit</span><input type="time" id="eb-uhr" value="${ts.slice(11, 16)}"></label></div>
    <button class="go" type="button" data-a="zeit-ok">übernehmen</button>`;
}

// ---------- Aktionen ----------
async function ebKlick(ev){
  if (!eb) return;
  const tz = ev.target.closest("[data-tz]");
  if (tz){ eb.ansicht = "topfz"; eb.i = +tz.dataset.tz; return ebZeichne(); }
  const zb = ev.target.closest("[data-z]");
  if (zb){ eb.ansicht = "zutat"; eb.i = +zb.dataset.z; return ebZeichne(); }
  const pb = ev.target.closest("[data-p]");
  if (pb){ return ebProduktGewaehlt(pb.dataset.p); }
  const b = ev.target.closest("[data-a]"); if (!b || b.disabled) return;
  const a = b.dataset.a, ed = eb.ed;
  if (a === "zurueck"){ eb.ansicht = eb.ansicht === "suche" && eb.suche === "tauschen" ? "zutat" : eb.ansicht === "topfz" ? "topf" : "haupt"; return ebZeichne(); }
  if (a === "topf"){ eb.ansicht = "topf"; return ebZeichne(); }
  if (a === "dazu"){ eb.ansicht = "suche"; eb.suche = "dazu"; return ebZeichne(); }
  if (a === "tauschen"){ eb.ansicht = "suche"; eb.suche = "tauschen"; return ebZeichne(); }
  if (a === "entfernen"){
    ed.posten.splice(eb.i, 1); eb.geaendert.posten = true; ebSummen(); eb.ansicht = "haupt"; return ebZeichne();
  }
  if (a === "zeit"){ eb.ansicht = "zeit"; return ebZeichne(); }
  if (a === "zeit-ok"){
    const d = eb.blatt.querySelector("#eb-datum").value, u = eb.blatt.querySelector("#eb-uhr").value;
    if (d && u) eb.neuTs = isoMit(u, d);
    eb.ansicht = "haupt"; return ebZeichne();
  }
  if (a === "korr"){ eb.korrText = ""; eb.ansicht = "korr"; return ebZeichne(); }
  if (a === "etikett"){   // v84: Etikett zu einer Zutat nachreichen -> Korrektur mit Foto, kein neues Essen
    eb.korrText = `Etikett für ${ebName(ed.posten[eb.i])}, Werte bitte übernehmen`; eb.ansicht = "korr"; return ebZeichne();
  }
  if (a === "korr-senden") return ebKorrSenden();
  if (a === "nochmal"){ const o = eb.orig; blattZu(eb.blatt); return oeffneEintrag(o, { kopie: true }); }
  if (a === "loeschen") return ebLoeschen();
  if (a === "kc-claude") return ebKcal(null);
  if (a === "kc-selbst"){
    const start = ed.ks ?? (ed.kc != null ? Math.round(ed.kc / 10) * 10 : (ed.kcal ? rnd(ed.kcal) : 500));
    return zahlEingabe({ titel: "Deine kcal für diesen Eintrag", wert: start, einheit: "kcal", nk: 0 }, v => { if (v > 0) ebKcal(v); });
  }
  if (a === "speichern") return eb.kopie ? ebKopieSenden() : ebSpeichern();
}
function ebProduktGewaehlt(id){
  const p = tsProdukt(id); if (!p) return;
  const ed = eb.ed;
  if (eb.suche === "tauschen"){
    const q = ed.posten[eb.i], g = q.g;
    for (const k of ["n", "z", "gs"]) delete q[k];
    q.pr = id; ebNeuG(q, g);
  } else {
    ed.posten = ed.posten || [];
    ed.posten.push({ pr: id, g: 0, kcal: 0, p: 0, kh: 0, f: 0 });
    eb.i = ed.posten.length - 1;
    ebNeuG(ed.posten[eb.i], p.g || p.st || 100);
  }
  eb.geaendert.posten = true; ebSummen(); eb.ansicht = "zutat"; ebZeichne();
}
const logPosten = q => ({ produkt: q.pr || null, menge_g: r1(q.g),
  naehrwerte: { kcal: r1(q.kcal), kh: r1(q.kh), protein: r1(q.p), fett: r1(q.f) },
  ...(q.pr ? {} : { name: q.n || "Zutat" }), ...(q.z ? { zutaten: q.z.map(([pr, g]) => ({ produkt: pr, menge_g: r1(g) })) } : {}),
  ...(q.gs ? { geschaetzt: true } : {}), ...(q.at ? { anteil_topf: +q.at.toFixed(4) } : {}) });
const logSumme = s => ({ kcal: r1(s.kcal), kh: r1(s.kh), protein: r1(s.p), fett: r1(s.f) });
function aeMerke(a){
  const grenze = isoAus(new Date(Date.now() - 4 * 864e5));
  const l = ls.get(AEK, []).filter(x => (x.ts || "") >= grenze);
  l.push(a); ls.set(AEK, l);
}
async function ebSpeichern(){
  if (!ebDirty()) return;
  const ed = eb.ed, o = eb.orig, a = { type: "aenderung", ziel_id: o.id };
  if (eb.geaendert.posten){ a.posten = ed.posten.map(logPosten); a.summe = logSumme(tbSumme(ed.posten)); }
  if (eb.neuTs && eb.neuTs !== o.ts) a.ts_neu = eb.neuTs;
  const p = await eintragen(a, { ts: nowIso(), quiet: true });
  aeMerke({ id: p.id, ts: p.ts, ziel_id: o.id, posten: a.posten ? ed.posten : null, neu_ts: a.ts_neu || null,
            _e: { ...ed, ts: a.ts_neu || o.ts } });
  blattZu(eb.blatt); eb = null;
  if (a.ts_neu && a.ts_neu.slice(0, 10) !== tbTag) toast(`verschoben auf ${tbTagText(a.ts_neu.slice(0, 10))}`);
  else toast("Änderung gespeichert");
  tbRender(); setTimeout(() => tsNachsehen(), 20000);
}
async function ebLoeschen(){
  const o = eb.orig;
  if (!(await frage(`„${o.t}“ löschen?`, "löschen", { gefahr: true }))) return;
  const p = await eintragen({ type: "aenderung", ziel_id: o.id, geloescht: true }, { ts: nowIso(), quiet: true });
  aeMerke({ id: p.id, ts: p.ts, ziel_id: o.id, geloescht: true });
  blattZu(eb.blatt); eb = null; toast("gelöscht"); tbRender();
}
async function ebKcal(kcal){
  const o = eb.orig;
  await eintragen(kcal == null ? { type: "korrektur", ziel_id: o.id, kcal_selbst: null, claude_kcal: true }
                               : { type: "korrektur", ziel_id: o.id, kcal_selbst: kcal }, { ts: nowIso(), quiet: true });
  blattZu(eb.blatt); eb = null;
  toast(kcal == null ? "Claudes kcal gelten" : `${kcal} kcal übernommen`); tbRender();
}
async function ebKorrSenden(){
  const text = eb.blatt.querySelector("#eb-korr-t").value.trim(), audio = eb.rec && eb.rec.get();
  const fotos = eb.fot ? eb.fot.get() : [];
  if (audio === "laeuft") return toast("Aufnahme erst stoppen");
  if (!text && !audio && !fotos.length) return toast("Text, Foto oder Sprachnachricht nötig");
  const o = eb.orig;
  await eintragen({ type: "korrektur", ziel_id: o.id, text: text || null },
                  { ts: nowIso(), quiet: true, medien: [...fotos, ...(audio ? [audio] : [])] });
  blattZu(eb.blatt); eb = null;
  toast("an Claude geschickt – Ergebnis in ~1 min"); setTimeout(() => tsNachsehen(), 20000);
}
async function ebKopieSenden(){
  const ed = eb.ed, o = eb.orig;
  if (!(ed.posten || []).length) return toast("keine Zutaten");
  const s = tbSumme(ed.posten);
  await eintragen({ type: "essen", schnell: true, vertrauen: ed.v || "gut", gegessen: true, kopie_von: o.id, titel: ed.t,
                    beschreibung: `${ed.t} (nochmal, wie ${tbDatumText(o.ts.slice(0, 10))})`,
                    posten: ed.posten.map(logPosten), summe: logSumme(s) }, { ts: nowIso() });
  blattZu(eb.blatt); eb = null;
  if (tbTag !== heuteTag()) tbGehe(heuteTag()); else tbRender();
}
document.addEventListener("input", ev => { if (ev.target.id === "eb-such" && eb) ebSucheListe(); });
