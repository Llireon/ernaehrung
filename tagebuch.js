// Logger -- Tagebuch (v81, Leone 08.12.): Tage vor/zurueck (Pfeile, Wischen, Datumswahl), kcal-Halbkreis + Ringe
// KH/Protein/Fett, Zeitleiste der Eintraege, Ziel-Zerlegung, Naehrstoffe des Tages, +Essen-Blatt, Sync-Blatt.
// Vortage kommen als feedback/tage/<datum>.json (scripts/tage_push.py; Cloud: feedback/cloud/tage/), heute zusaetzlich
// die eigenen, noch nicht abgeglichenen Eintraege (tsMerke, TSE). Lokale Aenderungen (eintrag.js, AEK) und
// kcal-Korrekturen liegen idempotent darueber, bis der Abgleich sie kennt.
"use strict";
const TGK = "ernaehrung.tage.v1", AEK = "ernaehrung.aenderungen.v1", ESK = "ernaehrung.essen.ansicht";
const TB_AB = "2026-10-17";
let tbTag = heuteTag(), tbIstHeute = true, tbCache = ls.get(TGK, {}), tbLaedt = {}, tbGewischt = 0;
const tbDatum = t => new Date(t + "T12:00:00");
const tbPlus = (t, n) => { const d = tbDatum(t); d.setDate(d.getDate() + n); return isoAus(d).slice(0, 10); };
const WTK = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."];
const tbDatumText = t => { const d = tbDatum(t); return `${WTK[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`; };
function tbTagText(t){
  const h = heuteTag();
  return t === h ? "Heute" : t === tbPlus(h, -1) ? "Gestern" : tbDatumText(t);
}
const rnd = v => Math.round(+v || 0);

// ---------- Blaetter (von unten) ----------
function blattAuf(html, klasse = ""){
  const b = document.createElement("div"); b.className = "blatt";
  b.innerHTML = `<div class="blatt-in ${klasse}">${html}</div>`;
  document.body.appendChild(b); document.body.classList.add("blatt-offen");
  b.addEventListener("click", ev => { if (ev.target === b || ev.target.closest("[data-blatt-zu]")) blattZu(b); });
  return b;
}
function blattZu(b){
  b.remove();
  if (!$$(".blatt").some(x => !x.hidden)) document.body.classList.remove("blatt-offen");
}
const blattKopf = (titel, sub = "") => `<div class="blatt-kopf"><b>${esc(titel)}${sub ? `<small>${esc(sub)}</small>` : ""}</b>
  <button class="icon-btn" type="button" data-blatt-zu aria-label="Schließen">×</button></div>`;

// ---------- Daten ----------
async function tbHole(t, sofort){
  const c = tbCache[t], alter = c ? Date.now() - (c.geholt || 0) : Infinity;
  const frisch = t >= tbPlus(heuteTag(), -1) ? 60e3 : 6 * 3600e3;
  if ((!sofort && alter < frisch) || tbLaedt[t]) return;
  tbLaedt[t] = 1;
  try {
    const j = await holeFeedback(`tage/${t}.json`);
    if (j && j.tag === t){ tbCache[t] = { d: j, geholt: Date.now() }; tbSpeichern(); if (t === tbTag) tbRender(); }
  } finally { delete tbLaedt[t]; }
}
function tbSpeichern(){
  const k = Object.keys(tbCache).sort();
  while (k.length > 24) delete tbCache[k.shift()];
  ls.set(TGK, tbCache);
}
const tbSumme = liste => {
  const s = { kcal: 0, p: 0, kh: 0, f: 0 };
  for (const e of liste) if (!e.wartet) for (const k in s) s[k] += +e[k] || 0;
  return s;
};
// Eintrag auf neue kcal skalieren (eigene Zahl bzw. Claudes), Posten und Makros folgen -- wie cloud_schaetzung.anwenden
function tbSkaliere(e, kcal){
  if (kcal == null) return;
  if (e.wartet || !(e.kcal > 0)){ Object.assign(e, { kcal, wartet: 0 }); return; }
  const f = kcal / e.kcal;
  for (const k of ["kcal", "p", "kh", "f"]) e[k] = (+e[k] || 0) * f;
  e.posten = (e.posten || []).map(q => ({ ...q, g: q.g * f, kcal: q.kcal * f, p: q.p * f, kh: q.kh * f, f: q.f * f,
                                          ...(q.z ? { z: q.z.map(([pr, g]) => [pr, g * f]) } : {}) }));
}
// Alles, was an Tag t steht: Server-Stand + Eigenes + lokale Aenderungen/Korrekturen (in Zeitfolge)
function tbEintraege(t){
  const d = (tbCache[t] || {}).d;
  const liste = d ? d.eintraege.map(e => ({ ...e, posten: (e.posten || []).map(q => ({ ...q })) })) : [];
  const da = new Set([...liste.map(e => e.id), ...((d && d.weg) || [])]);   // v85: weg = am PC/in der Cloud geloescht
  const tse = ls.get(TSE, []);
  for (const x of tse) if (x.e && x.tag === t && !da.has(x.id)){ liste.push({ ...x.e, posten: (x.e.posten || []).map(q => ({ ...q })), lokal: 1 }); da.add(x.id); }
  const ops = [...ls.get(AEK, []).map(a => ({ ...a, _a: 1 })),
               ...tse.filter(x => x.korrektur && "kcal" in x.korrektur && (x.korrektur.kcal != null || x.korrektur.claude))
                     .map(x => ({ ts: x.ts, ziel_id: x.korrektur.ziel_id, kcal: x.korrektur.kcal, claude: x.korrektur.claude }))]
    .sort((a, b) => (a.ts || "").localeCompare(b.ts || ""));
  for (const a of ops){
    let i = liste.findIndex(e => e.id === a.ziel_id);
    if (!a._a){                                     // kcal-Korrektur
      if (i < 0) continue;
      const e = liste[i], ziel = a.claude ? e.kc : a.kcal;
      if (ziel == null) continue;
      tbSkaliere(e, ziel); e.ks = a.claude ? null : a.kcal; e.kq = a.claude ? "claude" : "du";
      continue;
    }
    if (a.geloescht){ if (i >= 0) liste.splice(i, 1); continue; }
    if (a.neu_ts){
      const nt = a.neu_ts.slice(0, 10);
      if (nt !== t){ if (i >= 0) liste.splice(i, 1); continue; }
      if (i < 0 && a._e){ liste.push({ ...a._e, posten: (a._e.posten || []).map(q => ({ ...q })), lokal: 1 }); i = liste.length - 1; }
      if (i >= 0) liste[i].ts = a.neu_ts;
    }
    if (i >= 0 && a.posten){
      Object.assign(liste[i], { posten: a.posten.map(q => ({ ...q })), ...tbSumme(a.posten), wartet: 0, geaendert: 1 });
    }
  }
  return liste.sort((a, b) => (a.ts || "").localeCompare(b.ts || ""));
}
// Ziel des Tages. Heute: tag.json (live, inkl. Schritte-Regel), sonst die Tagesdatei.
// v87: eigene Arbeit-ohne-Schritte-Eintraege, die der Abgleich noch nicht gezaehlt hat (tag.json.ids), kommen obendrauf.
function tbZiel(t){
  const z = tbZielServer(t); if (!z || t !== heuteTag()) return z;
  const gezaehlt = new Set((tagJson && tagJson.tag === t && tagJson.ids) || []);
  const extra = ls.get(TSE, []).filter(x => x.alltag && x.tag === t && !gezaehlt.has(x.id));
  if (!extra.length) return z;
  const plus = extra.reduce((a, x) => a + x.alltag.kcal, 0);
  return { ...z, ziel: z.ziel + plus, erhaltung: z.erhaltung != null ? z.erhaltung + plus : z.erhaltung,
           zerlegung: [...(z.zerlegung || []), ...extra.map(x => [`${x.alltag.name} (App, wird abgeglichen)`, x.alltag.kcal])] };
}
function tbZielServer(t){
  const d = (tbCache[t] || {}).d, tj = tagJson;
  if (t === heuteTag() && tj){
    if (tj.tag === t) return { ziel: tj.ziel, zerlegung: tj.zerlegung || (d && d.zerlegung), erhaltung: tj.erhaltung,
                               kg: tj.kg || (d && d.kg) || (tj.protein_ziel ? tj.protein_ziel[0] / 1.8 : 74), aktiv: tj.aktivitaet };
    if (tj.ruhetag_ziel) return { ziel: tj.ruhetag_ziel, ruhetag: 1, kg: (d && d.kg) || (tj.protein_ziel ? tj.protein_ziel[0] / 1.8 : 74) };
  }
  return d ? { ziel: d.ziel, zerlegung: d.zerlegung, erhaltung: d.erhaltung, kg: d.kg } : null;
}
// Leone 08.12.: Protein 1,8-2,2 g/kg, Fett mindestens 0,8 g/kg, KH fuellen den Rest (wie tage_push.ziele)
function tbZiele(z){
  const kg = z.kg || 74, lo = Math.round(1.8 * kg), hi = Math.round(2.2 * kg), f = Math.round(0.8 * kg);
  return { p: [lo, hi], f, kh: Math.max(0, Math.round((z.ziel - 2 * (lo + hi) - 9 * f) / 4)) };
}

// ---------- Mikros (Tabelle aus feedback/produkte.json: mi je 100 g, mikro_ref) ----------
const mikroRef = () => (ls.get(PRK, null) || {}).mikro_ref;
function mikroPosten(q){
  const w = {}; let bekannt = false;
  const add = (pr, g) => { const p = tsProdukt(pr); if (!p || !p.mi) return; bekannt = true;
    for (const [k, v] of Object.entries(p.mi)) w[k] = (w[k] || 0) + v * g / 100; };
  if (q.pr) add(q.pr, q.g); else if (q.z) q.z.forEach(([pr, g]) => add(pr, g));
  return { w, bekannt };
}
function mikroSumme(posten){
  const w = {}; let fehlt = 0;
  for (const q of posten){ const m = mikroPosten(q); if (!m.bekannt) fehlt++;
    for (const [k, v] of Object.entries(m.w)) w[k] = (w[k] || 0) + v; }
  return { w, fehlt };
}
const fmtMikro = v => v >= 1000 ? Math.round(v).toLocaleString("de-DE") : v >= 10 ? String(Math.round(v)) : v >= 1 ? komma(v, 1) : komma(v, 2);
const MW_KNAPP = 70;     // Wochenschnitt unter 70 % des Tagesbedarfs = knapp
const nbZeile = (r, v, knapp) => { const pct = r.z ? v / r.z * 100 : 0;
  return `<div class="nb"><span class="nb-n">${esc(r.n)}</span><span class="nb-v">${fmtMikro(v)} ${esc(r.e)}</span>
    <span class="nb-bar"><i style="width:${Math.min(100, pct).toFixed(1)}%"${pct >= 100 ? ' class="voll"' : knapp && pct < MW_KNAPP ? ' class="knapp"' : ""}></i></span>
    <span class="nb-p">${Math.round(pct)} %</span></div>`; };
function mikroHtml(w, knapp){
  const mr = mikroRef(); let h = "";
  for (const [gr, keys] of Object.entries(mr.gruppen))
    h += `<h2>${esc(gr)}</h2><div class="nb-liste">` + keys.filter(k => mr.werte[k]).map(k => nbZeile(mr.werte[k], w[k] || 0, knapp)).join("") + `</div>`;
  return h;
}
function naehrHtml(posten, ohnePosten = 0){
  const mr = mikroRef();
  if (!mr) return `<p class="hint">Nährstoffdaten kommen mit dem nächsten Abgleich.</p>`;
  if (!posten.length) return `<p class="hint">Keine Zutaten bekannt – Nährstoffe erst nach Claudes Zerlegung.</p>`;
  const { w, fehlt } = mikroSumme(posten);
  let h = mikroHtml(w, false);
  const n = fehlt + ohnePosten;
  if (n) h += `<p class="hint">${n} Posten ohne Nährstoffdaten (geschätztes Gericht o. Ä.) – nicht mitgezählt.</p>`;
  h += `<p class="hint">% vom Tagesbedarf (D-A-CH, wo nötig Athletenwert).</p>`;
  return h;
}

// ---------- Mikros ueber 7 Tage (Leone 08.12.: Omega-3 & Co. zaehlen ueber die Woche, nicht je Tag) ----------
// Fenster: 7 Tage bis zum gezeigten Tag; ist das heute, nur abgeschlossene Tage (heute ist noch nicht fertig gegessen).
function mwFenster(ende){
  const e = ende >= heuteTag() ? tbPlus(heuteTag(), -1) : ende;
  return Array.from({ length: 7 }, (_, i) => tbPlus(e, i - 6)).filter(t => t >= TB_AB);
}
const mwHole = tage => Promise.all(tage.map(t => tbHole(t)));
function mwDaten(tage){
  const w = {}; let n = 0, fehlt = 0;
  for (const t of tage){
    if (!(tbCache[t] || {}).d) continue;
    const zaehlen = tbEintraege(t).filter(e => !e.wartet);
    const m = mikroSumme(zaehlen.flatMap(e => e.posten || []));
    fehlt += m.fehlt + zaehlen.filter(e => !(e.posten || []).length).length;
    for (const [k, v] of Object.entries(m.w)) w[k] = (w[k] || 0) + v;
    n++;
  }
  for (const k in w) w[k] /= n || 1;
  return { w, n, fehlt };
}
const mwSpanne = tage => { const a = tbDatum(tage[0]), b = tbDatum(tage[tage.length - 1]);
  return `${a.getDate()}.${a.getMonth() !== b.getMonth() ? " " + MON[a.getMonth()] : ""}–${b.getDate()}. ${MON[b.getMonth()]}`; };
function mwKnapp(w){
  const mr = mikroRef();
  return Object.entries(mr.werte).map(([k, r]) => ({ k, r, v: w[k] || 0, pct: r.z ? (w[k] || 0) / r.z * 100 : 100 }))
    .filter(x => x.pct < MW_KNAPP).sort((a, b) => a.pct - b.pct);
}
function mwHtml(ende){
  const mr = mikroRef();
  if (!mr) return `<p class="hint">Nährstoffdaten kommen mit dem nächsten Abgleich.</p>`;
  const tage = mwFenster(ende), d = mwDaten(tage);
  if (!d.n) return `<p class="hint">Lade die Tage ${mwSpanne(tage)} …</p>`;
  const kn = mwKnapp(d.w);
  let h = `<p class="hint mw-kopf">Ø je Tag, ${mwSpanne(tage)}${d.n < tage.length ? ` (${d.n} von ${tage.length} Tagen geladen)` : ""}` +
          `${ende >= heuteTag() ? " · heute zählt erst morgen mit" : ""}</p>`;
  h += kn.length ? `<h2>Knapp in den letzten 7 Tagen</h2><div class="nb-liste">${kn.map(x => nbZeile(x.r, x.v, true)).join("")}</div>`
                 : `<p class="mw-gut">Alles mindestens ${MW_KNAPP} % vom Bedarf.</p>`;
  h += mikroHtml(d.w, true);
  if (d.fehlt) h += `<p class="hint">${d.fehlt} Posten ohne Nährstoffdaten – nicht mitgezählt.</p>`;
  h += `<p class="hint">% vom Tagesbedarf im Wochenschnitt. Omega-3 (EPA + DHA) und Vitamin D schwanken je Tag stark – Fisch zweimal die Woche reicht, wenn der Schnitt stimmt.</p>`;
  return h;
}
function mwBlatt(ende, mitTag){
  const tage = mwFenster(ende);
  const b = blattAuf(`${blattKopf("Nährstoffe", mitTag ? tbTagText(ende) : "letzte 7 Tage")}
    ${mitTag ? `<div class="seg nb-modus" id="nb-modus"><button type="button" data-m="tag">Tag</button><button type="button" data-m="woche">7 Tage</button></div>` : ""}
    <div id="nb-inhalt"></div>`);
  let modus = mitTag ? "tag" : "woche";
  const zeig = () => {
    if (!b.isConnected) return;
    b.querySelectorAll("#nb-modus button").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.m === modus)));
    b.querySelector("#nb-inhalt").innerHTML = modus === "woche" ? mwHtml(ende) : mitTag();
  };
  b.addEventListener("click", ev => { const x = ev.target.closest("#nb-modus button"); if (x){ modus = x.dataset.m; zeig();
    if (modus === "woche") mwHole(tage).then(zeig); } });
  zeig();
  if (modus === "woche") mwHole(tage).then(zeig);
  return b;
}
// Karte auf der Gewicht-Seite: was in den letzten 7 abgeschlossenen Tagen knapp war
function mwKarte(){
  const host = $("#mw-card"); if (!host) return;
  const mr = mikroRef(), tage = mwFenster(heuteTag());
  if (!mr){ host.innerHTML = `<h2>Mikros · 7 Tage</h2><p class="hint">Nährstoffdaten kommen mit dem nächsten Abgleich.</p>`; return; }
  const zeig = () => {
    const d = mwDaten(tage), kn = d.n ? mwKnapp(d.w) : [];
    host.innerHTML = `<button class="mw-kopf-btn" type="button" id="mw-alle"><h2>Mikros · 7 Tage</h2><span class="hint">${mwSpanne(tage)} ›</span></button>` +
      (!d.n ? `<p class="hint">Lade …</p>`
            : kn.length ? `<div class="nb-liste">${kn.slice(0, 6).map(x => nbZeile(x.r, x.v, true)).join("")}</div>` +
                          (kn.length > 6 ? `<p class="hint">+ ${kn.length - 6} weitere unter ${MW_KNAPP} %</p>` : "")
                        : `<p class="mw-gut">Alles mindestens ${MW_KNAPP} % vom Bedarf.</p>`);
  };
  zeig(); mwHole(tage).then(zeig);
}
document.addEventListener("click", ev => { if (ev.target.closest("#mw-alle")) mwBlatt(heuteTag(), null); });

// ---------- Zeichnen ----------
function tbBogen(anteil, farbe){
  const L = Math.PI * 90, a = Math.max(0, Math.min(1, anteil));
  return `<svg class="tb-bogen" viewBox="0 0 220 120" aria-hidden="true">
    <path d="M20 110 A90 90 0 0 1 200 110" class="tb-b0"/>
    <path d="M20 110 A90 90 0 0 1 200 110" class="tb-b1" style="stroke:${farbe};stroke-dasharray:${(a * L).toFixed(1)} ${L.toFixed(1)}"/></svg>`;
}
function tbKreis(anteil, farbe, wert, name, ziel){
  const C = 2 * Math.PI * 24, a = Math.max(0, Math.min(1, anteil));
  return `<div class="tb-mk"><div class="tb-mk-k"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="24" class="tb-k0"/>
    <circle cx="30" cy="30" r="24" class="tb-k1" transform="rotate(-90 30 30)" style="stroke:${farbe};stroke-dasharray:${(a * C).toFixed(1)} ${C.toFixed(1)}"/></svg>
    <b>${wert}</b></div><span>${esc(name)}</span><small>${esc(ziel)}</small></div>`;
}
let tbAktuell = null;   // {t, liste, s, z}
function tbRender(){
  if (!$("#tb-ring")) return;
  const h = heuteTag(), t = tbTag, istHeute = t === h;
  $("#tb-tag-txt").innerHTML = istHeute || t === tbPlus(h, -1)
    ? `${tbTagText(t)}<small>${tbDatumText(t)}</small>` : tbTagText(t);
  const din = $("#tb-datum-in"); din.value = t; din.max = h; din.min = TB_AB;
  $("#tb-vor").disabled = t >= h; $("#tb-zurueck").disabled = t <= TB_AB;
  const liste = tbEintraege(t), s = tbSumme(liste), z = tbZiel(t);
  const wartet = liste.filter(e => e.wartet).length;
  tbAktuell = { t, liste, s, z };
  if (istHeute){
    tsLive = { tag: t, ziel: z ? z.ziel : null, kcal: s.kcal, erhaltung: z && !z.ruhetag ? z.erhaltung : null };
    if (typeof woRender === "function") woRender();
  }
  // Ring
  if (!z){
    $("#tb-ring").innerHTML = `<p class="sub">${(tbCache[t] || tbLaedt[t]) ? "Für diesen Tag gibt es noch kein Ziel." : "Lädt …"}</p>
      <p class="sub">${rnd(s.kcal)} kcal gegessen · ${rnd(s.p)} g Protein</p>`;
  } else {
    const offen = Math.round(z.ziel - s.kcal), drueber = offen < 0, zi = tbZiele(z);
    const pFarbe = "var(--c-gewicht)", khFarbe = "var(--c-trinken)", fFarbe = "var(--c-tag)";
    const hinweis = z.ruhetag ? "Ruhetag-Ziel – Aktivität kommt mit dem nächsten Abgleich"
                  : istHeute && z.aktiv === false ? "Noch keine Aktivität im Ziel" : "";
    let kHinweis = "";
    if (istHeute && new Date().getHours() >= 16){
      const mr = mikroRef(), kz = (mr && mr.werte.k && mr.werte.k.z) || (tagJson && tagJson.kalium_ziel_mg) || 4400;
      const k = mikroSumme(liste.flatMap(e => e.posten || [])).w.k || 0, kl = kz - k;
      if (kl > 1000 && liste.some(e => (e.posten || []).length)){
        const gKcl = Math.min(2, Math.round(kl / 524 * 2) / 2);
        kHinweis = `<p class="ts-k">Kalium ${fmtMikro(k)} von ${fmtMikro(kz)} mg – heute einmal mit KCl salzen, ca. ${komma(gKcl, gKcl % 1 ? 1 : 0)} g.</p>`;
      }
    }
    $("#tb-ring").innerHTML = `<button class="tb-ring-btn" type="button" id="tb-ziel" aria-label="Woraus das Ziel besteht">
        <div class="tb-bogen-box">${tbBogen(s.kcal / z.ziel, drueber ? "var(--c-training)" : "var(--c-essen)")}
          <div class="tb-mitte"><b class="${drueber ? "tb-drueber" : ""}">${(drueber ? "+" : "") + Math.abs(offen).toLocaleString("de-DE")}</b>
          <span>${drueber ? "über dem Ziel" : "kcal offen"}</span></div></div>
        <p class="tb-ziel-z">${rnd(s.kcal).toLocaleString("de-DE")} gegessen · Ziel ${rnd(z.ziel).toLocaleString("de-DE")}</p>
      </button>
      <div class="tb-mks">
        ${tbKreis(s.kh / (zi.kh || 1), khFarbe, rnd(s.kh), "Kohlenhydrate", `von ${zi.kh} g`)}
        ${tbKreis(s.p / zi.p[0], pFarbe, rnd(s.p), "Protein", `${zi.p[0]}–${zi.p[1]} g`)}
        ${tbKreis(s.f / zi.f, fFarbe, rnd(s.f), "Fett", `mind. ${zi.f} g`)}
      </div>
      ${hinweis ? `<p class="sub tb-hinw">${esc(hinweis)}</p>` : ""}
      ${wartet ? `<p class="sub tb-hinw">+ ${wartet} Eintr${wartet > 1 ? "äge warten" : "ag wartet"} auf Claude (nicht mitgezählt)</p>` : ""}
      ${kHinweis}`;
  }
  // Vorrat: im Tagebuch nur rot bei "jetzt bestellen", alles auf der Gewicht-Seite
  const vr = tagJson ? tsVorrat(tagJson) : { alle: "", warn: "" };
  $("#tb-warn").innerHTML = istHeute && vr.warn ? `<div class="card tb-warn">${vr.warn}</div>` : "";
  $("#vorrat-card").innerHTML = `<h3>Proteinpulver</h3>${vr.alle || `<p class="sub">Kein Vorrat erfasst.</p>`}`;
  // Zeitleiste
  const zeilen = liste.filter(e => !e.sup);      // Supplements: nur fuer die Mikros
  suppRender(liste, t);
  $("#tb-liste").innerHTML = zeilen.length ? zeilen.map(tbZeile).join("")
    : `<p class="tb-leer">${(tbCache[t] || istHeute) ? "Noch nichts eingetragen." : "Lädt …"}</p>`;
  $("#tb-naehr").hidden = !liste.length;
  $("#tb-stand").innerHTML = istHeute ? tsStandZeile(tagJson) : "";
}
function tbZeile(e){
  const sub = [];
  if (e.posten && e.posten.length > 1) sub.push(`${e.posten.length} Zutaten`);
  if (e.wartet) sub.push("wartet auf Claude");
  else if (e.kc != null && e.ks == null && e.kq !== "claude" && e.art === "claude") sub.push(`Claude ~${e.kc} · nicht bestätigt`);
  if (e.lokal) sub.push("noch nicht abgeglichen");
  if (e.geaendert) sub.push("geändert");
  const offen = e.wartet || (e.kc != null && e.ks == null && e.kq !== "claude" && e.art === "claude");
  return `<button class="tb-e${e.art === "flasche" ? " tb-fl" : ""}${offen ? " tb-offen" : ""}" type="button" data-id="${esc(e.id)}">
    <span class="tb-z">${tsUhr(e.ts)}</span>
    <span class="tb-t">${esc(e.t)}${sub.length ? `<small>${esc(sub.join(" · "))}</small>` : ""}</span>
    <span class="tb-k">${e.wartet ? "…" : rnd(e.kcal)}<small>${e.wartet ? "" : `${rnd(e.p)} g P`}</small></span></button>`;
}

// ---------- Ziel-Zerlegung, Naehrstoffe des Tages ----------
function tbZielBlatt(){
  const a = tbAktuell; if (!a || !a.z) return;
  const z = a.z, zi = tbZiele(z), zer = z.zerlegung || [];
  const zeilen = zer.map(([n, v]) => `<div class="zr"><span>${esc(n)}</span><b>${v > 0 && n !== "Ruheumsatz" ? "+" : ""}${v.toLocaleString("de-DE")}</b></div>`).join("");
  blattAuf(`${blattKopf("Woraus das Ziel besteht", tbTagText(a.t))}
    <div class="zr-liste">${zeilen || `<p class="sub">Zerlegung kommt mit dem nächsten Abgleich.</p>`}
      <div class="zr zr-summe"><span>Zufuhrziel</span><b>${rnd(z.ziel).toLocaleString("de-DE")} kcal</b></div></div>
    ${z.ruhetag ? `<p class="hint">Noch das Ruhetag-Ziel: Aktivität von heute kommt mit dem nächsten Abgleich dazu.</p>` : ""}
    <h2>Makroziele</h2>
    <div class="zr-liste">
      <div class="zr"><span>Protein 1,8–2,2 g/kg</span><b>${zi.p[0]}–${zi.p[1]} g</b></div>
      <div class="zr"><span>Fett mindestens 0,8 g/kg</span><b>${zi.f} g</b></div>
      <div class="zr"><span>Kohlenhydrate = Rest</span><b>${zi.kh} g</b></div></div>
    <p class="hint">Referenzgewicht ${komma(z.kg || 0, 1)} kg. Training erhöht das Ziel und damit den KH-Ring.</p>`);
}
function tbNaehrBlatt(){
  const a = tbAktuell; if (!a) return;
  const zaehlen = a.liste.filter(e => !e.wartet);
  const posten = zaehlen.flatMap(e => e.posten || []);
  const ohne = zaehlen.filter(e => !(e.posten || []).length).length;
  mwBlatt(a.t, () => `<div class="eb-makro">${makroZeile(a.s)}</div>${naehrHtml(posten, ohne)}`);
}
const makroZeile = s => `<span><b>${rnd(s.kcal)}</b>kcal</span><span><b>${rnd(s.p)}</b>g Protein</span>
  <span><b>${rnd(s.kh)}</b>g KH</span><span><b>${rnd(s.f)}</b>g Fett</span>`;

// ---------- Supps (v81 zurueck, Leone 08.12.): je Tag ein Tipp, fertig aufgeloest wie Chat-Eintraege ----------
const SUPP = {
  kreatin:               { titel: "Kreatin", beschreibung: "Kreatin, 1 Messloeffel", menge_g: 5, vertrauen: "gut" },
  vitamin_d3_k2_tropfen: { titel: "D3+K2",   beschreibung: "Vitamin D3+K2, 2 Tropfen", menge_g: 2, vertrauen: "exakt" }
};
const SUPP_ALIAS = { vitamin_d3_2000ie: "vitamin_d3_k2_tropfen" };   // Tabletten bis 29.11. zaehlen als D3
let suppSendet = {};
function suppRender(liste, t){
  const da = new Set(liste.filter(e => e.sup).flatMap(e => (e.posten || []).map(q => SUPP_ALIAS[q.pr] || q.pr)));
  $("#tb-supp").innerHTML = `<span class="tb-supp-n">Supps</span>` + Object.entries(SUPP).map(([k, s]) =>
    `<button class="chip${da.has(k) ? " an" : ""}" type="button" data-supp="${k}"${da.has(k) || suppSendet[t + k] ? " disabled" : ""}>
      ${da.has(k) ? "✓" : "+"} ${esc(s.titel)}</button>`).join("");
}
async function suppSenden(k){
  const t = tbTag, s = SUPP[k], null4 = { kcal: 0, kh: 0, protein: 0, fett: 0 };
  suppSendet[t + k] = 1; tbRender();
  try {
    await eintragen({ type: "essen", supplement: k, beschreibung: s.beschreibung, vertrauen: s.vertrauen,
                      posten: [{ produkt: k, menge_g: s.menge_g, naehrwerte: { ...null4 } }],
                      summe: { ...null4 }, fehler_pct: 0, gegessen: true },
                    { quiet: true, ...(t !== heuteTag() ? { ts: isoMit("08:00", t) } : {}) });
    toast(`${s.titel} eingetragen${t !== heuteTag() ? " – " + tbTagText(t) : ""}`);
  } finally { delete suppSendet[t + k]; tbRender(); }
}
document.addEventListener("click", ev => { const b = ev.target.closest("#tb-supp [data-supp]"); if (b && !b.disabled) suppSenden(b.dataset.supp); });

// ---------- Navigation ----------
function tbGehe(t){
  const h = heuteTag();
  t = t > h ? h : t < TB_AB ? TB_AB : t;
  tbTag = t; tbIstHeute = t === h; tbRender();
  tbHole(t); tbHole(tbPlus(t, -1));
}
$("#tb-zurueck").onclick = () => tbGehe(tbPlus(tbTag, -1));
$("#tb-vor").onclick = () => tbGehe(tbPlus(tbTag, 1));
$("#tb-datum-in").onchange = ev => { if (ev.target.value) tbGehe(ev.target.value); };
let tbSw = null;
$("#tb").addEventListener("touchstart", ev => { const p = ev.touches[0]; tbSw = { x: p.clientX, y: p.clientY }; }, { passive: true });
$("#tb").addEventListener("touchend", ev => {
  if (!tbSw) return;
  const p = ev.changedTouches[0], dx = p.clientX - tbSw.x, dy = p.clientY - tbSw.y; tbSw = null;
  if (Math.abs(dx) > 70 && Math.abs(dy) < 45){
    const ziel = tbPlus(tbTag, dx < 0 ? 1 : -1);
    if (ziel > heuteTag() || ziel < TB_AB) return;
    tbGewischt = Date.now(); tbGehe(ziel);
  }
}, { passive: true });
$("#tb").addEventListener("click", ev => {
  if (Date.now() - tbGewischt < 450) return;
  if (ev.target.closest("#tb-ziel")) return tbZielBlatt();
  if (ev.target.closest("#tb-naehr")) return tbNaehrBlatt();
  const r = ev.target.closest(".tb-e");
  if (r && tbAktuell){ const e = tbAktuell.liste.find(x => x.id === r.dataset.id); if (e && typeof oeffneEintrag === "function") oeffneEintrag(e); }
});

// ---------- Ansicht Essen | Gewicht ----------
function esAnsicht(a){
  setzeWahl("#es-ansicht", "a", a);
  $("#tb").hidden = a !== "essen"; $("#gw").hidden = a !== "gewicht"; $("#plus-auf").hidden = a !== "essen";
  ls.setRaw(ESK, a);
  if (a === "gewicht" && typeof woRender === "function"){ ls.setRaw(WOAUF, "1"); woRender(); woHole(); }
  if (a === "gewicht") mwKarte();
}
gruppe("#es-ansicht", d => esAnsicht(d.a));

// ---------- +Essen-Blatt ----------
function plusZeit(hhmm){
  const h = heuteTag(), t = tbTag;
  zeitOverride = t === h && !hhmm ? null : { hhmm: hhmm || "12:00", tag: t === h ? "heute" : t };
  $("#plus-tag").textContent = t === h ? "Heute" : tbTagText(t);
  $("#plus-uhr-txt").textContent = zeitOverride ? zeitOverride.hhmm : "jetzt";
  $("#plus-uhr").value = zeitOverride ? zeitOverride.hhmm : "";
  $("#plus-uhr-chip").setAttribute("aria-pressed", String(!!zeitOverride));
}
function plusAuf(){
  $("#plus").hidden = false; document.body.classList.add("blatt-offen");
  plusZeit(null); zeigeBox(null);
  $("#se-suche").value = ""; seListe();
  if (!produkte.length && typeof holeProdukte === "function") holeProdukte();   // Liste fehlt noch -> jetzt holen
}
function plusZu(){
  $("#plus").hidden = true; zeitOverride = null; zeitRender();
  if (!$$(".blatt").some(x => !x.hidden)) document.body.classList.remove("blatt-offen");
  zeigeBox(null); tbRender();
}
$("#plus-auf").onclick = plusAuf;
$("#plus-zu").onclick = plusZu;
$("#plus-zurueck").onclick = () => zeigeBox(null);
$("#plus").addEventListener("click", ev => { if (ev.target.id === "plus") plusZu(); });
$("#plus-uhr").onchange = () => plusZeit($("#plus-uhr").value || null);
$("#plus-knoepfe").addEventListener("click", ev => {
  const b = ev.target.closest("[data-box]"); if (!b) return;
  if (b.dataset.box === "mensa") return zeigeBox("mensa");
  zeigeBox("frei");
  if (b.dataset.box === "foto") $("#f-fotos input[data-i=cam]").click();
});

// ---------- Sync-Blatt: was heute gesendet wurde (vorher "Heute" unten auf jeder Seite) ----------
$("#sync").onclick = () => { render(); $("#sync-blatt").hidden = false; document.body.classList.add("blatt-offen"); };
const syncZu = () => { $("#sync-blatt").hidden = true; if (!$$(".blatt").some(x => !x.hidden)) document.body.classList.remove("blatt-offen"); };
$("#sync-zu").onclick = syncZu;
$("#sync-blatt").addEventListener("click", ev => { if (ev.target.id === "sync-blatt") syncZu(); });
$("#flush2").onclick = flush;

document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (tbIstHeute && tbTag !== heuteTag()) tbTag = heuteTag();
  tbHole(tbTag);
});
esAnsicht(ls.raw(ESK) === "gewicht" ? "gewicht" : "essen");
tbRender(); tbHole(tbTag); tbHole(tbPlus(tbTag, -1));

// ---------- Morgengewicht ohne Renpho (v88, Rom 18.12.-04.01.) ----------
// Zwei Messungen: vor und nach dem Klo. Die zweite ist die Morgenreferenz dieser Waage.
// waage "rom" -> nie im Renpho-Trend (erhaltung.gewichte), Massebilanz paart nur gleiche Waagen.
const wRwV = walze($("#rw-vor"),  { min: 55, max: 95, nk: 2, einheit: "kg", key: "rom.vor",  start: 74 });
const wRwN = walze($("#rw-nach"), { min: 55, max: 95, nk: 2, einheit: "kg", key: "rom.nach", start: 74 });
$("#rw-send").onclick = async () => {
  const v = wRwV.get(), n = wRwN.get();
  if (n > v && !confirm(`Nach dem Klo schwerer als davor (${komma(v, 2)} → ${komma(n, 2)} kg). Trotzdem eintragen?`)) return;
  const jetzt = new Date(), basis = { type: "gewicht", waage: "rom", slot: "morgen", kleidung: "unterwaesche",
    fasted: true, nach_stuhl: false, quelle: "app" };
  await eintragen({ ...basis, kg: v, nach_pipi: false, referenz: false },
                  { ts: isoAus(new Date(jetzt - 120000)), quiet: true });
  await eintragen({ ...basis, kg: n, nach_pipi: true, referenz: true }, { ts: isoAus(jetzt), quiet: true });
  wRwV.merken(); wRwN.merken();
  $("#rw-out").textContent = `Eingetragen: ${komma(v, 2)} → ${komma(n, 2)} kg (Klo ${komma(v - n, 2)} kg).`;
  toast("Gewicht eingetragen");
};
