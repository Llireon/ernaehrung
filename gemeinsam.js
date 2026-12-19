// Logger -- Konstanten, Speicher, Hilfen, Walze, Fotos, Sprachnachricht, Zeitpunkt, Warteschlange. Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
const VERSION = 89;
const MILCH_NAME = { hafermilch_edeka_fermentiert: "Hafermilch (Edeka ferm.)", hafermilch: "Hafer Natur (Edeka)",
                     hafermilch_rewe_natur: "Hafer Natur (REWE)", hafermilch_dm_natur: "Hafer Natur (dm)", milch_fettarm: "Kuhmilch 1,5 %" };
const OWNER = "Llireon", REPO = "ernaehrung-data", VL_REPO = "vorlesung-audio";
const QK = "ernaehrung.queue.v1", TK = "ernaehrung.token.v1", LAST_K = "ernaehrung.last.v1",
      TRK = "ernaehrung.training.v1", EOK = "ernaehrung.einordnung.v1", VLK = "ernaehrung.vorlesung.v1";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

// Doppeltipp-Schutz: ein zweiter Tipp auf denselben Knopf innerhalb von 800 ms
// wird verschluckt. Ohne das legte ein Doppeltipp auf "Trinken eintragen" zwei
// Eintraege an (am 2026-09-28 im Browsertest nachgewiesen).
document.addEventListener("click", ev => {
  const b = ev.target.closest("button.go"); if (!b) return;
  if (b.classList.contains("sendet")){ ev.stopImmediatePropagation(); ev.preventDefault(); return; }
  b.classList.add("sendet"); setTimeout(() => b.classList.remove("sendet"), 800);
}, true);

// ---------- Speicher ----------
const ls = {
  get(k, d){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }
             catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ return false; } },
  raw(k){ try { return localStorage.getItem(k) || ""; } catch(e){ return ""; } },
  setRaw(k, v){ try { localStorage.setItem(k, v); } catch(e){} },
  del(k){ try { localStorage.removeItem(k); } catch(e){} }
};

// Fotos und Audio gehoeren nicht in den localStorage (~5 MB, auf dem iPhone
// schnell voll). Sie liegen in IndexedDB; die Warteschlange traegt nur Verweise
// und eine kleine Vorschau.
const idb = (() => {
  const mem = new Map(); let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    try {
      const r = indexedDB.open("ernaehrung", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("blobs");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    } catch(e){ rej(e); }
  }));
  const tx = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction("blobs", mode), req = fn(t.objectStore("blobs"));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    async put(k, v){ mem.set(k, v); try { await tx("readwrite", s => s.put(v, k)); } catch(e){} },
    async get(k){ if (mem.has(k)) return mem.get(k);
                  try { return await tx("readonly", s => s.get(k)); } catch(e){ return undefined; } },
    async del(k){ mem.delete(k); try { await tx("readwrite", s => s.delete(k)); } catch(e){} }
  };
})();

let queue = ls.get(QK, []);
const saveQ = () => ls.set(QK, queue);
const last = ls.get(LAST_K, {});
const merken = (k, v) => { last[k] = v; ls.set(LAST_K, last); };

// ---------- Hilfen ----------
const pad = n => String(n).padStart(2, "0");
function isoAus(d){
  const o = -d.getTimezoneOffset(), s = o >= 0 ? "+" : "-", a = Math.abs(o);
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T` +
         `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
         `${s}${pad(Math.floor(a/60))}:${pad(a%60)}`;
}
const nowIso = () => isoAus(new Date());
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const b64 = str => {
  const bytes = new TextEncoder().encode(str); let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const komma = (v, n = 1) => Number(v).toFixed(n).replace(".", ",");
const zahl = v => Number.isInteger(v) ? String(v) : komma(v, 1);
const mmss = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`; };
function toast(msg){
  const t = $("#toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 1800);
}
// Segment-Schalter und Knopfgruppen: genau einer gedrueckt
function gruppe(sel, onChange){
  $$(sel + " > button").forEach(b => b.addEventListener("click", () => {
    $$(sel + " > button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    onChange && onChange(b.dataset);
  }));
}
const wahl = sel => { const b = $$(sel + " > button").find(x => x.getAttribute("aria-pressed") === "true");
  return b ? b.dataset : {}; };
const setzeWahl = (sel, key, val) => $$(sel + " > button").forEach(x =>
  x.setAttribute("aria-pressed", String(x.dataset[key] === val)));
const an = sel => $(sel).getAttribute("aria-pressed") === "true";
const umschalten = sel => $(sel).setAttribute("aria-pressed", String(!an(sel)));

// ---------- Walze ----------
// Scroll-Snap-Spalten wie der iOS-Picker. Startet auf dem zuletzt benutzten
// Wert, damit meist ein kurzer Wisch reicht. nk:1 = zwei Spalten (ganze + Zehntel).
function spanne(min, max, step){
  const out = [];
  for (let i = 0; ; i++){ const v = +(min + i * step).toFixed(3); if (v > max + 1e-9) break; out.push(v); }
  return out;
}
function walze(host, o){
  const H = 40;
  host.className = "wz"; host.innerHTML = "";
  // nk 1: Zehntel in eigener Spalte. nk 2: Hundertstel in 0,05-Schritten (Renpho).
  const nk = o.nk === 1 || o.nk === 2, nk2 = o.nk === 2, teil = nk2 ? 100 : 10;
  const cols = nk ? [spanne(o.min, o.max, 1), nk2 ? spanne(0, 95, 5) : spanne(0, 9, 1)]
                  : [(o.leer ? [null] : []).concat(spanne(o.min, o.max, o.step || 1))];
  let fmt;
  fmt = (v, ci) => v === null ? o.leer : (nk ? (nk2 && ci === 1 ? String(v).padStart(2, "0") : String(v))
                                                    : o.fmt ? o.fmt(v) : (o.step < 1 ? komma(v, 1) : String(v)));
  const idx = cols.map(() => 0);
  const els = cols.map((werte, ci) => {
    const c = document.createElement("div"); c.className = "wz-col";
    c.innerHTML = werte.map(v => `<div class="wz-it">${fmt(v, ci)}</div>`).join("");
    host.appendChild(c);
    if (nk && ci === 0){ const s = document.createElement("span"); s.className = "wz-sep"; s.textContent = ","; host.appendChild(s); }
    return c;
  });
  if (o.einheit){ const u = document.createElement("span"); u.className = "wz-unit"; u.textContent = o.einheit; host.appendChild(u); }
  const mark = ci => [...els[ci].children].forEach((d, i) => d.classList.toggle("sel", i === idx[ci]));
  const naechster = (werte, v) => {
    if (v === null || v === undefined) return werte[0] === null ? 0 : 0;
    let best = 0, bd = Infinity;
    werte.forEach((w, i) => { if (w === null) return; const d = Math.abs(w - v); if (d < bd){ bd = d; best = i; } });
    return best;
  };
  const api = {
    get(){ return nk ? +(cols[0][idx[0]] + cols[1][idx[1]] / teil).toFixed(nk2 ? 2 : 1) : cols[0][idx[0]]; },
    set(v, weich){
      let ziel;
      if (nk2){ const r = Math.round((v ?? o.start) * 20); ziel = [naechster(cols[0], Math.floor(r / 20)), ((r % 20) + 20) % 20]; }
      else if (nk){ const r = Math.round((v ?? o.start) * 10); ziel = [naechster(cols[0], Math.floor(r / 10)), ((r % 10) + 10) % 10]; }
      else ziel = [naechster(cols[0], v)];
      ziel.forEach((i, ci) => { idx[ci] = i; mark(ci);
        if (weich) els[ci].scrollTo({ top: i * H, behavior: "smooth" }); else els[ci].scrollTop = i * H; });
      o.onChange && o.onChange(api.get());
    },
    merken(){ if (o.key) merken(o.key, api.get()); },
    tippen: () => tippen(),
    genau(v){ einfuegen(v); api.set(v); }
  };
  // Eingetippter Wert, der nicht auf dem Raster liegt (437 kcal bei 10er-Schritten): einsortieren, damit er genau bleibt
  function einfuegen(v){
    if (nk || v === null || cols[0].includes(v)) return;
    const w = cols[0], i = w.findIndex(x => x !== null && x > v);
    w.splice(i < 0 ? w.length : i, 0, v);
    els[0].innerHTML = w.map(x => `<div class="wz-it">${fmt(x, 0)}</div>`).join("");
  }
  function tippen(){
    const jetzt = api.get();
    zahlEingabe({ wert: jetzt, einheit: o.einheit || "", nk: nk ? (nk2 ? 2 : 1) : (o.tipNk ?? (o.step && o.step < 1 ? 1 : 0)),
                  min: o.min, max: o.max, leer: o.leer }, v => {
      if (v === undefined) return;
      if (v !== null) v = Math.max(o.min, Math.min(o.max, v));
      einfuegen(v); api.set(v);   // springen statt sanft scrollen: sonst meldet die Walze Zwischenwerte (348, 349 ...)
    });
  }
  // Beim Sichtbarwerden feuert der Browser ein Scroll-Ereignis mit Position ~0,
  // bevor die Walze positioniert ist. Bis dahin Scroll-Ereignisse ignorieren.
  let bereit = !window.ResizeObserver;
  els.forEach((c, ci) => {
    let raf = 0;
    c.addEventListener("scroll", () => {
      if (raf || !bereit) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!c.clientHeight) return;
        const i = Math.max(0, Math.min(cols[ci].length - 1, Math.round(c.scrollTop / H)));
        if (i !== idx[ci]){ idx[ci] = i; mark(ci); o.onChange && o.onChange(api.get()); }
      });
    }, { passive: true });
    c.addEventListener("click", ev => {
      const it = ev.target.closest(".wz-it"); if (!it) return;
      const i = [...c.children].indexOf(it);
      // v81: Tipp auf die gewaehlte Zahl -> Zifferntastatur (Leone 08.12.: Walze allein zu grob/zu lang)
      if (i === idx[ci]){ if (!o.keinTippen) tippen(); return; }   // v87: Uhrzeit-Walzen (Index statt Zahl) ohne Tastatur
      c.scrollTo({ top: i * H, behavior: "smooth" });
    });
  });
  // In einem versteckten Reiter greift scrollTop nicht -- beim Sichtbarwerden nachziehen.
  if (window.ResizeObserver) new ResizeObserver(() => {
    bereit = false;
    if (!host.clientHeight) return;
    els.forEach((c, ci) => { c.scrollTop = idx[ci] * H; });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      els.forEach((c, ci) => { c.scrollTop = idx[ci] * H; }); bereit = true; }));
  }).observe(host);
  const start = o.key && last[o.key] !== undefined ? last[o.key] : o.start;
  api.set(start === undefined ? null : start);
  return api;
}

// ---------- Fotos ----------
function bildLaden(file){
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const zeichne = (max, q) => {
        const sc = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        return c.toDataURL("image/jpeg", q);
      };
      // 1800 px: Naehrwerttabellen muessen lesbar bleiben (0,5 vs 6,5).
      const voll = zeichne(1800, 0.86), thumb = zeichne(200, 0.7);
      URL.revokeObjectURL(url);
      res({ b64: voll.split(",")[1], mime: "image/jpeg", thumb });
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Bild nicht lesbar")); };
    img.src = url;
  });
}
function fotoSammler(host){
  host.innerHTML = `<div class="grid g2" style="margin-top:12px">
      <button class="k" type="button" data-a="cam">📷 Kamera</button>
      <button class="k" type="button" data-a="gal">🖼 Galerie</button></div>
    <input type="file" accept="image/*" capture="environment" hidden data-i="cam">
    <input type="file" accept="image/*" multiple hidden data-i="gal">
    <div class="thumbs"></div>`;
  let fotos = [];
  const th = host.querySelector(".thumbs");
  const zeig = () => {
    th.innerHTML = fotos.map((f, i) =>
      `<div class="thumb"><img src="${f.thumb}" alt=""><button type="button" data-i="${i}" aria-label="Foto entfernen">×</button></div>`).join("");
    th.querySelectorAll("button").forEach(b => b.onclick = () => { fotos.splice(+b.dataset.i, 1); zeig(); });
  };
  host.querySelectorAll("button[data-a]").forEach(b =>
    b.onclick = () => host.querySelector(`input[data-i=${b.dataset.a}]`).click());
  host.querySelectorAll("input[type=file]").forEach(inp => inp.onchange = async () => {
    for (const f of inp.files){ try { fotos.push(await bildLaden(f)); } catch(e){ toast("Foto nicht lesbar"); } }
    inp.value = ""; zeig();
  });
  return { get: () => fotos, reset(){ fotos = []; zeig(); } };
}

// ---------- Sprachnachricht ----------
function blobB64(blob){
  // Ohne onerror hing ein unlesbarer Teil ewig und blockierte die ganze Warteschlange (20.10., v60)
  return new Promise((res, rej) => { const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1]);
    r.onerror = () => rej({ retryable: false, reason: "Datei nicht lesbar – neu wählen" });
    r.readAsDataURL(blob); });
}
function recorder(host){
  host.innerHTML = `<button class="k rec-btn" type="button" style="width:100%;flex-direction:row;gap:8px">🎙 Sprachnachricht aufnehmen</button>
    <div class="rec-out" hidden><audio controls preload="metadata"></audio>
      <button class="chip" type="button">verwerfen</button></div>`;
  const btn = host.querySelector(".rec-btn"), out = host.querySelector(".rec-out"),
        au = host.querySelector("audio"), del = out.querySelector("button");
  const geht = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  const grundtext = "🎙 Sprachnachricht aufnehmen";
  if (!geht){ btn.disabled = true; btn.textContent = "Sprachnachricht hier nicht verfügbar"; }
  let mr = null, stream = null, chunks = [], t0 = 0, uhr = 0, erg = null;
  const typ = () => {
    for (const m of ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"])
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
    return "";
  };
  btn.onclick = async () => {
    if (mr && mr.state === "recording"){ mr.stop(); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch(e){ toast("Mikrofon nicht freigegeben"); return; }
    const m = typ();
    mr = m ? new MediaRecorder(stream, { mimeType: m }) : new MediaRecorder(stream);
    chunks = [];
    mr.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    mr.onstop = async () => {
      clearInterval(uhr); stream.getTracks().forEach(t => t.stop());
      const mime = (mr.mimeType || m || "audio/mp4").split(";")[0];
      const blob = new Blob(chunks, { type: mime });
      const sek = Math.round((Date.now() - t0) / 1000);
      erg = { b64: await blobB64(blob), mime, sek };
      au.src = URL.createObjectURL(blob); out.hidden = false;
      btn.classList.remove("lauft"); btn.textContent = `🎙 neu aufnehmen (${mmss(sek)} vorhanden)`;
    };
    mr.start(1000); t0 = Date.now(); btn.classList.add("lauft");
    const tick = () => btn.textContent = `■ Stopp · ${mmss((Date.now() - t0) / 1000)}`;
    tick(); uhr = setInterval(tick, 250);
  };
  const reset = () => { erg = null; out.hidden = true; au.removeAttribute("src"); btn.textContent = grundtext; };
  del.onclick = reset;
  return { get: () => (mr && mr.state === "recording") ? "laeuft" : erg, reset };
}
const audioEndung = mime => mime.includes("mp4") || mime.includes("aac") ? "m4a"
                          : mime.includes("ogg") ? "ogg" : "webm";

// ---------- Diktat ueber Groq (v87) ----------
// Wie recorder(), aber das Audio geht direkt an Groq Whisper und der Text wird an das Feld angehaengt.
// Schluessel nur im localStorage dieses Geraets (GK), nie im Repo. Rueckfall (kein Schluessel, offline,
// Fehler): Audio bleibt wie eine Sprachnachricht und geht mit dem Eintrag hoch, sync.py schreibt es ab.
// Groq-Kontingent teilt sich mit der Vorlesungs-Action: Aufnahme hoechstens 2 min.
const GK = "ernaehrung.groq.v1", GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions",
      DIKTAT_MAX_S = 120;
async function groqText(blob, mime){
  const key = ls.raw(GK); if (!key) throw new Error("kein Groq-Schlüssel");
  for (const model of ["whisper-large-v3-turbo", "whisper-large-v3"]){
    const fd = new FormData();
    fd.append("file", blob, "diktat." + audioEndung(mime));
    fd.append("model", model); fd.append("language", "de"); fd.append("response_format", "json");
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 30000);
    let r;
    try { r = await fetch(GROQ_URL, { method: "POST", headers: { Authorization: "Bearer " + key }, body: fd, signal: ac.signal }); }
    finally { clearTimeout(t); }
    if (r.status === 429 && model === "whisper-large-v3-turbo") continue;   // eigenes Kontingent fuer v3
    if (!r.ok) throw new Error("Groq HTTP " + r.status);
    const j = await r.json();
    return String(j.text || "").trim();
  }
}
function diktat(host, feld){
  const grundtext = "🎙 Diktieren";
  host.innerHTML = `<button class="k rec-btn" type="button" style="width:100%;flex-direction:row;gap:8px">${grundtext}</button>
    <div class="rec-out" hidden><audio controls preload="metadata"></audio>
      <button class="chip" type="button">verwerfen</button></div>`;
  const btn = host.querySelector(".rec-btn"), out = host.querySelector(".rec-out"),
        au = host.querySelector("audio"), del = out.querySelector("button");
  const geht = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  if (!geht){ btn.disabled = true; btn.textContent = "Diktat hier nicht verfügbar"; }
  let mr = null, stream = null, chunks = [], t0 = 0, uhr = 0, erg = null, schreibt = false;
  const typ = () => {
    for (const m of ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"])
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
    return "";
  };
  btn.onclick = async () => {
    if (schreibt) return;
    if (mr && mr.state === "recording"){ mr.stop(); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch(e){ toast("Mikrofon nicht freigegeben"); return; }
    const m = typ();
    mr = m ? new MediaRecorder(stream, { mimeType: m }) : new MediaRecorder(stream);
    chunks = [];
    mr.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    mr.onstop = async () => {
      clearInterval(uhr); stream.getTracks().forEach(t => t.stop());
      btn.classList.remove("lauft");
      const mime = (mr.mimeType || m || "audio/mp4").split(";")[0];
      const blob = new Blob(chunks, { type: mime });
      const sek = Math.round((Date.now() - t0) / 1000);
      schreibt = true; btn.textContent = "… schreibe ab";
      try {
        const text = await groqText(blob, mime);
        if (text){ feld.value = feld.value.trim() ? feld.value.trim() + " " + text : text;
                   feld.dispatchEvent(new Event("input")); }
        else toast("nichts verstanden");
        btn.textContent = "🎙 weiter diktieren";
      } catch(e){
        // Rueckfall: wie Sprachnachricht behalten (eine Aufnahme, die neueste gewinnt)
        erg = { b64: await blobB64(blob), mime, sek };
        au.src = URL.createObjectURL(blob); out.hidden = false;
        btn.textContent = `🎙 neu aufnehmen (${mmss(sek)} als Sprachnachricht)`;
        toast("Diktat ging nicht (" + (e.name === "AbortError" ? "Zeitlimit" : e.message) + ") – wird als Sprachnachricht gespeichert");
      } finally { schreibt = false; }
    };
    mr.start(1000); t0 = Date.now(); btn.classList.add("lauft");
    const tick = () => {
      const s = (Date.now() - t0) / 1000;
      if (s >= DIKTAT_MAX_S && mr.state === "recording"){ mr.stop(); return; }
      btn.textContent = `■ Stopp · ${mmss(s)}`;
    };
    tick(); uhr = setInterval(tick, 250);
  };
  const reset = () => { erg = null; out.hidden = true; au.removeAttribute("src"); btn.textContent = grundtext; };
  del.onclick = reset;
  return { get: () => (schreibt || (mr && mr.state === "recording")) ? "laeuft" : erg, reset };
}

// ---------- Zifferntastatur (v81) ----------
// Blatt mit Zahlenfeld; Komma oder Punkt, leer = "leer"-Wert der Walze (null). cb(undefined) = abgebrochen.
function zahlEingabe(o, cb){
  const b = document.createElement("div"); b.className = "kc-sheet";
  const start = o.wert === null || o.wert === undefined ? "" : String(o.wert).replace(".", ",");
  b.innerHTML = `<div class="card"><h2>${esc(o.titel || "Wert eintippen")}</h2>
    <div class="ze-feld"><input type="text" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${esc(start)}"
      aria-label="Zahl"><span>${esc(o.einheit || "")}</span></div>
    ${o.leer ? `<p class="hint">Leer lassen = ${esc(o.leer)}</p>` : ""}
    <button class="go" data-ok type="button">übernehmen</button><button class="go sek" data-zu type="button">abbrechen</button></div>`;
  document.body.appendChild(b);
  const inp = b.querySelector("input");
  inp.focus(); inp.select();
  const fertig = v => { b.remove(); cb(v); };
  const lesen = () => {
    const t = inp.value.trim().replace(",", ".");
    if (!t) return o.leer ? null : undefined;
    const v = parseFloat(t); if (!isFinite(v)) return undefined;
    const f = Math.pow(10, o.nk || 0); return Math.round(v * f) / f;
  };
  b.addEventListener("click", ev => {
    if (ev.target === b || ev.target.closest("[data-zu]")) return fertig(undefined);
    if (ev.target.closest("[data-ok]")) fertig(lesen());
  });
  inp.addEventListener("keydown", ev => { if (ev.key === "Enter"){ ev.preventDefault(); fertig(lesen()); } });
}

// Rueckfrage als Blatt (v81): confirm() ist im Artifact-Rahmen gesperrt und auf dem iPhone haesslich
function frage(text, ja = "ja", { gefahr = false } = {}){
  return new Promise(res => {
    const b = document.createElement("div"); b.className = "kc-sheet";
    b.innerHTML = `<div class="card"><h3 style="margin-bottom:6px">${esc(text)}</h3>
      <button class="go${gefahr ? " bad" : ""}" data-ok type="button">${esc(ja)}</button>
      <button class="go sek" data-zu type="button">abbrechen</button></div>`;
    document.body.appendChild(b);
    b.addEventListener("click", ev => {
      if (ev.target === b || ev.target.closest("[data-zu]")){ b.remove(); res(false); }
      else if (ev.target.closest("[data-ok]")){ b.remove(); res(true); }
    });
  });
}

// ---------- Nachtraeglicher Zeitpunkt ----------
// Bewusst NICHT in den localStorage: ein vergessener Rueckdatier-Modus wuerde
// sonst Tage spaeter noch stille Falscheintraege erzeugen. Reload = zurueck auf jetzt.
let zeitOverride = null;            // {hhmm:"21:20", tag:"heute"|"gestern"}
function isoMit(hhmm, tag){
  const d = /^\d{4}-\d\d-\d\d$/.test(tag || "") ? new Date(tag + "T12:00:00") : new Date();
  if (tag === "gestern") d.setDate(d.getDate() - 1);
  const [h, m] = hhmm.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return isoAus(d);
}
// Eine in der Zukunft liegende Uhrzeit ist fast immer von gestern.
function tagRaten(hhmm){
  const d = new Date(), [h, m] = hhmm.split(":").map(Number);
  return (h * 60 + m) > (d.getHours() * 60 + d.getMinutes()) ? "gestern" : "heute";
}
const tagWort = t => /^\d{4}-/.test(t || "") ? `${+t.slice(8, 10)}.${+t.slice(5, 7)}.` : t;
function zeitRender(){
  const bar = $("#zeitbar"), chip = $("#zeitChip"), lab = $("#zeitLab");
  if (zeitOverride){
    const wd = ["So","Mo","Di","Mi","Do","Fr","Sa"][new Date(isoMit(zeitOverride.hhmm, zeitOverride.tag)).getDay()];
    bar.classList.add("aktiv");
    chip.textContent = `🕒 ${wd} ${zeitOverride.hhmm}`;
    lab.textContent = `Einträge werden auf ${zeitOverride.tag} ${zeitOverride.hhmm} datiert`;
  } else {
    bar.classList.remove("aktiv");
    chip.textContent = "🕒 jetzt"; lab.textContent = "Zeitpunkt = jetzt";
  }
  $$("#zeitEdit .chip[data-tag]").forEach(b =>
    b.setAttribute("aria-pressed", String(!!zeitOverride && b.dataset.tag === zeitOverride.tag)));
}
$("#zeitChip").onclick = () => $("#zeitEdit").classList.toggle("on");
$("#zeitInput").onchange = () => {
  const v = $("#zeitInput").value;
  zeitOverride = v ? { hhmm: v, tag: zeitOverride ? zeitOverride.tag : tagRaten(v) } : null;
  zeitRender();
};
$("#zeitHeute").onclick   = () => { if ($("#zeitInput").value){ zeitOverride = { hhmm: $("#zeitInput").value, tag: "heute" }; zeitRender(); } };
$("#zeitGestern").onclick = () => { if ($("#zeitInput").value){ zeitOverride = { hhmm: $("#zeitInput").value, tag: "gestern" }; zeitRender(); } };
$("#zeitReset").onclick   = () => { zeitOverride = null; $("#zeitInput").value = ""; $("#zeitEdit").classList.remove("on"); zeitRender(); };

// ---------- Warteschlange ----------
// Ein Eintrag = ein JSON im Repo. Fotos und Audio sind eigene Uploads, die ueber
// `parent` am Eintrag haengen und VOR ihm hochgeladen werden.
async function eintragen(payload, { medien = [], ts: tsFix = null, ordner = "essen", quiet = false, sammeln = true } = {}){
  const id = newId(), jetzt = nowIso();
  const ts = tsFix || (zeitOverride ? isoMit(zeitOverride.hhmm, zeitOverride.tag) : jetzt);
  const zeitFelder = zeitOverride && !tsFix ? { geloggt_um: jetzt, zeit_nachgetragen: true } : {};
  const day = ts.slice(0, 10);
  const neu = [], fotos = [];
  let audio = null;
  for (const [n, m] of medien.entries()){
    const mid = newId() + n;
    const istAudio = m.mime.startsWith("audio/");
    const path = istAudio ? `audio/${day}-${id}.${audioEndung(m.mime)}`
                          : `fotos/${ordner}/${day}-${id}-${n}.jpg`;
    await idb.put(mid, { b64: m.b64, mime: m.mime });
    neu.push({ id: mid, ts, logged: jetzt, kind: "bin", parent: id, path, mime: m.mime,
               thumb: m.thumb || null, sek: m.sek || null, sent: false, error: null });
    if (istAudio){ audio = path; } else fotos.push(path);
    if (m.feld) m.feld(path);
  }
  const p = { id, ts, ...zeitFelder, ...payload };
  // sammeln=false: die Pfade stehen schon an Ort und Stelle (Zutatenfotos beim Kochen)
  if (sammeln && fotos.length) p.fotos = fotos;
  if (audio) p.audio = audio;
  neu.push({ id, ts, logged: jetzt, kind: "json", path: `eintraege/${day}/${ts.slice(11,19).replace(/:/g,"")}-${id}.json`,
             payload: p, sent: false, error: null });
  queue.push(...neu);
  if (!saveQ()) toast("Speicher voll – bitte synchronisieren");
  if (typeof tsMerke === "function") tsMerke(p);   // Live-Tagesstand (tagesstand.js, v71)
  render(); flush();
  if (!quiet) toast(zeitOverride && !tsFix ? `eingetragen – ${tagWort(zeitOverride.tag)} ${zeitOverride.hhmm}` : "eingetragen");
  return p;
}

async function inhalt(e){
  if (e.body) return e.body;                                    // Alt-Eintraege bis v25
  if (e.kind === "bin"){
    const b = await idb.get(e.id);
    if (!b) throw { retryable: false, reason: "Datei nicht mehr auf dem Gerät" };
    if (b.buf) return blobB64(new Blob([b.buf]));                // Vorlesungsteile (v62)
    if (b.blob) return blobB64(b.blob);                          // Vorlesungsteile (v58-v61)
    return b.b64;
  }
  return b64(JSON.stringify(e.payload, null, 2));
}
async function pushOne(e){
  const token = ls.raw(TK);
  if (!token) throw { retryable: false, reason: "kein Token" };
  // Zeitlimit: iOS friert die Seite beim Sperren ein, ein offener PUT darf flush nicht blockieren (v60)
  const ab = new AbortController(), uhr = setTimeout(() => ab.abort(), 120000);
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${OWNER}/${e.repo || REPO}/contents/${e.path}`,
      { method: "PUT", signal: ab.signal,
        headers: { "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
                   "Content-Type": "application/json" },
        body: JSON.stringify({ message: `log ${e.payload?.type || e.label || e.kind} ${e.ts}`,
                               content: await inhalt(e) }) });
  } catch(err){
    if (err.reason) throw err;
    throw { retryable: true, reason: err.name === "AbortError" ? "Zeitüberschreitung" : "Netzfehler (App offen lassen)" };
  } finally { clearTimeout(uhr); }
  if (r.status === 201 || r.status === 200) return true;
  let detail = "";
  try { const j = await r.json(); detail = j.message ? ` – ${j.message}` : ""; } catch(_){}
  if (r.status === 422 && /sha|exists/i.test(detail)) return true;   // schon vorhanden
  const hinweis = r.status === 404 ? " (Repo nicht gefunden – Token für falsches Repo?)"
                : r.status === 403 ? " (keine Schreibrechte – Contents: Read and write?)"
                : r.status === 401 ? " (Token ungültig)" : "";
  throw { retryable: r.status >= 500 || r.status === 429, reason: `HTTP ${r.status}${hinweis}${detail}` };
}
// ---------- Cloud-Abgleich (v79) ----------
// feedback/<name> schreibt der PC (Sync), feedback/cloud/<name> die GitHub Action (scripts/cloud_abgleich.py,
// bei jedem Eintrag + Knopf). Die App nimmt die neuere Fassung nach "stand"; fehlt eine, die andere.
async function holeFeedback(name){
  const token = ls.raw(TK); if (!token || !navigator.onLine) return null;
  const h = { "Authorization": "Bearer " + token, "Accept": "application/vnd.github.raw+json" };
  const hol = p => fetch(`https://api.github.com/repos/${OWNER}/${REPO}/contents/${p}?t=${Date.now()}`,
      { headers: h, cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
  const [pc, cloud] = await Promise.all([hol("feedback/" + name), hol("feedback/cloud/" + name)]);
  if (!pc || !cloud) return cloud || pc;
  return (cloud.stand || "") >= (pc.stand || "") ? cloud : pc;
}
// Knopf "aktualisieren": trigger/knopf.json neu schreiben -> Push startet den Workflow "abgleich".
async function abgleichAnstossen(){
  const token = ls.raw(TK); if (!token || !navigator.onLine){ toast("Offline – später nochmal"); return false; }
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/contents/trigger/knopf.json`;
  const h = { "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json" };
  try {
    const alt = await fetch(url + `?t=${Date.now()}`, { headers: h, cache: "no-store" });
    const sha = alt.ok ? (await alt.json()).sha : undefined;
    const r = await fetch(url, { method: "PUT", headers: { ...h, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Knopf: aktualisieren", content: b64(JSON.stringify({ ts: nowIso() })), sha }) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return true;
  } catch(e){ toast("Abgleich nicht gestartet: " + e.message); return false; }
}

let flushing = false;
async function flush(){
  if (flushing || !navigator.onLine || !ls.raw(TK)){ renderSync(); return; }
  flushing = true;
  // Was waehrend des Sendens dazukommt (mehrere Eintraege auf einen Tipp), geht im selben
  // Durchlauf mit -- vorher blieb es bis zum naechsten Eintrag liegen (v43).
  const versucht = new Set();
  try {
    let offen, stopp = false;
    while (!stopp && (offen = queue.filter(x => !x.sent && !versucht.has(x.id))).length){
      for (const e of offen){
        versucht.add(e.id);
        // Der Vorlesungsauftrag loest die Action aus, also erst, wenn alle Teile oben sind
        if (e.warteAufTeile && queue.some(m => m.parent === e.id && !m.sent)) continue;
        try { await pushOne(e); e.sent = true; e.error = null; if (e.body) e.body = null; }
        catch(err){ e.error = err.reason || err.message || "Fehler"; if (err.reason === "kein Token"){ stopp = true; break; } }
        saveQ(); render();
      }
    }
  } finally { flushing = false; renderSync(); }
}
// Gesendetes aufraeumen: Queue-Eintraege nach 3 Tagen, Mediendateien nach 2.
async function aufraeumen(){
  const grenze = t => Date.now() - t * 864e5;
  const alt = e => new Date(e.logged || e.ts).getTime() < grenze(e.kind === "bin" ? 2 : 3);
  for (const e of queue.filter(e => e.sent && alt(e))) if (e.kind === "bin") await idb.del(e.id);
  queue = queue.filter(e => !(e.sent && alt(e)));
  queue.forEach(e => { if (e.sent && e.body) e.body = null; });
  saveQ();
}

