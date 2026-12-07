// Logger -- Reiter Essen. Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
// ---------- Essen ----------
const fFotos = fotoSammler($("#f-fotos")), fRec = recorder($("#f-rec"));
gruppe("#f-vert");
$("#f-send").addEventListener("click", async () => {
  const text = $("#f-text").value.trim(), fotos = fFotos.get(), audio = fRec.get();
  if (audio === "laeuft") return toast("Aufnahme erst stoppen");
  if (!text && !fotos.length && !audio) return toast("Text, Foto oder Sprachnachricht nötig");
  const medien = [...fotos, ...(audio ? [audio] : [])];
  await eintragen({ type: "essen", beschreibung: text || null, vertrauen: wahl("#f-vert").v || "gut" },
                  { medien, ordner: "essen" });
  $("#f-text").value = ""; fFotos.reset(); fRec.reset();
});

// Schnellrezepte
const boxen = { porridge: "#porridge-box", crepes: "#crepes-box" };
Object.entries(boxen).forEach(([k, sel]) => $("#r-" + k).addEventListener("click", () => {
  const war = !$(sel).hidden;
  Object.entries(boxen).forEach(([k2, s2]) => { $(s2).hidden = true; $("#r-" + k2).setAttribute("aria-pressed", "false"); });
  if (!war){ $(sel).hidden = false; $("#r-" + k).setAttribute("aria-pressed", "true"); }
}));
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
  wSirup.set(null); wMilch.set(null); $("#r-porridge").click();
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
  wCrepes.set(null); $("#r-crepes").click();
});
// Supps und Kochen seit v74 raus (Leone 07.12.: kommen spaeter neu). Code: git show 2a3678f:essen.js
