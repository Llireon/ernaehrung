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
  const j = await holeFeedback("produkte.json");   // v79: PC oder Cloud, das neuere
  if (j){ ls.set(PRK, j); produkte = j.produkte || []; seListe(); if (typeof tbRender === "function") tbRender(); }
}

const kurz = p => p.n.replace(/\s*\(.*$/, "").replace(/,\s*St(ue|ü)ck\b.*$/i, "");
const marke = p => p.m && !norm(p.n).includes(norm(p.m)) ? p.m : "";
function seTreffer(q){
  if (!q) return produkte.filter(p => p.s).sort((a, b) => b.s - a.s).slice(0, 10);
  const w = norm(q).split(/\s+/).filter(Boolean);
  return produkte.filter(p => { const h = norm(`${p.n} ${p.m || ""} ${p.id}`); return w.every(x => h.includes(x)); })
                 .slice(0, 12);
}
// v81: Liste im +Essen-Blatt -- Reiter Zuletzt (Chronik) / Haeufig / Rezepte, mit Suchtext immer Treffer.
let plusReiter = "zuletzt";
function seListe(){
  const host = $("#se-liste"); if (!host) return;
  const q = $("#se-suche").value.trim();
  if (!q && plusReiter === "rezepte"){
    host.innerHTML = REZ_KACHELN.filter(r => r.key !== "mensa").map(r => `<button class="se-p" data-rez="${r.key}">
      <span>${r.ic} ${esc(r.n)}</span><small>${esc(r.sub())}</small></button>`).join("");
    return;
  }
  if (!produkte.length){ host.innerHTML = `<p class="hint">Produktliste kommt beim nächsten Abgleich.</p>`; return; }
  if (!q){ host.innerHTML = (plusReiter === "haeufig" ? seHaeufig() : seChronik())
             || `<p class="hint">Noch nichts – oben suchen.</p>`; return; }
  const t = seTreffer(q);
  host.innerHTML = t.length ? t.map(p => `<button class="se-p" data-id="${esc(p.id)}">
      <span>${esc(kurz(p))}${marke(p) ? ` <small>${esc(marke(p))}</small>` : ""}</span>
      <small>${Math.round(p.kcal)} kcal · ${komma(p.p)} P</small></button>`).join("")
    : `<p class="hint">Nichts gefunden – dann unten als Freitext/Foto eintragen.</p>`;
}
function seHaeufig(){
  const l = produkte.filter(p => p.s).sort((a, b) => b.s - a.s).slice(0, 25);
  return l.map(p => `<button class="se-p" data-id="${esc(p.id)}">
      <span>${esc(kurz(p))}${marke(p) ? ` <small>${esc(marke(p))}</small>` : ""}</span>
      <small>${p.s}× · ${p.g ? `zuletzt ${zahl(p.g)} ${p.ml ? "ml" : "g"}` : ""}</small></button>`).join("");
}
// Chronik (v78): bei leerer Suche "Zuletzt gegessen", neuestes zuerst. Vom PC je Produkt das letzte Mal allein
// gegessen (l = Zeit, lg = Menge, produkte_push.py), dazu eigene noch nicht gesyncte Eintraege (tagesstand.js, TSE).
const CHRONIK_N = 15;
function seZeit(ts){
  const t = ts.slice(0, 10), uhr = ts.slice(11, 16), h = nowIso().slice(0, 10);
  const gestern = isoAus(new Date(Date.now() - 864e5)).slice(0, 10);
  if (t === h) return `heute ${uhr}`;
  if (t === gestern) return `gestern ${uhr}`;
  const d = new Date(t + "T12:00:00"), tage = Math.round((new Date(h + "T12:00:00") - d) / 864e5);
  return tage < 7 ? `${["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d.getDay()]} ${uhr}` : `${d.getDate()}.${d.getMonth() + 1}.`;
}
function seChronik(){
  const zuletzt = {};
  for (const p of produkte) if (p.l) zuletzt[p.id] = { ts: p.l, g: p.lg ?? p.g };
  for (const e of (typeof TSE === "string" ? ls.get(TSE, []) : []))
    if (e.g && Object.keys(e.g).length <= 2) for (const [id, g] of Object.entries(e.g))   // wie am PC: allein gegessen
      if (e.ts && (!zuletzt[id] || e.ts.slice(0, 16) > zuletzt[id].ts)) zuletzt[id] = { ts: e.ts.slice(0, 16), g };
  const liste = Object.entries(zuletzt).map(([id, z]) => ({ p: produkte.find(x => x.id === id), ...z }))
    .filter(x => x.p).sort((a, b) => b.ts.localeCompare(a.ts));
  if (!liste.length) return "";
  const offen = $("#se-liste").dataset.alle === "1", n = offen ? 40 : CHRONIK_N;
  return liste.slice(0, n).map(({ p, ts, g }) => `<button class="se-p" data-id="${esc(p.id)}">
      <span>${esc(kurz(p))}${marke(p) ? ` <small>${esc(marke(p))}</small>` : ""}</span>
      <small>${seZeit(ts)} · ${zahl(Math.round(g))} ${p.ml ? "ml" : "g"}</small></button>`).join("")
    + (liste.length > n ? `<button class="chip se-mehr" type="button">Mehr anzeigen</button>` : "");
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
  wSe = walze($("#se-g"), { min: 1, max: 2000, step: 1, einheit: seWahl.ml ? "ml" : "g", key: `se.${seWahl.id}`,
                            start: seWahl.g || seWahl.st || 100, onChange: seAusgabe });
  $("#se-st").innerHTML = seWahl.st ? [1, 2, 3, 4].map(n => `<button class="chip" data-n="${n}">${n} Stück</button>`).join("") : "";
  $$("#se-st .chip").forEach(b => b.onclick = () => wSe.set(Math.round(+b.dataset.n * seWahl.st * 10) / 10, true));
  seAusgabe();
}
$("#se-suche").addEventListener("input", seListe);
gruppe("#plus-reiter", d => { plusReiter = d.r; $("#se-liste").dataset.alle = ""; seListe(); });
$("#se-liste").addEventListener("click", ev => {
  if (ev.target.closest(".se-mehr")){ $("#se-liste").dataset.alle = "1"; seListe(); return; }
  const r = ev.target.closest("[data-rez]"); if (r){ zeigeBox(r.dataset.rez); return; }
  const b = ev.target.closest(".se-p"); if (!b) return;
  zeigeBox("p:" + b.dataset.id);
  seWaehle(b.dataset.id);
});
$("#se-send").addEventListener("click", async () => {
  if (!seWahl) return;
  const g = wSe.get(); if (!g) return toast("Menge wählen");
  const n = seWerte(seWahl, g), p = seWahl;
  await eintragen({ type: "essen", schnell: true, vertrauen: "exakt", gegessen: true,
                    beschreibung: `${p.n}${p.m ? ` (${p.m})` : ""}, ${komma(g, g % 1 ? 1 : 0)} ${p.ml ? "ml" : "g"}`,
                    posten: [{ produkt: p.id, menge_g: g, naehrwerte: n }], summe: { ...n } });
  wSe.merken(); p.g = g;
  seWahl = null; $("#se-suche").value = ""; seListe(); zuKachel();
});

holeProdukte();
