// Logger -- Anzeige "Heute" und Uebungsdaten (Running Ability). Klassisches Skript: oberste const/function sind
// fuer die spaeter geladenen Dateien sichtbar. Reihenfolge steht in index.html.
"use strict";
// ---------- Anzeige "Heute" ----------
const TYP_FARBE = { essen: "--c-essen", label: "--c-essen", kochen: "--c-essen", trinken: "--c-trinken",
  gewicht: "--c-gewicht", "ride-gewicht": "--c-gewicht", "renpho-screenshot": "--c-gewicht", klo: "--c-klo", kraft: "--c-training", tagesrueckblick: "--c-tag", fahrtplan: "--c-trinken", vorlesung: "--c-uni" };
// Hebelleitern der Running-Ability-Uebungen, 1:1 von der Gymseite (~/Sync/running-ability/gym-tag.html)
const HEBEL = {
  tib: ["Füße 1 Fußlänge vor der Wand", "1½ Fußlängen", "2 Fußlängen", "2½ Fußlängen",
        "3 Fußlängen", "3½ Fußlängen", "4 Fußlängen", "so weit es sauber geht"],
  fhl: ["nah an der Wand, kaum Dehnung", "eine halbe Fußlänge weiter", "eine Fußlänge weiter", "1½",
        "2", "2½", "3", "volle Dehnung; Endstufe: einbeinig durch die volle Dehnung, kontrolliert, schmerzfrei"],
  bent: ["Knie leicht gebeugt", "etwas tiefer", "Viertel-Kniebeuge", "etwas tiefer",
         "Drittel-Kniebeuge", "etwas tiefer", "halbe Kniebeuge", "halbe Kniebeuge, oben 1 s halten"],
  lsit: ["weit zurückgelehnt", "etwas aufrechter", "halb aufrecht", "etwas aufrechter",
         "fast aufrecht", "aufrecht, Bein knapp hoch", "aufrecht, Bein höher", "aufrecht, volle Höhe"],
  abd: ["Knie leicht gebeugt", "gestreckt", "gestreckt, etwas höher", "gestreckt, leicht hinter dem Körper",
        "dito, Becken ganz ruhig", "dito, langsam absenken (3 s)", "dito", "sauber, schmerzfrei, ohne Ausweichen"]
};
// Seit v46: kette/stufe/format/seitig/hebel/info wie in data/uebungen.json; dosis als Anzeigetext,
// ziel = Wdh. in 3 min (Rebuild), clip = Videoschleife aus dem Daten-Repo (clips/<clip>.mp4)
const UEBUNGEN = {
  pistol:{n:"Pistol Squats",e:"reps",k:1,seitig:true},
  sissy:{n:"Sissy Squats",e:"reps",k:0,kette:"knie",stufe:"rebuild",format:"3min",seitig:false,ziel:30,gewicht:false,
    dosis:"30 saubere in 3 min",clip:"sissy",info:"Frei, ohne Festhalten (so im Clip), die Tiefe begrenzt eine Erhöhung unter den Knien – so viel wie nötig. Volle Tiefe ist das Ziel von Rebuild, nicht die Voraussetzung: jede Woche etwas mehr Umfang, am Ende Knie am Boden und schmerzfrei wieder hoch."},
  nordic:{n:"Reverse Nordic",e:"reps",k:0,dosis:"2 × 10"}, nordic_echt:{n:"Nordic (echt)",s:"Hamstring Kraft",e:"reps",k:0},
  wallsit:{n:"Wall Sit",e:"sek",k:0}, band:{n:"Band-Hüfte",e:"min",k:0},
  hspu:{n:"Handstand",s:"Liegestütze",e:"reps",k:1}, oahang:{n:"Einarm-Hang",e:"sek",k:1,seitig:true},
  planche:{n:"Tuck Planche",s:"Liegestütze",e:"gemacht",k:1},
  frontlever:{n:"Tuck Front Lever",s:"Klimmzüge",e:"gemacht",k:1},
  huefthold:{n:"Hüft-Hold",s:"Fensterbrett",e:"sek",k:0},
  petersen:{n:"Petersen Step-Up",e:"reps",k:0,kette:"knie",stufe:"rebuild",format:"3min",seitig:true,ziel:30,
    dosis:"30 in 3 min je Bein",clip:"pet",info:"Arbeitsbein auf der Stufe, die Ferse hebt sich, das Knie geht weit nach vorn, über den zweiten Zeh, nicht nach innen. Start ohne Gewicht auf der Treppenstufe, später Kurzhanteln."},
  hack:{n:"Hack Squat",e:"reps",k:0,kette:"knie",stufe:"rebuild",format:"3min",seitig:false,ziel:30,
    dosis:"30 in 3 min (jede Minute 10)",clip:"hack",info:"Fersen heben sich beim Absenken, voller Bewegungsumfang, Oberkörper aufrecht, Gewicht hinter den Beinen. Erst ohne Gewicht, dann Kurzhanteln hinter dem Körper."},
  curl:{n:"Beinbeuger einbeinig",e:"reps",k:0,kette:"hamstring",stufe:"rebuild",format:"3min",seitig:true,ziel:45,
    dosis:"45 in 3 min je Bein, dann 5 Wdh. mit 5 s Absenken",clip:"curl",info:"Nur, wenn die Hamstring-Einstufung bestanden ist: Maschine im Gym oder Fußmanschette zu Hause."},
  tib:{n:"Wand-Tibialis",e:"reps",k:0,kette:"schienbein",stufe:"unlock",format:"saetze",seitig:false,hebel:HEBEL.tib,
    dosis:"2 × 25",clip:"tib",info:"Rücken an der Wand, Füße vor dir. Oberschenkel anspannen, damit nur das Schienbein arbeitet. Vorfuß so hoch wie möglich ziehen, kontrolliert absenken, nicht fallen lassen. Je weiter die Füße von der Wand weg sind, desto schwerer."},
  fhl:{n:"FHL Calf Raise",e:"reps",k:0,kette:"wade_gestreckt",stufe:"unlock",format:"saetze",seitig:false,hebel:HEBEL.fhl,
    dosis:"2 × 25",clip:"fhl",info:"Hände an die Wand, schräg angelehnt, Füße hinter dir. Wadenheben aus der Dehnung, Beine bleiben gestreckt. Je weiter die Füße hinten stehen, desto tiefer die Dehnung."},
  bent:{n:"Bent-Leg Calf Raise",e:"reps",k:0,kette:"wade_gebeugt",stufe:"unlock",format:"saetze",seitig:false,hebel:HEBEL.bent,
    dosis:"2 × 25, beidbeinig",clip:"bent",info:"Wadenheben mit gebeugten Knien: Knie und Schulter bilden eine Linie, die Knie strecken sich beim Hochgehen nicht. Soleus und Achillessehne. Mehr Kniebeuge = schwerer."},
  lsit:{n:"L-Sit Reps",s:"Hüftbeuger",e:"reps",k:0,kette:"huefte_vorn",stufe:"unlock",format:"saetze",seitig:true,hebel:HEBEL.lsit,
    dosis:"2 × 10 je Bein, oben 5 s halten",clip:"lsit",info:"Sitzen, Hände hinter dem Körper, ein Bein gestreckt anheben. Zurückgelehnt leicht, aufrecht schwer. Gehört mit dem Abductor Raise zur IT-Band-Kette (TFL)."},
  kick:{n:"Kickback",s:"Hüfte hinten",e:"reps",k:0,kette:"huefte_hinten",stufe:"unlock",format:"saetze",seitig:true,
    dosis:"2 × 10 je Bein, oben 5 s halten",clip:"kick",info:"Vierfüßlerstand, ein Bein gestreckt nach hinten oben, ohne ins Hohlkreuz zu fallen."},
  abd:{n:"Abductor Raise",e:"reps",k:0,kette:"huefte_aussen",stufe:"unlock",format:"saetze",seitig:true,hebel:HEBEL.abd,
    dosis:"2 × 10 je Seite, oben 5 s halten",clip:"abd",info:"Seitlage, oberes Bein heben und oben halten. Becken nicht nach hinten kippen, Fuß parallel zum Boden, Zehen nicht nach oben drehen. Kern gegen das Iliotibialband."},
  add:{n:"Adductor Raise",e:"reps",k:0,kette:"huefte_innen",stufe:"unlock",format:"saetze",seitig:true,
    dosis:"2 × 10 je Seite, oben 5 s halten",clip:"add",info:"Seitlage, oberes Bein vorn aufgestellt. Das untere Bein gestreckt anheben und halten."},
  pulse:{n:"Knee Bend Pulse",s:"Knie Beweglichkeit",e:"reps",k:0,kette:"knie_mob",art:"mobility",stufe:"unlock",format:"saetze",seitig:true,
    dosis:"2 × 50 je Bein, rechts zuerst",clip:"pulse",info:"Einbeinig stehen, an Türrahmen oder Stuhllehne festhalten, freies Bein locker vorn. Knie im Laufwinkel federnd beugen und strecken, ohne Pause. Knie bleibt über dem zweiten Zeh (Spiegel). Schwerer mit weniger Festhalten und mehr Tiefe."},
  elephant:{n:"Elephant Walk",s:"Hamstring-Dehnung",e:"reps",k:0,kette:"hamstring_mob",art:"mobility",stufe:"unlock",format:"saetze",seitig:true,
    dosis:"1 × 10 je Seite, 5 s halten",clip:"ele",info:"Dehnübung (RA-Mobility), keine Kraftübung. Hände auf einer Stufe, Beine gestreckt, Bauch fest; abwechselnd ein Knie beugen, auf der gestreckten Seite 5 s halten. Abends vor dem Dehnen."},
  seitstuetz:{n:"Seitstütz",s:"mit Beinheben",e:"reps",k:0,format:"saetze",seitig:true,
    dosis:"2 × 8 je Seite, oben 2 s halten",info:"Seitstütz auf dem Unterarm, oberes Bein gestreckt heben. Erst auf dem unteren Knie stützen, geht das sauber, auf den Fuß wechseln. Nicht aus Running Ability."}
};
// prehab = bewusst submaximal, feste Dosis -- zaehlt nicht als Fortschrittssignal.
// Sissy ist seit v46 Rebuild (30 in 3 min) statt fester Dosis 10 + 10.
const PREHAB = { nordic:1, nordic_echt:1, wallsit:1, band:1, seitstuetz:1 };
const STUFE_N = { einstufung: "Einstufung", unlock: "Unlock", rebuild: "Rebuild", targets: "Targets",
                  erfuellt: "erfüllt", eigen: "eigene" };
// Vorlagen wie die Reiter der Gymseite (Stand 12.10. nach Leones Korrektur): Abductor/Adductor in den
// Mo/Do-Pausen statt Di + Fr abends; v47-v60 echte Nordics, seit v61 wieder Reverse Nordic (Leone 22.10.:
// mit durchbluteten Fuessen im Training passen die Fuesse nicht unter die Couch); Elephant Walk ist Dehnung und gehoert ins Tagesprogramm.
const VORLAGEN = {
  mo: ["hspu", "oahang", "planche", "frontlever", "pistol", "petersen", "hack", "nordic",
       "tib", "fhl", "bent", "lsit", "kick", "abd", "add"],
  do: ["hspu", "oahang", "planche", "frontlever", "sissy", "nordic",
       "tib", "fhl", "bent", "lsit", "kick", "abd", "add"],
  taeglich: ["seitstuetz", "pulse", "elephant"]
};
const EINH = { reps: "Wdh.", sek: "s", min: "min" };
const kgZahl = v => String(+(+v).toFixed(2)).replace(".", ",");
const satzZusatz = s => [s.seite === "L" ? "links" : s.seite === "R" ? "rechts" : null,
  s.hebel ? "Hebel " + s.hebel : null, s.kg ? kgZahl(s.kg) + " kg" : null,
  s.dauer_s ? "in " + mmss(s.dauer_s) : null, s.schmerz ? "Schmerz" : null].filter(Boolean).join(" · ");
const satzText = s => { const z = satzZusatz(s);
  return (s.einheit === "gemacht" ? (s.detail || "gemacht") : `${zahl(s.wert)} ${EINH[s.einheit] || ""}`.trim())
         + (z ? " · " + z : ""); };

function beschreibe(p){
  const z = [], t = p.type;
  let titel = t, text = null;
  if (t === "essen" && p.rezept === "porridge"){
    titel = "Porridge";
    z.push(`${p.haferflocken_g} g Haferflocken · ${p.ahornsirup_g != null ? p.ahornsirup_g + " g Ahornsirup" : "Sirup aus dem Rezept"}`);
    if (p.milch || p.milch_g != null) z.push(`${p.milch_g != null ? p.milch_g + " g" : "3×"} ${MILCH_NAME[p.milch] || "Hafermilch"}`);
    if (p.leinsamen_g) z.push(`${p.leinsamen_g} g Leinsamen`);
  } else if (t === "essen" && p.rezept === "crepes"){
    const b = p.belag || {}, n = Object.values(b).reduce((a, x) => a + x, 0);
    titel = `Crepes · ${n} Stück`;
    const nm = { kaese: "Käse", nutella: "Nutella", marmelade: "Marmelade", kombi: "Kombi" };
    z.push(Object.entries(b).filter(([, v]) => v).map(([k, v]) => `${v}× ${nm[k]}`).join(", "));
    z.push(p.ausbeute ? `Ausbeute ${p.ausbeute} gebacken` : "Ausbeute geschätzt");
  } else if (t === "essen" && p.anteil_form){            // v75: Lasagne, Cannelloni
    titel = p.rezept ? p.rezept[0].toUpperCase() + p.rezept.slice(1) : "Blech";
    z.push(`${zahl(p.stuecke)} von ${p.teile} Stücken der Form`);
  } else if (t === "essen" && p.mensa){                   // v75: Mensa mit Speiseplan
    titel = "Mensa";
    (p.mensa.gerichte || []).forEach(g => z.push(`${g.name} (${g.mensa === "veggie" ? "Veggie 2.0" : "Hardenbergstr."})`));
    const notiz = (p.beschreibung || "").split(" – ")[1]; if (notiz) z.push(notiz);
    const nf = (p.fotos || []).length; if (nf) z.push(`${nf} Foto${nf > 1 ? "s" : ""} · Claude schätzt`);
    if (p.kcal_selbst) z.push(`${p.kcal_selbst} kcal (deine Schätzung)`);
  } else if (t === "essen" && p.supplement){
    titel = p.supplement === "kreatin" ? "Kreatin" : p.supplement === "vitamin_d3_2000ie" ? "Vitamin D3" : p.supplement;
    z.push(p.supplement === "kreatin" ? "1 Messlöffel (~5 g)" : p.supplement === "vitamin_d3_2000ie" ? "1 Tablette, 2000 IE" : (p.beschreibung || ""));
  } else if (t === "essen" && p.kopie_von){               // v81: Nochmal essen
    titel = p.titel ? `${p.titel} (nochmal)` : "Nochmal gegessen";
    z.push(`${(p.posten || []).length} Zutaten · ${Math.round((p.summe || {}).kcal || 0)} kcal`);
  } else if (t === "essen" || t === "label"){
    titel = t === "label" ? "Essen (Etikett)" : "Essen";
    text = p.beschreibung;
    const nf = (p.fotos || []).length + (p.foto ? 1 : 0);
    z.push([nf ? `${nf} Foto${nf > 1 ? "s" : ""}` : null, p.audio ? "Sprachnachricht" : null,
            `Vertrauen ${p.vertrauen}`, p.kcal_selbst ? `${p.kcal_selbst} kcal (deine)` : null].filter(Boolean).join(" · "));
  } else if (t === "korrektur"){                          // v80: eigene kcal fuer einen geschaetzten Eintrag
    titel = p.text || p.audio ? "Korrektur an Claude" : p.claude_kcal ? "kcal: Claudes Zahl" : `kcal korrigiert: ${p.kcal_selbst}`;
    if (p.text) text = p.text;
  } else if (t === "aenderung"){                          // v81: Eintrag im Tagebuch geaendert
    titel = p.geloescht ? "Eintrag gelöscht" : "Eintrag geändert";
    if (p.posten) z.push(`${p.posten.length} Zutaten · ${Math.round((p.summe || {}).kcal || 0)} kcal`);
    if (p.ts_neu) z.push(`neue Zeit: ${p.ts_neu.slice(8, 10)}.${p.ts_neu.slice(5, 7)}. ${p.ts_neu.slice(11, 16)}`);
  } else if (t === "trinken"){
    const nm = { wasser: "Wasser", kaffee: "Kaffee", tee: "Tee", sport: "Sportgetränk" };
    titel = `${p.ml} ml ${nm[p.was] || p.was}`;
    if (p.was === "sport") z.push(p.kh_unbekannt ? "KH-Menge unbekannt"
      : p.menge_g ? `${p.menge_g} g ${p.kh_quelle === "zucker" ? "Zucker" : "Pulver"} = ${zahl(p.kh)} g KH` : `${zahl(p.kh)} g KH`);
  } else if (t === "gewicht" || t === "ride-gewicht"){
    titel = `${komma(p.kg)} kg`;
    const slot = { "09": "9 Uhr", "17": "17 Uhr", "23": "23 Uhr", "aufwachen": "aufgewacht",
      "morgen": "morgens", "zwischendurch": "zwischendurch", "schlafen": "vorm Schlafen", "ride-vorher": "vor Fahrt",
      "ride-nachher": "nach Fahrt", "kraft-vorher": "vor Kraft", "kraft-nachher": "nach Kraft" }[p.slot] || p.slot || "";
    const kl = { nackt: "nackt", unterwaesche: "Unterwäsche", angezogen: "angezogen" }[p.kleidung];
    z.push([slot, kl, p.fasted ? "nüchtern" : null, p.nach_pipi ? "nach Pipi" : null,
            p.nach_stuhl ? "nach Stuhlgang" : null].filter(Boolean).join(" · "));
    z.push([{ renpho: "Renpho", bad: "Badwaage" }[p.waage] || null,
            p.bf_pct != null ? `KFA ${komma(p.bf_pct)} %` : null,
            p.referenz ? "✓ Referenzmessung" : "kein Trendwert"].filter(Boolean).join(" · "));
  } else if (t === "renpho-screenshot"){
    const nf = (p.fotos || []).length;
    titel = `Renpho-Screenshots · ${nf} Bild${nf === 1 ? "" : "er"}`;
    text = p.beschreibung;
  } else if (t === "klo"){
    const art = { pipi: "Pipi", stuhl: "Stuhl", beides: "Pipi + Stuhl" }[p.art] || p.art;
    titel = art;
    z.push([p.erfassung === "gewogen" ? `gewogen ${p.masse_g} g` +
              ({ renpho: " (Renpho)", bad: " (Badwaage)" }[p.waage] || "") : p.groesse,
            p.farbe ? `Farbe ${p.farbe}` : null,
            ({ verstopft: "verstopft / tut weh", druecken: "Drücken nötig", durchfall: "Durchfall" }[p.konsistenz] || p.konsistenz)].filter(Boolean).join(" · "));
  } else if (t === "kochen"){
    titel = `Kochen: ${p.gericht || "ohne Namen"}`;
    (p.zutaten || []).forEach(x => z.push(`${x.name || "(Foto)"} – ${zahl(x.menge)} ${x.einheit}`));
    if (p.ergab_portionen || p.davon_gegessen)
      z.push(`ergab ${p.ergab_portionen ?? "–"}, gegessen ${p.davon_gegessen ?? "–"}`);
  } else if (t === "kraft"){
    titel = `Training${p.dauer_min ? " · " + Math.round(p.dauer_min) + " min" : ""}`;
    (p.uebungen || []).forEach(u => {
      const n = UEBUNGEN[u.uebung]?.n || u.uebung;
      if (u.saetze && Array.isArray(u.saetze))
        z.push(`${n}: ${u.saetze.map(s => satzText({ ...s, einheit: s.einheit || u.einheit }) +
          (s.ausfuehrung === "unterstuetzt" ? " (unterst.)" : "")).join(" / ")}`);
      else z.push(`${n}: ${u.saetze}×${u.wert ?? ""} ${u.einheit}`);
    });
    text = p.notiz;
  } else if (t === "fahrtplan"){
    titel = `Fahrtplan ${p.km} km · ${p.stopps ? p.stopps + " Stopp" + (p.stopps > 1 ? "s" : "") : "ohne Stopp"}`;
    (p.zeilen || []).forEach(x => z.push(x));
  } else if (t === "vorlesung"){
    titel = `${p.art === "ue" ? "Übung" : "Vorlesung"} · ${p.modul}`;
    const oben = queue.filter(m => m.parent === p.id && m.sent).length;
    z.push(`${p.name || "Aufnahme"} · ${komma(p.mb, 0)} MB · Teil ${oben}/${p.teile} oben`);
  } else if (t === "notizen"){
    titel = `Notizen ${p.art === "ue" ? "Übung" : "Vorlesung"} · ${p.modul}`;
    z.push(p.link);
  } else if (t === "tagesrueckblick"){
    const d = new Date(p.datum + "T12:00:00");
    titel = `Tagesrückblick · ${["So","Mo","Di","Mi","Do","Fr","Sa"][d.getDay()]} ${p.datum.slice(8,10)}.${p.datum.slice(5,7)}.`;
    text = p.beschreibung;
    const nf = (p.fotos || []).length;
    z.push([p.audio ? "Sprachnachricht" : null, nf ? `${nf} Screenshot${nf > 1 ? "s" : ""}` : null].filter(Boolean).join(" · "));
  }
  return { titel, zeilen: z.filter(Boolean), text, farbe: TYP_FARBE[t] || "--accent" };
}

let offen = new Set();
function status(list){
  if (list.every(x => x.sent)) return ["sent", "gesendet"];
  const err = list.find(x => !x.sent && x.error && x.error !== "kein Token");
  return err ? ["err", err.error] : ["pending", "wartet"];
}
function render(){
  const heute = nowIso().slice(0, 10);
  const tops = queue.filter(e => e.kind !== "bin" && (e.logged || e.ts).slice(0, 10) === heute
                                 && !(e.label === "Foto" || e.label === "Zutatenfoto")).slice(-40).reverse();
  $("#log").innerHTML = tops.map(e => {
    const kinder = queue.filter(m => m.parent === e.id);
    const [st, lbl] = status([e, ...kinder]);
    const zeit = `<span class="e-zeit">${e.ts.slice(11, 16)}</span>`;
    if (!e.payload){                                           // Alt-Eintrag
      return `<li>${`<div class="e-kopf">${zeit}<div class="e-body"><div class="e-titel">${esc(e.label)}</div></div>
        <span class="e-st ${st}">${esc(lbl)}</span></div>`}</li>`;
    }
    const d = beschreibe(e.payload);
    const nach = e.payload.zeit_nachgetragen ? `<div class="e-zeile">nachgetragen, datiert auf ${e.ts.slice(0,10) === heute ? "heute" : "gestern"} ${e.ts.slice(11,16)}</div>` : "";
    const medien = kinder.filter(m => m.label !== "Vorlesungsteil").map(m => m.mime.startsWith("audio/")
      ? `<button class="e-audio" data-play="${m.id}">▶ Sprachnachricht ${m.sek ? mmss(m.sek) : ""}</button>`
      : m.thumb ? `<img src="${m.thumb}" data-voll="${m.id}" alt="">` : "").join("");
    const roh = offen.has(e.id) ? `<pre class="e-roh">${esc(JSON.stringify(e.payload, null, 2))}</pre>` : "";
    return `<li data-id="${e.id}"><div class="e-kopf">${zeit}<div class="e-body">
        <div class="e-titel" style="--tc:var(${d.farbe})"><i></i>${esc(d.titel)}</div>
        ${d.text ? `<div class="e-text">${esc(d.text)}</div>` : ""}
        ${d.zeilen.map(x => `<div class="e-zeile">${esc(x)}</div>`).join("")}${nach}
        ${medien ? `<div class="e-medien">${medien}</div>` : ""}
      </div><span class="e-st ${st}">${esc(lbl)}</span></div>${roh}</li>`;
  }).join("") || `<li class="leer">Noch nichts heute.</li>`;
  renderSync();
}
$("#log").addEventListener("click", async ev => {
  const play = ev.target.closest("[data-play]"), voll = ev.target.closest("[data-voll]");
  if (play){
    const b = await idb.get(play.dataset.play);
    if (!b) return toast("nicht mehr auf dem Gerät");
    new Audio(`data:${b.mime};base64,${b.b64}`).play().catch(() => toast("Wiedergabe nicht möglich"));
    return;
  }
  if (voll){
    const b = await idb.get(voll.dataset.voll);
    const src = b ? `data:${b.mime};base64,${b.b64}` : voll.src;
    const o = document.createElement("div"); o.className = "bild-voll";
    o.innerHTML = `<img src="${src}" alt="">`; o.onclick = () => o.remove(); document.body.appendChild(o);
    return;
  }
  const li = ev.target.closest("li[data-id]"); if (!li) return;
  offen.has(li.dataset.id) ? offen.delete(li.dataset.id) : offen.add(li.dataset.id);
  render();
});
function renderSync(){
  const pend = queue.filter(x => !x.sent).length;
  const err  = queue.filter(x => !x.sent && x.error && x.error !== "kein Token").length;
  const gesendet = queue.filter(x => x.sent).length;
  $("#syncTxt").textContent = !ls.raw(TK) ? "kein Token" : pend ? `${pend} offen` : gesendet ? "synchron" : "bereit";
  $("#sync .dot").className = "dot " + (err ? "err" : pend ? "pend" : gesendet ? "ok" : "");
  $("#q-info").textContent = `${queue.length} Einträge auf dem Gerät, ${pend} offen, ${err} fehlerhaft`;
  if ($("#q-info2")) $("#q-info2").textContent = $("#q-info").textContent;
}

