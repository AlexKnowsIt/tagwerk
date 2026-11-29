// Wochenkalender für „Plan vs. Ist“. Der Server validiert alles; hier nur Bedienung.
(function () {
  const el = document.getElementById("kalender");
  if (!el || !window.FullCalendar) return;
  const d = el.dataset;
  const dialog = document.getElementById("plan-dialog");
  const form = document.getElementById("plan-form");
  const feld = {
    kat: form.querySelector("#plan-kategorie"), titel: form.querySelector("#plan-titel"),
    start: form.querySelector("#plan-start"), ende: form.querySelector("#plan-ende"),
  };
  const fehler = document.getElementById("plan-fehler");
  const meldung = document.getElementById("plan-meldung");
  const loeschen = document.getElementById("plan-loeschen");
  let aktuell = null; // {event} beim Bearbeiten, {} beim Anlegen

  // Zeitzone fest auf TIME_ZONE des Servers, nicht die des Browsers. Ohne Zeitzonen-Plugin rechnet
  // FullCalendar dann mit "UTC-Coercion": Jedes Date trägt die Wanduhrzeit in TIME_ZONE als UTC.
  // Deshalb nur UTC-Methoden benutzen und Zeiten ohne Offset an den Server schicken; Django liest
  // sie in TIME_ZONE. ponytail: In der doppelten Stunde der Zeitumstellung (Okt., 02–03 Uhr) lehnt
  // der Server die mehrdeutige Zeit ab. Upgrade-Pfad: Luxon-Plugin einchecken und Offsets senden.
  const wand = (datum) => datum.toISOString().slice(0, 16); // "JJJJ-MM-TTTHH:MM" für Server und Feld
  const ausWand = (text) => new Date(text + ":00Z");
  const jetztWand = () => new Date().toLocaleString("sv-SE", { timeZone: d.zeitzone }).replace(" ", "T");
  const realistisch = document.getElementById("plan-realistisch");
  let faktoren = {};
  try { faktoren = JSON.parse(document.getElementById("plan-faktoren").textContent) || {}; } catch (e) { /* ohne Hinweis */ }
  const dauerText = (min) => (min >= 60 ? Math.floor(min / 60) + " h " + String(min % 60).padStart(2, "0") + " min" : min + " min");
  // Plan-Faktor (Buehler et al. 1994): geplante Dauer mal dein Median Ist/Plan der Kategorie-Art
  function zeigeRealistisch() {
    if (!aktuell) return;
    const start = feld.start.value && ausWand(feld.start.value);
    const ende = feld.ende.value && ausWand(feld.ende.value);
    const art = feld.kat.selectedOptions[0] && feld.kat.selectedOptions[0].dataset.art;
    const faktor = faktoren[art];
    if (!faktor || !start || !ende || ende <= start) { realistisch.hidden = true; return; }
    const geplant = Math.round((ende - start) / 60000);
    realistisch.textContent = "Realistisch: " + dauerText(Math.round(geplant * faktor)) + " (du schaffst bei dieser Art im Median " + Math.round(faktor * 100) + " % des Plans).";
    realistisch.hidden = false;
  }
  for (const f of [feld.kat, feld.start, feld.ende]) f.addEventListener("change", zeigeRealistisch);

  // Kategoriefarben im Dunkelmodus aufhellen und passende Schriftfarbe wählen (wie --kategorie-mischung im CSS)
  const dunkel = window.matchMedia("(prefers-color-scheme: dark)");
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  function farbe(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return { bg: "#888888", text: "#ffffff" };
    const c = rgb(hex).map((v) => (dunkel.matches ? Math.round(v * 0.65 + 255 * 0.35) : v));
    // Relative Leuchtdichte (WCAG); Schrift mit dem höheren Kontrast wählen
    const lin = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const l = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    const dunkleSchrift = (l + 0.05) / 0.0595 > 1.05 / (l + 0.05); // 0.0595 = Leuchtdichte von #18181f + 0.05
    return { bg: "rgb(" + c.join(",") + ")", text: dunkleSchrift ? "#18181f" : "#ffffff" };
  }
  const faerben = (e) => {
    const f = farbe(e.color);
    return Object.assign({}, e, { color: f.bg, textColor: f.text });
  };
  const schmal = () => window.innerWidth < 700;
  const kopfleiste = () => schmal()
    ? { left: "prev,next", center: "title", right: "today" }
    : { left: "prev,next today", center: "title", right: "timeGridWeek,timeGridDay" };

  const urlFuer = (vorlage, id) => vorlage.replace("/0/", "/" + id + "/");

  function zeigeMeldung(text) {
    meldung.textContent = text || "";
    meldung.hidden = !text;
  }

  async function senden(url, daten) {
    const antwort = await fetch(url, {
      method: "POST",
      headers: { "X-CSRFToken": d.csrf, "Accept": "application/json" },
      body: new URLSearchParams(daten),
      credentials: "same-origin",
    });
    let json = {};
    try { json = await antwort.json(); } catch (e) { /* keine JSON-Antwort */ }
    if (!antwort.ok) throw new Error(json.fehler || "Speichern fehlgeschlagen (" + antwort.status + ").");
    return json;
  }

  const felder = (kategorie, titel, start, ende) => ({ kategorie, titel, start, ende });

  const kalender = new FullCalendar.Calendar(el, {
    locale: "de",
    timeZone: d.zeitzone,
    now: jetztWand,
    firstDay: 1,
    initialDate: d.datum,
    initialView: schmal() ? "timeGridDay" : "timeGridWeek",
    windowResize: () => {
      kalender.changeView(schmal() ? "timeGridDay" : "timeGridWeek");
      kalender.setOption("headerToolbar", kopfleiste());
      kalender.setOption("titleFormat", schmal() ? { day: "numeric", month: "short" } : undefined);
    },
    headerToolbar: kopfleiste(),
    titleFormat: schmal() ? { day: "numeric", month: "short" } : undefined,
    buttonText: { today: "Heute", week: "Woche", day: "Tag" },
    allDaySlot: false,
    slotMinTime: "05:00:00",
    slotMaxTime: "24:00:00",
    nowIndicator: true,
    height: "auto",
    selectable: true,
    selectMirror: true,
    selectLongPressDelay: 400,
    editable: true,
    eventLongPressDelay: 400,
    eventDataTransform: faerben,
    // Erfasste Einträge (Ist) liegen blass im Hintergrund, Planblöcke deutlich davor.
    eventSources: [
      { url: d.urlIst, editable: false, display: "background" },
      { url: d.urlBloecke },
    ],
    eventSourceFailure: () => zeigeMeldung("Kalenderdaten konnten nicht geladen werden."),
    select(info) {
      aktuell = {};
      oeffne("Planblock anlegen", info.start, info.end, null);
    },
    eventClick(info) {
      if (info.event.classNames.includes("ist")) return;
      aktuell = { event: info.event };
      const p = info.event.extendedProps;
      oeffne("Planblock bearbeiten", info.event.start, info.event.end, p);
    },
    async eventDrop(info) { await verschieben(info); },
    async eventResize(info) { await verschieben(info); },
  });

  async function verschieben(info) {
    const e = info.event, p = e.extendedProps;
    zeigeMeldung("");
    try {
      await senden(urlFuer(d.urlBlock, e.id), felder(p.kategorie, p.titel, wand(e.start), wand(e.end)));
    } catch (fehlerObjekt) {
      info.revert();
      zeigeMeldung(fehlerObjekt.message);
    }
  }

  function oeffne(titel, start, ende, props) {
    document.getElementById("plan-dialog-titel").textContent = titel;
    feld.start.value = wand(start);
    feld.ende.value = wand(ende);
    if (props) {
      feld.kat.value = props.kategorie;
      feld.titel.value = props.titel || "";
    } else {
      feld.titel.value = "";
    }
    loeschen.hidden = !props;
    fehler.hidden = true;
    dialog.showModal();
    zeigeRealistisch();
    feld.kat.focus();
  }

  function schliesse() {
    dialog.close();
    kalender.unselect();
    aktuell = null;
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!aktuell) return;
    const e = aktuell.event;
    const url = e ? urlFuer(d.urlBlock, e.id) : d.urlNeu;
    try {
      await senden(url, felder(feld.kat.value, feld.titel.value, feld.start.value, feld.ende.value));
      zeigeMeldung("");
      schliesse();
      kalender.refetchEvents();
    } catch (fehlerObjekt) {
      fehler.textContent = fehlerObjekt.message;
      fehler.hidden = false;
    }
  });

  loeschen.addEventListener("click", async () => {
    if (!aktuell || !aktuell.event) return;
    if (!confirm("Planblock löschen?")) return;
    try {
      await senden(urlFuer(d.urlLoeschen, aktuell.event.id), {});
      schliesse();
      kalender.refetchEvents();
    } catch (fehlerObjekt) {
      fehler.textContent = fehlerObjekt.message;
      fehler.hidden = false;
    }
  });

  // Ohne Ziehen planen (Touch, Tastatur): nächste volle Stunde, eine Stunde lang
  const neu = document.getElementById("plan-neu");
  neu.hidden = false;
  neu.addEventListener("click", () => {
    const start = ausWand(jetztWand().slice(0, 13) + ":00");
    start.setUTCHours(start.getUTCHours() + 1);
    aktuell = {};
    oeffne("Planblock anlegen", start, new Date(start.getTime() + 3600000), null);
  });

  document.getElementById("plan-abbrechen").addEventListener("click", schliesse);
  dialog.addEventListener("cancel", () => { kalender.unselect(); aktuell = null; });

  dunkel.addEventListener("change", () => kalender.refetchEvents());
  kalender.render();
})();
