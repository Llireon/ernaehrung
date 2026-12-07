// Logger -- Mensa (v75): Speiseplan des Tages fuer die TU-Mensa Hardenbergstrasse und Veggie 2.0,
// getrennt nach Mensa (Leone 06.12.), gemeinsame Gerichte als "beide" markiert. Quelle OpenMensa
// (spiegelt den stw-Plan; stw.berlin selbst erlaubt keinen Abruf aus der App und hat keine Naehrwerte).
// Der Eintrag geht als essen mit Feld mensa{datum, gerichte[]} + Foto raus, optional kcal_selbst (v80);
// die Zusammensetzung schaetzt Claude in der Action (scripts/cloud_schaetzung.py).
"use strict";
const MENSEN = { 2019: "Hardenbergstraße", 2021: "Veggie 2.0" };
const MENSA_KEY = { 2019: "hardenberg", 2021: "veggie" };
const MK = "ernaehrung.mensa.v1";
const MKAT = ["Essen", "Aktionen", "Beilagen", "Suppen", "Vorspeisen", "Salate", "Desserts"];
const mFotos = fotoSammler($("#m-fotos")), wMk = walze($("#m-kcal"), KCAL_WZ);   // v80
kcalSchnell($("#m-kcal-q"), wMk);
let mPlan = null, mDatum = null, mGewaehlt = [];

gruppe("#m-mensa", () => mRender());
setzeWahl("#m-mensa", "m", String(last["mensa.wahl"] || 2021));
const mensaTag = () => (zeitOverride ? isoMit(zeitOverride.hhmm, zeitOverride.tag) : nowIso()).slice(0, 10);
const mAllergene = notes => notes.filter(n => n.startsWith("Allergens:")).map(n => n.slice(10).trim());

async function mensaHole(datum){
  const cache = ls.get(MK, {});
  if (cache.datum === datum && Date.now() - (cache.stand || 0) < 3 * 3600e3) return cache.plan;
  try {
    const plan = {};
    for (const id of Object.keys(MENSEN)){
      const r = await fetch(`https://openmensa.org/api/v2/canteens/${id}/days/${datum}/meals`, { cache: "no-store" });
      if (!r.ok && r.status !== 404) throw new Error("HTTP " + r.status);
      plan[id] = r.ok ? (await r.json()).map(m => ({ n: m.name.replace(/\s+/g, " ").trim(), k: m.category,
                                                     p: m.prices ? m.prices.students : null, a: mAllergene(m.notes || []) }))
                      : [];   // 404 = an dem Tag kein Plan (geschlossen)
    }
    ls.set(MK, { datum, stand: Date.now(), plan });
    return plan;
  } catch(e){ return cache.datum === datum ? cache.plan : null; }
}

async function mensaOeffnen(){
  const d = mensaTag();
  if (mDatum !== d){ mGewaehlt = []; mPlan = null; }
  mDatum = d;
  if (!mPlan){
    $("#m-liste").innerHTML = `<p class="hint">Speiseplan wird geladen …</p>`;
    mPlan = await mensaHole(d);
  }
  mRender();
}

function mRender(){
  const host = $("#m-liste"), id = wahl("#m-mensa").m || "2021";
  merken("mensa.wahl", id);
  const wahlTxt = mGewaehlt.map(g => g.name);
  $("#m-wahl").textContent = wahlTxt.length ? `Gewählt: ${wahlTxt.join(" + ")}` : "";
  if (!mPlan){ host.innerHTML = `<p class="hint">Kein Speiseplan geladen (offline?). Foto und Notiz gehen trotzdem.</p>`; return; }
  const liste = mPlan[id] || [];
  const tag = mDatum === nowIso().slice(0, 10) ? "heute" : `am ${+mDatum.slice(8)}.${+mDatum.slice(5, 7)}.`;
  if (!liste.length){ host.innerHTML = `<p class="hint">${esc(MENSEN[id])} hat ${tag} keinen Plan – geschlossen?</p>`; return; }
  const andere = new Set((mPlan[id === "2019" ? "2021" : "2019"] || []).map(g => g.n));
  const kats = [...new Set(liste.map(g => g.k))].sort((a, b) =>
    (MKAT.indexOf(a) + 1 || 99) - (MKAT.indexOf(b) + 1 || 99));
  host.innerHTML = kats.map(k => `<div class="m-kat">${esc(k)}</div>` + liste.filter(g => g.k === k).map(g =>
    `<button class="m-g" data-n="${esc(g.n)}" aria-pressed="${mGewaehlt.some(x => x.name === g.n)}">
       <span>${esc(g.n)}${andere.has(g.n) ? ` <small class="m-beide">beide</small>` : ""}</span>
       <small>${g.p != null ? komma(g.p, 2) + " €" : ""}</small></button>`).join("")).join("");
}

$("#m-liste").addEventListener("click", ev => {
  const b = ev.target.closest(".m-g"); if (!b) return;
  const id = wahl("#m-mensa").m || "2021", g = (mPlan[id] || []).find(x => x.n === b.dataset.n); if (!g) return;
  const i = mGewaehlt.findIndex(x => x.name === g.n);
  if (i >= 0) mGewaehlt.splice(i, 1);
  else mGewaehlt.push({ mensa: MENSA_KEY[id], name: g.n, kategorie: g.k, preis: g.p, allergene: g.a });
  mRender();
});

$("#m-send").addEventListener("click", async () => {
  const fotos = mFotos.get(), text = $("#m-text").value.trim();
  if (!mGewaehlt.length && !fotos.length && !text) return toast("Gericht antippen oder Foto machen");
  const orte = [...new Set(mGewaehlt.map(g => g.mensa === "veggie" ? "Veggie 2.0" : "Hardenbergstraße"))];
  const beschreibung = `Mensa${orte.length ? " " + orte.join(" + ") : ""}: `
    + (mGewaehlt.length ? mGewaehlt.map(g => g.name).join(" + ") : "siehe Foto") + (text ? ` – ${text}` : "");
  await eintragen({ type: "essen", mensa: { datum: mDatum || mensaTag(), gerichte: mGewaehlt.map(g => ({ ...g })) },
                    beschreibung, vertrauen: fotos.length ? "gut" : "grob", ...(wMk.get() ? { kcal_selbst: wMk.get() } : {}) },
                  { medien: fotos, ordner: "essen" });
  mGewaehlt = []; mFotos.reset(); $("#m-text").value = ""; wMk.set(null); mRender(); zuKachel();
});
