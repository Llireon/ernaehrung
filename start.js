// Logger -- Reiter-Umschaltung, Token, Start -- muss als letztes geladen werden. Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
// ---------- Reiter ----------
const TITEL = { essen: "Essen", trinken: "Rad", training: "Training", uni: "Uni", mehr: "Einstellungen" };
function zeigeTab(name){
  document.body.dataset.tab = name;                     // blendet "+ Essen" ausserhalb von Essen aus
  $$("nav#tabs button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tab === name)));
  $$("section.tab").forEach(s => s.classList.toggle("on", s.id === "s-" + name));
  $("#titel").textContent = TITEL[name];
  const nb = $(`nav#tabs button[data-tab=${name}]`);
  const t = $(".title"); t.style.setProperty("--tc", nb ? nb.style.getPropertyValue("--tc") : "var(--accent)");
  $("#titelIcon").innerHTML = nb ? nb.querySelector("svg").outerHTML : $("#zahnrad svg").outerHTML;
  // v81: Essen hat oben den Umschalter Essen | Gewicht und datiert ueber das +Essen-Blatt -- kein Titel, keine Zeitleiste
  $(".title").hidden = name === "essen";
  $("#zeitbar").hidden = name === "essen" || name === "mehr";
  if (name === "training") holeRaStand();
  if (name === "trinken") trAnsicht("eintragen");
  if (name === "uni") holeVorlesungen();
  $("#inhalt").scrollTop = 0;
  try { sessionStorage.setItem("ernaehrung.tab", name); } catch(e){}
}
// v89: iOS schiebt fuer die Tastatur die ganze Seite hoch und laesst den Versatz manchmal stehen -> nach dem Schliessen zurueck
const seiteZurueck = () => setTimeout(() => {
  const ae = document.activeElement;
  if (!ae || !/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) window.scrollTo(0, 0);
}, 120);
document.addEventListener("focusout", seiteZurueck);
if (window.visualViewport) visualViewport.addEventListener("resize", seiteZurueck);
$$("nav#tabs button").forEach(b => b.addEventListener("click", () => zeigeTab(b.dataset.tab)));
$("#zahnrad").onclick = () => zeigeTab($("#s-mehr").classList.contains("on") ? "essen" : "mehr");
$("#mehr-zu").onclick = () => zeigeTab("essen");

// ---------- Token ----------
$("#tok-save").addEventListener("click", () => {
  const v = $("#tok").value.trim();
  if (!v) return toast("Token fehlt");
  ls.setRaw(TK, v); $("#tok").value = ""; toast("Token gespeichert"); flush();
  // v82: nach frischer Installation (Home-Symbol neu) war bis zum naechsten Start alles leer -- sofort nachladen
  if (typeof holeProdukte === "function") holeProdukte();
  if (typeof holeTag === "function") holeTag(true);
  if (typeof tbHole === "function"){ tbHole(tbTag, true); tbHole(tbPlus(tbTag, -1), true); }
  if (typeof woHole === "function") woHole();
});
// v76: Token fuer den iOS-Kurzbefehl "An Logger" (Renpho-CSV -> Daten-Repo) aus der App holen
$("#tok-copy").addEventListener("click", async () => {
  const t = ls.raw(TK); if (!t) return toast("kein Token gespeichert");
  try { await navigator.clipboard.writeText(t); toast("Token kopiert"); }
  catch(e){ const i = $("#tok"); i.type = "text"; i.value = t; i.select(); toast("markiert – jetzt kopieren"); }
});
// v87: Groq-Schluessel fuers Diktat (nur localStorage, nie ins Repo)
const groqStatus = () => $("#groq-st").textContent = ls.raw(GK) ? "Gespeichert ✓" : "Noch keiner gespeichert.";
$("#groq-save").addEventListener("click", () => {
  const v = $("#groq").value.trim();
  if (!v) return toast("Schlüssel fehlt");
  ls.setRaw(GK, v); $("#groq").value = ""; groqStatus(); toast("Groq-Schlüssel gespeichert");
});
groqStatus();
$("#flush").addEventListener("click", flush);
window.addEventListener("online", flush);
setInterval(flush, 60000);

// ---------- Start ----------
let startTab = "essen";
try { startTab = sessionStorage.getItem("ernaehrung.tab") || "essen"; } catch(e){}
if (tr) startTab = "training";
if (tr) uebGrid();
zeigeTab(TITEL[startTab] ? startTab : "essen");
esAnsicht(ls.raw(ESK) === "gewicht" ? "gewicht" : "essen");
trRender(true); if (tr) wachHalten();
aufraeumen().then(() => { render(); flush(); });

// ---------- Update-Pruefung (v86, Leone 08.12.): die Home-Bildschirm-App hat einen eigenen Cache und wird von iOS
// oft nur aus dem Hintergrund geholt, nicht neu geladen. Beim Start und bei jeder Rueckkehr index.html ohne Cache
// lesen; ist die Version neuer, neu laden -- aber nie mitten in einem Blatt, einer Eingabe oder einem Training.
let updZuletzt = 0;
async function updatePruefen(){
  if (Date.now() - updZuletzt < 60000) return;
  updZuletzt = Date.now();
  try {
    const r = await fetch(`index.html?t=${Date.now()}`, { cache: "no-store" });
    const m = r.ok && (await r.text()).match(/<small>v(\d+)<\/small>/);
    const neu = m ? +m[1] : 0;
    if (!(neu > VERSION)) return;
    let versucht = null; try { versucht = sessionStorage.getItem("ernaehrung.update"); } catch(e){}
    if (versucht === String(neu)) return;                       // schon einmal versucht -> keine Schleife
    const ae = document.activeElement;
    if (document.body.classList.contains("blatt-offen") || tr || (ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName))){
      toast(`v${neu} ist da – lädt beim nächsten Öffnen`); return;
    }
    try { sessionStorage.setItem("ernaehrung.update", String(neu)); } catch(e){}
    location.replace(location.pathname + `?v=${neu}`);
  } catch(e){}
}
updatePruefen();
document.addEventListener("visibilitychange", () => { if (!document.hidden) updatePruefen(); });
