// Logger -- Woche + Trend (v77), aufklappbar unter dem Tagesstand im Essen-Reiter.
// Der PC liefert nur Rohwerte (feedback/woche.json, scripts/woche_push.py): je Tag Ziel/Erhaltung/gegessen,
// die Morgenreferenzen ab 17.10. und welche Renpho-CSVs schon importiert sind. Gerechnet wird hier:
// Wochensumme (heute live aus tagesstand.js), Regression der Morgenwerte, Modell aus der Energiebilanz.
// Renpho-CSVs, die der Kurzbefehl "An Logger" hochgeladen hat und die der PC noch nicht kennt, liest die
// App selbst: Morgenwert = letzte Messung der ersten Gruppe vor 12 Uhr (wie die Importregel: zweite
// Messung nach dem Pipi ist die Referenz) -- als "vorlaeufig" markiert, bis der PC importiert.
"use strict";
const WOK = "ernaehrung.woche.v1", WOCSV = "ernaehrung.woche.csv.v1", WOAUF = "ernaehrung.woche.offen";
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
let woJson = ls.get(WOK, null), woGeholt = 0, woWahlTag = null, woWahlPunkt = null;

const woTag = d => isoAus(d).slice(0, 10);
const woDate = t => new Date(t + "T12:00:00");
const woKcal = v => Math.round(Math.abs(v)).toLocaleString("de-DE");
const woKg = (v, n = 2) => komma(v, n);
const woDatum = t => { const d = woDate(t); return `${WT[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`; };

async function woHole(){
  const token = ls.raw(TK); if (!token || !navigator.onLine || Date.now() - woGeholt < 60000) return;
  woGeholt = Date.now();
  const h = { "Authorization": "Bearer " + token, "Accept": "application/vnd.github.raw+json" };
  const api = p => `https://api.github.com/repos/${OWNER}/${REPO}/contents/${p}?t=${Date.now()}`;
  try {
    const r = await fetch(api("feedback/woche.json"), { headers: h, cache: "no-store" });
    if (r.ok){ woJson = await r.json(); ls.set(WOK, woJson); }
  } catch(e){}
  // Neue Renpho-CSVs aus dem Kurzbefehl, die der PC noch nicht importiert hat
  try {
    const r = await fetch(api("renpho"), { headers: { ...h, "Accept": "application/vnd.github+json" }, cache: "no-store" });
    if (r.ok){
      const bekannt = new Set((woJson && woJson.csv) || []), cache = ls.get(WOCSV, {});
      const neu = (await r.json()).map(f => f.path).filter(p => p.endsWith(".csv") && !bekannt.has(p));
      for (const p of neu) if (!cache[p]){
        const c = await fetch(api(p), { headers: h, cache: "no-store" });
        if (c.ok) cache[p] = woCsvMorgen(await c.text());
      }
      Object.keys(cache).forEach(p => { if (!neu.includes(p)) delete cache[p]; });
      ls.set(WOCSV, cache);
    }
  } catch(e){}
  woRender();
}

// Renpho-Export: Nr.,Datum(2026.12.07),Zeitraum(07:47:53),Gewicht(kg),... -> {datum: [ts, kg]} je Morgen
function woCsvMorgen(text){
  const mess = text.split(/\r?\n/).slice(1).map(z => z.split(",")).filter(f => f.length > 3 && /^\d{4}\.\d\d\.\d\d$/.test(f[1]))
    .map(f => ({ t: f[1].replace(/\./g, "-"), z: f[2].slice(0, 5), kg: parseFloat(f[3]) }))
    .filter(m => m.kg > 30 && m.z < "12:00").sort((a, b) => (a.t + a.z).localeCompare(b.t + b.z));
  const out = {};
  for (const m of mess){
    const min = +m.z.slice(0, 2) * 60 + +m.z.slice(3);
    const o = out[m.t];
    if (!o) out[m.t] = { z: m.z, kg: m.kg, min, fertig: false };
    else if (!o.fertig && min - o.min <= 15) Object.assign(o, { z: m.z, kg: m.kg, min });   // gleiche Gruppe -> nach Pipi
    else o.fertig = true;
  }
  return Object.fromEntries(Object.entries(out).map(([t, o]) => [t, [`${t}T${o.z}`, o.kg]]));
}

function woOls(pts){        // pts: [[x Tage, kg]]
  const n = pts.length; if (n < 3) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0); if (!sxx) return null;
  const b = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx, a = my - b * mx;
  const s2 = pts.reduce((s, p) => s + (p[1] - a - b * p[0]) ** 2, 0) / (n - 2);
  return { b, a, se: Math.sqrt(s2 / sxx), n };
}

function woDaten(){
  const w = woJson; if (!w) return null;
  const heute = woTag(new Date()), live = tsLive && tsLive.tag === heute ? tsLive : null;
  // Woche Mo..So
  const mo = woDate(heute); mo.setDate(mo.getDate() - (mo.getDay() + 6) % 7);
  const tage = [];
  for (let i = 0; i < 7; i++){
    const d = new Date(mo); d.setDate(mo.getDate() + i); const t = woTag(d);
    const pc = w.tage.find(x => x.t === t);
    if (t === heute && live) tage.push({ t, z: live.ziel, g: live.kcal, e: live.erhaltung ?? live.ziel + (w.defizit || 600), heute: true });
    else if (t < heute && pc) tage.push({ ...pc });
    else tage.push({ t, fehlt: t < heute, zukunft: t > heute, heute: t === heute });
  }
  // Summe nur ueber fertige Tage: der laufende Tag haette morgens sonst das ganze Ziel als "unter dem Ziel"
  const da = tage.filter(x => x.g != null && !x.heute);
  const spar = da.reduce((s, x) => s + (x.z - x.g), 0), defizit = da.reduce((s, x) => s + (x.e - x.g), 0);
  // Gewicht: PC-Referenzen + vorlaeufige aus neuen CSVs (nur Tage ohne Referenz)
  const ab = woDate(w.ab), refTage = new Set(w.ref.map(r => r[0].slice(0, 10)));
  const punkte = w.ref.map(([ts, kg]) => ({ ts, kg }));
  for (const tage_ of Object.values(ls.get(WOCSV, {})))
    for (const [t, [ts, kg]] of Object.entries(tage_))
      if (!refTage.has(t) && t >= w.ab){ punkte.push({ ts, kg, vorl: true }); refTage.add(t); }
  punkte.sort((a, b) => a.ts.localeCompare(b.ts));
  punkte.forEach(p => p.x = (new Date(p.ts.length > 16 ? p.ts : p.ts + ":00") - ab) / 864e5);
  const fit = woOls(punkte.map(p => [p.x, p.kg]));
  const xh = (woDate(heute) - ab) / 864e5;
  const fit14 = woOls(punkte.filter(p => p.x >= xh - 14).map(p => [p.x, p.kg]));
  // Modell: mittleres Defizit der abgeschlossenen Tage im selben Fenster -> kg/Woche
  const fertig = w.tage.filter(x => x.t < heute);
  const mDef = fertig.length ? fertig.reduce((s, x) => s + (x.e - x.g), 0) / fertig.length : null;
  return { tage, nFertig: da.length, spar, defizit, punkte, fit, fit14, xh, mDef, rho: w.rho, ab: w.ab, stand: w.stand };
}

function woZeile(d){
  if (!d) return `<button class="wo-zeile" id="wo-auf" type="button"><span>Woche und Gewichtstrend kommen nach dem nächsten Sync am PC.</span></button>`;
  const unter = d.spar >= 0;
  const woche = d.nFertig ? `Woche bis gestern: ${woKcal(d.spar)} kcal ${unter ? "unter" : "über"} dem Ziel` : "Neue Woche";
  const trend = d.fit ? `${d.fit.b * 7 < 0 ? "−" : "+"}${woKg(Math.abs(d.fit.b * 7))} kg/Woche` : "";
  const offen = ls.raw(WOAUF) === "1";
  return `<button class="wo-zeile" id="wo-auf" type="button" aria-expanded="${offen}">
    <span>${woche}${trend ? ` · Trend ${trend}` : ""}</span>
    <i aria-hidden="true"></i></button>`;
}

// ---------- Grafik 1: Woche, je Tag Ziel minus gegessen (oben = unter dem Ziel) ----------
function woSvgWoche(d){
  const W = 340, H = 150, top = 14, bot = 22, mid = top + (H - top - bot) / 2, half = (H - top - bot) / 2;
  const vals = d.tage.filter(x => x.g != null).map(x => Math.abs(x.z - x.g));
  const max = Math.max(500, ...vals) * 1.1, sx = W / 7, bw = 24, r = 4;
  let s = `<line x1="0" x2="${W}" y1="${mid}" y2="${mid}" class="wo-base"/>`;
  d.tage.forEach((x, i) => {
    const cx = sx * i + sx / 2;
    s += `<text x="${cx}" y="${H - 6}" class="wo-ax${x.heute ? " wo-heute" : ""}" text-anchor="middle">${WT[woDate(x.t).getDay()]}</text>`;
    if (x.g == null){
      if (x.fehlt) s += `<text x="${cx}" y="${mid - 4}" class="wo-ax" text-anchor="middle">?</text>`;
      return;
    }
    const v = x.z - x.g, h = Math.max(2, Math.abs(v) / max * half), x0 = cx - bw / 2;
    // 4px rund am Datenende, eckig an der Nulllinie
    const p = v >= 0
      ? `M${x0},${mid} V${mid - h + r} Q${x0},${mid - h} ${x0 + r},${mid - h} H${x0 + bw - r} Q${x0 + bw},${mid - h} ${x0 + bw},${mid - h + r} V${mid} Z`
      : `M${x0},${mid} V${mid + h - r} Q${x0},${mid + h} ${x0 + r},${mid + h} H${x0 + bw - r} Q${x0 + bw},${mid + h} ${x0 + bw},${mid + h - r} V${mid} Z`;
    s += `<path d="${p}" class="${v >= 0 ? "wo-unter" : "wo-ueber"}${x.heute ? " wo-live" : ""}${woWahlTag === x.t ? " wo-sel" : ""}"/>`;
    s += `<rect x="${sx * i}" y="0" width="${sx}" height="${H}" fill="transparent" data-wtag="${x.t}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" class="wo-svg" role="img" aria-label="Wochenbilanz je Tag: über oder unter dem Ziel">${s}</svg>`;
}

// ---------- Grafik 2: Morgenwerte mit Regressionsgerade ----------
function woSvgTrend(d){
  const W = 340, H = 170, l = 34, rgt = 40, top = 10, bot = 22;
  const P = d.punkte; if (!P.length) return "";
  const xmax = Math.max(d.xh, P[P.length - 1].x), kgs = P.map(p => p.kg);
  let lo = Math.floor(Math.min(...kgs) - 0.3), hi = Math.ceil(Math.max(...kgs) + 0.3);
  const X = x => l + x / xmax * (W - l - rgt), Y = k => top + (hi - k) / (hi - lo) * (H - top - bot);
  let s = "";
  const schritt = hi - lo > 4 ? 2 : 1;
  for (let k = lo; k <= hi; k += schritt)
    s += `<line x1="${l}" x2="${W - rgt}" y1="${Y(k)}" y2="${Y(k)}" class="wo-grid"/><text x="${l - 6}" y="${Y(k) + 4}" class="wo-ax" text-anchor="end">${k}</text>`;
  const ab = woDate(d.ab);
  for (let m = new Date(ab.getFullYear(), ab.getMonth() + 1, 1); (m - ab) / 864e5 <= xmax; m.setMonth(m.getMonth() + 1)){
    const x = X((m - ab) / 864e5);
    s += `<line x1="${x}" x2="${x}" y1="${top}" y2="${H - bot}" class="wo-grid"/><text x="${x + 3}" y="${H - 6}" class="wo-ax">${m.toLocaleDateString("de-DE", { month: "short" })}</text>`;
  }
  if (d.fit){
    const y0 = d.fit.a, y1 = d.fit.a + d.fit.b * xmax;
    s += `<line x1="${X(0)}" y1="${Y(y0)}" x2="${X(xmax)}" y2="${Y(y1)}" class="wo-fit"/>`;
    s += `<text x="${X(xmax) + 4}" y="${Y(y1) + 4}" class="wo-endl">${woKg(y1, 1)}</text>`;
  }
  P.forEach((p, i) => s += `<circle cx="${X(p.x)}" cy="${Y(p.kg)}" r="${woWahlPunkt === i ? 5 : 3.5}" class="wo-pt${p.vorl ? " wo-vorl" : ""}${woWahlPunkt === i ? " wo-sel" : ""}"/>`);
  s += `<rect x="${l}" y="0" width="${W - l - rgt}" height="${H}" fill="transparent" id="wo-trend-hit" data-l="${l}" data-w="${W - l - rgt}" data-xmax="${xmax}"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="wo-svg" role="img" aria-label="Morgengewicht seit ${woDatum(d.ab)} mit Trendgerade">${s}</svg>`;
}

function woDetailTag(d){
  const x = d.tage.find(t => t.t === woWahlTag) || d.tage.find(t => t.heute);
  if (!x || x.g == null) return x && x.fehlt ? `${woDatum(x.t)}: noch nicht gesynct` : "";
  const v = x.z - x.g;
  return `${woDatum(x.t)}${x.heute ? " (läuft)" : ""}: ${woKcal(v)} kcal ${v >= 0 ? "unter" : "über"} dem Ziel · ${woKcal(x.g)} von ${woKcal(x.z)} gegessen`;
}
function woDetailPunkt(d){
  const p = d.punkte[woWahlPunkt ?? d.punkte.length - 1]; if (!p) return "";
  return `${woDatum(p.ts.slice(0, 10))} ${p.ts.slice(11, 16)}: ${woKg(p.kg)} kg${p.vorl ? " (vorläufig, PC importiert noch)" : ""}`;
}

function woRender(){
  const host = $("#wo-host"); if (!host) return;
  const d = woDaten(), offen = ls.raw(WOAUF) === "1";
  let html = woZeile(d);
  if (d && offen){
    const unter = d.spar >= 0, kg = d.defizit / d.rho;
    const f = d.fit, f14 = d.fit14, mKg = d.mDef != null ? -d.mDef * 7 / d.rho : null;
    const vz = v => (v < 0 ? "−" : "+") + woKg(Math.abs(v));
    html += `<div class="wo-karte">
      ${d.nFertig ? `<div class="wo-kopf"><b>${woKcal(d.spar)}</b><span>kcal ${unter ? "unter" : "über"} dem Ziel bis gestern</span></div>
      <p class="sub">Gegenüber dem Erhaltungsbedarf ${woKcal(d.defizit)} kcal ${d.defizit >= 0 ? "Defizit" : "Überschuss"} ≈ ${woKg(Math.abs(kg), 2)} kg Gewebe · heute zählt ab morgen mit</p>`
        : `<p class="sub">Neue Woche – heute läuft noch und zählt ab morgen mit.</p>`}
      ${woSvgWoche(d)}
      <p class="wo-detail">${esc(woDetailTag(d))}</p>
      <div class="wo-leg"><span><i class="wo-k-unter"></i>unter dem Ziel</span><span><i class="wo-k-ueber"></i>über dem Ziel</span></div>
      <h3 class="wo-h">Morgengewicht seit ${woDatum(d.ab)}</h3>
      ${f ? `<p class="sub">Trend ${vz(f.b * 7)} kg/Woche (± ${woKg(f.se * 7)}) · Trendwert heute ${woKg(f.a + f.b * d.xh, 1)} kg${
        f14 ? ` · letzte 14 Tage ${vz(f14.b * 7)}` : ""}</p>` : `<p class="sub">Noch zu wenige Morgenwerte für einen Trend.</p>`}
      ${mKg != null ? `<p class="sub">Laut Energiebilanz ${vz(mKg)} kg/Woche (Ø ${woKcal(d.mDef)} kcal/Tag ${d.mDef >= 0 ? "Defizit" : "Überschuss"})</p>` : ""}
      ${woSvgTrend(d)}
      <p class="wo-detail">${esc(woDetailPunkt(d))}</p>
      ${d.punkte.some(p => p.vorl) ? `<p class="hint">Hohle Punkte: aus der Renpho-CSV vorläufig gelesen, der PC ordnet sie beim Sync endgültig ein.</p>` : ""}
    </div>`;
  }
  host.innerHTML = html;
}

$("#wo-host").addEventListener("click", ev => {
  if (ev.target.closest("#wo-auf")){ ls.setRaw(WOAUF, ls.raw(WOAUF) === "1" ? "0" : "1"); woRender(); if (ls.raw(WOAUF) === "1") woHole(); return; }
  const t = ev.target.closest("[data-wtag]"); if (t){ woWahlTag = t.dataset.wtag; woRender(); return; }
  const hit = ev.target.closest("#wo-trend-hit");
  if (hit){
    const svg = hit.ownerSVGElement, bx = svg.getBoundingClientRect(), sc = 340 / bx.width;
    const x = ((ev.clientX - bx.left) * sc - +hit.dataset.l) / +hit.dataset.w * +hit.dataset.xmax;
    const d = woDaten(); let best = 0;
    d.punkte.forEach((p, i) => { if (Math.abs(p.x - x) < Math.abs(d.punkte[best].x - x)) best = i; });
    woWahlPunkt = best; woRender();
  }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) woHole(); });
woRender(); woHole();
