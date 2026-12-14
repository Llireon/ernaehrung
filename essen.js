// Logger -- Reiter Essen. Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
// ---------- Essen ----------
const fFotos = fotoSammler($("#f-fotos")), fRec = diktat($("#f-rec"), $("#f-text"));   // v87: Groq-Diktat, Rueckfall Sprachnachricht
// v80: eigene kcal (optional) -- zaehlen sofort, Claude liefert nur die Zusammensetzung (Mikros)
const KCAL_WZ = { min: 20, max: 2500, step: 10, einheit: "kcal", leer: "–", start: null };
// Schnellwahl, weil die Walze bei 20 beginnt: ein Tipp springt in die Naehe, Feinschliff per Wisch
function kcalSchnell(host, w){
  host.innerHTML = [null, 300, 500, 700, 900, 1200].map(v => `<button class="chip" data-v="${v ?? ""}">${v ?? "–"}</button>`).join("");
  host.addEventListener("click", ev => { const b = ev.target.closest("[data-v]"); if (b) w.set(b.dataset.v ? +b.dataset.v : null, true); });
}
const wFk = walze($("#f-kcal"), KCAL_WZ);
kcalSchnell($("#f-kcal-q"), wFk);
gruppe("#f-vert");
$("#f-send").addEventListener("click", async () => {
  const text = $("#f-text").value.trim(), fotos = fFotos.get(), audio = fRec.get();
  if (audio === "laeuft") return toast("Diktat läuft noch – erst stoppen bzw. kurz warten");
  if (!text && !fotos.length && !audio) return toast("Text, Foto oder Sprachnachricht nötig");
  const medien = [...fotos, ...(audio ? [audio] : [])];
  const kcal = wFk.get();
  await eintragen({ type: "essen", beschreibung: text || null, vertrauen: wahl("#f-vert").v || "gut",
                    ...(kcal ? { kcal_selbst: kcal } : {}) }, { medien, ordner: "essen" });
  $("#f-text").value = ""; fFotos.reset(); fRec.reset(); wFk.set(null); zuKachel();
});

// ---------- Rezepte (v75, seit v81 im +Essen-Blatt unter "Rezepte"; Mensa als Knopf unten) ----------
const REZ_KACHELN = [
  { key: "porridge", n: "Porridge", ic: "🥣", box: "#porridge-box",
    sub: () => last["porridge.g"] ? `zuletzt ${last["porridge.g"]} g` : "Haferflocken" },
  { key: "mensa", n: "Mensa", ic: "🍛", box: "#mensa-box", sub: () => "Speiseplan heute" },
  { key: "crepes", n: "Crepes", ic: "🥞", box: "#crepes-box", sub: () => "Belag zählen" },
  { key: "lasagne", n: "Lasagne", ic: "🫕", box: "#form-box", form: true, sub: () => "Stücke der Form" },
  { key: "cannelloni", n: "Cannelloni", ic: "🍝", box: "#form-box", form: true, sub: () => "Stücke der Form" }
];
const BOXEN = ["#porridge-box", "#crepes-box", "#form-box", "#mensa-box", "#se-wahl", "#frei-box"];
let kachelOffen = null;
// v81: Boxen liegen im +Essen-Blatt (tagebuch.js: plusAuf/plusZu). key: Rezept-key, "frei", "p:<produkt-id>"
// oder null (zurueck zur Liste).
function zeigeBox(key){
  kachelOffen = key || null;
  BOXEN.forEach(b => $(b).hidden = true);
  const liste = !kachelOffen;
  $("#plus-liste").hidden = !liste; $("#plus-knoepfe").hidden = !liste; $("#plus-zurueck").hidden = liste;
  if (liste){ $("#plus-titel").textContent = "Essen eintragen"; return null; }
  const r = REZ_KACHELN.find(x => x.key === kachelOffen);
  if (r){
    $(r.box).hidden = false; $("#plus-titel").textContent = r.n;
    if (r.form) formWaehle(r);
    if (r.key === "mensa" && typeof mensaOeffnen === "function") mensaOeffnen();
  } else if (kachelOffen === "frei"){
    $("#frei-box").hidden = false; $("#plus-titel").textContent = "Freitext · Foto · Sprache";
  } else { $("#se-wahl").hidden = false; $("#plus-titel").textContent = "Menge"; }
  $("#plus .blatt-in").scrollTop = 0;
  return kachelOffen;
}
// Nach dem Eintragen: Blatt zu, Tagebuch zeigt den Eintrag
function zuKachel(){
  kachelOffen = null; BOXEN.forEach(b => $(b).hidden = true);
  if (typeof plusZu === "function") plusZu();
}

const wPorr = walze($("#p-gramm"), { min: 20, max: 250, step: 1, einheit: "g", key: "porridge.g", start: 100 });
const wSirup = walze($("#p-sirup"), { min: 0, max: 60, step: 1, einheit: "g", leer: "Rezept", start: null });
// Seit v52 (Leone 13.10.): Milchsorte, Milchmenge und Leinsamen direkt am Porridge,
// damit Leinsamen nicht als eigener Eintrag ohne Porridge landen.
gruppe("#p-milch");
setzeWahl("#p-milch", "m", last["porridge.milch"] || "hafermilch_edeka_fermentiert");
const wMilch = walze($("#p-milchg"), { min: 0, max: 750, step: 1, einheit: "g", leer: "3×", start: null });
const wLein = walze($("#p-lein"), { min: 0, max: 40, step: 1, einheit: "g", key: "porridge.lein", start: 0 });
$("#p-send").addEventListener("click", () => {
  const g = wPorr.get(), sirup = wSirup.get(), milch = wahl("#p-milch").m || "hafermilch_edeka_fermentiert",
        milchG = wMilch.get(), lein = wLein.get();
  const e = { type: "essen", rezept: "porridge", haferflocken_g: g, milch, vertrauen: "gut" };
  if (sirup !== null) e.ahornsirup_g = sirup;
  if (milchG !== null) e.milch_g = milchG;
  if (lein) e.leinsamen_g = lein;
  wPorr.merken(); wLein.merken(); merken("porridge.milch", milch); eintragen(e);
  wSirup.set(null); wMilch.set(null); zuKachel();
});
const belag = { kaese: 0, nutella: 0, marmelade: 0, kombi: 0 };
$$(".ct").forEach(b => {
  const k = b.dataset.belag; let timer, lang = false;
  const upd = () => { b.querySelector(".n").textContent = belag[k]; b.setAttribute("aria-pressed", String(belag[k] > 0)); };
  b.addEventListener("click", () => { if (lang){ lang = false; return; } belag[k]++; upd(); });
  b.addEventListener("pointerdown", () => { lang = false;
    timer = setTimeout(() => { lang = true; belag[k] = 0; upd(); toast("zurückgesetzt"); }, 550); });
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, () => clearTimeout(timer)));
});
const wCrepes = walze($("#c-anzahl"), { min: 10, max: 80, step: 1, leer: "?", start: null });
$("#c-send").addEventListener("click", () => {
  const total = Object.values(belag).reduce((a, b) => a + b, 0);
  if (!total) return toast("keine Crepes gewählt");
  const anzahl = wCrepes.get();
  eintragen({ type: "essen", rezept: "crepes", variante: "gross", ausbeute: anzahl,
              belag: { ...belag }, vertrauen: anzahl ? "gut" : "grob" });
  Object.keys(belag).forEach(k => belag[k] = 0);
  $$(".ct").forEach(b => { b.querySelector(".n").textContent = "0"; b.setAttribute("aria-pressed", "false"); });
  wCrepes.set(null); zuKachel();
});

// ---------- Blechrezepte (v75): Lasagne, Cannelloni als Stuecke einer Form in 12 ----------
// Naehrwerte der ganzen Form kommen mit der Produktliste (rezepte.formen, produkte_push.py);
// sync.aufloesen() rechnet am PC aus anteil_form die Posten.
let formRezept = null;
const wForm = walze($("#fo-stk"), { min: 0.5, max: 12, step: 0.5, key: "form.stk", start: 1.5, onChange: () => formAusgabe() });
function formDaten(){
  const rz = (ls.get("ernaehrung.produkte.v1", null) || {}).rezepte;
  return rz && rz.formen && formRezept && rz.formen[formRezept.key];
}
function formAusgabe(){
  if (!formRezept) return;
  const stk = wForm.get(), fo = formDaten(), teile = (fo && fo.teile) || 12, a = stk / teile;
  $("#fo-out").innerHTML = `${komma(a * 100, 1).replace(",0", "")} % der Form`
    + (fo ? ` · <b>${Math.round(fo.kcal * a)} kcal</b> · ${komma(fo.p * a)} g Protein` : "");
}
function formWaehle(r){ formRezept = r; $("#fo-send").textContent = `${r.n} eintragen`; formAusgabe(); }
$("#fo-send").addEventListener("click", () => {
  if (!formRezept) return;
  const stk = wForm.get(), fo = formDaten(), teile = (fo && fo.teile) || 12;
  eintragen({ type: "essen", rezept: formRezept.key, anteil_form: Math.round(stk / teile * 10000) / 10000,
              stuecke: stk, teile, vertrauen: "gut",
              beschreibung: `${formRezept.n}, ${komma(stk, stk % 1 ? 1 : 0)} von ${teile} Stücken der Form` });
  wForm.merken(); zuKachel();
});

// Supps und Kochen seit v74 raus (Leone 07.12.: kommen spaeter neu). Code: git show 2a3678f:essen.js
