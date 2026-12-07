// Logger -- Live-Tagesstand (v71): offen kcal / Protein / KH oben im Essen-Reiter, dazu Kalium-Hinweis.
// Ziel und bisher Gegessenes kommen aus feedback/tag.json -- seit v79 vom Cloud-Abgleich (feedback/cloud/,
// GitHub Action) oder vom PC, das neuere zaehlt (holeFeedback in gemeinsam.js);
// die App addiert ihre eigenen Eintraege von heute, deren id der PC noch nicht gezaehlt hat (tag.json.ids).
// Eigene Eintraege merkt sich eintragen() ueber tsMerke() -- die Queue wird nach dem Senden geleert.
"use strict";
const TJK = "ernaehrung.tag.v1", TSE = "ernaehrung.tagesstand.eigene.v1";
let tagJson = ls.get(TJK, null), tsGeholt = 0, tsLive = null;
const heuteTag = () => nowIso().slice(0, 10);
const tsProdukt = id => produkte.find(p => p.id === id);

// Aus einem App-Eintrag: kcal, Protein, KH, Kalium -- oder "wartet" (Freitext/Foto/Kochen, rechnet Claude).
function tsWerte(p){
  if (p.type === "essen" && p.summe){
    let k = 0;
    const g = {};   // Gramm je Produkt, fuer den Vorrat (v72)
    for (const x of p.posten || []){
      const pr = tsProdukt(x.produkt); if (pr && pr.k) k += pr.k * x.menge_g / 100;
      if (x.produkt) g[x.produkt] = (g[x.produkt] || 0) + x.menge_g;
    }
    return { kcal: p.summe.kcal || 0, p: p.summe.protein || 0, kh: p.summe.kh || 0, k, g };
  }
  if (p.type === "trinken" && p.kh){       // Radflasche: wie tagesziel.zufuhr()
    const pr = p.produkt && tsProdukt(p.produkt);
    const kcal = pr && p.menge_g ? pr.kcal * p.menge_g / 100 : p.kh * 4;
    return { kcal, p: 0, kh: p.kh, k: pr && pr.k && p.menge_g ? pr.k * p.menge_g / 100 : 0 };
  }
  if (p.type === "essen" && p.rezept){       // v73: Porridge/Crepes sofort rechnen wie sync.aufloesen()
    const w = tsRezept(p); if (w) return w;
  }
  // v80: Freitext/Foto/Mensa -- eigene kcal zaehlen sofort, sonst "wartet" bis zur Cloud-Schaetzung
  if (p.type === "essen" && !p.supplement)
    return p.kcal_selbst ? { kcal: p.kcal_selbst, p: 0, kh: 0, k: 0, frei: tsTitel(p) } : { wartet: true, frei: tsTitel(p) };
  if (p.type === "kochen") return { wartet: true };
  return null;
}
function tsTitel(p){
  const g = p.mensa && (p.mensa.gerichte || [])[0];
  return ((g && g.name) || (p.beschreibung || "").split(" – ")[0] || ((p.fotos || []).length ? "Foto" : "Essen")).slice(0, 48);
}

// Rezeptdaten kommen mit der Produktliste (feedback/produkte.json -> rezepte, scripts/produkte_push.py).
// Fehlt etwas, bleibt der Eintrag "wartet auf Claude" wie vor v73.
function tsRezept(p){
  const rz = (ls.get(PRK, null) || {}).rezepte; if (!rz) return null;
  if (p.rezept === "porridge" && rz.porridge && p.haferflocken_g > 0){
    const r = rz.porridge, f = p.haferflocken_g / 100;
    const posten = [["haferflocken", p.haferflocken_g],
      [p.milch || r.standardmilch, p.milch_g != null ? p.milch_g : r.milch_pro_100g * f],
      ["ahornsirup", p.ahornsirup_g != null ? p.ahornsirup_g : r.ahornsirup_pro_100g * f]];
    if (p.leinsamen_g) posten.push(["leinsamen_geschrotet", p.leinsamen_g]);
    const w = { kcal: 0, p: 0, kh: 0, k: 0, g: {} };
    for (const [id, m] of posten){
      const pr = tsProdukt(id); if (!pr) return null;
      w.kcal += pr.kcal * m / 100; w.p += (pr.p || 0) * m / 100; w.kh += (pr.kh || 0) * m / 100;
      w.k += (pr.k || 0) * m / 100; w.g[id] = (w.g[id] || 0) + m;
    }
    return w;
  }
  if (p.rezept === "crepes" && rz.crepes){
    const v = rz.crepes.varianten[p.variante || "gross"]; if (!v) return null;
    const n = p.ausbeute || v.ausbeute, w = { kcal: 0, p: 0, kh: 0, k: 0 };
    for (const [b, anzahl] of Object.entries(p.belag || {})){
      const bl = rz.crepes.belag[b]; if (!anzahl) continue; if (!bl) return null;
      for (const x of ["kcal", "p", "kh", "k"]) w[x] += (v.teig[x] / n + bl[x]) * anzahl;
    }
    return w;
  }
  const fo = rz.formen && rz.formen[p.rezept];   // v75: Lasagne, Cannelloni als Anteil der Form
  if (fo && p.anteil_form > 0)
    return { kcal: fo.kcal * p.anteil_form, p: fo.p * p.anteil_form, kh: fo.kh * p.anteil_form, k: fo.k * p.anteil_form };
  return null;
}
function tsMerke(p){
  const w = p.type === "packung" ? { packung: { produkt: p.produkt, inhalt_g: p.inhalt_g } }
          : p.type === "korrektur" ? { korrektur: { ziel_id: p.ziel_id, kcal: p.kcal_selbst } } : tsWerte(p);
  if (!w) return;
  const grenze = isoAus(new Date(Date.now() - 2 * 864e5)).slice(0, 10);
  const liste = ls.get(TSE, []).filter(e => e.tag >= grenze);
  liste.push({ id: p.id, tag: (p.esstag || p.ts).slice(0, 10), ts: p.ts, ...w });
  ls.set(TSE, liste); tsRender(); seListe();   // v78: Chronik zeigt Eigenes sofort
  if (w.frei || w.korrektur) setTimeout(() => tsNachsehen(), 20000);   // v80: Action schaetzt in ~1 min
}

async function holeTag(sofort){
  if (!ls.raw(TK) || !navigator.onLine || (!sofort && Date.now() - tsGeholt < 60000)) return;
  tsGeholt = Date.now();
  const j = await holeFeedback("tag.json");
  if (j){ tagJson = j; ls.set(TJK, tagJson); tsRender(); }
}
// v79: Knopf -> Workflow anstossen, dann bis zu 2 min alle 15 s nachsehen, ob ein neuerer Stand da ist
let tsWartet = false;
async function tsAktualisieren(){
  if (tsWartet) return;
  const vorher = (tagJson && tagJson.stand) || "";
  if (!(await abgleichAnstossen())) return;
  await tsNachsehen(vorher, 8);
}
// v80: auch nach Freitext/Foto/Mensa/Korrektur -- der Push startet den Abgleich, die Schaetzung dauert ~1 min
async function tsNachsehen(vorher = (tagJson && tagJson.stand) || "", runden = 12){
  if (tsWartet) return;
  tsWartet = true; tsRender();
  for (let i = 0; i < runden; i++){
    await new Promise(r => setTimeout(r, 15000));
    await holeTag(true);
    if (((tagJson && tagJson.stand) || "") > vorher) break;
  }
  tsWartet = false; tsRender();
  if (typeof woHole === "function"){ woGeholt = 0; woHole(); }
  if (typeof holeProdukte === "function") holeProdukte();
}
const tsUhr = iso => { const d = new Date(iso); return isNaN(d) ? "" : `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

function tsRender(){
  const host = $("#ts-card"); if (!host) return;
  const t = heuteTag(), tj = tagJson;
  if (!tj){ host.innerHTML = `<p class="sub">Tagesstand kommt nach dem nächsten Abgleich.</p>${tsStandZeile(null)}`; return; }
  const aktuell = tj.tag === t, gezaehlt = new Set(aktuell ? tj.ids || [] : []);
  const g = aktuell ? { kcal: tj.gegessen.kcal, p: tj.gegessen.protein, kh: tj.gegessen.kh, k: tj.gegessen.k_mg }
                    : { kcal: 0, p: 0, kh: 0, k: 0 };
  let wartet = 0;
  const sz = (aktuell && tj.schaetzungen) || {}, eigene = ls.get(TSE, []).filter(e => e.tag === t);
  // v80: kcal je Freitext/Foto/Mensa-Eintrag jetzt (Cloud-Stand oder eigene Kopie), dann offene Korrekturen
  const frei = {};
  for (const [id, x] of Object.entries(sz)) frei[id] = { ...x, gezaehlt: gezaehlt.has(id) };
  for (const e of eigene){
    if (gezaehlt.has(e.id) || e.packung || e.korrektur) continue;
    if (e.frei) frei[e.id] = { titel: e.frei, kcal: e.wartet ? null : e.kcal, kcal_selbst: e.wartet ? null : e.kcal,
                               bestaetigt: !e.wartet, gezaehlt: false };
    if (e.wartet){ wartet++; continue; }
    g.kcal += e.kcal; g.p += e.p; g.kh += e.kh; g.k += e.k;
  }
  const korr = {};
  for (const e of eigene) if (e.korrektur && !gezaehlt.has(e.id)) korr[e.korrektur.ziel_id] = e.korrektur.kcal;
  for (const [id, kcal] of Object.entries(korr)){
    const f = frei[id]; if (!f) continue;
    if (f.kcal == null){ if (!f.gezaehlt) wartet--; g.kcal += kcal; }
    else g.kcal += kcal - f.kcal;
    Object.assign(f, { kcal, kcal_selbst: kcal, bestaetigt: true });
  }
  tsFrei = frei;
  const ziel = aktuell ? tj.ziel : tj.ruhetag_ziel;
  const offen = Math.round(ziel - g.kcal);
  // v77: fuer Woche + Trend (woche.js) -- der heutige Tag zaehlt live mit
  tsLive = { tag: t, ziel, kcal: g.kcal, erhaltung: aktuell ? tj.erhaltung : null };   // null -> woche.js: ziel + defizit
  if (typeof woRender === "function") woRender();
  const [lo, hi] = tj.protein_ziel || [0, 0];
  const pOffen = g.p >= hi ? "Protein erreicht" : g.p >= lo ? `Protein noch bis ${Math.round(hi - g.p)} g`
               : `Protein noch ${Math.round(lo - g.p)}–${Math.round(hi - g.p)} g`;
  const zeilen = [`${Math.round(g.kcal)} von ${ziel} gegessen · ${pOffen} · ${Math.round(g.kh)} g KH`];
  if (!aktuell) zeilen.push(`Ruhetag-Ziel – Aktivität kommt mit dem nächsten Abgleich dazu.`);
  else if (!tj.aktivitaet) zeilen.push(`Noch keine Aktivität im Ziel – Fahrt/Training zählt nach dem nächsten Abgleich.`);
  if (wartet) zeilen.push(`+ ${wartet} Eintr${wartet > 1 ? "äge warten" : "ag wartet"} auf Claude (nicht mitgezählt).`);
  const unbest = Object.values(frei).filter(f => !f.bestaetigt && f.kcal != null).length;
  if (unbest) zeilen.push(`${unbest} Eintr${unbest > 1 ? "äge zählen" : "ag zählt"} mit Claudes kcal – noch nicht von dir bestätigt.`);
  // Kalium: abends, wenn die Luecke deutlich ist -> KCl (1 g = 524 mg K, max. ~2 g; SKILL.md Mikros)
  const kz = tj.kalium_ziel_mg || 4400, kl = kz - g.k;
  let kHinweis = "";
  if (aktuell && new Date().getHours() >= 16 && kl > 1000){
    const gKcl = Math.min(2, Math.round(kl / 524 * 2) / 2);
    kHinweis = `<p class="ts-k">Kalium ${Math.round(g.k)} von ${kz} mg – heute einmal mit KCl salzen, ca. ${komma(gKcl, gKcl % 1 ? 1 : 0)} g.</p>`;
  }
  host.innerHTML = `<div class="ts-kopf"><b class="${offen < 0 ? "ts-drueber" : ""}">${offen < 0 ? "+" + (-offen) : offen}</b>
      <span>kcal ${offen < 0 ? "über dem Ziel" : "offen"}</span></div>
    ${zeilen.map(z => `<p class="sub">${esc(z)}</p>`).join("")}${kHinweis}${tsFreiListe(frei)}${tsVorrat(tj)}${tsStandZeile(tj)}`;
}
function tsStandZeile(tj){
  const w = (tj && tj.warnungen) || [];
  const stand = tj && tj.stand ? `Stand ${tsUhr(tj.stand)}${tj.quelle === "cloud" ? "" : " (PC)"}` : "";
  return `${w.map(x => `<p class="ts-k">${esc(x)}</p>`).join("")}
    <div class="ts-stand"><span>${tsWartet ? "Abgleich läuft …" : stand}</span>
    <button class="chip" id="ts-akt" type="button"${tsWartet ? " disabled" : ""}>aktualisieren</button></div>`;
}

// ---------- Proteinpulver-Vorrat (v72): Rest/Rate vom PC (scripts/vorrat.py), eigener Verbrauch live abgezogen ----------
const tsDatum = d => `${d.getDate()}.${d.getMonth() + 1}.`;
function tsVorrat(tj){
  const zeilen = [];
  const gezaehlt = new Set(tj.ids || []), packZaehlt = new Set(tj.vorrat_ids || []);
  const eigene = ls.get(TSE, []).filter(e => e.tag >= tj.tag);
  for (const v of tj.vorrat || []){
    let rest = v.rest_g, abTs = "";
    const neuP = eigene.filter(e => e.packung && e.packung.produkt === v.produkt && !packZaehlt.has(e.id)).pop();
    if (neuP){ rest = neuP.packung.inhalt_g; abTs = neuP.ts || neuP.tag; }
    for (const e of eigene)
      if (e.g && e.g[v.produkt] && !gezaehlt.has(e.id) && (e.ts || e.tag) >= abTs)
        rest -= e.g[v.produkt];
    rest = Math.max(0, Math.round(rest));
    const name = /casein/.test(v.produkt) ? "Kasein" : v.n;
    let text, warn = false;
    if (v.rate_g > 0){
      const tage = Math.floor(rest / v.rate_g), bis = new Date(Date.now() + tage * 864e5),
            ab = new Date(bis.getTime() - v.vorlauf_tage * 864e5);
      warn = tage <= v.vorlauf_tage;
      text = warn ? `${name} jetzt bestellen – noch ~${rest} g, reicht ~${tage} Tag${tage === 1 ? "" : "e"}`
                  : `${name}: noch ~${rest} g, reicht bis ca. ${tsDatum(bis)} · bestellen ab ${tsDatum(ab)}`;
    } else text = `${name}: noch ~${rest} g`;
    zeilen.push(`<div class="ts-v${warn ? " ts-warn" : ""}"><span>${esc(text)}</span>
      <button class="chip" data-pack="${esc(v.produkt)}" data-inhalt="${v.inhalt_g}">neue Packung</button></div>`);
  }
  return zeilen.join("");
}
$("#ts-card").addEventListener("click", async ev => {
  if (ev.target.closest("#ts-akt")){ tsAktualisieren(); return; }
  const kb = ev.target.closest("[data-kcal]");
  if (kb){ tsKcalDialog(kb.dataset.kcal); return; }
  const b = ev.target.closest("[data-pack]"); if (!b) return;
  const g = parseInt(prompt("Neue Packung angebrochen – Inhalt in g:", b.dataset.inhalt), 10);
  if (!(g > 0)) return;
  await eintragen({ type: "packung", produkt: b.dataset.pack, inhalt_g: g });
});

// ---------- v80: Claudes Schaetzung + eigene kcal je Freitext/Foto/Mensa-Eintrag ----------
// Claude (GitHub Action, scripts/cloud_schaetzung.py) zerlegt das Essen in Posten; die kcal setzt Leone selbst,
// alle Posten werden darauf skaliert (Mikros folgen). Claudes kcal = Anhaltspunkt bzw. eher Obergrenze.
let tsFrei = {};
function tsFreiListe(frei){
  const z = Object.entries(frei); if (!z.length) return "";
  return `<div class="ts-frei">${z.map(([id, f]) => {
    const claude = f.kcal_claude != null ? `Claude ~${Math.round(f.kcal_claude)}` : "Claude schätzt …";
    const du = f.kcal_selbst != null ? `du ${Math.round(f.kcal_selbst)}` : f.kcal != null ? "nicht bestätigt" : "noch ohne kcal";
    return `<div class="ts-v"><span><b>${esc(f.titel || "Essen")}</b><br><small>${esc(claude)} · ${esc(du)}</small></span>
      <button class="chip${f.bestaetigt ? "" : " ts-offen"}" data-kcal="${esc(id)}">${f.bestaetigt ? "ändern" : "kcal setzen"}</button></div>`;
  }).join("")}</div>`;
}
function tsKcalDialog(id){
  const f = tsFrei[id] || {};
  const start = f.kcal_selbst ?? (f.kcal_claude != null ? Math.round(f.kcal_claude / 10) * 10 : f.kcal) ?? 500;
  const o = document.createElement("div"); o.className = "kc-sheet";
  o.innerHTML = `<div class="card"><h2>${esc(f.titel || "Essen")}</h2>
    <p class="sub">${f.kcal_claude != null ? `Claude schätzt ~${Math.round(f.kcal_claude)} kcal (eher Obergrenze).` : "Claudes Schätzung kommt noch."}
      Deine Zahl skaliert alle Zutaten, die Mikros folgen.</p>
    <div class="kc-wz"></div>
    <button class="go" data-ok>übernehmen</button><button class="go sek" data-zu>abbrechen</button></div>`;
  document.body.appendChild(o);
  const w = walze(o.querySelector(".kc-wz"), { min: 20, max: 2500, step: 10, einheit: "kcal", start });
  w.set(start);
  o.addEventListener("click", async ev => {
    if (ev.target === o || ev.target.closest("[data-zu]")) return o.remove();
    if (!ev.target.closest("[data-ok]")) return;
    o.remove();
    await eintragen({ type: "korrektur", ziel_id: id, kcal_selbst: w.get() }, { quiet: true });
    toast(`${w.get()} kcal übernommen`);
  });
}

document.addEventListener("visibilitychange", () => { if (!document.hidden){ tsRender(); holeTag(); } });
tsRender(); holeTag(); seListe();
