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
const boxen = { porridge: "#porridge-box", crepes: "#crepes-box", kochen: "#kochen-box", supp: "#supp-box" };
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
// Supplemente (seit v43): fertig aufgeloest wie die Chat-Eintraege, je Haekchen 250 ml Wasser
const SUPP = {
  kreatin:           { titel: "Kreatin",    beschreibung: "Kreatin, 1 Messloeffel",          menge_g: 5, vertrauen: "gut" },
  vitamin_d3_2000ie: { titel: "Vitamin D3", beschreibung: "Vitamin D3 2000 IE (1 Tablette)", menge_g: 1, vertrauen: "exakt" }
};
const SUPP_WASSER_ML = 250;
const suppGewaehlt = () => $$(".sp").filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.dataset.supp);
const suppWasser = () => {
  const ml = suppGewaehlt().length * SUPP_WASSER_ML;
  $("#s-wasser").textContent = ml ? `+ ${ml} ml Wasser (${SUPP_WASSER_ML} ml je Häkchen)` : "nichts gewählt";
};
$$(".sp").forEach(b => b.addEventListener("click", () => {
  b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); suppWasser();
}));
$("#s-send").addEventListener("click", async () => {
  const wahl = suppGewaehlt();
  if (!wahl.length) return toast("nichts gewählt");
  const null4 = { kcal: 0, kh: 0, protein: 0, fett: 0 };
  for (const k of wahl){
    const s = SUPP[k];
    await eintragen({ type: "essen", supplement: k, beschreibung: s.beschreibung, vertrauen: s.vertrauen,
                      posten: [{ produkt: k, menge_g: s.menge_g, naehrwerte: { ...null4 } }],
                      summe: { ...null4 }, fehler_pct: 0, gegessen: true }, { quiet: true });
  }
  const ml = wahl.length * SUPP_WASSER_ML;
  await eintragen({ type: "trinken", ml, was: "wasser", zu: wahl }, { quiet: true });
  toast(`${wahl.map(k => SUPP[k].titel).join(" + ")} + ${ml} ml Wasser eingetragen`);
  $$(".sp").forEach(b => b.setAttribute("aria-pressed", "true")); suppWasser();
  $("#r-supp").click();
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

// Kochen
let zutaten = [], zFoto = null;
gruppe("#z-einheit");
const wZMenge = walze($("#z-menge"), { min: 0, max: 1500, step: 1, key: "kochen.menge", start: 100 });
const wErgab = walze($("#ko-ergab"), { min: 1, max: 80, step: 1, leer: "–", start: null });
const wGegessen = walze($("#ko-gegessen"), { min: 0.5, max: 30, step: 0.5, leer: "–", start: null });
$("#z-foto").onclick = () => $("#z-file").click();
$("#z-file").onchange = async ev => {
  const f = ev.target.files[0]; if (!f) return;
  zFoto = await bildLaden(f); ev.target.value = "";
  $("#z-prev").innerHTML = `<div class="thumb"><img src="${zFoto.thumb}" alt=""></div>`;
};
function renderZutaten(){
  $("#z-liste").innerHTML = zutaten.map((z, i) =>
    `<li><span class="nr">${i + 1}</span><span>${esc(z.name || "(ohne Namen)")} – ${zahl(z.menge)} ${z.einheit}${z.foto ? " 📷" : ""}</span>
     <button class="x" data-i="${i}" aria-label="Zutat entfernen">×</button></li>`).join("");
  $$("#z-liste .x").forEach(b => b.onclick = () => { zutaten.splice(+b.dataset.i, 1); renderZutaten(); });
}
$("#z-add").onclick = () => {
  const name = $("#z-name").value.trim(), menge = wZMenge.get();
  if (!name && !zFoto) return toast("Name oder Foto nötig");
  if (!(menge > 0)) return toast("Menge fehlt");
  zutaten.push({ name, menge, einheit: wahl("#z-einheit").e || "g", foto: zFoto });
  wZMenge.merken(); zFoto = null; $("#z-name").value = ""; $("#z-prev").innerHTML = "";
  renderZutaten(); toast("gemerkt");
};
$("#ko-send").onclick = async () => {
  if (!zutaten.length) return toast("keine Zutaten");
  const medien = [], liste = zutaten.map(z => {
    const eintrag = { name: z.name || null, menge: z.menge, einheit: z.einheit, foto: null };
    if (z.foto) medien.push({ ...z.foto, feld: p => { eintrag.foto = p; } });
    return eintrag;
  });
  await eintragen({ type: "kochen", session: newId(), gericht: $("#ko-gericht").value.trim() || null,
                    zutaten: liste, ergab_portionen: wErgab.get(), davon_gegessen: wGegessen.get() },
                  { medien, ordner: "rezepte", sammeln: false });
  zutaten = []; renderZutaten(); $("#ko-gericht").value = "";
  wErgab.set(null); wGegessen.set(null); $("#r-kochen").click();
};

