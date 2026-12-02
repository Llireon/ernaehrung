// Logger -- Reiter Rad: Radflasche + Fahrt planen. Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
// ---------- Trinken ----------
// Pulver ist nicht Zucker: was Leone abmisst, sind Gramm PULVER, und daraus
// folgen erst die Kohlenhydrate. Die Quelle legt den Umrechnungsfaktor fest.
const KH_QUELLEN = {
  mix:    { kh: 0.967, zucker: 0.656, wort: "Pulver", produkt: "iso_beutel_malto_zucker" }, // 50 g Malto + 100 g Zucker + 2,5 g Salz (v69)
  zucker: { kh: 1.00, zucker: 1.00, wort: "Zucker", produkt: "zucker" },
  direkt: { kh: 1.00, zucker: null, wort: "KH",     produkt: null }
};
const wMl = walze($("#t-ml"), { min: 50, max: 2000, step: 1, einheit: "ml", key: "trinken.ml", start: 500 });
let wKh = null;
function khRender(){
  if (!wKh) return;
  const qn = wahl("#t-quelle").q || "mix", q = KH_QUELLEN[qn], g = wKh.get();
  $("#t-kh-lab").textContent = `Menge ${q.wort}`;
  $("#t-kh-out").innerHTML = !(g > 0) ? "Menge unbekannt – wird trotzdem eingetragen"
    : q.zucker === null ? `<b>${zahl(g)} g KH</b>`
    : `${g} g ${q.wort} = <b>${(g * q.kh).toFixed(0)} g KH</b>, davon ${(g * q.zucker).toFixed(0)} g Zucker`;
}
wKh = walze($("#t-kh"), { min: 0, max: 400, step: 1, einheit: "g", leer: "?", key: "trinken.kh", start: 100, onChange: khRender });
gruppe("#t-quelle", khRender);
$$("#t-ml-q .chip").forEach(b => b.onclick = () => wMl.set(+b.dataset.v, true));
$$("#t-kh-q .chip").forEach(b => b.onclick = () => wKh.set(+b.dataset.v, true));
khRender();
$("#t-send").addEventListener("click", () => {
  const ml = wMl.get(), was = "sport";
  const p = { type: "trinken", ml, was };
  if (was === "sport"){
    const g = wKh.get(), qn = wahl("#t-quelle").q || "mix", q = KH_QUELLEN[qn];
    if (g > 0){
      p.kh = +(g * q.kh).toFixed(1); p.kh_quelle = qn;
      if (q.produkt){ p.produkt = q.produkt; p.menge_g = g; }
      if (q.zucker !== null) p.zucker_g = +(g * q.zucker).toFixed(1);
      wKh.merken();
    } else {
      // Lieber mit Luecke eintragen als gar nicht -- eine fehlende Flasche
      // verschiebt das Glykogenmodell systematisch.
      p.kh_unbekannt = true;
    }
  }
  wMl.merken(); eintragen(p);
});

// ---------- Fahrt planen ----------
// Konstanten aus SKILL.md, Abschnitt "Trinken auf dem Rad". Bei einer Kalibrierung
// (Wiegen vor/nach Fahrten) BEIDE Stellen aendern.
const FP = {
  budget_l: 1.2,        // Nettoverlust, der am 20.09. ohne Symptome blieb (79,0 -> 77,8 kg)
  schweiss: { kuehl: 0.69, warm: 0.9, heiss: 1.1 },  // l/h bei 208 W -- kuehl gemessen 20.09. ((1,2 kg + 1,335 l echtes Wasser) / 3,7 h; bis v42 mit Nenn-1,5 l 0,73), Rest Platzhalter
  p_ref: 208,           // Leistung, bei der die Raten oben gelten (20.09.)
  // Waermebilanz: Mehrleistung wird zu (1/eta - 1) Waerme, die verdunsten muss.
  // eta 0,22 Bruttowirkungsgrad, 674 W je l/h Verdunstung, 85 % verdunsten statt abzutropfen
  schweiss_je_w: (1 / 0.22 - 1) / (674 * 0.85),     // ~0,006 l/h je W
  halter_ml: [500, 750, 950],   // Leones Flaschen fuer die zwei Halter (2026-09-30)
  // seit v55 keine Pulvergrenze (Leone, 17.10.; bis v52 125 g je 950er), Aufteilung siehe fpPacken
  // seit v42: echte Fuellmengen (Leone, 2026-10-02). Randvoll fassen die Flaschen weniger als aufgedruckt,
  // und das Pulver verdraengt Wasser: 750er leer 44 g, randvoll mit Wasser ~750 g, randvoll mit 90 g Pulver
  // 797 g -> 663 g Wasser statt ~706, also ~0,52 ml je g Pulver. Die 500er (10.10. gewogen: leer 76 g,
  // randvoll 675-678 g) fasst ~600 ml, bis v56 Platzhalter 475.
  fuell_ml: { 500: 600, 750: 710, 950: 910 },
  verdraengung_ml_je_g: 0.52,
  // seit v41: zwei KH-Flaschen trinkt Leone nacheinander, die zweite ist dichter (2026-10-02).
  // Spaete KH bringen die Leistung (PMC4739491), fruehe schonen die Leber -- daher Rampe statt
  // gleich dicht, aber die erste Flasche nicht zu duenn. Faktor = Konzentration 2. / 1. Flasche.
  rampe: 1.4,
  kh_je_g: 0.97,        // eigene Mischung 1/3 Malto + 2/3 Zucker + Salz (01.11.: 152,5 g -> 147,5 g KH); dm-Pulver (0,90) seit 01.11. leer
  stopp_trinken_l: 0.4, // am Stopp direkt trinken
  // seit v38: Grundfahrt + Intervallbloecke (Leone, 2026-09-30)
  ftp: 305,             // Arbeitswert 2026-09-30, geschaetzt (Spanne 300-315), kein Test
  // seit v66 (Leone, 18.10./07.11.): mit Bloecken vor/nach 60 g/h, im Intervallteil (On + Pausen) 90-120 g/h,
  // ohne Dauerdeckel. Ersetzt alpha 0,45 x Oxidation und den 75-min-Deckel (Jeukendrup 2014/ACSM 2016, veraltet;
  // neuere Lage: Podlogar et al. 2022, Morton et al.: bis ~120 g/h bei Glukose:Fruktose ~1:0,8).
  grund_hart: 60,       // g/h Grundfahrt an Intervalltagen ab 2 h bewegt
  grund_hart_kurz: 50,  // g/h Grundfahrt an Intervalltagen unter 2 h (Leone 07.11.: 45-50 reicht)
  block_g: 105,         // g/h im Intervallteil (Mitte 90-120)
  kh_max: 90,           // g/h, Aufnahmegrenze Glukose:Fruktose ~2:1 (Pulver 2,27:1)
  konz: 80,             // g KH je l GESAMTfluessigkeit, wenn warm oder mit Bloecken (Magenentleerung ueber ~75 % VO2max)
  kurz_kmh: 28.5, kurz_bis_h: 1.75,  // kurze Fahrten: Stadtanteil drueckt das Grundtempo (30.09.: 30,2 km/h inkl. Bloecken)
  block_stand: 1.03     // Standzeit mit Bloecken (24.04. 1,04 / 08.05. 1,02 / 30.09. 1,03)
};
// Tempo und Standzeit aus Strava Apr.-Sept. 2026, Leistung aus den ride-Eintraegen;
// Ballern aus den 8bar-Fahrten (21.04., 28.04., 05.05., 19.05.): 2,3-2,5 h bewegt,
// Sammelpunkte -> Standzeit 1,3, haerteste Stunde ~FTP (KH-Rate wie frueher "Intervalle").
const ZWECK = {
  defizit: { n: "Base im Defizit", g: 50, kmh: 31,   stand: 1.05, w: 208 },
  base:    { n: "Base",            g: 60, kmh: 31,   stand: 1.05, w: 208 },
  lang:    { n: "lang / harter Folgetag", g: 80, kmh: 29.5, stand: 1.08, w: 205 },
  ballern: { n: "Ballern (Gruppe)", g: 90, kmh: 32,  stand: 1.30, w: 200, ohne_stopp: true }   // in der Gruppe kein Tankstopp (Leone, 17.10.)
};
// Intervallbloecke: On-Leistung als Anteil FTP, Minuten Pause je Minute On mit Pausenleistung,
// Tempo im Mittel ueber On + Pause. Eingabe ist die On-Zeit gesamt.
const BLOCK = {
  ss:       { n: "Sweet Spot", f: 0.91, pause: 0.3,  pw: 200, kmh: 33 },   // 24.04.: 3 x ~20 min, 273-292 W, 32,8 km/h
  schwelle: { n: "Schwelle",   f: 1.00, pause: 0.35, pw: 200, kmh: 34 },   // 08.05.: 3 x 17 min / 6 min Pause, 309-311 W
  vo2lang:  { n: "VO2 lang",   f: 1.08, pause: 0.75, pw: 170, kmh: 35 },   // 4x4 mit 3 min Pause (Block Herbst 2026)
  vo2kurz:  { n: "VO2 kurz",   f: 1.25, pause: null, pw: 175, kmh: 38 }    // 30.09. 2x8x30/30: 372/384 W, Off ~175 W, 34-42 km/h je nach Wind
};
const FORMAT = { "30/30": 1, "30/15": 0.5, "40/20": 0.5 };   // Minuten Pause je Minute On
// KH-Anteil am Umsatz nach Intensitaet. Stuetzpunkte: van Loon et al. 2001 (J Physiol 536:295),
// Fettoxidation 32 kJ/min bei 55 % und 19 kJ/min bei 75 % Wmax -> KH ~48 bzw. ~77 %; FTP ~ 75 % Wmax.
// Darueber gegen ~95 % (Romijn et al. 1993).
const KH_ANTEIL = [[0.55, 0.40], [0.73, 0.48], [1.0, 0.77], [1.25, 0.95]];
function khAnteil(p){
  const x = p / FP.ftp, t = KH_ANTEIL;
  if (x <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (x <= t[i][0])
    return t[i-1][1] + (t[i][1] - t[i-1][1]) * (x - t[i-1][0]) / (t[i][0] - t[i-1][0]);
  return t[t.length - 1][1];
}
const kcalH = p => p * 3.6 / 0.22 / 4.184;          // Umsatz bei P Watt am Pedal
const khOxH = p => kcalH(p) * khAnteil(p) / 4;      // KH-Oxidation in g/h
// KH-Deckel nur fuer reine Base-Fahrten ohne Bloecke (Thomas/Erdman/Burke 2016, Jeukendrup 2014):
// < 75 min nichts, bis 2,5 h hoechstens 60, darueber die Zweck-Rate. Mit Bloecken gilt er nicht (v66).
function khDeckel(h){
  if (h < 0.75) return [0, "Fahrt unter 45 min"];
  if (h < 1.25) return [0, "Fahrt unter 75 min"];
  if (h < 2.5)  return [60, "Fahrt unter 2,5 h"];
  return [Infinity, null];
}
// Bloecke -> Segmente (On und Pause) mit Dauer, Leistung, Tempo
function blockSegmente(bloecke, format){
  const out = [];
  for (const b of bloecke){
    const d = BLOCK[b.art], on = b.min / 60, pause = d.pause ?? FORMAT[format];
    out.push({ art: b.art, teil: "on", h: on, w: Math.round(FP.ftp * d.f), kmh: d.kmh });
    out.push({ art: b.art, teil: "pause", h: on * pause, w: d.pw, kmh: d.kmh });
  }
  return out;
}
const KLASSE = { kuehl: "kühl", warm: "warm", heiss: "heiß" };
let fpBereit = false, fpWetter = null, fpCache = null, fpPlan = null;
const komma1 = v => komma(v, 1).replace(",0", "");
const rund5 = v => Math.round(v / 5) * 5;
const hm = x => { const m = Math.round(x * 60); return `${Math.floor(m / 60)}:${pad(m % 60)} h`; };
const wFpKm = walze($("#fp-km"), { min: 10, max: 250, step: 5, einheit: "km", key: "fahrt.km", start: 100,
                                   onChange: () => fpWetterHolen() });
const wFpDauer = walze($("#fp-dauer"), { min: 0.5, max: 7, step: 0.25, einheit: "h", key: "fahrt.dauer", start: 1.5,
                                         fmt: v => `${Math.floor(v)}:${pad(Math.round(v % 1 * 60))}`,
                                         onChange: () => fpWetterHolen() });
const wFpUhr = walze($("#fp-uhr"), { min: 5, max: 22, step: 1, einheit: "Uhr",
                                     start: Math.min(22, Math.max(5, new Date().getHours() + 1)),
                                     onChange: () => fpWetterHolen() });
const wFpB = {
  ss:       walze($("#fp-b-ss"),       { min: 0, max: 120, step: 5, einheit: "min", key: "fahrt.b.ss", start: 0, onChange: () => fpWetterHolen() }),
  schwelle: walze($("#fp-b-schwelle"), { min: 0, max: 90,  step: 1, einheit: "min", key: "fahrt.b.schwelle", start: 0, onChange: () => fpWetterHolen() }),
  vo2lang:  walze($("#fp-b-vo2lang"),  { min: 0, max: 40,  step: 1, einheit: "min", key: "fahrt.b.vo2lang", start: 0, onChange: () => fpWetterHolen() }),
  vo2kurz:  walze($("#fp-b-vo2kurz"),  { min: 0, max: 40,  step: 1, einheit: "min", key: "fahrt.b.vo2kurz", start: 0, onChange: () => fpWetterHolen() })
};
const fpModus = () => wahl("#fp-modus").m || "km";
function fpModusRender(){
  const dauer = fpModus() === "dauer";
  $("#fp-km").hidden = dauer; $("#fp-dauer").hidden = !dauer;
  $("#fp-lab").textContent = dauer ? "Dauer (gesamt, mit Pausen)" : "Distanz";
}
gruppe("#fp-modus", d => { merken("fahrt.modus", d.m); fpModusRender(); fpWetterHolen(); });
setzeWahl("#fp-modus", "m", last["fahrt.modus"] || "km");
fpModusRender();
// Zweck und Bloecke aendern Tempo und Standzeit, also die Dauer und damit das Wetterfenster
gruppe("#fp-tag", () => fpWetterHolen()); gruppe("#fp-zweck", () => fpWetterHolen());
gruppe("#fp-wetter", () => fpWetterHolen());
gruppe("#fp-format", d => { merken("fahrt.format", d.f); fpWetterHolen(); });
setzeWahl("#fp-format", "f", last["fahrt.format"] || "30/30");
// Trinken-Reiter: Eintragen | Fahrt planen -- startet immer auf Eintragen (Leone, 2026-09-30)
function trAnsicht(a){
  setzeWahl("#tr-ansicht", "a", a);
  $("#tr-karte").hidden = a === "plan"; $("#fp-karte").hidden = a !== "plan";
  if (a === "plan") fpWetterHolen();
}
gruppe("#tr-ansicht", d => trAnsicht(d.a));

function fpStart(){
  const d = new Date(); if ((wahl("#fp-tag").t || "heute") === "morgen") d.setDate(d.getDate() + 1);
  d.setHours(wFpUhr.get(), 0, 0, 0); return d;
}
const fpBloecke = () => Object.keys(BLOCK).map(art => ({ art, min: wFpB[art].get() })).filter(b => b.min > 0);
const fpEingabe = () => ({ zk: wahl("#fp-zweck").z || "defizit", modus: fpModus(), km: wFpKm.get(),
                           dauer: wFpDauer.get(), bloecke: fpBloecke(), format: wahl("#fp-format").f || "30/30" });
// Dauer-Eingabe ist die Gesamtzeit mit Pausen -- so, wie man eine Session plant
const fpGesamt = () => fpModell({ ...fpEingabe(), klasse: "kuehl" }).ges;
function fpWetterHolen(){
  if (!fpBereit) return;
  clearTimeout(fpWetterHolen._t);
  fpWetterHolen._t = setTimeout(async () => {
    const modus = wahl("#fp-wetter").w || "auto";
    if (modus !== "auto"){ fpWetter = { klasse: modus, text: "von Hand gesetzt", auto: false }; return fpRechnen(); }
    $("#fp-wetter-info").textContent = "Vorhersage wird geladen …";
    try {
      if (!fpCache || Date.now() - fpCache.t > 30 * 60e3){
        const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=52.40&longitude=13.38" +
          "&hourly=temperature_2m,shortwave_radiation,cloud_cover,wind_speed_10m&forecast_days=3&timezone=Europe%2FBerlin");
        if (!r.ok) throw new Error("HTTP " + r.status);
        fpCache = { t: Date.now(), h: (await r.json()).hourly };
      }
      const h = fpCache.h, a = fpStart(), dauer = fpGesamt();
      const schluessel = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
      const idx = [];
      for (let k = 0; k < Math.ceil(dauer); k++){
        const d = new Date(a.getTime() + k * 3600e3), i = h.time.indexOf(schluessel(d));
        if (i >= 0) idx.push(i);
      }
      if (!idx.length) throw new Error("Zeitfenster nicht in der Vorhersage");
      const mw = arr => idx.reduce((s, i) => s + arr[i], 0) / idx.length;
      const t = mw(h.temperature_2m), tmax = Math.max(...idx.map(i => h.temperature_2m[i]));
      const sonne = mw(h.shortwave_radiation), wolken = mw(h.cloud_cover), wind = mw(h.wind_speed_10m);
      // "warm" wie in SKILL.md: sonnig ODER ab ~22 Grad -- aber Sonne bei 12 Grad macht keinen Sommer
      const sonnig = sonne >= 300 || wolken < 50;
      const klasse = (tmax >= 27 || (t >= 25 && sonnig)) ? "heiss"
                   : (t >= 22 || (sonnig && t >= 18)) ? "warm" : "kuehl";
      fpWetter = { klasse, auto: true, t: +t.toFixed(1), tmax, sonne: Math.round(sonne), wolken: Math.round(wolken),
                   wind: Math.round(wind),
                   text: `${sonnig ? "sonnig" : "bedeckt"}, ${komma1(t)} °C (max ${komma1(tmax)}), Wind ${Math.round(wind)} km/h` };
    } catch(e){
      fpWetter = null;
      $("#fp-wetter-info").textContent = "Keine Vorhersage (" + e.message + ") – oben kühl, warm oder heiß wählen.";
      $("#fp-ergebnis").innerHTML = ""; $("#fp-fuss").textContent = ""; fpPlan = null;
      return;
    }
    fpRechnen();
  }, 250);
}

// Flaschen packen fuer einen Abschnitt (ganze Fahrt oder Strecke zwischen zwei Stopps):
// alle Kombinationen Halter 1/2 (leer, 500, 750, 950) durchprobieren, die billigste zulaessige nehmen.
// Kosten: wenige Flaschen, dann wenig Volumen. Seit v56 keine Trikotflasche mehr (Leone, 03.10./17.10.),
// fehlendes Wasser kommt ueber Stopps.
// Seit v55 ohne Pulvergrenze (Leone, 17.10.): KH und Wasser getrennt gerechnet. Zwei Halter heissen
// zwei KH-Flaschen als Rampe (die erste duenner, die zweite um FP.rampe dichter).
// Bei Waerme reicht das Wasser ueber Stopps, eine reine Wasserflasche ist keine Pflicht mehr.
// Seit v42 zaehlt das Wasser, das wirklich in der Flasche ist: randvoll minus Verdraengung durch das Pulver.
const fpWasser = (ml, p) => FP.fuell_ml[ml] - FP.verdraengung_ml_je_g * p;
// voll: kein Stopp moeglich (Ballern) -> beide 950er, so viel Wasser wie geht, auch wenn es nicht reicht.
function fpPacken(P, T, klasse, voll = false){
  let best = null;
  for (const h1 of [0, ...FP.halter_ml]) for (const h2 of [0, ...FP.halter_ml]){
    if (h2 > h1) continue;                                   // Halter symmetrisch
    if (voll && (h1 !== 950 || h2 !== 950)) continue;
    const n = [h1, h2].filter(Boolean).length;
    if (!n || (P > 0 && !h1)) continue;
    let fl;
    if (P <= 0 || !h2){
      fl = [["Halter 1", h1, Math.max(P, 0)], ["Halter 2", h2, 0]];
    } else {
      // Halter 1 (die groessere) zuerst, Halter 2 danach und um FP.rampe dichter
      const v1 = FP.fuell_ml[h1], v2 = FP.fuell_ml[h2];
      const p1 = Math.floor(P * v1 / (v1 + FP.rampe * v2) / 5) * 5;
      fl = [["Halter 1", h1, p1], ["Halter 2", h2, P - p1]];
    }
    fl = fl.filter(f => f[1]);
    if (fl.some(([, ml, p]) => fpWasser(ml, p) < 100)) continue;   // Pulver muss sich noch loesen
    const wasser = fl.reduce((s, [, ml, p]) => s + fpWasser(ml, p), 0);
    if (!voll && wasser < T * 1000 - 1) continue;
    const kosten = [n, wasser];
    const i = best ? kosten.findIndex((x, j) => x !== best.kosten[j]) : -1;
    if (!best || (i >= 0 && kosten[i] < best.kosten[i]))
      best = { kosten, flaschen: fl.map(([ort, ml, pulver_g]) =>
        ({ ort, ml, pulver_g, wasser_ml: Math.round(fpWasser(ml, pulver_g)) })) };
  }
  return best;
}

// Kern ohne DOM, damit er sich nachrechnen laesst.
// Fahrt = Grundfahrt (Zweck) + Intervallbloecke. KH: Grundrate x Grundstunden (nach Dauer gedeckelt)
// + block_g x Stunden im Intervallteil (On + Pausen), alles unter der Aufnahmegrenze. Mit Bloecken kein Dauerdeckel.
// Wasser: Schweiss minus Budget, mindestens aber KH / 80 g/l, sobald es warm ist oder Bloecke drin sind.
function fpModell({ zk, klasse, modus, km: kmEin, dauer, bloecke = [], format = "30/30" }){
  const z = ZWECK[zk], seg = blockSegmente(bloecke, format), hart = seg.length > 0;
  const stand = hart ? Math.min(z.stand, FP.block_stand) : z.stand;
  const bh = seg.reduce((s, x) => s + x.h, 0), bkm = seg.reduce((s, x) => s + x.h * x.kmh, 0);
  // Grundtempo: kurze Fahrten sind langsamer, weil die Stadt-Anfahrt einen grossen Anteil hat
  let bew = 0, grundH = 0, vGrund = z.kmh;
  for (const v of [z.kmh, FP.kurz_kmh]){
    vGrund = v;
    if (modus === "dauer"){ bew = dauer / stand; grundH = Math.max(0, bew - bh); }
    else { grundH = Math.max(0, (kmEin - bkm) / v); bew = grundH + bh; }
    if (bew >= FP.kurz_bis_h || v === FP.kurz_kmh) break;
  }
  const ges = bew * stand, km = modus === "dauer" ? Math.round(grundH * vGrund + bkm) : kmEin;
  const wMittel = bew ? (grundH * z.w + seg.reduce((s, x) => s + x.h * x.w, 0)) / bew : z.w;
  // Kohlenhydrate
  const [cap, grund] = hart ? [Infinity, null] : khDeckel(bew);
  const grundRate = hart ? (bew < 2 ? FP.grund_hart_kurz : Math.max(z.g, FP.grund_hart)) : Math.min(z.g, cap);
  const khGrund = grundRate * grundH;
  const khOxBlock = seg.reduce((s, x) => s + khOxH(x.w) * x.h, 0);
  const khBlock = FP.block_g * bh;
  let kh = khGrund + khBlock, aufnahme = false;
  if (kh > FP.kh_max * bew){ kh = FP.kh_max * bew; aufnahme = true; }
  const deckel = grundH > 0 && grundRate < z.g ? grund : null;
  const rate = bew ? kh / bew : 0, pulver = rund5(kh / FP.kh_je_g);
  // Schweiss und Wasser
  const zuschlag = (wMittel - FP.p_ref) * FP.schweiss_je_w;
  const rateS = FP.schweiss[klasse] + zuschlag;
  const schweiss = rateS * ges;
  const verduennen = (hart || klasse !== "kuehl") && kh > 0;
  const trinken = Math.max(0, schweiss - FP.budget_l, verduennen ? kh / FP.konz : 0);
  // Stopps, sobald die zwei Halter nicht reichen; am Stopp 0,4 l direkt trinken
  let stopps = 0, pack = null;
  if (z.ohne_stopp) pack = fpPacken(pulver, trinken, klasse, true);
  else for (; stopps <= 4; stopps++){
    const n = stopps + 1;
    pack = fpPacken(rund5(pulver / n), Math.max(0, trinken - stopps * FP.stopp_trinken_l) / n, klasse);
    if (pack) break;
  }
  const zeilen = [];
  if (!pack){
    stopps = 0;
    zeilen.push(["Achtung", "mit 4 Stopps nicht zu packen – Fahrt aufteilen oder Stopps selbst planen"]);
  } else {
    const nachDurst = !pulver && trinken < 0.3;
    // zwei KH-Flaschen: Reihenfolge angeben; "dichter" nur, wenn die Rampe nicht an der Pulvergrenze verpufft
    const khf = pack.flaschen.filter(f => f.pulver_g), dichte = f => f.pulver_g / FP.fuell_ml[f.ml];
    const dichter = khf.length === 2 && dichte(khf[1]) > dichte(khf[0]) * 1.05;
    pack.flaschen.forEach(f => zeilen.push([`${f.ort} · ${f.ml} ml`,
      f.pulver_g ? `${f.pulver_g} g Pulver, randvoll mit Wasser (~${f.wasser_ml} ml)`
        + (khf.length === 2 ? (f === khf[0] ? " – zuerst trinken" : dichter ? " – danach, dichter" : " – danach") : "")
      : "Wasser + eine Prise Salz" + ` (~${f.wasser_ml} ml)` + (nachDurst ? ", nach Durst" : "")]));
    const fehlt = trinken * 1000 - pack.flaschen.reduce((s, f) => s + f.wasser_ml, 0);
    if (z.ohne_stopp) zeilen.push(["Stopp", "keiner (Gruppe)" + (fehlt > 50
      ? ` – ~${Math.round(fehlt / 50) * 50} ml Wasser fehlen über das Budget hinaus, auf Hände und Füße achten` : "")]);
    else if (!stopps) zeilen.push(["Stopp", "keiner nötig"]);
    const abschnitte = stopps + 1;
    for (let k = 1; k <= stopps; k++){
      const skm = Math.max(10, rund5(km * k / abschnitte));
      zeilen.push([`Stopp ~km ${skm}`, `nach ~${hm(ges * k / abschnitte)}: ${komma1(FP.stopp_trinken_l)} l direkt trinken, alle Flaschen wie oben neu füllen`]);
    }
    const khFl = pack.flaschen.filter(f => f.pulver_g).map(f => f.pulver_g);
    if (stopps && khFl.length) zeilen.push([stopps > 1 ? `${stopps} Beutel` : "Beutel",
      `je ${khFl.join(" g + ")} g Pulver${khFl.length > 1 ? " (für Halter 1 und 2)" : ""} trocken mitnehmen`]);
  }
  return { z, seg, hart, stand, bh, bkm, bew, grundH, vGrund, ges, km, wMittel, grundRate, khGrund, khOxBlock, khBlock,
           kh, aufnahme, rate, deckel, pulver, zuschlag, rateS, schweiss, verduennen, trinken, stopps, zeilen,
           flaschen: pack ? pack.flaschen : [] };
}

function fpRechnen(){
  if (!fpBereit) return;
  if (!fpWetter){ fpWetterHolen(); return; }
  const e = fpEingabe(), dauerModus = e.modus === "dauer";
  const m = fpModell({ ...e, klasse: fpWetter.klasse });
  $("#fp-wetter-info").textContent = `${fpWetter.auto ? "Vorhersage: " + fpWetter.text : "Wetter von Hand"} → ${KLASSE[fpWetter.klasse]}`;
  // Bloecke in einer Zeile: was, wie lange mit Pausen, welche Leistung
  $("#fp-bloecke-info").textContent = m.hart
    ? e.bloecke.map(b => { const on = m.seg.find(x => x.art === b.art && x.teil === "on"),
                               p = m.seg.find(x => x.art === b.art && x.teil === "pause");
        return `${BLOCK[b.art].n}${b.art === "vo2kurz" ? " " + e.format : ""}: ${b.min} min On bei ~${on.w} W + ${Math.round(p.h * 60)} min Pause`; }).join(" · ") +
      ` → ${Math.round(m.bh * 60)} min, ~${komma1(m.bkm)} km (Wind verschiebt das stark). FTP ${FP.ftp} W.`
    : "Keine Blöcke – reine Grundfahrt.";
  // "Halter 1 · 750 ml" -> Ort fett, Groesse klein darunter
  $("#fp-ergebnis").innerHTML = m.zeilen.map(([a, b]) => { const [ort, gr] = a.split(" · ");
    return `<div class="fp-zeile${a.startsWith("Stopp ~") ? " stopp" : ""}"><b>${esc(ort)}${gr ? `<br><small style="font-weight:500;opacity:.7">${esc(gr)}</small>` : ""}</b><span>${esc(b)}</span></div>`; }).join("");
  const vz = v => (v >= 0 ? "+" : "−") + komma(Math.abs(v), 2);
  const hinweis = m.hart
    ? " Blöcke: auf der Anfahrt und in den Satzpausen trinken, nicht in den Wiederholungen – über ~75 % VO2max entleert sich der Magen langsamer."
    : e.zk === "ballern"
    ? " Ballern: in der harten Stunde geht in der Gruppe kaum Trinken – auf der Anfahrt die KH-Flasche halb leeren, an den Sammelpunkten Wasser."
    : "";
  const khText = m.kh
    ? `${Math.round(m.kh)} g KH (${Math.round(m.rate)} g/h): Grundfahrt ${hm(m.grundH)} × ${m.grundRate} g/h = ${Math.round(m.khGrund)} g` +
      (m.deckel ? ` (gedeckelt: ${m.deckel}, sonst ${m.z.g} g/h)` : "") +
      (m.hart ? ` + Intervallteil ${Math.round(m.bh * 60)} min × ${FP.block_g} g/h = ${Math.round(m.khBlock)} g` : "") +
      (m.aufnahme ? `, auf ${FP.kh_max} g/h Aufnahme gedeckelt` : "")
    : "Keine KH nötig";
  $("#fp-fuss").textContent =
    `${komma1(m.vGrund)} km/h Grundtempo: ~${hm(m.ges)} gesamt (${hm(m.bew)} bewegt)${dauerModus ? `, ~${m.km} km` : ""}, Ø ~${Math.round(m.wMittel)} W. ` +
    khText + ". " +
    `Schweiß ~${komma(m.rateS, 2)} l/h` + (Math.abs(m.zuschlag) >= 0.01 ? ` (${vz(m.zuschlag)} für Ø ${Math.round(m.wMittel)} W)` : "") +
    ` → ~${komma1(m.schweiss)} l; ${komma1(FP.budget_l)} l Verlust sind ok (wie am 20.09.)` +
    (m.verduennen ? `, aber für ${Math.round(m.kh)} g KH mindestens ${komma1(m.kh / FP.konz)} l Flüssigkeit gesamt (≤ 8 % im Magen)` : "") +
    ` → ~${komma1(m.trinken)} l trinken. Trinkalarm alle 30 min. Hände früher taub als sonst → sofort Wasser.` + hinweis;
  fpPlan = { km: m.km, km_geschaetzt: dauerModus, eingabe: e.modus,
             start: isoAus(fpStart()), zweck: e.zk, kmh: m.vGrund, leistung_w: Math.round(m.wMittel),
             bloecke: e.bloecke.map(b => ({ art: b.art, min: b.min, w: Math.round(FP.ftp * BLOCK[b.art].f),
                                          ...(b.art === "vo2kurz" ? { format: e.format } : {}) })),
             grund_h: +m.grundH.toFixed(2), kh_grund_g: Math.round(m.khGrund), kh_bloecke_g: Math.round(m.khBlock),
             kh_rate_g_h: Math.round(m.rate), kh_deckel: m.deckel, wetter: fpWetter,
             dauer_h: +m.ges.toFixed(2), bewegt_h: +m.bew.toFixed(2), kh_g: Math.round(m.kh), pulver_g: m.pulver,
             schweiss_l_h: +m.rateS.toFixed(2), schweiss_l: +m.schweiss.toFixed(2), trinken_l: +m.trinken.toFixed(2),
             stopps: m.stopps, flaschen: m.flaschen, zeilen: m.zeilen.map(([a, b]) => `${a}: ${b}`) };
}
$("#fp-send").addEventListener("click", () => {
  if (!fpPlan) return toast("erst Wetter wählen");
  (fpModus() === "dauer" ? wFpDauer : wFpKm).merken(); Object.values(wFpB).forEach(w => w.merken());
  eintragen({ type: "fahrtplan", ...fpPlan });
});
fpBereit = true;

