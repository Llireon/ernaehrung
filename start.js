// Logger -- Reiter-Umschaltung, Token, Start -- muss als letztes geladen werden. Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
// ---------- Reiter ----------
const TITEL = { essen: "Essen", trinken: "Rad", training: "Training", uni: "Uni", mehr: "Einstellungen" };
function zeigeTab(name){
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
  try { sessionStorage.setItem("ernaehrung.tab", name); } catch(e){}
}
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
