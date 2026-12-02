// Logger -- Schnell-Essen (v70): Produkt suchen, Gramm auf der Walze, Eintrag geht fertig
// aufgeloest raus (posten + summe), sync.py uebernimmt ihn ohne Auswertung durch Claude.
// Produktliste: feedback/produkte.json im Daten-Repo, geschrieben von scripts/produkte_push.py.
"use strict";
const PRK = "ernaehrung.produkte.v1";
let produkte = (ls.get(PRK, null) || {}).produkte || [], seWahl = null, wSe = null;
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u").replace(/ss/g, "s").replace(/_/g, " ");

async function holeProdukte(){
  seListe();
  const token = ls.raw(TK); if (!token || !navigator.onLine) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/feedback/produkte.json?t=${Date.now()}`,
      { headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github.raw+json" }, cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json(); ls.set(PRK, j); produkte = j.produkte || []; seListe();
  } catch(e){}
}

const kurz = p => p.n.replace(/\s*\(.*$/, "").replace(/,\s*St(ue|ü)ck\b.*$/i, "");
const marke = p => p.m && !norm(p.n).includes(norm(p.m)) ? p.m : "";
function seTreffer(q){
  if (!q) return produkte.filter(p => p.s).sort((a, b) => b.s - a.s).slice(0, 10);
  const w = norm(q).split(/\s+/).filter(Boolean);
  return produkte.filter(p => { const h = norm(`${p.n} ${p.m || ""} ${p.id}`); return w.every(x => h.includes(x)); })
                 .slice(0, 12);
}
function seListe(){
  const host = $("#se-liste"); if (!host) return;
  if (!produkte.length){ host.innerHTML = `<p class="hint">Produktliste kommt beim nächsten Sync am PC.</p>`; return; }
  const q = $("#se-suche").value.trim(), t = seTreffer(q);
  host.innerHTML = t.length ? t.map(p => `<button class="se-p" data-id="${esc(p.id)}">
      <span>${esc(kurz(p))}${marke(p) ? ` <small>${esc(marke(p))}</small>` : ""}</span>
      <small>${Math.round(p.kcal)} kcal · ${komma(p.p)} P</small></button>`).join("")
    : `<p class="hint">Nichts gefunden – dann oben als Text/Foto eintragen.</p>`;
  if (!q) host.insertAdjacentHTML("afterbegin", `<div class="sub">Deine häufigsten</div>`);
}
const seWerte = (p, g) => {
  const f = g / 100, r = v => Math.round((v || 0) * f * 10) / 10;
  const n = { kcal: r(p.kcal), kh: r(p.kh), protein: r(p.p), fett: r(p.f) };
  if (p.b != null) n.ballaststoffe = r(p.b);
  return n;
};
function seAusgabe(){
  if (!seWahl || !wSe) return;
  const g = wSe.get(), w = seWerte(seWahl, g || 0);
  const stk = seWahl.st && g ? ` · ${komma(g / seWahl.st, 1).replace(",0", "")} Stück` : "";
  $("#se-out").innerHTML = g ? `<b>${Math.round(w.kcal)} kcal</b> · ${komma(w.protein)} g Protein · ${komma(w.kh)} g KH${stk}`
    + (seWahl.ph ? `<br><small>Platzhalterwerte – Etikett fehlt noch</small>` : "") : "Menge wählen";
}
function seWaehle(id){
  seWahl = produkte.find(p => p.id === id); if (!seWahl) return;
  $("#se-wahl").hidden = false;
  $("#se-name").textContent = kurz(seWahl);
  wSe = walze($("#se-g"), { min: 1, max: 800, step: 1, einheit: seWahl.ml ? "ml" : "g", key: `se.${seWahl.id}`,
                            start: seWahl.g || seWahl.st || 100, onChange: seAusgabe });
  $("#se-st").innerHTML = seWahl.st ? [1, 2, 3, 4].map(n => `<button class="chip" data-n="${n}">${n} Stück</button>`).join("") : "";
  $$("#se-st .chip").forEach(b => b.onclick = () => wSe.set(Math.round(+b.dataset.n * seWahl.st * 10) / 10, true));
  seAusgabe();
  $("#se-wahl").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
$("#se-suche").addEventListener("input", seListe);
$("#se-liste").addEventListener("click", ev => { const b = ev.target.closest(".se-p"); if (b) seWaehle(b.dataset.id); });
$("#se-send").addEventListener("click", async () => {
  if (!seWahl) return;
  const g = wSe.get(); if (!g) return toast("Menge wählen");
  const n = seWerte(seWahl, g), p = seWahl;
  await eintragen({ type: "essen", schnell: true, vertrauen: "exakt", gegessen: true,
                    beschreibung: `${p.n}${p.m ? ` (${p.m})` : ""}, ${komma(g, g % 1 ? 1 : 0)} ${p.ml ? "ml" : "g"}`,
                    posten: [{ produkt: p.id, menge_g: g, naehrwerte: n }], summe: { ...n } });
  wSe.merken(); p.g = g;
  seWahl = null; $("#se-wahl").hidden = true; $("#se-suche").value = ""; seListe();
});
holeProdukte();
