/* cartovox.org — the free fantasy calendar maker (/calendar-maker/).
   Date arithmetic lives in js/calendar-core.js. The optional Worldbuilding
   Kit stores a snapshot locally when the visitor requests it. */
(() => {
  "use strict";
  const C = window.CalendarCore;
  const app = document.getElementById("cal-app");
  if (!app || !C) return;

  /* Five invented calendars to start from. tools/test-calendar-maker.mjs
     reads this block, so keep it plain data. */
  const EXAMPLES = [
    {
      name: "The Ysseren Almanac",
      era: { name: "Age of the Third Bell", abbr: "3B", offset: 0 },
      present: 1043, epochWeekday: 0, yearLength: 365,
      months: [
        { name: "Ylwen", days: 28 }, { name: "Morrah", days: 28 }, { name: "Siel", days: 28 },
        { name: "Tavanne", days: 28 }, { name: "Oriel", days: 28 }, { name: "Quessa", days: 28 },
        { name: "Star’s Grace", days: 0, week: false },
        { name: "Hollin", days: 28 }, { name: "Veyra", days: 28 }, { name: "Ashka", days: 28 },
        { name: "Lunet", days: 28 }, { name: "Corrow", days: 28 }, { name: "Imbre", days: 28 },
        { name: "Fennah", days: 28 }, { name: "Turning Day", days: 1, week: false },
      ],
      week: ["Lumen", "Brightwake", "Thornday", "Wending", "Hearthday", "Veilday", "Stillday"],
      leaps: [{ every: 4, month: 6, days: 1 }, { every: 128, month: 6, days: -1 }],
      moons: [
        { name: "Ilse", period: 27.3, phase: 0, colour: "silver" },
        { name: "Morrow", period: 9, phase: 2, colour: "blue" },
        { name: "The Pale Wanderer", period: 112, phase: 40, colour: "rose" },
      ],
      events: [
        { name: "Seedtime", kind: "season", month: 1, day: 8 },
        { name: "Highsummer", kind: "season", month: 5, day: 14 },
        { name: "Leaffall", kind: "season", month: 8, day: 20 },
        { name: "Frostdeep", kind: "season", month: 11, day: 26 },
        { name: "Bell-ringing", kind: "festival", month: 2, day: 21, length: 1 },
        { name: "Grace Night", kind: "festival", month: 6, day: 1, length: 1 },
        { name: "Night of Three Moons", kind: "festival", month: 7, day: 7, length: 1 },
        { name: "Lantern Walk", kind: "festival", month: 13, day: 28, length: 2 },
      ],
    },
    {
      name: "The Saltmarch Reckoning",
      era: { name: "Reckoning of the Drowned Crown", abbr: "DC", offset: 1200 },
      present: 1243, epochWeekday: 0, yearLength: 365,
      months: [
        { name: "Thawmere", days: 30 }, { name: "Gullwind", days: 30 }, { name: "Brinewake", days: 30 },
        { name: "Kelptide", days: 30 }, { name: "Highsalt", days: 30 }, { name: "Sunmere", days: 30 },
        { name: "Lanternnights", days: 5, week: false },
        { name: "Ambertide", days: 30 }, { name: "Netmend", days: 30 }, { name: "Galeturn", days: 30 },
        { name: "Foghollow", days: 30 }, { name: "Icewrack", days: 30 }, { name: "Longdark", days: 30 },
      ],
      week: ["Anchorday", "Tarday", "Sailday", "Kelpday", "Lampday", "Restday"],
      leaps: [{ every: 4, month: 6, days: 1 }],
      moons: [{ name: "The Lantern", period: 29.5, phase: 3, colour: "silver" }],
      events: [
        { name: "Thaw", kind: "season", month: 0, day: 1 },
        { name: "High Sun", kind: "season", month: 4, day: 15 },
        { name: "Gale Season", kind: "season", month: 7, day: 20 },
        { name: "The Long Dark", kind: "season", month: 10, day: 25 },
        { name: "Netblessing", kind: "festival", month: 1, day: 12, length: 1 },
        { name: "Feast of Lamps", kind: "festival", month: 6, day: 1, length: 5 },
        { name: "The Leap Lamp", kind: "festival", month: 6, day: 6, length: 1 },
        { name: "Crown-Drowning Day", kind: "festival", month: 9, day: 3, length: 1 },
        { name: "Last Light", kind: "festival", month: 12, day: 30, length: 1 },
      ],
    },
    {
      name: "The Hearthcount of Kaz Durrem",
      era: { name: "The Hearthcount", abbr: "HC", offset: 0 },
      present: 3112, epochWeekday: 3, yearLength: 364,
      months: [
        { name: "Firstcoal", days: 36 }, { name: "Deepvein", days: 36 }, { name: "Anvilmoot", days: 36 },
        { name: "Ironbloom", days: 36 }, { name: "Slagwane", days: 36 }, { name: "Midforge", days: 36 },
        { name: "Quenchtide", days: 36 }, { name: "Coldseam", days: 36 }, { name: "Ashfall", days: 36 },
        { name: "Hearthsleep", days: 36 }, { name: "Forgerest", days: 4, week: false },
      ],
      week: ["Stoneday", "Pickday", "Bellowsday", "Oreday", "Brassday", "Hammerday", "Kindleday", "Sleepday"],
      leaps: [{ every: 3, month: 10, days: 1 }, { every: 60, month: 10, days: -1 }],
      moons: [
        { name: "Ember", period: 17.25, phase: 0, colour: "rose" },
        { name: "The Grey Wanderer", period: 41.6, phase: 10, colour: "silver" },
      ],
      events: [
        { name: "Thaw Above", kind: "season", month: 1, day: 1 },
        { name: "Sun Above", kind: "season", month: 4, day: 1 },
        { name: "Leaf-fall Above", kind: "season", month: 6, day: 19 },
        { name: "Snow Above", kind: "season", month: 8, day: 10 },
        { name: "Lighting of the Great Hearth", kind: "festival", month: 0, day: 1, length: 1 },
        { name: "Moot of Anvils", kind: "festival", month: 2, day: 18, length: 3 },
        { name: "Quenching of Blades", kind: "festival", month: 6, day: 9, length: 1 },
        { name: "Days of Rest", kind: "festival", month: 10, day: 1, length: 4 },
        { name: "The Long Rest", kind: "festival", month: 10, day: 5, length: 1 },
      ],
    },
    {
      name: "The Coral Cycle", theme: "Tidepool", present: 87, yearLength: 300,
      era: { name: "After Landfall", abbr: "AL" },
      months: ["Sea Glass","Blue Shoal","Shellwake","Bright Reef","Long Sail","Storm Eye","Red Kelp","Deep Current","Pearl","Home Tide"].map(name => ({ name, days: 30 })),
      week: ["Spring", "Spray", "Crest", "Ebb", "Still"],
      moons: [{ name: "Mother of Tides", period: 15, phase: 2, colour: "jade" }],
      events: [
        { name: "The returning sails", kind: "festival", month: 0, day: 6, length: 3 },
        { name: "Trade winds", kind: "season", month: 0, day: 1 },
        { name: "Storm season", kind: "season", month: 5, day: 1 },
        { name: "Pearl divers’ vigil", kind: "festival", month: 8, day: 15 },
      ],
    },
    {
      name: "The Long Night", theme: "Midnight", present: 427, yearLength: 336,
      era: { name: "The Watch", abbr: "TW" },
      months: ["First Ice","Dark Water","Still Sky","Blue Hour","Dawn","Snowmelt","High Sun","White Night","Swiftwater","Last Light","Rime","Wolf Moon"].map(name => ({ name, days: 28 })),
      week: ["Flint", "Flame", "Smoke", "Ash", "Iron", "Salt", "Snow"],
      moons: [{ name: "Lantern", period: 28, colour: "copper" }, { name: "Wisp", period: 37, phase: 11, colour: "lilac" }],
      events: [
        { name: "Polar night", kind: "season", month: 0, day: 1 },
        { name: "Passing the flame", kind: "festival", month: 0, day: 14 },
        { name: "Thaw", kind: "season", month: 4, day: 1 },
        { name: "Midnight sun", kind: "season", month: 6, day: 1 },
        { name: "Frost", kind: "season", month: 10, day: 1 },
      ],
    },
  ];
  const BLANK = {
    name: "My calendar", era: { name: "", abbr: "", offset: 0 }, present: 1, epochWeekday: 0, yearLength: 360,
    months: Array.from({ length: 12 }, (_, i) => ({ name: `Month ${i + 1}`, days: 30 })),
    week: Array.from({ length: 7 }, (_, i) => `Day ${i + 1}`),
    leaps: [], moons: [{ name: "The Moon", period: 29.5, phase: 0, colour: "silver" }], events: [],
  };
  const MOON_FILL = { silver: "#eef0f3", rose: "#f1bfae", blue: "#b6d3ee", gold: "#f3d488", jade: "#98e4c6", lilac: "#d3bafa", copper: "#ee966a" };
  const COLOUR_NAMES = { silver: "Silver", rose: "Rose", blue: "Blue", gold: "Gold", jade: "Jade", lilac: "Lilac", copper: "Copper" };
  const INK = "#2b2418";

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const plural = (n, one, many = one + "s") => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  let raw = clone(C.normalise(EXAMPLES[0]));
  let cal = C.normalise(raw);
  let undo = null;
  const view = { tab: "month", year: cal.present, month: 0, everyDay: false, picked: null };

  /* ── status line ─────────────────────────────────── */
  const status = $("#cal-status");
  function say(message, canUndo = false) {
    status.replaceChildren(document.createTextNode(message + " "));
    if (canUndo && undo) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cal-link";
      b.textContent = "Undo";
      b.addEventListener("click", () => {
        const previous = undo;
        undo = null;
        setCalendar(previous, false);
        say("Restored the calendar you had before.");
      });
      status.append(b);
    }
  }

  /* ── moons as pictures ───────────────────────────── */
  // The lit part of a disc of radius r at phase f (0 new, 0.5 full): the
  // bright limb is a semicircle, the terminator half an ellipse.
  function moonPath(cx, cy, r, f) {
    const k = Math.abs(Math.cos(2 * Math.PI * f)) * r;
    const top = `${cx} ${cy - r}`, bottom = `${cx} ${cy + r}`;
    const fmt = (n) => +n.toFixed(2);
    if (f < 0.5) {
      const sweep = f < 0.25 ? 0 : 1;
      return `M${top}A${fmt(r)} ${fmt(r)} 0 0 1 ${bottom}A${fmt(k)} ${fmt(r)} 0 0 ${sweep} ${top}Z`;
    }
    const sweep = f < 0.75 ? 0 : 1;
    return `M${top}A${fmt(r)} ${fmt(r)} 0 0 0 ${bottom}A${fmt(k)} ${fmt(r)} 0 0 ${sweep} ${top}Z`;
  }
  function moonSVG(moon, f, label, size = 16) {
    const r = size / 2 - 1, c = size / 2;
    const name = label ? `role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>` : `aria-hidden="true" focusable="false">`;
    return `<svg class="moon" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" ${name}` +
      `<circle cx="${c}" cy="${c}" r="${r}" fill="${INK}"/><path d="${moonPath(c, c, r, f)}" fill="${MOON_FILL[moon.colour]}"/>` +
      `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${INK}" stroke-width="1"/></svg>`;
  }

  /* ── what a day holds ────────────────────────────── */
  function dayFacts(n, cache) {
    const date = C.fromDayNumber(cal, n);
    const moons = cal.moons.map((moon) => {
      const event = C.moonEvent(moon, n);
      const f = event ? event[0] : C.moonPhase(moon, n);
      const between = ["Waxing crescent", "Waxing gibbous", "Waning gibbous", "Waning crescent"][Math.min(3, Math.floor(f * 4))];
      return { moon, f, event: event && event[1], name: event ? event[1] : between };
    });
    return { n, date, weekday: C.weekday(cal, date), moons, festivals: C.festivalsOn(cal, n, cache) };
  }
  const weekdayName = (w) => (w < 0 ? "" : cal.week[w]);
  function dateText(date, withWeekday = true) {
    const w = C.weekday(cal, date);
    const month = cal.months[date.month];
    const core = month.days + cal.leaps.filter((r) => r.month === date.month && r.days > 0).reduce((s, r) => s + r.days, 0) === 1
      ? `${month.name}, ${C.yearLabel(cal, date.year)}`
      : `${date.day} ${month.name} ${C.yearLabel(cal, date.year)}`;
    return withWeekday && w >= 0 ? `${cal.week[w]}, ${core}` : core;
  }

  /* ── month view ──────────────────────────────────── */
  function visibleMonth() {
    // Months with no days this year (a leap month) are stepped over.
    const y = C.internal(cal, view.year);
    if (C.yearDays(cal, y) === 0) return false;
    view.month = Math.min(view.month, cal.months.length - 1);
    if (C.monthDays(cal, y, view.month) === 0) step(1);
    return true;
  }
  function step(direction) {
    for (let guard = 0; guard < cal.months.length * 3; guard++) {
      view.month += direction;
      if (view.month >= cal.months.length) { view.month = 0; view.year++; }
      if (view.month < 0) { view.month = cal.months.length - 1; view.year--; }
      if (C.monthDays(cal, C.internal(cal, view.year), view.month) > 0) return;
    }
  }

  function monthDaysList(year, month) {
    const y = C.internal(cal, year);
    const len = C.monthDays(cal, y, month);
    const first = C.toDayNumber(cal, { year, month, day: 1 });
    const cache = {};
    return Array.from({ length: len }, (_, i) => dayFacts(first + i, cache));
  }

  function cellHTML(f, seasonStarts) {
    const marks = f.moons.filter((m) => view.everyDay || m.event === "New moon" || m.event === "Full moon")
      .map((m) => moonSVG(m.moon, m.f, `${m.moon.name}: ${m.name.toLowerCase()}`)).join("");
    const items = [
      ...seasonStarts.map((s) => `<li class="ev-season">${esc(s.name)} begins</li>`),
      ...f.festivals.map((e) => `<li class="ev-fest">${esc(e.name)}</li>`),
    ].join("");
    const picked = view.picked === f.n ? " is-picked" : "";
    return `<td class="cal-day${f.festivals.length ? " has-fest" : ""}${picked}"><div class="cal-day-top"><span class="cal-dn">${f.date.day}</span>` +
      `<span class="cal-moons">${marks}</span></div>${items ? `<ul class="cal-ev">${items}</ul>` : ""}</td>`;
  }

  function seasonStartsByDay(year) {
    const map = new Map();
    for (const s of C.eventsIn(cal, year).seasons) {
      if (!map.has(s.start)) map.set(s.start, []);
      map.get(s.start).push(s.event);
    }
    return map;
  }

  function renderMonth() {
    const holder = $("#m-grid");
    $("#m-year").value = view.year;
    const select = $("#m-month");
    select.replaceChildren(...cal.months.map((m, i) => new Option(m.name, i)));
    if (!visibleMonth()) {
      holder.innerHTML = `<p class="cal-empty">This year has no days. Give a month some days in the editor.</p>`;
      return;
    }
    select.value = view.month;
    $("#m-year").value = view.year;
    const month = cal.months[view.month];
    const days = monthDaysList(view.year, view.month);
    const starts = seasonStartsByDay(view.year);
    const season = C.seasonOn(cal, days[0].n);
    $("#m-title").textContent = `${month.name} ${C.yearLabel(cal, view.year)}`;
    const leap = C.isLeap(cal, C.internal(cal, view.year));
    $("#m-sub").textContent = [
      plural(days.length, "day"),
      month.week ? "" : "outside the week",
      season ? `opens in ${season.name}` : "",
      leap ? "a leap year" : "",
      cal.era.name ? `${cal.era.name}` : "",
    ].filter(Boolean).join(" · ");
    let html;
    if (!month.week) {
      html = `<ol class="cal-strip" aria-label="${esc(month.name)}, days outside the week">` +
        days.map((f) => cellHTML(f, starts.get(f.n) || []).replace(/^<td/, "<li").replace(/<\/td>$/, "</li>")).join("") + "</ol>";
    } else {
      const cols = cal.week.length;
      const lead = days[0].weekday;
      const cells = [];
      for (let i = 0; i < lead; i++) cells.push(`<td class="cal-pad" aria-hidden="true"></td>`);
      for (const f of days) cells.push(cellHTML(f, starts.get(f.n) || []));
      while (cells.length % cols) cells.push(`<td class="cal-pad" aria-hidden="true"></td>`);
      const rows = [];
      for (let i = 0; i < cells.length; i += cols) rows.push(`<tr>${cells.slice(i, i + cols).join("")}</tr>`);
      const short = (s) => (cols > 7 ? s.slice(0, 2) : s.slice(0, 3));
      html = `<div class="cal-table-frame"><table class="cal-month cols-${Math.min(cols, 12)}"><caption class="sr-only">${esc(month.name)} ${esc(C.yearLabel(cal, view.year))}</caption>` +
        `<thead><tr>${cal.week.map((w) => `<th scope="col"><abbr title="${esc(w)}">${esc(short(w))}</abbr><span class="cal-wd-full" aria-hidden="true">${esc(w)}</span></th>`).join("")}</tr></thead>` +
        `<tbody>${rows.join("")}</tbody></table></div>`;
    }
    holder.innerHTML = html;
    // The month in words, under the grid: festivals, seasons and moon phases.
    const notes = [];
    const opening = new Map();
    for (const x of C.eventsIn(cal, view.year).festivals) {
      if (!opening.has(x.start)) opening.set(x.start, []);
      opening.get(x.start).push(x.event.name + (x.event.length > 1 ? ` (${plural(x.event.length, "day")})` : ""));
    }
    for (const f of days) {
      const bits = [
        ...(starts.get(f.n) || []).map((s) => `${s.name} begins`),
        ...(opening.get(f.n) || []),
        ...f.moons.filter((m) => m.event === "Full moon" || m.event === "New moon").map((m) => `${m.event} of ${m.moon.name}`),
      ];
      if (bits.length) notes.push(`<li><b>${esc(dateText(f.date).replace(` ${C.yearLabel(cal, view.year)}`, ""))}</b> ${esc(bits.join(" · "))}</li>`);
    }
    $("#m-notes").innerHTML = notes.length ? notes.join("") : `<li>No festivals, season changes, new or full moons this month.</li>`;
  }

  /* ── year view ───────────────────────────────────── */
  function renderYear() {
    const year = view.year;
    const y = C.internal(cal, year);
    $("#y-year").value = year;
    const total = C.yearDays(cal, y);
    $("#y-title").textContent = C.yearLabel(cal, year);
    $("#y-sub").textContent = [
      plural(total, "day"),
      C.isLeap(cal, y) ? "a leap year" : "a common year",
      cal.era.name,
    ].filter(Boolean).join(" · ");
    const starts = seasonStartsByDay(year);
    const cache = {};
    const blocks = [];
    const list = [];
    const first = cal.moons[0];
    cal.months.forEach((month, m) => {
      const len = C.monthDays(cal, y, m);
      if (!len) return;
      const start = C.toDayNumber(cal, { year, month: m, day: 1 });
      const cells = [];
      const cols = month.week ? cal.week.length : Math.min(len, 7);
      const lead = month.week ? C.weekday(cal, { year, month: m, day: 1 }) : 0;
      for (let i = 0; i < lead; i++) cells.push(`<td></td>`);
      for (let d = 1; d <= len; d++) {
        const n = start + d - 1;
        const fest = C.festivalsOn(cal, n, cache);
        const season = starts.get(n);
        const full = first && C.moonEvent(first, n);
        const cls = [fest.length ? "has-fest" : "", season ? "has-season" : "", full && full[1] === "Full moon" ? "has-full" : ""].filter(Boolean).join(" ");
        const label = [...(season || []).map((s) => `${s.name} begins`), ...fest.map((e) => e.name), full && full[1] === "Full moon" ? `Full moon of ${first.name}` : ""].filter(Boolean).join(", ");
        cells.push(`<td${cls ? ` class="${cls}"` : ""}${label ? ` title="${esc(label)}"` : ""}>${d}${label ? `<span class="sr-only"> ${esc(label)}</span>` : ""}</td>`);
      }
      while (cells.length % cols) cells.push(`<td></td>`);
      const rows = [];
      for (let i = 0; i < cells.length; i += cols) rows.push(`<tr>${cells.slice(i, i + cols).join("")}</tr>`);
      const head = month.week ? `<thead><tr>${cal.week.map((w) => `<th scope="col" abbr="${esc(w)}">${esc(w.slice(0, 1))}</th>`).join("")}</tr></thead>` : "";
      blocks.push(`<figure class="cal-mini"><figcaption><button type="button" class="cal-link" data-open-month="${m}">${esc(month.name)}</button>` +
        `${month.week ? "" : ` <span>outside the week</span>`}</figcaption><table>${head}<tbody>${rows.join("")}</tbody></table></figure>`);
    });
    for (const s of C.eventsIn(cal, year).seasons) {
      const d = C.fromDayNumber(cal, s.start);
      if (d.year === year) list.push([s.start, dateText(d), `${s.event.name} begins`]);
    }
    for (const f of C.eventsIn(cal, year).festivals) {
      const d = C.fromDayNumber(cal, f.start);
      list.push([f.start, dateText(d), f.event.name + (f.event.length > 1 ? ` (${plural(f.event.length, "day")})` : "")]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const firstDay = C.daysBefore(cal, y), lastDay = firstDay + total - 1;
    const moonLines = cal.moons.map((moon) => {
      let full = 0, nu = 0;
      for (let n = firstDay; n <= lastDay; n++) {
        const e = C.moonEvent(moon, n);
        if (e && e[1] === "Full moon") full++;
        if (e && e[1] === "New moon") nu++;
      }
      return `<li>${moonSVG(moon, 0.5, "")}<span><b>${esc(moon.name)}</b>: ${plural(full, "full moon")} and ${plural(nu, "new moon")} this year; one turn takes ${+moon.period.toFixed(2)} days.</span></li>`;
    });
    $("#y-grid").innerHTML = blocks.join("") || `<p class="cal-empty">This year has no days.</p>`;
    $("#y-list").innerHTML = list.length
      ? `<table class="cal-list"><caption class="sr-only">Seasons and festivals in ${esc(C.yearLabel(cal, year))}</caption><thead><tr><th scope="col">Date</th><th scope="col">What</th></tr></thead><tbody>` +
        list.map(([, when, what]) => `<tr><td>${esc(when)}</td><td>${esc(what)}</td></tr>`).join("") + "</tbody></table>"
      : `<p class="cal-empty">No seasons or festivals yet. Add them in the editor.</p>`;
    $("#y-moons").innerHTML = moonLines.join("");
    $("#y-moons").hidden = !moonLines.length;
  }

  /* ── converter ───────────────────────────────────── */
  function describe(date, lead) {
    const n = C.toDayNumber(cal, date);
    const f = dayFacts(n);
    const season = C.seasonOn(cal, n);
    const parts = [`<p class="cal-answer">${lead}</p><dl class="cal-facts">`];
    const row = (k, v) => parts.push(`<div><dt>${k}</dt><dd>${v}</dd></div>`);
    row("Weekday", f.weekday >= 0 ? esc(cal.week[f.weekday]) : "None: this day is outside the week");
    row("Day of the year", `${C.dayOfYear(cal, date)} of ${C.yearDays(cal, C.internal(cal, date.year))}`);
    if (season) row("Season", esc(season.name));
    if (f.festivals.length) row("Festival", esc(f.festivals.map((e) => e.name).join(", ")));
    for (const m of f.moons) row(esc(m.moon.name), `${moonSVG(m.moon, m.f, "")}<span>${esc(m.name)}, day ${Math.floor(C.mod(n + m.moon.phase, m.moon.period)) + 1} of ${+m.moon.period.toFixed(2)}</span>`);
    row("Day count", `${(n + 1).toLocaleString("en-GB")} since the first day of ${esc(C.yearLabel(cal, C.shown(cal, 1)))}`);
    parts.push("</dl>");
    view.picked = n;
    return parts.join("");
  }
  function readInt(input) {
    const v = input.value.trim();
    return /^-?\d+$/.test(v) ? Number(v) : NaN;
  }
  function convertByDay() {
    const year = readInt($("#c1-year")), d = readInt($("#c1-day"));
    const out = $("#c1-out");
    if (!Number.isFinite(year) || Math.abs(year) > C.LIMITS.year) { out.innerHTML = `<p class="cal-answer">Enter a whole year between −1,000,000 and 1,000,000.</p>`; return; }
    const total = C.yearDays(cal, C.internal(cal, year));
    const date = Number.isFinite(d) ? C.fromDayOfYear(cal, year, d) : null;
    if (!date) { out.innerHTML = `<p class="cal-answer">${esc(C.yearLabel(cal, year))} has days 1 to ${total}.</p>`; return; }
    out.innerHTML = describe(date, `Day ${d} of ${esc(C.yearLabel(cal, year))} is <b>${esc(dateText(date))}</b>.`);
  }
  function convertByDate() {
    const year = readInt($("#c2-year")), month = Number($("#c2-month").value), day = readInt($("#c2-day"));
    const out = $("#c2-out");
    if (!Number.isFinite(year) || Math.abs(year) > C.LIMITS.year) { out.innerHTML = `<p class="cal-answer">Enter a whole year between −1,000,000 and 1,000,000.</p>`; return; }
    const date = { year, month, day };
    if (!C.isValidDate(cal, date)) {
      const len = C.monthDays(cal, C.internal(cal, year), month);
      out.innerHTML = `<p class="cal-answer">${esc(cal.months[month].name)} has ${len ? `days 1 to ${len}` : "no days"} in ${esc(C.yearLabel(cal, year))}.</p>`;
      return;
    }
    const w = C.weekday(cal, date);
    out.innerHTML = describe(date, `<b>${esc(dateText(date, false))}</b> ${w >= 0 ? `is a <b>${esc(cal.week[w])}</b>` : "falls outside the week"}, day ${C.dayOfYear(cal, date)} of the year.`);
  }
  function renderConvert() {
    const sel = $("#c2-month");
    const keep = sel.value;
    sel.replaceChildren(...cal.months.map((m, i) => new Option(m.name, i)));
    sel.value = keep && Number(keep) < cal.months.length ? keep : "0";
    convertByDay();
    convertByDate();
  }

  /* ── tabs ─────────────────────────────────────────── */
  const tabs = $$('[role="tab"]', app);
  function showTab(name, focus = false) {
    view.tab = name;
    for (const t of tabs) {
      const on = t.dataset.tab === name;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $("#" + t.getAttribute("aria-controls")).hidden = !on;
      if (on && focus) t.focus();
    }
    renderView();
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => showTab(t.dataset.tab));
    t.addEventListener("keydown", (e) => {
      const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (k) { e.preventDefault(); showTab(tabs[(i + k + tabs.length) % tabs.length].dataset.tab, true); }
      if (e.key === "Home") { e.preventDefault(); showTab(tabs[0].dataset.tab, true); }
      if (e.key === "End") { e.preventDefault(); showTab(tabs[tabs.length - 1].dataset.tab, true); }
    });
  });

  function renderView() {
    try {
      if (view.tab === "month") renderMonth();
      if (view.tab === "year") renderYear();
      if (view.tab === "convert") renderConvert();
    } catch (error) {
      const panel = $(`#panel-${view.tab}`);
      panel.querySelector(".cal-out-holder").innerHTML = `<p class="cal-empty">This calendar cannot be drawn yet: ${esc(error.message)}. Check the notes beside the editor.</p>`;
    }
  }

  $("#m-prev").addEventListener("click", () => { step(-1); renderMonth(); });
  $("#m-next").addEventListener("click", () => { step(1); renderMonth(); });
  $("#m-month").addEventListener("change", (e) => { view.month = Number(e.target.value); renderMonth(); });
  $("#m-year").addEventListener("change", (e) => { const y = readInt(e.target); if (Number.isFinite(y) && Math.abs(y) <= C.LIMITS.year) view.year = y; renderMonth(); });
  $("#m-every").addEventListener("change", (e) => { view.everyDay = e.target.checked; renderMonth(); });
  $("#y-prev").addEventListener("click", () => { view.year--; renderYear(); });
  $("#y-next").addEventListener("click", () => { view.year++; renderYear(); });
  $("#y-year").addEventListener("change", (e) => { const y = readInt(e.target); if (Number.isFinite(y) && Math.abs(y) <= C.LIMITS.year) view.year = y; renderYear(); });
  $("#y-grid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-open-month]");
    if (!b) return;
    view.month = Number(b.dataset.openMonth);
    showTab("month", true);
  });
  for (const id of ["#c1-year", "#c1-day"]) $(id).addEventListener("input", convertByDay);
  for (const id of ["#c2-year", "#c2-month", "#c2-day"]) $(id).addEventListener("input", convertByDate);
  $("#c2-month").addEventListener("change", convertByDate);

  /* ── editor ──────────────────────────────────────── */
  const editor = $("#cal-editor");
  const monthOptions = (selected) => raw.months.map((m, i) => `<option value="${i}"${i === selected ? " selected" : ""}>${esc(m.name || `Month ${i + 1}`)}</option>`).join("");
  const field = (label, attrs, hint = "") => {
    const id = "f-" + attrs.match(/data-k="([^"]+)"/)[1].replace(/\W/g, "-");
    return `<div class="cal-field"><label for="${id}">${label}</label><input id="${id}" ${attrs}>${hint ? `<small>${hint}</small>` : ""}</div>`;
  };
  const rowButtons = (list, i, n, label) =>
    `<span class="cal-row-tools">` +
    (list === "months" || list === "week"
      ? `<button type="button" data-move="${list}" data-i="${i}" data-d="-1" aria-label="Move ${esc(label)} up"${i === 0 ? " disabled" : ""}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M8 13V3M4 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` +
        `<button type="button" data-move="${list}" data-i="${i}" data-d="1" aria-label="Move ${esc(label)} down"${i === n - 1 ? " disabled" : ""}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M8 3v10M4 9l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
      : "") +
    `<button type="button" data-remove="${list}" data-i="${i}" aria-label="Remove ${esc(label)}"${(list === "months" || list === "week") && n === 1 ? " disabled" : ""}>×</button></span>`;

  function yearSummary() {
    const common = cal.months.reduce((s, m) => s + m.days, 0);
    const avg = C.averageYear(cal);
    const sizes = new Set();
    for (let y = 0; y < 400 && sizes.size < 4; y++) sizes.add(C.yearDays(cal, y));
    sizes.delete(common);
    let text = `A common year has ${plural(common, "day")}`;
    if (sizes.size) text += `; other years have ${[...sizes].sort((a, b) => a - b).join(" or ")}`;
    text += `. The average year is ${+avg.toFixed(4)} days.`;
    if (cal.yearLength && cal.yearLength !== common) {
      const gap = cal.yearLength - common;
      text += gap > 0
        ? ` That is ${plural(gap, "day")} short of the ${cal.yearLength}-day year you set. <button type="button" class="cal-link" data-fill="${gap}">Add a month of ${plural(gap, "day")}</button>`
        : ` That is ${plural(-gap, "day")} more than the ${cal.yearLength}-day year you set.`;
    }
    return text;
  }

  function renderEditor(focusSelector) {
    const r = raw;
    const html = [];
    html.push(`<details class="cal-group" open><summary>Name and era</summary><div class="cal-fields">`,
      field("Calendar name", `type="text" maxlength="60" data-k="name" value="${esc(r.name)}"`),
      field("Era name", `type="text" maxlength="60" data-k="era.name" value="${esc(r.era.name)}" placeholder="Age of the Third Bell"`),
      field("Year abbreviation", `type="text" maxlength="12" data-k="era.abbr" value="${esc(r.era.abbr)}" placeholder="3B"`, "Written after the year: 1043 3B."),
      field("Year offset", `type="number" step="1" inputmode="numeric" data-k="era.offset" value="${r.era.offset}"`, "Added to every year number. With 1000 the count begins in year 1001."),
      field("Open the calendar at year", `type="number" step="1" inputmode="numeric" data-k="present" value="${r.present}"`),
      `<div class="cal-field"><label for="f-epoch">First day of year ${esc(String(1 + cal.era.offset))} is a</label><select id="f-epoch" data-k="epochWeekday">` +
        r.week.map((w, i) => `<option value="${i}"${i === r.epochWeekday ? " selected" : ""}>${esc(w || `Day ${i + 1}`)}</option>`).join("") + `</select></div>`,
      `</div></details>`);

    html.push(`<details class="cal-group" open><summary>Year and months <span class="cal-count">${plural(r.months.length, "month")}</span></summary>`,
      `<div class="cal-fields">${field("Year length in days", `type="number" min="0" step="1" inputmode="numeric" data-k="yearLength" value="${r.yearLength || ""}" placeholder="365"`, "Optional. The months decide the real length; this checks they add up.")}</div>`,
      `<p class="cal-summary" id="cal-year-summary">${yearSummary()}</p>`,
      `<ol class="cal-rows">`);
    r.months.forEach((m, i) => {
      const label = m.name || `month ${i + 1}`;
      html.push(`<li class="cal-row cal-row-month"><span class="cal-row-no" aria-hidden="true">${i + 1}</span>` +
        `<input type="text" maxlength="60" aria-label="Name of month ${i + 1}" data-list="months" data-i="${i}" data-f="name" value="${esc(m.name)}">` +
        `<input type="number" min="0" max="1000" step="1" inputmode="numeric" aria-label="Days in ${esc(label)}" data-list="months" data-i="${i}" data-f="days" value="${m.days}"><span class="cal-unit" aria-hidden="true">days</span>` +
        `<label class="cal-check"><input type="checkbox" data-list="months" data-i="${i}" data-f="week"${m.week ? " checked" : ""}> In the week</label>` +
        rowButtons("months", i, r.months.length, label) + `</li>`);
    });
    html.push(`</ol><p class="cal-hint">Untick <b>In the week</b> for festival days that stand outside the week and do not move the weekday on. A month of 0 days appears only in the leap years that give it days.</p>`,
      `<button type="button" class="btn btn-ghost btn-sm" data-add="months"${r.months.length >= C.LIMITS.months ? " disabled" : ""}>Add a month</button></details>`);

    html.push(`<details class="cal-group" open><summary>Week <span class="cal-count">${plural(r.week.length, "day")}</span></summary><ol class="cal-rows">`);
    r.week.forEach((w, i) => {
      html.push(`<li class="cal-row"><span class="cal-row-no" aria-hidden="true">${i + 1}</span><input type="text" maxlength="60" aria-label="Name of weekday ${i + 1}" data-list="week" data-i="${i}" value="${esc(w)}">` +
        rowButtons("week", i, r.week.length, w || `weekday ${i + 1}`) + `</li>`);
    });
    html.push(`</ol><button type="button" class="btn btn-ghost btn-sm" data-add="week"${r.week.length >= C.LIMITS.week ? " disabled" : ""}>Add a weekday</button></details>`);

    html.push(`<details class="cal-group" open><summary>Leap years <span class="cal-count">${plural(r.leaps.length, "rule")}</span></summary><ol class="cal-rows">`);
    r.leaps.forEach((l, i) => {
      html.push(`<li class="cal-row cal-row-leap"><span>Every</span><input type="number" min="1" step="1" inputmode="numeric" aria-label="Leap rule ${i + 1}: every how many years" data-list="leaps" data-i="${i}" data-f="every" value="${l.every}">` +
        `<span>years, add</span><input type="number" step="1" inputmode="numeric" aria-label="Leap rule ${i + 1}: days to add (negative to remove)" data-list="leaps" data-i="${i}" data-f="days" value="${l.days}">` +
        `<span>to</span><select aria-label="Leap rule ${i + 1}: month" data-list="leaps" data-i="${i}" data-f="month" data-months>${monthOptions(l.month)}</select>` +
        rowButtons("leaps", i, r.leaps.length, `leap rule ${i + 1}`) + `</li>`);
    });
    html.push(`</ol><p class="cal-hint">Years are counted from year 0 of the count, before the offset. A negative number takes days away: the Gregorian calendar adds 1 every 4 years, takes 1 every 100 and adds 1 every 400.</p>`,
      `<button type="button" class="btn btn-ghost btn-sm" data-add="leaps"${r.leaps.length >= C.LIMITS.leaps ? " disabled" : ""}>Add a leap rule</button></details>`);

    html.push(`<details class="cal-group" open><summary>Moons <span class="cal-count">${plural(r.moons.length, "moon")}</span></summary><ol class="cal-rows">`);
    r.moons.forEach((m, i) => {
      const label = m.name || `moon ${i + 1}`;
      html.push(`<li class="cal-row cal-row-moon"><input type="text" maxlength="60" aria-label="Name of moon ${i + 1}" data-list="moons" data-i="${i}" data-f="name" value="${esc(m.name)}">` +
        `<label class="cal-mini-field">Days per cycle<input type="number" min="1" step="0.01" inputmode="decimal" data-list="moons" data-i="${i}" data-f="period" value="${m.period}"></label>` +
        `<label class="cal-mini-field">Phase offset<input type="number" step="0.1" inputmode="decimal" data-list="moons" data-i="${i}" data-f="phase" value="${m.phase}"></label>` +
        `<label class="cal-mini-field">Colour<select data-list="moons" data-i="${i}" data-f="colour">${C.MOON_COLOURS.map((c) => `<option value="${c}"${c === m.colour ? " selected" : ""}>${COLOUR_NAMES[c]}</option>`).join("")}</select></label>` +
        rowButtons("moons", i, r.moons.length, label) + `</li>`);
    });
    html.push(`</ol><p class="cal-hint">The phase offset is how many days into its cycle a moon is on the first day of the count. 0 is a new moon; half the cycle is a full moon.</p>`,
      `<button type="button" class="btn btn-ghost btn-sm" data-add="moons"${r.moons.length >= C.LIMITS.moons ? " disabled" : ""}>Add a moon</button></details>`);

    html.push(`<details class="cal-group" open><summary>Seasons and festivals <span class="cal-count">${plural(r.events.length, "date")}</span></summary><ol class="cal-rows">`);
    r.events.forEach((e, i) => {
      const label = e.name || `date ${i + 1}`;
      html.push(`<li class="cal-row cal-row-event"><input type="text" maxlength="60" aria-label="Name of date ${i + 1}" data-list="events" data-i="${i}" data-f="name" value="${esc(e.name)}">` +
        `<select aria-label="${esc(label)}: kind" data-list="events" data-i="${i}" data-f="kind"><option value="festival"${e.kind === "festival" ? " selected" : ""}>Festival</option><option value="season"${e.kind === "season" ? " selected" : ""}>Season begins</option></select>` +
        `<input type="number" min="1" step="1" inputmode="numeric" aria-label="${esc(label)}: day of the month" data-list="events" data-i="${i}" data-f="day" value="${e.day}">` +
        `<select aria-label="${esc(label)}: month" data-list="events" data-i="${i}" data-f="month" data-months>${monthOptions(e.month)}</select>` +
        (e.kind === "festival"
          ? `<label class="cal-mini-field">Days<input type="number" min="1" max="366" step="1" inputmode="numeric" data-list="events" data-i="${i}" data-f="length" value="${e.length}"></label>`
          : `<span class="cal-mini-field" aria-hidden="true"></span>`) +
        rowButtons("events", i, r.events.length, label) + `</li>`);
    });
    html.push(`</ol><p class="cal-hint">A season lasts until the next one begins. A festival on a day its month only has in leap years is kept for those years.</p>`,
      `<button type="button" class="btn btn-ghost btn-sm" data-add="events"${r.events.length >= C.LIMITS.events ? " disabled" : ""}>Add a season or festival</button></details>`);

    editor.innerHTML = html.join("");
    if (focusSelector) {
      const target = editor.querySelector(focusSelector);
      if (target) {
        target.focus();
        // A new row's name is selected, so typing replaces the placeholder.
        if (target.type === "text") target.select();
      }
    }
  }

  function setPath(obj, path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    let o = obj;
    for (const k of keys) o = o[k];
    o[last] = value;
  }
  function valueOf(input) {
    if (input.type === "checkbox") return input.checked;
    if (input.type === "number") {
      const v = input.value.trim();
      return v === "" ? "" : Number(v);
    }
    if (input.tagName === "SELECT" && /^\d+$/.test(input.value) && input.dataset.f !== "kind" && input.dataset.f !== "colour") return Number(input.value);
    return input.value;
  }

  editor.addEventListener("input", (e) => edit(e.target));
  editor.addEventListener("change", (e) => edit(e.target, true));
  function edit(input, committed = false) {
    if (!input.matches("input, select")) return;
    const value = valueOf(input);
    if (input.dataset.k) {
      setPath(raw, input.dataset.k, value);
      if (input.dataset.k === "present" && Number.isInteger(value) && Math.abs(value) <= C.LIMITS.year) view.year = value;
    }
    else if (input.dataset.list === "week") raw.week[Number(input.dataset.i)] = value;
    else if (input.dataset.list) raw[input.dataset.list][Number(input.dataset.i)][input.dataset.f] = value;
    else return;
    changed();
    // Names shown elsewhere in the editor follow as you type.
    if (input.dataset.list === "months" && input.dataset.f === "name") {
      const i = Number(input.dataset.i);
      for (const sel of $$("select[data-months]", editor)) sel.options[i].textContent = input.value || `Month ${i + 1}`;
    }
    if (input.dataset.list === "week" || input.dataset.k === "era.offset") {
      const sel = $("#f-epoch");
      raw.week.forEach((w, i) => { sel.options[i].textContent = w || `Day ${i + 1}`; });
      sel.previousElementSibling.textContent = `First day of year ${1 + cal.era.offset} is a`;
    }
    if (committed && input.dataset.list === "events" && input.dataset.f === "kind") renderEditor(`[data-list="events"][data-i="${input.dataset.i}"][data-f="kind"]`);
    const summary = $("#cal-year-summary");
    if (summary) summary.innerHTML = yearSummary();
  }

  editor.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.add) return add(b.dataset.add);
    if (b.dataset.remove) return remove(b.dataset.remove, Number(b.dataset.i));
    if (b.dataset.move) return move(b.dataset.move, Number(b.dataset.i), Number(b.dataset.d));
    if (b.dataset.fill) {
      raw.months.push({ name: "Extra days", days: Number(b.dataset.fill), week: false });
      changed();
      renderEditor(`[data-list="months"][data-i="${raw.months.length - 1}"][data-f="name"]`);
      say(`Added a month of ${plural(Number(b.dataset.fill), "day")} outside the week. Rename or move it as you like.`);
    }
  });

  function add(list) {
    const fresh = {
      months: () => ({ name: `Month ${raw.months.length + 1}`, days: 30, week: true }),
      week: () => `Day ${raw.week.length + 1}`,
      leaps: () => ({ every: 4, month: Math.min(1, raw.months.length - 1), days: 1 }),
      moons: () => ({ name: `Moon ${raw.moons.length + 1}`, period: 29.5, phase: 0, colour: C.MOON_COLOURS[raw.moons.length % C.MOON_COLOURS.length] }),
      events: () => ({ name: "New festival", kind: "festival", month: 0, day: 1, length: 1 }),
    }[list];
    raw[list].push(fresh());
    changed();
    const i = raw[list].length - 1;
    renderEditor(list === "week" ? `[data-list="week"][data-i="${i}"]` : `[data-list="${list}"][data-i="${i}"]`);
  }

  function remove(list, i) {
    const name = list === "week" ? raw.week[i] : raw[list][i].name || `rule ${i + 1}`;
    raw[list].splice(i, 1);
    let extra = "";
    if (list === "months") {
      const before = raw.events.length + raw.leaps.length;
      raw.events = raw.events.filter((e) => e.month !== i).map((e) => ({ ...e, month: e.month > i ? e.month - 1 : e.month }));
      raw.leaps = raw.leaps.filter((l) => l.month !== i).map((l) => ({ ...l, month: l.month > i ? l.month - 1 : l.month }));
      const lost = before - raw.events.length - raw.leaps.length;
      if (lost) extra = ` and ${plural(lost, "date or rule", "dates and rules")} that belonged to it`;
      view.month = Math.min(view.month, raw.months.length - 1);
    }
    if (list === "week") raw.epochWeekday = Math.min(raw.epochWeekday, raw.week.length - 1);
    changed();
    const n = list === "week" ? raw.week.length : raw[list].length;
    renderEditor(n ? `[data-remove="${list}"][data-i="${Math.min(i, n - 1)}"]` : `[data-add="${list}"]`);
    say(`Removed ${name}${extra}.`);
  }

  function move(list, i, d) {
    const j = i + d;
    const arr = raw[list];
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    if (list === "months") {
      const swap = (m) => (m === i ? j : m === j ? i : m);
      raw.events.forEach((e) => { e.month = swap(e.month); });
      raw.leaps.forEach((l) => { l.month = swap(l.month); });
    }
    if (list === "week") raw.epochWeekday = raw.epochWeekday === i ? j : raw.epochWeekday === j ? i : raw.epochWeekday;
    changed();
    const sel = `[data-move="${list}"][data-i="${j}"][data-d="${d}"]`;
    renderEditor(editor.querySelector(sel) ? sel : `[data-move="${list}"][data-i="${j}"]`);
    const target = editor.querySelector(sel);
    if (target && target.disabled) editor.querySelector(`[data-move="${list}"][data-i="${j}"]:not([disabled])`)?.focus();
  }

  /* ── state changes ───────────────────────────────── */
  const themes = $("#cal-themes");
  for (const theme of C.THEMES) {
    const label = document.createElement("label");
    label.dataset.theme = theme;
    label.innerHTML = `<input type="radio" name="theme" value="${theme}"><span>${theme}</span>`;
    themes.append(label);
  }
  themes.addEventListener("change", event => {
    raw.theme = event.target.value;
    changed();
  });
  let hashTimer = 0;
  function changed(link = true) {
    cal = C.normalise(raw);
    $(".cal-sheet").dataset.theme = cal.theme;
    themes.querySelector(`input[value="${cal.theme}"]`).checked = true;
    const list = $("#cal-problems");
    const found = C.problems(cal);
    list.innerHTML = found.map((p) => `<li>${esc(p)}</li>`).join("");
    list.hidden = !found.length;
    renderView();
    clearTimeout(hashTimer);
    if (link) hashTimer = setTimeout(writeHash, 400);
  }

  function setCalendar(source, keepUndo = true, link = true) {
    if (keepUndo) undo = clone(raw);
    raw = clone(C.normalise(source));
    cal = C.normalise(raw);
    view.year = cal.present;
    view.month = 0;
    view.picked = null;
    $("#c1-year").value = cal.present;
    $("#c2-year").value = cal.present;
    $("#c1-day").value = Math.min(200, C.yearDays(cal, C.internal(cal, cal.present))) || 1;
    $("#c2-day").value = 1;
    $("#c2-month").value = "0";
    renderEditor();
    changed(link);
  }

  /* ── share codes in the address ──────────────────── */
  async function encode() {
    const bytes = new TextEncoder().encode(C.toJSON(cal));
    if ("CompressionStream" in window) {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
      return "z" + C.base64url(new Uint8Array(await new Response(stream).arrayBuffer()));
    }
    return "j" + C.base64url(bytes);
  }
  async function decode(code) {
    const bytes = C.unbase64url(code.slice(1));
    if (code[0] === "j") return JSON.parse(new TextDecoder().decode(bytes));
    if (code[0] === "z" && "DecompressionStream" in window) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return JSON.parse(await new Response(stream).text());
    }
    throw new Error("This browser cannot read that link");
  }
  async function shareURL() {
    return `${location.origin}${location.pathname}#c=${await encode()}`;
  }
  async function writeHash() {
    try {
      history.replaceState(null, "", `#c=${await encode()}`);
    } catch { /* a page opened from a file may refuse; the link button still works */ }
  }
  async function readHash() {
    const local = location.hash.match(/^#kit=(\d+)$/);
    if (local) {
      try {
        const row = (await worldKit.list()).find(r => r.id===Number(local[1]) && r.type==="calendar");
        if (!row) throw new Error();
        setCalendar(JSON.parse(await row.file.text()),false);
        say("Opened a copy from your kit. Add it again to keep a new version.");
        return true;
      } catch {
        say("That calendar isn’t available in this browser. Open your kit ZIP first.");
        return false;
      }
    }
    const m = location.hash.match(/^#c=([jz][A-Za-z0-9_-]+)$/);
    if (!m) return false;
    try {
      setCalendar(await decode(m[1]), false);
      say(`Opened “${cal.name}” from the link.`);
      return true;
    } catch {
      say("That link holds no calendar this page can read, so an example is open instead.");
      return false;
    }
  }
  window.addEventListener("hashchange", readHash);

  /* ── files ───────────────────────────────────────── */
  const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "") || "calendar";
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  $("#cal-save").addEventListener("click", () => {
    const data = { format: "cartovox.org calendar maker", ...cal };
    download(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }), `${slug(cal.name)}.json`);
    say(`Saved ${slug(cal.name)}.json. Load it here again with Open a file.`);
  });
  $("#cal-load").addEventListener("click", () => $("#cal-file").click());
  $("#cal-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 1_000_000) { say("That file is too large to be a calendar."); return; }
    try {
      setCalendar(JSON.parse(await file.text()));
      say(`Opened “${cal.name}” from ${file.name}.`, true);
    } catch {
      say(`${file.name} is not a calendar file this page can read.`);
    }
  });
  $("#cal-example").addEventListener("change", (e) => {
    const v = e.target.value;
    if (v === "") return;
    setCalendar(v === "blank" ? BLANK : EXAMPLES[Number(v)]);
    e.target.value = "";
    say(v === "blank" ? "Started a blank calendar." : `Opened the example “${cal.name}”.`, true);
  });
  $("#cal-share").addEventListener("click", async () => {
    const url = await shareURL();
    const box = $("#cal-share-box");
    box.hidden = false;
    $("#cal-share-url").value = url;
    try {
      await navigator.clipboard.writeText(url);
      say("Copied a link to this calendar. Anyone who opens it sees the same calendar; nothing is stored on a server.");
    } catch {
      $("#cal-share-url").select();
      say("Copy the link below. Anyone who opens it sees the same calendar.");
    }
  });

  /* ── pictures of a month ─────────────────────────── */
  // One layout, drawn twice: as SVG text and on a canvas for PNG.
  function monthArt(year, month) {
    const days = monthDaysList(year, month);
    const m = cal.months[month];
    const starts = seasonStartsByDay(year);
    const cols = m.week ? cal.week.length : Math.min(days.length, 7);
    const lead = m.week ? days[0].weekday : 0;
    const rows = Math.ceil((lead + days.length) / cols);
    const W = 1400, pad = 56, cw = (W - pad * 2) / cols, ch = 132, top = 190;
    const H = top + rows * ch + pad + 30;
    const sheet = getComputedStyle($(".cal-sheet"));
    const colour = key => sheet.getPropertyValue("--" + key).trim();
    const items = [{ t: "rect", x: 0, y: 0, w: W, h: H, fill: colour("paper") },
      { t: "rect", x: 18, y: 18, w: W - 36, h: H - 36, stroke: colour("paper-brass"), fill: "none", sw: 2 },
      { t: "text", x: pad, y: 96, s: 54, font: "title", fill: colour("paper-ink"), text: m.name },
      { t: "text", x: W - pad, y: 96, s: 26, font: "ui", fill: colour("paper-ink-2"), anchor: "end", text: C.yearLabel(cal, year) },
      { t: "text", x: pad, y: 134, s: 20, font: "ui", fill: colour("paper-ink-2"), text: [cal.name, cal.era.name, m.week ? "" : "Days outside the week"].filter(Boolean).join(" · ") }];
    if (m.week) cal.week.forEach((w, i) => items.push({ t: "text", x: pad + i * cw + 10, y: top - 14, s: cols > 9 ? 14 : 17, font: "ui", fill: colour("paper-brass"), text: fit(w, cw - 16, cols > 9 ? 14 : 17), weight: 600 }));
    for (let r = 0; r <= rows; r++) items.push({ t: "line", x1: pad, y1: top + r * ch, x2: W - pad, y2: top + r * ch, stroke: colour("paper-3") });
    for (let c = 0; c <= cols; c++) items.push({ t: "line", x1: pad + c * cw, y1: top, x2: pad + c * cw, y2: top + rows * ch, stroke: colour("paper-3") });
    days.forEach((f, i) => {
      const k = lead + i, x = pad + (k % cols) * cw, y = top + Math.floor(k / cols) * ch;
      if (f.festivals.length) items.push({ t: "rect", x: x + 1, y: y + 1, w: cw - 2, h: ch - 2, fill: colour("paper-2") });
      items.push({ t: "text", x: x + 10, y: y + 30, s: 24, font: "serif", fill: colour("paper-ink"), text: String(f.date.day) });
      f.moons.filter((mm) => view.everyDay || mm.event === "New moon" || mm.event === "Full moon").forEach((mm, j) => items.push({ t: "moon", stroke: colour("paper-ink"), cx: x + cw - 18 - j * 26, cy: y + 22, r: 10, f: mm.f, colour: mm.moon.colour }));
      const lines = [...(starts.get(f.n) || []).map((s) => [s.name + " begins", colour("paper-brass")]), ...f.festivals.map((e) => [e.name, colour("paper-red")])];
      const wrapped = lines.flatMap(([text, fill]) => wrap(text, cw - 18, 15).map((line) => [line, fill]));
      const room = Math.floor((ch - 66) / 19);
      wrapped.slice(0, room).forEach(([text, fill], j) => items.push({ t: "text", x: x + 10, y: y + 58 + j * 19, s: 15, font: "ui", fill, text: j === room - 1 && wrapped.length > room ? fit(text + " …", cw - 18, 15) : text }));
    });
    items.push({ t: "text", x: W - pad, y: H - 34, s: 14, font: "ui", fill: colour("paper-ink-2"), anchor: "end", text: "Made with the free calendar maker at cartovox.org" });
    return { W, H, items };
  }
  // Word-wrap a label to the cell; a single word longer than a line is cut.
  function wrap(text, width, size) {
    const max = Math.max(3, Math.floor(width / (size * 0.56)));
    const out = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      if (!line) line = word;
      else if ((line + " " + word).length <= max) line += " " + word;
      else { out.push(line); line = word; }
    }
    if (line) out.push(line);
    return out.slice(0, 3).map((l) => fit(l, width, size));
  }
  function fit(text, width, size) {
    const max = Math.max(3, Math.floor(width / (size * 0.56)));
    return text.length > max ? text.slice(0, max - 1) + "…" : text;
  }
  const FONTS = { title: "Almendra, Newsreader, Georgia, serif", serif: "Newsreader, Georgia, serif", ui: "Archivo, Arial, sans-serif" };
  function artSVG(art) {
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${art.W}" height="${art.H}" viewBox="0 0 ${art.W} ${art.H}">`];
    for (const it of art.items) {
      if (it.t === "rect") out.push(`<rect x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}" fill="${it.fill}"${it.stroke ? ` stroke="${it.stroke}" stroke-width="${it.sw || 1}"` : ""}/>`);
      if (it.t === "line") out.push(`<line x1="${it.x1}" y1="${it.y1}" x2="${it.x2}" y2="${it.y2}" stroke="${it.stroke}" stroke-width="1"/>`);
      if (it.t === "text") out.push(`<text x="${it.x}" y="${it.y}" font-family="${FONTS[it.font]}" font-size="${it.s}"${it.weight ? ` font-weight="${it.weight}"` : ""} fill="${it.fill}"${it.anchor ? ` text-anchor="${it.anchor}"` : ""}>${esc(it.text)}</text>`);
      if (it.t === "moon") out.push(`<circle cx="${it.cx}" cy="${it.cy}" r="${it.r}" fill="${INK}"/><path d="${moonPath(it.cx, it.cy, it.r, it.f)}" fill="${MOON_FILL[it.colour]}"/><circle cx="${it.cx}" cy="${it.cy}" r="${it.r}" fill="none" stroke="${it.stroke}" stroke-width="1.5"/>`);
    }
    out.push("</svg>");
    return out.join("\n");
  }
  async function artPNG(art) {
    await document.fonts.ready;
    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = art.W * scale;
    canvas.height = art.H * scale;
    const g = canvas.getContext("2d");
    g.scale(scale, scale);
    for (const it of art.items) {
      if (it.t === "rect") {
        if (it.fill !== "none") { g.fillStyle = it.fill; g.fillRect(it.x, it.y, it.w, it.h); }
        if (it.stroke) { g.strokeStyle = it.stroke; g.lineWidth = it.sw || 1; g.strokeRect(it.x, it.y, it.w, it.h); }
      }
      if (it.t === "line") { g.strokeStyle = it.stroke; g.lineWidth = 1; g.beginPath(); g.moveTo(it.x1, it.y1); g.lineTo(it.x2, it.y2); g.stroke(); }
      if (it.t === "text") {
        g.font = `${it.weight || 400} ${it.s}px ${FONTS[it.font]}`;
        g.fillStyle = it.fill;
        g.textAlign = it.anchor === "end" ? "right" : "left";
        g.fillText(it.text, it.x, it.y);
      }
      if (it.t === "moon") {
        g.fillStyle = INK; g.beginPath(); g.arc(it.cx, it.cy, it.r, 0, Math.PI * 2); g.fill();
        g.fillStyle = MOON_FILL[it.colour]; g.fill(new Path2D(moonPath(it.cx, it.cy, it.r, it.f)));
        g.strokeStyle = it.stroke; g.lineWidth = 1.5; g.beginPath(); g.arc(it.cx, it.cy, it.r, 0, Math.PI * 2); g.stroke();
      }
    }
    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }
  function currentMonth() {
    visibleMonth();
    return [view.year, view.month, `${slug(cal.name)}-${slug(cal.months[view.month].name)}-${view.year}`];
  }
  $("#cal-svg").addEventListener("click", () => {
    const [year, month, name] = currentMonth();
    download(new Blob([artSVG(monthArt(year, month))], { type: "image/svg+xml" }), `${name}.svg`);
    say(`Saved ${name}.svg, the month shown in the Month tab.`);
  });
  $("#cal-png").addEventListener("click", async () => {
    const [year, month, name] = currentMonth();
    const blob = await artPNG(monthArt(year, month));
    if (blob) { download(blob, `${name}.png`); say(`Saved ${name}.png, the month shown in the Month tab.`); }
  });

  /* ── the printed year ────────────────────────────── */
  function renderPrint() {
    const year = view.year;
    const y = C.internal(cal, year);
    const parts = [`<header><h1>${esc(cal.name)}</h1><p>${esc(C.yearLabel(cal, year))}${cal.era.name ? ` · ${esc(cal.era.name)}` : ""} · ${plural(C.yearDays(cal, y), "day")}</p></header><div class="cal-print-grid">`];
    const starts = seasonStartsByDay(year);
    cal.months.forEach((m, mi) => {
      const len = C.monthDays(cal, y, mi);
      if (!len) return;
      const days = monthDaysList(year, mi);
      const cols = m.week ? cal.week.length : Math.min(len, 7);
      const lead = m.week ? days[0].weekday : 0;
      const cells = [];
      for (let i = 0; i < lead; i++) cells.push("<td></td>");
      for (const f of days) {
        const bits = [...(starts.get(f.n) || []).map((s) => s.name), ...f.festivals.map((e) => e.name)];
        const moons = f.moons.filter((mm) => mm.event === "Full moon" || mm.event === "New moon").map((mm) => moonSVG(mm.moon, mm.f, `${mm.event} of ${mm.moon.name}`, 11)).join("");
        cells.push(`<td><b>${f.date.day}</b>${moons}${bits.length ? `<small>${esc(bits.join(", "))}</small>` : ""}</td>`);
      }
      while (cells.length % cols) cells.push("<td></td>");
      const rows = [];
      for (let i = 0; i < cells.length; i += cols) rows.push(`<tr>${cells.slice(i, i + cols).join("")}</tr>`);
      parts.push(`<section><h2>${esc(m.name)}</h2><table>${m.week ? `<thead><tr>${cal.week.map((w) => `<th>${esc(w.slice(0, 3))}</th>`).join("")}</tr></thead>` : ""}<tbody>${rows.join("")}</tbody></table></section>`);
    });
    parts.push(`</div><p class="cal-print-foot">Made with the free calendar maker at cartovox.org</p>`);
    $("#cal-print").innerHTML = parts.join("");
  }
  window.addEventListener("beforeprint", renderPrint);
  $("#cal-print-btn").addEventListener("click", () => { renderPrint(); window.print(); });

  /* ── start ───────────────────────────────────────── */
  app.classList.add("is-live");
  readHash().then((opened) => { if (!opened) setCalendar(EXAMPLES[0], false, false); });
  worldKit.connect("calendar", () => ({
    title:cal.name, file:new Blob([C.toJSON(cal)], {type:"application/json"})
  }));
})();
