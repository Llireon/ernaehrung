// Logger -- Live-Tagesstand (v71): Ziel + Gegessenes von heute, eigene Eintraege, Vorrat, Abgleich-Knopf.
// Seit v81 zeichnet tagebuch.js (Ringe, Zeitleiste); hier bleiben Daten und Rechnung.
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
// v81: lange Namen bis zum ersten Komma/Doppelpunkt/Klammer kuerzen (wie tage_push.kurz)
function kurzTitel(s, n = 42){
  s = String(s || "").trim(); if (s.length <= n) return s;
  const cut = [s.indexOf(", "), s.indexOf(": "), s.indexOf(" (")].filter(i => i > 8);
  return cut.length ? s.slice(0, Math.min(...cut)).trim() : s.slice(0, s.lastIndexOf(" ", n)).replace(/[ ,.]+$/, "") + "…";
}
function tsTitel(p){
  const g = p.mensa && (p.mensa.gerichte || [])[0];
  const t = (p.beschreibung || "").split(" – ").map(x => x.trim());
  if (!g && t[0].startsWith("Mensa") && t[1]) return kurzTitel("Mensa · " + t[1].replace(/\u00ad/g, ""));
  return kurzTitel((g && g.name) || t[0] || ((p.fotos || []).length ? "Foto" : "Essen"));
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
    const w = { kcal: 0, p: 0, kh: 0, f: 0, k: 0, g: {}, posten: [] };
    for (const [id, m] of posten){
      const pr = tsProdukt(id); if (!pr) return null;
      const q = { pr: id, g: Math.round(m * 10) / 10, kcal: pr.kcal * m / 100, p: (pr.p || 0) * m / 100,
                  kh: (pr.kh || 0) * m / 100, f: (pr.f || 0) * m / 100 };
      w.kcal += q.kcal; w.p += q.p; w.kh += q.kh; w.f += q.f;
      w.k += (pr.k || 0) * m / 100; w.g[id] = (w.g[id] || 0) + m; w.posten.push(q);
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
// v81: kompakter Eintrag wie scripts/tage_push.py eintrag() -- damit die Zeitleiste Eigenes sofort zeigt
function tbKompakt(p, w){
  const nw = n => ({ kcal: +(n && n.kcal) || 0, p: +(n && n.protein) || 0, kh: +(n && n.kh) || 0, f: +(n && n.fett) || 0 });
  const e = { id: p.id, ts: p.ts, v: p.vertrauen, posten: [], ...(p.supplement ? { sup: 1 } : {}) };
  if (p.type === "trinken"){
    Object.assign(e, { t: `Radflasche ${Math.round(p.ml || 0)} ml`, art: "flasche", kcal: w.kcal, p: 0, kh: p.kh, f: 0 });
    if (p.produkt && p.menge_g) e.posten = [{ pr: p.produkt, g: p.menge_g, kcal: w.kcal, p: 0, kh: p.kh, f: 0 }];
    return e;
  }
  if (p.posten && p.posten.length){
    e.posten = p.posten.map(q => ({ pr: q.produkt || null, g: q.menge_g, ...nw(q.naehrwerte),
      ...(q.produkt ? {} : { n: q.name || "Zutat" }), ...(q.zutaten ? { z: q.zutaten.map(z => [z.produkt, z.menge_g]) } : {}),
      ...(q.anteil_topf > 0 && q.anteil_topf < 1 ? { at: q.anteil_topf } : {}) }));
    const pr = p.posten.length === 1 && tsProdukt(p.posten[0].produkt);
    e.t = p.titel || kurzTitel(pr ? kurz(pr) : (p.beschreibung || "Essen").split(" – ")[0]);
    e.art = p.kopie_von ? "schnell" : p.schnell ? "schnell" : "chat";
    Object.assign(e, nw(p.summe || {}));
    if (p.summe && p.summe.protein === undefined) e.p = e.posten.reduce((a, q) => a + q.p, 0);
    return e;
  }
  if (p.rezept){
    e.art = "rezept";
    e.t = { porridge: "Porridge", crepes: "Crepes", lasagne: "Lasagne", cannelloni: "Cannelloni" }[p.rezept] || p.rezept;
    if (p.rezept === "crepes") e.t += ` · ${Object.values(p.belag || {}).reduce((a, x) => a + x, 0)} Stück`;
    if (w.wartet) return { ...e, wartet: 1 };
    Object.assign(e, { kcal: w.kcal, p: w.p, kh: w.kh, f: w.f || 0 });
    if (w.posten) e.posten = w.posten;
    return e;
  }
  e.t = tsTitel(p); e.art = "app";
  if (p.kcal_selbst){ Object.assign(e, { kcal: p.kcal_selbst, p: 0, kh: 0, f: 0, ks: p.kcal_selbst }); }
  else e.wartet = 1;
  if (p.beschreibung) e.b = p.beschreibung;
  return e;
}
function tsMerke(p){
  const w = p.type === "packung" ? { packung: { produkt: p.produkt, inhalt_g: p.inhalt_g } }
          : p.type === "korrektur" ? { korrektur: { ziel_id: p.ziel_id, kcal: p.kcal_selbst,
                                                    claude: !!p.claude_kcal, text: !!(p.text || p.audio) } }
          // v87: Arbeit ohne Schritte hebt das Ziel (+10 % Thermogenese wie tagesziel.bedarf), bis der Abgleich sie zaehlt
          : p.type === "alltag" ? { alltag: { kcal: Math.round((p.kcal_netto || 0) * 1.1), name: p.name } }
          : tsWerte(p);
  if (!w) return;
  if (!w.packung && !w.korrektur && (p.type === "essen" || p.type === "trinken")) w.e = tbKompakt(p, w);
  const grenze = isoAus(new Date(Date.now() - 3 * 864e5)).slice(0, 10);
  const liste = ls.get(TSE, []).filter(e => e.tag >= grenze);
  liste.push({ id: p.id, tag: (p.esstag || p.ts).slice(0, 10), ts: p.ts, ...w });
  ls.set(TSE, liste); tsRender(); seListe();   // v78: Chronik zeigt Eigenes sofort
  if (w.frei || w.korrektur || w.wartet) setTimeout(() => tsNachsehen(), 20000);   // v80: Action schaetzt in ~1 min
}

async function holeTag(sofort){
  if (!ls.raw(TK) || !navigator.onLine || (!sofort && Date.now() - tsGeholt < 60000)) return;
  tsGeholt = Date.now();
  const [j] = await Promise.all([holeFeedback("tag.json"),
                                 typeof tbHole === "function" ? tbHole(heuteTag(), true) : null]);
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

// v81: gezeichnet wird im Tagebuch (tagebuch.js)
function tsRender(){ if (typeof tbRender === "function") tbRender(); }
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
  const zeilen = [], warnZ = [];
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
    const z = `<div class="ts-v${warn ? " ts-warn" : ""}"><span>${esc(text)}</span>
      <button class="chip" data-pack="${esc(v.produkt)}" data-inhalt="${v.inhalt_g}">neue Packung</button></div>`;
    zeilen.push(z); if (warn) warnZ.push(z);
  }
  return { alle: zeilen.join(""), warn: warnZ.join("") };
}
// v81: Knoepfe liegen jetzt im Tagebuch (#tb-stand, #tb-warn) und auf der Gewicht-Seite (#vorrat-card)
document.addEventListener("click", async ev => {
  if (ev.target.closest("#ts-akt")){ tsAktualisieren(); return; }
  const b = ev.target.closest("[data-pack]"); if (!b) return;
  const g = parseInt(prompt("Neue Packung angebrochen – Inhalt in g:", b.dataset.inhalt), 10);
  if (!(g > 0)) return;
  await eintragen({ type: "packung", produkt: b.dataset.pack, inhalt_g: g });
});

document.addEventListener("visibilitychange", () => { if (!document.hidden){ tsRender(); holeTag(); } });
tsRender(); holeTag(); seListe();
