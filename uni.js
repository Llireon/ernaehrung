// Logger -- Reiter Uni. Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
// ---------- Vorlesung (v58) ----------
// Aufnahme in 8-MB-Teilen nach vorlesung-audio/audio/<id>/, zuletzt auftraege/<id>.json. Der Auftrag
// startet die GitHub Action (Groq whisper-large-v3-turbo), die status/<id>.json, uebersicht.json und
// transkripte/<modul>/<datum>-<art>-whisper.txt schreibt. Teile liegen als Blob in IndexedDB, nicht
// als Base64: 45 MB Audio als String waeren auf dem iPhone zu viel Speicher. Seit v62 als ArrayBuffer:
// ein File-Slice zeigt auf iOS nur auf die Kopie aus der Dateiauswahl, die nach Sperren/Hintergrund
// weg ist -- am 23.10. kamen so nur 2 von 6 Teilen an. Kopiert wird Teil fuer Teil (max. 8 MB im Speicher).
const VL_MODULE = [
  ["Technische Akustik I", "TA I", "de"], ["Strömungsmechanik in der Medizin", "Strömung Medizin", "de"],
  ["Kontinuumstheorie I", "Kontinuum I", "de"], ["Projektaerodynamik I", "Projektaero I", "de"],
  ["Fundamentals of Combustion", "Combustion", "en"], ["Gas Turbines and the Hydrogen Challenge", "Gas Turbines", "en"],
  ["Labor Akustik I+II", "Labor Akustik", "de"], ["Ringvorlesung TUB4Future", "TUB4Future", "de"]];
const VL_TEIL = 8 * 1024 * 1024;
$("#vl-mod").innerHTML = VL_MODULE.map(([m, k]) =>
  `<button class="chip" data-modul="${esc(m)}" aria-pressed="false">${esc(k)}</button>`).join("");
gruppe("#vl-mod", d => merken("vl_modul", d.modul));
if (last.vl_modul) setzeWahl("#vl-mod", "modul", last.vl_modul);
gruppe("#vl-art"); gruppe("#vl-tag");
let vlDatei = null, vlNeuFuer = null;
$("#vl-wahl").onclick = () => { vlNeuFuer = null; $("#vl-file").click(); };
$("#vl-file").addEventListener("change", async () => {
  if (vlNeuFuer) return vlNachladen($("#vl-file").files[0]);
  vlDatei = $("#vl-file").files[0] || null;
  $("#vl-datei").textContent = vlDatei ? `${vlDatei.name} · ${komma(vlDatei.size / 1048576, 1)} MB` : "";
});
$("#vl-send").addEventListener("click", async () => {
  const modul = wahl("#vl-mod").modul;
  if (!modul) return toast("Modul wählen");
  if (!vlDatei) return toast("Aufnahme wählen");
  const sprache = VL_MODULE.find(x => x[0] === modul)[2];
  const d = new Date(); d.setDate(d.getDate() - ({ heute: 0, gestern: 1, vorgestern: 2 }[wahl("#vl-tag").tag] || 0));
  const datum = isoAus(d).slice(0, 10), id = datum + "-" + newId(), jetzt = nowIso();
  const n = Math.ceil(vlDatei.size / VL_TEIL), mime = vlDatei.type || "audio/mp4", neu = [];
  toast("Aufnahme wird kopiert …");
  try {
    for (let i = 0; i < n; i++){
      const mid = id + "-t" + i;
      await idb.put(mid, { buf: await vlDatei.slice(i * VL_TEIL, (i + 1) * VL_TEIL).arrayBuffer(), mime });
      neu.push({ id: mid, ts: jetzt, logged: jetzt, kind: "bin", repo: VL_REPO, parent: id, mime,
                 path: `audio/${id}/teil-${pad(i)}.bin`, label: "Vorlesungsteil", sent: false, error: null });
    }
  } catch(e){ return toast("Datei nicht lesbar"); }
  const payload = { type: "vorlesung", id, modul, datum, art: wahl("#vl-art").art || "vl", sprache,
                    teile: n, name: vlDatei.name, mb: Math.round(vlDatei.size / 1048576), ts: jetzt };
  neu.push({ id, ts: jetzt, logged: jetzt, kind: "json", repo: VL_REPO, warteAufTeile: true,
             path: `auftraege/${id}.json`, payload, sent: false, error: null });
  queue.push(...neu);
  if (!saveQ()) toast("Speicher voll – bitte synchronisieren");
  vlDatei = null; $("#vl-file").value = ""; $("#vl-datei").textContent = "";
  render(); renderVorlesungen(); toast(`${n} Teile – App offen lassen, bis alle oben sind`);
  await flush(); renderVorlesungen(); holeVorlesungen();
});
// GoodNotes-Link (v63) nach notizen/, nicht auftraege/: die Action laeuft nur bei auftraege/**.
// Die Liste merkt sich verlinkte Termine lokal, weil gesendete Queue-Eintraege nach 3 Tagen weg sind.
const VL_NOTIZ_K = "ernaehrung.vlnotizen.v1", vlNotizKey = (m, d, a) => `${m}|${d}|${a}`;
$("#vl-link-send").addEventListener("click", async () => {
  const modul = wahl("#vl-mod").modul, link = $("#vl-link").value.trim();
  if (!modul) return toast("Modul wählen");
  if (!link) return toast("Link einfügen");
  let url; try { url = new URL(link); } catch(e){ return toast("Das ist kein Link"); }
  if (url.protocol !== "https:") return toast("Nur https-Links");
  const d = new Date(); d.setDate(d.getDate() - ({ heute: 0, gestern: 1, vorgestern: 2 }[wahl("#vl-tag").tag] || 0));
  const datum = isoAus(d).slice(0, 10), art = wahl("#vl-art").art || "vl", id = datum + "-" + newId(), jetzt = nowIso();
  queue.push({ id, ts: jetzt, logged: jetzt, kind: "json", repo: VL_REPO, path: `notizen/${id}.json`,
               payload: { type: "notizen", modul, datum, art, link, ts: jetzt }, sent: false, error: null });
  if (!saveQ()) toast("Speicher voll – bitte synchronisieren");
  const verlinkt = ls.get(VL_NOTIZ_K, []);
  if (!verlinkt.includes(vlNotizKey(modul, datum, art))) ls.set(VL_NOTIZ_K, [...verlinkt, vlNotizKey(modul, datum, art)].slice(-60));
  $("#vl-link").value = "";
  render(); renderVorlesungen();
  toast(/goodnotes/i.test(url.hostname) ? "Link gespeichert" : "gespeichert – kein GoodNotes-Link?");
  await flush();
});

let vlStand = ls.get(VLK, []), vlTimer = null, vlOffen = null;
const VL_ST = { laeuft: ["pending", "läuft"], fertig: ["sent", "fertig"], fehler: ["err", "Fehler"] };
function renderVorlesungen(){
  const lokal = queue.filter(e => e.payload?.type === "vorlesung" && !vlStand.some(s => s.id === e.id)).reverse()
    .map(e => { const oben = queue.filter(m => m.parent === e.id && m.sent).length;
      const fehler = queue.find(m => m.parent === e.id && !m.sent && m.error)?.error || null;
      return { ...e.payload, lokal: true, oben, gesendet: e.sent, fehler }; });
  const alle = [...lokal, ...vlStand], notizen = ls.get(VL_NOTIZ_K, []);
  const kurz = m => (VL_MODULE.find(x => x[0] === m) || [m, m])[1];
  const tag = s => s ? new Date(s + "T12:00:00").toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" }) : "";
  $("#vl-liste").innerHTML = alle.slice(0, 15).map(s => {
    const [kl, lbl] = s.lokal ? (s.gesendet ? ["pending", "wartet auf GitHub"] : [s.fehler ? "err" : "pending", `Teil ${s.oben}/${s.teile}`])
                              : VL_ST[s.status] || ["pending", s.status];
    const knoepfe = s.lokal && !s.gesendet ? `<div class="vl-knoepfe"><button class="chip" data-vl-neu="${esc(s.id)}">Datei neu wählen</button>
      <button class="chip" data-vl-weg="${esc(s.id)}">verwerfen</button></div>` : "";
    const info = s.fehler ? s.fehler : s.status === "fertig" ? `${s.zeilen} Zeilen · ${s.dauer_min} min Audio`
               : s.status === "fehler" ? s.grund
               : s.hinweis ? `${s.hinweis}${s.weiter_um ? " bis " + new Date(s.weiter_um).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) : ""}`
               : s.name || "";
    const w = (s.warnung || []).map(x => `<div class="w">⚠ ${esc(x)}</div>`).join("")
            + (notizen.includes(vlNotizKey(s.modul, s.datum, s.art || "vl")) ? `<div class="e-zeile">📝 Notizen verlinkt</div>` : "");
    const text = vlOffen && vlOffen.id === s.id ? `<pre class="vl-text">${esc(vlOffen.text)}</pre>` : "";
    return `<li ${s.transkript ? `data-vl="${esc(s.id)}"` : ""}><span class="e-st ${kl}">${esc(lbl)}</span>
      <div class="e-titel" style="--tc:var(--c-uni)"><i></i>${esc(kurz(s.modul))} · ${s.art === "ue" ? "Übung" : "VL"} · ${esc(tag(s.datum))}</div>
      <div class="e-zeile">${esc(info)}</div>${w}${knoepfe}${text}</li>`;
  }).join("") || `<li class="sub">Noch keine Aufnahme.</li>`;
  // Solange etwas unterwegs ist, alle 30 s nachsehen (nur bei offenem Reiter)
  clearTimeout(vlTimer);
  if (alle.some(s => s.lokal || s.status === "laeuft") && $("#s-uni").classList.contains("on"))
    vlTimer = setTimeout(() => { flush(); holeVorlesungen(); }, 30000);
}
async function vlHolen(pfad){
  const r = await fetch(`https://api.github.com/repos/${OWNER}/${VL_REPO}/contents/${pfad.split("/").map(encodeURIComponent).join("/")}?t=${Date.now()}`,
    { headers: { "Authorization": "Bearer " + ls.raw(TK), "Accept": "application/vnd.github.raw+json" }, cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r;
}
async function holeVorlesungen(){
  renderVorlesungen();
  if (!ls.raw(TK) || !navigator.onLine) return;
  try { vlStand = await (await vlHolen("uebersicht.json")).json(); ls.set(VLK, vlStand); }
  catch(e){}   // vor dem ersten Lauf gibt es die Datei noch nicht
  renderVorlesungen();
}
$("#vl-neu").onclick = () => { flush(); holeVorlesungen(); };
// Teile, die das iPhone nicht mehr lesen kann, aus derselben Datei neu schneiden; oben liegende
// Teile meldet GitHub als vorhanden (422) und gelten dann als gesendet (v60)
async function vlNachladen(datei){
  const id = vlNeuFuer; vlNeuFuer = null; $("#vl-file").value = "";
  const auftrag = queue.find(e => e.id === id);
  if (!datei || !auftrag) return;
  if (Math.ceil(datei.size / VL_TEIL) !== auftrag.payload.teile) return toast("Andere Datei – Teilezahl passt nicht");
  try {
    for (const m of queue.filter(m => m.parent === id && !m.sent)){
      const i = +m.id.slice(m.id.lastIndexOf("-t") + 2);
      await idb.put(m.id, { buf: await datei.slice(i * VL_TEIL, (i + 1) * VL_TEIL).arrayBuffer(), mime: m.mime });
      m.error = null;
    }
  } catch(e){ return toast("Datei nicht lesbar"); }
  saveQ(); renderVorlesungen(); toast("Teile neu eingelesen – App offen lassen");
  await flush(); renderVorlesungen(); holeVorlesungen();
}
$("#vl-liste").addEventListener("click", async ev => {
  const neu = ev.target.closest("[data-vl-neu]"), weg = ev.target.closest("[data-vl-weg]");
  if (neu){ vlNeuFuer = neu.dataset.vlNeu; return $("#vl-file").click(); }
  if (weg){
    if (!confirm("Diesen Upload verwerfen? Schon hochgeladene Teile bleiben im Repo liegen.")) return;
    for (const m of queue.filter(m => m.parent === weg.dataset.vlWeg)) await idb.del(m.id);
    queue = queue.filter(m => m.id !== weg.dataset.vlWeg && m.parent !== weg.dataset.vlWeg);
    saveQ(); render(); return renderVorlesungen();
  }
  const li = ev.target.closest("li[data-vl]"); if (!li || ev.target.closest("pre")) return;
  const s = vlStand.find(x => x.id === li.dataset.vl);
  if (vlOffen && vlOffen.id === s.id){ vlOffen = null; return renderVorlesungen(); }
  try { vlOffen = { id: s.id, text: await (await vlHolen(s.transkript)).text() }; }
  catch(e){ return toast("Transkript nicht ladbar"); }
  renderVorlesungen();
});

