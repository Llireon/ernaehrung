// Logger -- Live-Tagesstand (v71): offen kcal / Protein / KH oben im Essen-Reiter, dazu Kalium-Hinweis.
// Ziel und bisher Gegessenes kommen vom PC (feedback/tag.json, scripts/tagesziel.py --push beim Sync);
// die App addiert ihre eigenen Eintraege von heute, deren id der PC noch nicht gezaehlt hat (tag.json.ids).
// Eigene Eintraege merkt sich eintragen() ueber tsMerke() -- die Queue wird nach dem Senden geleert.
"use strict";
const TJK = "ernaehrung.tag.v1", TSE = "ernaehrung.tagesstand.eigene.v1";
let tagJson = ls.get(TJK, null), tsGeholt = 0;
const heuteTag = () => nowIso().slice(0, 10);
const tsProdukt = id => produkte.find(p => p.id === id);

// Aus einem App-Eintrag: kcal, Protein, KH, Kalium -- oder "wartet" (Freitext/Foto/Kochen, rechnet Claude).
function tsWerte(p){
  if (p.type === "essen" && p.summe){
    let k = 0;
    for (const x of p.posten || []){ const pr = tsProdukt(x.produkt); if (pr && pr.k) k += pr.k * x.menge_g / 100; }
    return { kcal: p.summe.kcal || 0, p: p.summe.protein || 0, kh: p.summe.kh || 0, k };
  }
  if (p.type === "trinken" && p.kh){       // Radflasche: wie tagesziel.zufuhr()
    const pr = p.produkt && tsProdukt(p.produkt);
    const kcal = pr && p.menge_g ? pr.kcal * p.menge_g / 100 : p.kh * 4;
    return { kcal, p: 0, kh: p.kh, k: pr && pr.k && p.menge_g ? pr.k * p.menge_g / 100 : 0 };
  }
  if ((p.type === "essen" && !p.supplement) || p.type === "kochen") return { wartet: true };
  return null;
}
function tsMerke(p){
  const w = tsWerte(p); if (!w) return;
  const grenze = isoAus(new Date(Date.now() - 2 * 864e5)).slice(0, 10);
  const liste = ls.get(TSE, []).filter(e => e.tag >= grenze);
  liste.push({ id: p.id, tag: (p.esstag || p.ts).slice(0, 10), ...w });
  ls.set(TSE, liste); tsRender();
}

async function holeTag(){
  const token = ls.raw(TK); if (!token || !navigator.onLine || Date.now() - tsGeholt < 60000) return;
  tsGeholt = Date.now();
  try {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/feedback/tag.json?t=${Date.now()}`,
      { headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github.raw+json" }, cache: "no-store" });
    if (!r.ok) return;
    tagJson = await r.json(); ls.set(TJK, tagJson); tsRender();
  } catch(e){}
}

function tsRender(){
  const host = $("#ts-card"); if (!host) return;
  const t = heuteTag(), tj = tagJson;
  if (!tj){ host.innerHTML = `<p class="sub">Tagesstand kommt nach dem nächsten Sync am PC.</p>`; return; }
  const aktuell = tj.tag === t, gezaehlt = new Set(aktuell ? tj.ids || [] : []);
  const g = aktuell ? { kcal: tj.gegessen.kcal, p: tj.gegessen.protein, kh: tj.gegessen.kh, k: tj.gegessen.k_mg }
                    : { kcal: 0, p: 0, kh: 0, k: 0 };
  let wartet = 0;
  for (const e of ls.get(TSE, [])){
    if (e.tag !== t || gezaehlt.has(e.id)) continue;
    if (e.wartet){ wartet++; continue; }
    g.kcal += e.kcal; g.p += e.p; g.kh += e.kh; g.k += e.k;
  }
  const ziel = aktuell ? tj.ziel : tj.ruhetag_ziel;
  const offen = Math.round(ziel - g.kcal);
  const [lo, hi] = tj.protein_ziel || [0, 0];
  const pOffen = g.p >= hi ? "Protein erreicht" : g.p >= lo ? `Protein noch bis ${Math.round(hi - g.p)} g`
               : `Protein noch ${Math.round(lo - g.p)}–${Math.round(hi - g.p)} g`;
  const zeilen = [`${Math.round(g.kcal)} von ${ziel} gegessen · ${pOffen} · ${Math.round(g.kh)} g KH`];
  if (!aktuell) zeilen.push(`Ruhetag-Ziel – Aktivität und Chat-Einträge kommen beim nächsten Sync dazu.`);
  else if (!tj.aktivitaet) zeilen.push(`Noch keine Aktivität im Ziel – Fahrt/Training zählt nach dem Sync.`);
  if (wartet) zeilen.push(`+ ${wartet} Eintr${wartet > 1 ? "äge warten" : "ag wartet"} auf Claude (nicht mitgezählt).`);
  // Kalium: abends, wenn die Luecke deutlich ist -> KCl (1 g = 524 mg K, max. ~2 g; SKILL.md Mikros)
  const kz = tj.kalium_ziel_mg || 4400, kl = kz - g.k;
  let kHinweis = "";
  if (aktuell && new Date().getHours() >= 16 && kl > 1000){
    const gKcl = Math.min(2, Math.round(kl / 524 * 2) / 2);
    kHinweis = `<p class="ts-k">Kalium ${Math.round(g.k)} von ${kz} mg – heute einmal mit KCl salzen, ca. ${komma(gKcl, gKcl % 1 ? 1 : 0)} g.</p>`;
  }
  host.innerHTML = `<div class="ts-kopf"><b class="${offen < 0 ? "ts-drueber" : ""}">${offen < 0 ? "+" + (-offen) : offen}</b>
      <span>kcal ${offen < 0 ? "über dem Ziel" : "offen"}</span></div>
    ${zeilen.map(z => `<p class="sub">${esc(z)}</p>`).join("")}${kHinweis}`;
}

document.addEventListener("visibilitychange", () => { if (!document.hidden){ tsRender(); holeTag(); } });
tsRender(); holeTag();
