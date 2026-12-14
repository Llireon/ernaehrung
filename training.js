// Logger -- Reiter Training. Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
// ---------- Training ----------
// Der Zustand liegt im localStorage und die Uhren rechnen aus Zeitstempeln --
// so ueberlebt eine laufende Einheit Bildschirmsperre und Neuladen.
let tr = ls.get(TRK, null);
const saveTr = () => { if (tr) ls.set(TRK, tr); else ls.del(TRK); };
const trRec = recorder($("#tr-rec"));
let wWert = null, wDauer = null, wHebel = null, wZusatz = null;

// Stand der Running-Ability-Ketten: schreibt Claude beim Sync (ra_stand.py --push) nach feedback/ra-stand.json
const RAK = "ernaehrung.rastand.v1";
let raStand = ls.get(RAK, null);
const raKette = k => (raStand?.ketten || []).find(x => x.kette === k);
async function holeRaStand(){
  renderRaStand();
  const token = ls.raw(TK); if (!token || !navigator.onLine) return;
  try {
    const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/feedback/ra-stand.json?t=${Date.now()}`,
      { headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github.raw+json" }, cache: "no-store" });
    if (!r.ok) return;
    raStand = await r.json(); ls.set(RAK, raStand); renderRaStand();
  } catch(e){}
}
function renderRaStand(){
  const c = $("#ra-card"), j = raStand;
  if (!j || !j.ketten){ c.hidden = true; return; }
  const dat = new Date(j.erstellt).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" });
  const det = x => x.hebel ? `Hebel ${x.hebel}/${x.hebel_max}` : x.ziel_3min ? (x.gewicht === false ? "mit Erhöhung/Hilfe"
    : x.kg ? kgZahl(x.kg) + " kg" : "ohne Gewicht") : "feste Dosis";
  c.innerHTML = `<h2 style="margin-top:0">Stand Running Ability · Woche ${j.woche}</h2>
    ${j.ketten.map(k => `<details class="ra-k" data-k="${esc(k.kette)}"><summary>
        <span>${esc(k.name)}</span><span class="ra-bar" data-st="${esc(k.stufe)}"><i></i><i></i><i></i></span>
        <span class="ra-st">${esc(k.stufe_name)}</span></summary>
      <div class="ra-d">
        ${k.uebungen.map(x => `<div><b>${esc(x.name)}</b> · ${esc(det(x))}${x.hebel_text ? ` – ${esc(x.hebel_text)}` : ""}
          <br><span class="sub">${esc(x.woche)}</span></div>`).join("")}
        <p><b>Warum:</b> ${esc(k.warum)}</p>
        <p><b>Nächster Schritt:</b> ${esc(k.naechster)}</p>
        ${k.ziele.length ? `<p class="sub">Ziel laut RA (Richtwert): ${k.ziele.map(esc).join(" · ")}</p>` : ""}
      </div></details>`).join("")}
    <p class="hint">Ziel laut RA = Richtwert des Anbieters, keine Norm, kein Bestanden/Durchgefallen.
      ${(j.ziele_extra || []).length ? "Weitere Richtwerte: " + j.ziele_extra.map(esc).join(" · ") + "." : ""}
      Stand ${esc(dat)}, ${j.woche > 1 ? `gerechnet bis Woche ${j.woche - 1}` : "noch keine volle Woche gerechnet"}.</p>`;
  c.hidden = false;
}

const vorlageListe = v => VORLAGEN[v] || [];
const uebKnopf = ([k, u]) => `<button class="k" data-u="${k}">${u.n}<small>${u.s ? u.s + (u.stufe ? " · " + STUFE_N[u.stufe] : "")
  : u.stufe ? STUFE_N[u.stufe] : PREHAB[k] ? "Prehab" : u.k ? "Kraft" : ""}</small>
  <span class="cnt" hidden></span></button>`;
// Mit Vorlage: deren Uebungen in Reihenfolge oben, der Rest unter "weitere Uebungen"
function uebGrid(){
  const liste = tr ? vorlageListe(tr.vorlage) : [];
  const oben = liste.length ? liste.map(k => [k, UEBUNGEN[k]]) : Object.entries(UEBUNGEN);
  const rest = liste.length ? Object.entries(UEBUNGEN).filter(([k]) => !liste.includes(k)) : [];
  $("#tr-ueb").innerHTML = oben.map(uebKnopf).join("");
  $("#tr-ueb2").innerHTML = rest.map(uebKnopf).join("");
  $("#tr-mehr").hidden = !rest.length;
  $$("button[data-u]").forEach(b => b.addEventListener("click", () => {
    tr.aktiv = b.dataset.u; saveTr(); trRender(true);
    $("#tr-akt").scrollIntoView({ behavior: "smooth", block: "start" });
  }));
}
gruppe("#tr-au"); gruppe("#tr-seite");
gruppe("#tr-vorlage");
{ const d = new Date().getDay();
  setzeWahl("#tr-vorlage", "v", d === 1 ? "mo" : d === 4 ? "do" : "taeglich"); }
$("#tr-schmerz").onclick = () => umschalten("#tr-schmerz");

function trStart(modus){
  tr = { modus, start: Date.now(), uebungen: {}, aktiv: null, pause: null, ende: null,
         vorlage: wahl("#tr-vorlage").v || "frei" };
  saveTr(); wachHalten(); uebGrid(); trRender(true);
}
$("#tr-start").onclick = () => trStart("live");
$("#tr-nachtrag").onclick = () => trStart("nachtrag");

function wertKonfig(key){
  const u = UEBUNGEN[key], saetze = tr.uebungen[key] || [];
  const vorher = saetze.length ? saetze[saetze.length - 1].wert : undefined;
  const k = `tr.${key}`;
  // RA: beim ersten Mal das Ziel in 3 min bzw. die Dosis je Satz ("2 × 25" -> 25)
  const soll = u.ziel || +((u.dosis || "").match(/× (\d+)/) || [])[1] || null;
  const start = vorher ?? (last[k] !== undefined ? last[k] : soll || { reps: 5, sek: 30, min: 6 }[u.e]);
  return u.e === "reps" ? { min: 0, max: u.kette || u.dosis ? 80 : 40, step: 1, einheit: "Wdh.", start }
       : u.e === "sek"  ? { min: 1, max: 180, step: 1, einheit: "s", start }
       : { min: 1, max: 30, step: 1, einheit: "min", start };
}
function trRender(neueWalze){
  document.body.classList.toggle("training", !!tr);
  $("#tr-idle").hidden = !!tr;
  $("#tr-lauf").hidden = !tr || !!tr.ende;
  $("#tr-ende").hidden = !tr || !tr.ende;
  if (!tr) return;
  if (tr.ende) return endeRender();
  $("#tr-modus").textContent = tr.modus === "live" ? "Training läuft" : "Nachtragen – ohne Uhr";
  $("#tr-uhr").hidden = tr.modus !== "live";
  $("#tr-akt").hidden = !tr.aktiv;
  $("#tr-ueb-h").textContent = tr.aktiv ? "Übung wechseln" : "Übung wählen";
  if (tr.aktiv){
    const key = tr.aktiv, u = UEBUNGEN[key], saetze = tr.uebungen[key] || [];
    $("#tr-akt-name").textContent = u.n + (u.s ? " – " + u.s : "");
    $("#tr-akt-hint").textContent = u.e === "gemacht"
      ? "Nur als gemacht erfasst – die Intensität steckt im Streckungsgrad, nicht in Zahlen."
      : u.format === "3min" ? `${STUFE_N[u.stufe]} · ${u.dosis}. Die Uhr zählt 3:00 herunter, dann Wiederholungen eintragen. ` +
          (u.gewicht === false ? "Ziel geschafft → nächste Woche weniger Erhöhung." : "Ziel geschafft → nächste Woche mehr Gewicht.")
      : u.art === "mobility" ? `Beweglichkeit · Unlock · ${u.dosis}. Nur im schmerzfreien Bereich; tut es weh, Häkchen „Schmerz“.`
      : u.stufe === "unlock" ? `Unlock · ${u.dosis}. Schaffst du die Dosis nicht am Stück, kurz pausieren und weiter. ` +
          (u.hebel ? "Schwerer nur über den Hebel, wenn die Vorwoche sauber war." : "Die Dosis bleibt fest.")
      : PREHAB[key] ? "Feste Dosis, nicht bis zum Versagen – gleichbleibende Zahlen sind hier das Ziel." + (u.dosis ? ` ${u.dosis}.` : "")
      : u.k ? "Bis RIR 0. Gleiche Wiederholungen mit weniger Hilfe = Fortschritt." : "";
    raRender(key, u, saetze, neueWalze);
    $("#tr-akt-saetze").innerHTML = saetze.map((s, i) =>
      `<li><span class="nr">${i + 1}</span><span>${esc(satzText(s))}${s.ausfuehrung === "unterstuetzt" ? " · unterstützt" : ""}
       ${s.pause_davor_s ? `<span class="sub" style="display:inline"> · Pause davor ${mmss(s.pause_davor_s)}</span>` : ""}</span>
       <button class="x" data-i="${i}" aria-label="Satz löschen">×</button></li>`).join("");
    $$("#tr-akt-saetze .x").forEach(b => b.onclick = () => {
      if (!confirm(`Satz ${+b.dataset.i + 1} löschen?`)) return;
      saetze.splice(+b.dataset.i, 1); if (!saetze.length) delete tr.uebungen[key]; saveTr(); trRender(false); });
    const gemacht = u.e === "gemacht";
    $("#tr-wert-box").hidden = gemacht; $("#tr-detail").hidden = !gemacht;
    $("#tr-wert-lab").textContent = { reps: "Wiederholungen", sek: "Haltezeit", min: "Dauer" }[u.e] || "";
    if (neueWalze && !gemacht) wWert = walze($("#tr-wert"), wertKonfig(key));
    $("#tr-satz").textContent = `${u.format === "3min" ? "3-min-" : ""}Satz ${saetze.length + 1} ` +
      (tr.modus !== "live" ? "fertig" : tr.satz ? "fertig" : "starten");
  }
  $$("button[data-u]").forEach(b => {
    const n = (tr.uebungen[b.dataset.u] || []).length, c = b.querySelector(".cnt");
    c.hidden = !n; c.textContent = n;
    b.setAttribute("aria-pressed", String(b.dataset.u === tr.aktiv));
  });
  trTick();
}
// Running-Ability-Felder: Seite, Hebel, Zusatzgewicht, Schmerz, Info mit Clip
function raRender(key, u, saetze, neueWalze){
  // seit v49: seitig ohne Kette (Pistol, Einarm-Hang) zeigt nur die Seitenwahl, Ausfuehrung bleibt
  const ra = !!u.kette, gew = u.format === "3min" && u.gewicht !== false;
  $("#ra-box").hidden = !(ra || u.seitig);
  $("#ra-schmerz-box").hidden = !ra;
  $("#tr-au").hidden = $("#tr-au-h").hidden = ra;
  $("#ra-seite-box").hidden = !u.seitig;
  $("#ra-hebel-box").hidden = !u.hebel;
  $("#ra-kg-box").hidden = !gew;
  $("#tr-info-btn").hidden = !u.info;
  if (!neueWalze) return;
  $("#tr-info").hidden = true; $("#tr-info-btn").setAttribute("aria-expanded", "false"); $("#tr-clip").innerHTML = "";
  $("#tr-schmerz").setAttribute("aria-pressed", "false");
  const vorher = saetze[saetze.length - 1] || {};
  if (u.seitig) setzeWahl("#tr-seite", "seite", vorher.seite ? (vorher.seite === "R" ? "L" : "R") : "R");
  if (u.hebel){
    const stand = raStand?.hebel?.[key];
    $("#ra-hebel-hin").textContent = stand ? `laut Stand: ${stand} von ${u.hebel.length}` : `1–${u.hebel.length}`;
    wHebel = walze($("#tr-hebel"), { min: 1, max: u.hebel.length, step: 1,
      start: vorher.hebel ?? stand ?? last[`tr.${key}.hebel`] ?? 1,
      onChange: v => $("#ra-hebel-text").textContent = u.hebel[v - 1] || "" });
  } else wHebel = null;
  if (gew){
    const stand = raStand?.kg && key in raStand.kg ? raStand.kg[key] : last[`tr.${key}.kg`];
    wZusatz = walze($("#tr-kg"), { min: 0.25, max: 60, step: 0.25, leer: "ohne", einheit: "kg", fmt: kgZahl,
      start: "kg" in vorher ? vorher.kg : (stand ?? null) });
  } else wZusatz = null;
}
$("#tr-info-btn").onclick = async () => {
  const u = UEBUNGEN[tr?.aktiv]; if (!u) return;
  const auf = $("#tr-info").hidden;
  $("#tr-info").hidden = !auf; $("#tr-info-btn").setAttribute("aria-expanded", String(auf));
  if (!auf) return;
  $("#tr-info-text").textContent = (u.dosis ? u.dosis + ". " : "") + u.info;
  if (u.clip && !$("#tr-clip video")){
    $("#tr-clip").innerHTML = `<p class="sub" style="margin-top:8px">Video lädt …</p>`;
    const url = await holeClip(u.clip);
    if (!url){ $("#tr-clip").innerHTML = `<p class="sub" style="margin-top:8px">Video nur online mit Token.</p>`; return; }
    // stumme Schleife: muted + playsinline, damit iOS die Musik nicht anhaelt (kein Ton, siehe v39)
    const v = document.createElement("video");
    v.muted = true; v.defaultMuted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
    v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.src = url;
    v.setAttribute("aria-label", "Videoausschnitt der Übung");
    $("#tr-clip").replaceChildren(v);
  }
};
// Clips liegen im privaten Daten-Repo (clips/), nicht in der oeffentlichen App; einmal laden, dann IndexedDB
async function holeClip(k){
  const id = "clip:" + k;
  let b = await idb.get(id);
  if (!b){
    const token = ls.raw(TK); if (!token || !navigator.onLine) return null;
    try {
      const r = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/clips/${k}.mp4`,
        { headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github.raw+json" } });
      if (!r.ok) return null;
      b = { buf: await r.arrayBuffer(), mime: "video/mp4" }; await idb.put(id, b);
    } catch(e){ return null; }
  }
  return URL.createObjectURL(new Blob([b.buf], { type: b.mime }));
}
// Live-Modus hat drei Zustaende: bereit (weder satz noch pause), satz laeuft
// (tr.satz), pause (tr.pause). Die Pause endet nur per Knopf (seit v48 kein Auto-Start am Ziel);
// pause_davor_s ist damit wirklich nur die Pause, die Satzdauer steht daneben.
function satzStarten(seit){
  const p = tr.pause;
  tr.satz = { seit, ...(p ? { pause_davor_s: Math.round((seit - p.seit) / 1000) } : {}) };
  // 3-min-Format (Rebuild): die Satzuhr laeuft als Countdown 3:00, Ende nur visuell + Vibration
  if (UEBUNGEN[tr.aktiv]?.format === "3min") tr.satz.countdown = 180;
  tr.pause = null;
  saveTr(); trRender(false);
}
$("#tr-pause-ende").onclick = () => satzStarten(Date.now());
$("#tr-satz").onclick = () => {
  const key = tr.aktiv, u = UEBUNGEN[key]; if (!key) return;
  if (tr.modus === "live" && !tr.satz){ satzStarten(Date.now()); return; }
  const ra = !!u.kette;
  const s = { wert: u.e === "gemacht" ? null : wWert.get(), einheit: u.e,
              ausfuehrung: ra ? "frei" : wahl("#tr-au").au || "frei", ts: nowIso() };
  if (u.e === "gemacht"){ s.detail = $("#tr-detail").value.trim() || null; $("#tr-detail").value = ""; }
  if (u.seitig) s.seite = wahl("#tr-seite").seite || "R";
  if (wHebel && u.hebel){ s.hebel = wHebel.get(); merken(`tr.${key}.hebel`, s.hebel); }
  if (wZusatz && !$("#ra-kg-box").hidden){ const kg = wZusatz.get(); if (kg !== null) s.kg = kg; merken(`tr.${key}.kg`, kg); }
  if (ra && an("#tr-schmerz")){ s.schmerz = true; $("#tr-schmerz").setAttribute("aria-pressed", "false"); }
  if (tr.modus === "live"){
    if (tr.satz.pause_davor_s) s.pause_davor_s = tr.satz.pause_davor_s;
    s.satz_dauer_s = Math.round((Date.now() - tr.satz.seit) / 1000);
    if (u.format === "3min") s.dauer_s = Math.min(180, s.satz_dauer_s);
    if (tr.satz.teile?.length) s.teile = tr.satz.teile.map(x => ({ ...x }));
    tr.satz = null;
  } else if (u.format === "3min") s.dauer_s = 180;
  (tr.uebungen[key] = tr.uebungen[key] || []).push(s);
  if (s.wert !== null) merken(`tr.${key}`, s.wert);
  // je Bein: nach dem Satz automatisch auf die andere Seite
  if (u.seitig) setzeWahl("#tr-seite", "seite", s.seite === "R" ? "L" : "R");
  if (tr.modus === "live"){
    const ziel = (last.pausen || {})[key] || (PREHAB[key] || u.stufe === "unlock" ? 60 : 120);
    tr.pause = { seit: Date.now(), ziel, gemeldet: false };
  }
  saveTr(); trRender(false); toast(`Satz ${tr.uebungen[key].length} ✓`);
};
$$("#tr-pause-q .chip").forEach(b => b.onclick = () => {
  if (!tr?.pause) return;
  tr.pause.ziel = b.dataset.plus ? tr.pause.ziel + +b.dataset.plus : +b.dataset.s; tr.pause.gemeldet = false;
  if (tr.aktiv){ last.pausen = { ...(last.pausen || {}), [tr.aktiv]: tr.pause.ziel }; ls.set(LAST_K, last); }
  saveTr(); trTick();
});
// 3-min-Satz als EMOM (seit v51, Leone 12.10.): Teil n startet von selbst zur vollen Minute
// ((n-1) x 60 s, bzw. direkt nach Teil n-1, wenn der ueber die Minute lief); es gibt nur
// "Teil n fertig". Die Liste zeigt Dauer je Teil und die Restpause bis zur naechsten Minute.
// Die Wiederholungen kommen wie bisher einmal am Ende mit "Satz fertig".
const teilStart = (t, n) => Math.max((n - 1) * 60, n > 1 ? t[n - 2].ende_s : 0);
function teileRender(s, verg){
  const t = s.teile || [], n = t.length + 1, start = teilStart(t, n);
  $("#tr-teil-box").hidden = false;
  const wartet = n > 3 || verg < start;
  $("#tr-teil").disabled = wartet;
  $("#tr-teil").textContent = n > 3 ? "alle 3 Teile fertig"
    : wartet ? `Teil ${n} startet bei ${mmss(start)}` : `Teil ${n} fertig`;
  $("#tr-teile").innerHTML = t.map((x, i) => {
    const naechst = i < 2 ? (i + 1) * 60 : 180, pause = Math.max(0, naechst - x.ende_s);
    return `<li><span class="nr">${i + 1}</span><span>${mmss(x.ende_s - x.start_s)}` +
      `<span class="sub" style="display:inline"> · Pause danach ${mmss(pause)}</span></span></li>`;
  }).join("");
}
$("#tr-teil").onclick = () => {
  const s = tr?.satz; if (!s?.countdown) return;
  const jetzt = Math.round((Date.now() - s.seit) / 1000);
  s.teile = s.teile || [];
  const n = s.teile.length + 1, start = teilStart(s.teile, n);
  if (n > 3 || jetzt < start) return;
  s.teile.push({ start_s: start, ende_s: jetzt });
  saveTr(); trTick();
};
function trTick(){
  if (!tr || tr.ende || tr.modus !== "live") { $("#tr-pause").hidden = true; return; }
  $("#tr-uhr").textContent = mmss((Date.now() - tr.start) / 1000);
  const p = tr.pause, s = tr.satz, karte = $("#tr-pause");
  karte.hidden = !p && !s;
  karte.classList.toggle("laeuft", !!s);
  $("#tr-pause-mehr").hidden = $("#tr-pause-zielbox").hidden = !p;
  $("#tr-3min-box").hidden = !s?.countdown;
  if (!s?.countdown) $("#tr-teil-box").hidden = true;
  if (s && s.countdown){
    const verg = (Date.now() - s.seit) / 1000, rest = s.countdown - verg;
    $("#tr-pause-lab").textContent = rest > 0 ? "3-min-Satz läuft" : "3 min um – Wiederholungen eintragen";
    $("#tr-pause-uhr").textContent = mmss(Math.max(0, Math.ceil(rest)));
    $("#tr-3min-balken").style.width = Math.min(100, verg / s.countdown * 100) + "%";
    teileRender(s, verg);
    // Minutenmarke 1:00 / 2:00: nur Aufleuchten (+ Vibration, wo es sie gibt), kein Ton (Musik, v39)
    const minute = Math.floor(verg / 60);
    if (rest > 0 && minute > (s.minute_gemeldet || 0)){
      s.minute_gemeldet = minute; saveTr();
      karte.classList.remove("fertig"); void karte.offsetWidth; karte.classList.add("fertig");
      if (navigator.vibrate) navigator.vibrate(150);
    }
    if (rest <= 0 && !s.gemeldet){
      // nur visuell + Vibration, kein Ton (seit v39: Audio stoppt Leones Musik auf dem iPhone)
      s.gemeldet = true; saveTr();
      karte.classList.remove("fertig"); void karte.offsetWidth; karte.classList.add("fertig");
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
    return;
  }
  if (s){
    $("#tr-pause-lab").textContent = "Satz läuft";
    $("#tr-pause-uhr").textContent = mmss((Date.now() - s.seit) / 1000);
    return;
  }
  if (!p) return;
  const vergangen = (Date.now() - p.seit) / 1000;
  $("#tr-pause-uhr").textContent = mmss(vergangen);
  $("#tr-pause-ziel").textContent = mmss(p.ziel);
  $("#tr-pause-balken").style.width = Math.min(100, vergangen / p.ziel * 100) + "%";
  $$("#tr-pause-q .chip").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.s === p.ziel)));
  if (vergangen >= p.ziel && !p.gemeldet){
    // Ziel erreicht: nur Hinweis, kein Auto-Start mehr (seit v48, Leone 12.10.: startete ungewollt
    // Saetze, v. a. beim Wechsel zu Unlock-Uebungen in der Pause). Die Pause laeuft weiter, bis
    // "Satz starten" sie beendet. Kein Signalton (seit v39): Audio stoppte Leones Musik auf iOS.
    p.gemeldet = true; saveTr();
    karte.classList.remove("fertig"); void karte.offsetWidth; karte.classList.add("fertig");
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
  $("#tr-pause-lab").textContent = vergangen >= p.ziel ? "Pause – Ziel erreicht" : "Pause";
}
setInterval(trTick, 500);

// Bildschirm anlassen, solange die Uhr laeuft
let sperre = null;
async function wachHalten(){
  try {
    if (tr && tr.modus === "live" && !tr.ende && navigator.wakeLock && document.visibilityState === "visible")
      sperre = await navigator.wakeLock.request("screen");
  } catch(e){}
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible"){ wachHalten(); trTick(); flush().then(renderVorlesungen); } });

$("#tr-beenden").onclick = () => {
  const n = Object.values(tr.uebungen).reduce((a, s) => a + s.length, 0);
  if (!n){ if (confirm("Noch kein Satz erfasst – Training verwerfen?")){ tr = null; saveTr(); trRender(); } return; }
  tr.ende = Date.now(); tr.pause = null; tr.satz = null; saveTr(); trRender();
};
function endeRender(){
  const live = tr.modus === "live";
  const dauer = live ? (tr.ende - tr.start) / 60000 : null;
  const n = Object.values(tr.uebungen).reduce((a, s) => a + s.length, 0);
  $("#tr-sum-kopf").textContent = live
    ? `${Math.round(dauer)} min · ${Object.keys(tr.uebungen).length} Übungen · ${n} Sätze`
    : `${Object.keys(tr.uebungen).length} Übungen · ${n} Sätze`;
  $("#tr-dauer-box").hidden = live;
  if (!live && !wDauer) wDauer = walze($("#tr-dauer"), { min: 5, max: 120, step: 1, einheit: "min", leer: "?", key: "tr.dauer", start: 42 });
  $("#tr-sum").innerHTML = Object.entries(tr.uebungen).map(([k, saetze]) =>
    `<li><span class="nr">${saetze.length}</span><span><b>${esc(UEBUNGEN[k].n)}</b><br>
     <span class="sub" style="display:inline">${saetze.map(s => esc(satzText(s)) + (s.ausfuehrung === "unterstuetzt" ? " (u)" : "")).join(" · ")}</span></span></li>`).join("");
}
$("#tr-zurueck").onclick = () => { tr.ende = null; saveTr(); wachHalten(); trRender(true); };
$("#tr-verwerfen").onclick = () => { if (confirm("Training wirklich verwerfen?")){ tr = null; saveTr(); trRec.reset(); trRender(); } };
$("#tr-send").onclick = async () => {
  const audio = trRec.get();
  if (audio === "laeuft") return toast("Aufnahme erst stoppen");
  const live = tr.modus === "live";
  const dauer = live ? +((tr.ende - tr.start) / 60000).toFixed(1) : (wDauer ? wDauer.get() : null);
  if (!live && wDauer && dauer !== null) wDauer.merken();
  const p = {
    type: "kraft", modus: tr.modus, ...(live ? { uhr: 2 } : {}),
    ...(tr.vorlage && tr.vorlage !== "frei" ? { vorlage: tr.vorlage } : {}),
    start: live ? isoAus(new Date(tr.start)) : null, ende: live ? isoAus(new Date(tr.ende)) : null,
    dauer_min: dauer,
    uebungen: Object.entries(tr.uebungen).map(([k, saetze]) => ({
      uebung: k, einheit: UEBUNGEN[k].e,
      saetze: saetze.map(s => ({ wert: s.wert, ausfuehrung: s.ausfuehrung, ts: s.ts,
                                 ...(s.detail ? { detail: s.detail } : {}),
                                 ...(s.pause_davor_s ? { pause_davor_s: s.pause_davor_s } : {}),
                                 ...(s.satz_dauer_s ? { satz_dauer_s: s.satz_dauer_s } : {}),
                                 // ab v46 (Running Ability)
                                 ...(s.seite ? { seite: s.seite } : {}),
                                 ...(s.hebel ? { hebel: s.hebel } : {}),
                                 ...(s.kg != null ? { kg: s.kg } : {}),
                                 ...(s.dauer_s ? { dauer_s: s.dauer_s } : {}),
                                 ...(s.schmerz ? { schmerz: true } : {}) })) })),
    notiz: $("#tr-note").value.trim() || null
  };
  await eintragen(p, { medien: audio ? [audio] : [], ts: live ? isoAus(new Date(tr.start)) : null, ordner: "training" });
  tr = null; saveTr(); trRec.reset(); $("#tr-note").value = ""; wDauer = null;
  if (sperre){ try { sperre.release(); } catch(e){} sperre = null; }
  trRender(); zeigeTab("training");
};


// ---------- Arbeit ohne Schritte (v87) ----------
// Pauschal wie die Chat-Eintraege (references/tagesziel.md): Stehzeit x (MET - 1,5 Sitzen) x kg.
// Steh-Anteil 0,8 = Sitzpausen + Gehzeit (Mittel 20.11./23.11./27.11.), "durchgehend" 0,93 = nur Gehzeit.
// sync.py rechnet mit den Garmin-Viertelstunden nach (scripts/alltag_verfeinern.py, Eintrag verfeinern: true).
const AR_ART = { labor: { n: "Labor/Schrauben", met: 2.0, b: [1.8, 2.5] }, bewegt: { n: "Arbeit, mehr Bewegung", met: 2.3, b: [2.0, 2.8] },
                 stehen: { n: "Stehen", met: 1.8, b: [1.6, 2.0] }, kochen: { n: "Kochen am Herd", met: 2.3, b: [2.0, 3.0] } };
const arUhr = q => `${Math.floor(q / 4)}:${pad((q % 4) * 15)}`;
const arJetztQ = () => { const d = new Date(); return Math.min(95, Math.round((d.getHours() * 60 + d.getMinutes()) / 15)); };
const AR_WZ = { min: 0, max: 95, step: 1, fmt: arUhr, keinTippen: true, onChange: () => arRechne() };
let wArVon = null, wArBis = null;   // onChange feuert schon beim Aufbau -> arRechne wartet auf beide
wArVon = walze($("#ar-von"), { ...AR_WZ, start: Math.max(0, arJetztQ() - 16) });
wArBis = walze($("#ar-bis"), { ...AR_WZ, start: arJetztQ() });
wArVon.set(Math.max(0, arJetztQ() - 16)); wArBis.set(arJetztQ());
gruppe("#ar-art", () => arRechne());
$("#ar-durch").addEventListener("click", () => { umschalten("#ar-durch"); arRechne(); });
function arKg(){
  const z = typeof tbZielServer === "function" ? tbZielServer(heuteTag()) : null;
  if (z && z.kg) return z.kg;
  const r = typeof woJson !== "undefined" && woJson && woJson.ref; return r && r.length ? r[r.length - 1][1] : 74;
}
function arRechne(){
  if (!wArVon || !wArBis) return null;
  const von = wArVon.get(), bis = wArBis.get(), a = AR_ART[wahl("#ar-art").v || "labor"];
  if (bis <= von){ $("#ar-out").textContent = "„bis“ muss nach „von“ liegen"; return null; }
  const roh_h = (bis - von) / 4, durch = an("#ar-durch"), h = roh_h * (durch ? 0.93 : 0.8), kg = arKg();
  const k = m => Math.round(h * (m - 1.5) * kg);
  const r = { von, bis, a, durch, h, kg, kcal: k(a.met), bereich: [k(a.b[0]), k(a.b[1])] };
  $("#ar-out").textContent = `${arUhr(von)}–${arUhr(bis)} · ≈ ${r.kcal} kcal (${r.bereich[0]}–${r.bereich[1]}) · ${komma(h, 1)} h stehend`;
  return r;
}
arRechne();
$("#ar-send").addEventListener("click", async () => {
  const r = arRechne(); if (!r) return toast("Zeitraum prüfen");
  const tag = heuteTag(), iso = q => isoMit(arUhr(q).padStart(5, "0"), tag);
  const notiz = $("#ar-notiz").value.trim();
  await eintragen({ type: "alltag", name: r.a.n + (notiz ? ` – ${notiz}` : ""), von: iso(r.von), bis: iso(r.bis),
                    met: r.a.met, met_bereich: r.a.b, durchgehend: r.durch, kg: Math.round(r.kg * 10) / 10,
                    dauer_h: Math.round(r.h * 100) / 100, kcal_netto: r.kcal, kcal_bereich: r.bereich,
                    vertrauen: "grob", verfeinern: true }, { ts: iso(r.von), ordner: "alltag" });
  $("#ar-notiz").value = ""; toast(`Arbeit eingetragen: ≈ ${r.kcal} kcal`);
});
