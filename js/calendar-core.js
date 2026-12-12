/* cartovox.org — the fantasy calendar maker's date arithmetic.
   No DOM, no network, no storage: the page (js/calendar.js) and the test
   (tools/test-calendar-maker.mjs) both load this file as it is.

   The model. Years are written as the author numbers them ("shown" years).
   Inside, year y = shown − era.offset, and day 0 is the first day of year 1.
   A leap rule adds (or, with negative days, removes) days from one month in
   every year y that is a multiple of its period, counted from year 0, so
   Gregorian-style exceptions are just more rules. Months marked "outside the
   week" do not move the weekday on, as festival days in many calendars do.
   Every count is closed-form, so any year from −1,000,000 to 1,000,000
   is as quick as year 1. */
(function (root) {
  "use strict";

  const LIMITS = { months: 40, monthDays: 1000, week: 20, moons: 3, leaps: 10, events: 200, text: 60, year: 1000000, period: 100000 };
  const KINDS = ["festival", "season"];
  const MOON_COLOURS = ["silver", "rose", "blue", "gold", "jade", "lilac", "copper"];
  const THEMES = ["Parchment", "Tidepool", "Wildwood", "Rosewood", "Midnight", "Ember"];
  const PHASES = [
    [0, "New moon"], [0.25, "First quarter"], [0.5, "Full moon"], [0.75, "Last quarter"],
  ];

  const mod = (a, n) => ((a % n) + n) % n;
  const fdiv = (a, n) => Math.floor(a / n);

  function text(value, fallback) {
    const s = typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim() : "";
    return (s || fallback).slice(0, LIMITS.text);
  }
  function int(value, fallback, lo, hi) {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  }
  function num(value, fallback, lo, hi) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  }

  /* Any parsed JSON in, a complete calendar out. Values are clamped to the
     limits above; nothing in the input is trusted as it stands. */
  function normalise(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const era = src.era && typeof src.era === "object" ? src.era : {};
    const monthsIn = Array.isArray(src.months) ? src.months.slice(0, LIMITS.months) : [];
    const months = monthsIn.map((m, i) => ({
      name: text(m && m.name, `Month ${i + 1}`),
      days: int(m && m.days, 30, 0, LIMITS.monthDays),
      week: !(m && m.week === false),
    }));
    if (!months.length) months.push({ name: "Month 1", days: 30, week: true });
    const weekIn = Array.isArray(src.week) ? src.week.slice(0, LIMITS.week) : [];
    const week = weekIn.map((d, i) => text(d, `Day ${i + 1}`));
    if (!week.length) week.push("Day 1");
    const leaps = (Array.isArray(src.leaps) ? src.leaps : []).slice(0, LIMITS.leaps).map((r) => ({
      every: int(r && r.every, 4, 1, LIMITS.year),
      month: int(r && r.month, 0, 0, months.length - 1),
      days: int(r && r.days, 1, -LIMITS.monthDays, LIMITS.monthDays),
    })).filter((r) => r.days !== 0);
    const moons = (Array.isArray(src.moons) ? src.moons : []).slice(0, LIMITS.moons).map((m, i) => ({
      name: text(m && m.name, `Moon ${i + 1}`),
      period: num(m && m.period, 29.5, 1, LIMITS.period),
      phase: num(m && m.phase, 0, -LIMITS.period, LIMITS.period),
      colour: MOON_COLOURS.includes(m && m.colour) ? m.colour : MOON_COLOURS[i % MOON_COLOURS.length],
    }));
    const events = (Array.isArray(src.events) ? src.events : []).slice(0, LIMITS.events).map((e) => ({
      name: text(e && e.name, "Festival"),
      kind: KINDS.includes(e && e.kind) ? e.kind : "festival",
      month: int(e && e.month, 0, 0, months.length - 1),
      day: int(e && e.day, 1, 1, LIMITS.monthDays),
      length: int(e && e.length, 1, 1, 366),
    }));
    const offset = int(era.offset, 0, -LIMITS.year, LIMITS.year);
    return {
      v: 1,
      theme: THEMES.includes(src.theme) ? src.theme : THEMES[0],
      name: text(src.name, "My calendar"),
      era: { name: text(era.name, ""), abbr: text(era.abbr, "").slice(0, 12), offset },
      present: int(src.present, offset + 1, -LIMITS.year, LIMITS.year),
      // The author's intended year length; the months decide the real one.
      yearLength: int(src.yearLength, 0, 0, LIMITS.months * LIMITS.monthDays),
      epochWeekday: int(src.epochWeekday, 0, 0, week.length - 1),
      months, week, leaps, moons, events,
    };
  }

  /* Problems the author should see. The calendar still renders. */
  function problems(cal) {
    const out = [];
    cal.months.forEach((m, i) => {
      if (leastDays(cal, i) < 0) out.push(`In some years ${m.name} would have fewer than 0 days. Make the month longer or take fewer days away.`);
    });
    if (averageYear(cal) <= 0) out.push("The year has no days. Give at least one month some days.");
    else if (!cal.months.some((m, i) => m.week && m.days + cal.leaps.filter((r) => r.month === i).reduce((s, r) => s + Math.max(0, r.days), 0) > 0)) {
      out.push("Every month is outside the week, so no day has a weekday.");
    }
    return out;
  }

  /* The shortest month m can be. The rules that apply in a year y are those
     whose period divides y, and for any y that is the same set as in year
     lcm(set), so trying the lcm of every subset of the month's rules finds
     every possible combination. Years beyond twice the limit are never shown. */
  function leastDays(cal, m) {
    const rules = cal.leaps.filter((r) => r.month === m);
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    let least = cal.months[m].days;
    for (let mask = 1; mask < 1 << rules.length; mask++) {
      let l = 1;
      for (let i = 0; i < rules.length && l <= 2 * LIMITS.year; i++) if (mask & (1 << i)) l = (l / gcd(l, rules[i].every)) * rules[i].every;
      if (l > 2 * LIMITS.year) continue;
      least = Math.min(least, cal.months[m].days + rules.filter((r) => l % r.every === 0).reduce((s, r) => s + r.days, 0));
    }
    return least;
  }

  const baseYear = (cal) => cal.months.reduce((s, m) => s + m.days, 0);
  const baseWeekYear = (cal) => cal.months.reduce((s, m) => s + (m.week ? m.days : 0), 0);
  function averageYear(cal) {
    return baseYear(cal) + cal.leaps.reduce((s, r) => s + r.days / r.every, 0);
  }

  const internal = (cal, shown) => shown - cal.era.offset;
  const shown = (cal, year) => year + cal.era.offset;
  const isMultiple = (year, every) => mod(year, every) === 0;

  /* Length of month m (0-based) in internal year y. Never below 0. */
  function monthDays(cal, y, m) {
    let days = cal.months[m].days;
    for (const r of cal.leaps) if (r.month === m && isMultiple(y, r.every)) days += r.days;
    return Math.max(0, days);
  }
  function yearDays(cal, y) {
    let total = 0;
    for (let m = 0; m < cal.months.length; m++) total += monthDays(cal, y, m);
    return total;
  }
  const isLeap = (cal, y) => cal.leaps.some((r) => isMultiple(y, r.every));

  /* Days from day 0 to the first day of internal year y. The multiples of n
     in years 1 … y−1 number floor((y−1)/n) for every y, below 1 included. */
  function daysBefore(cal, y) {
    let total = (y - 1) * baseYear(cal);
    for (const r of cal.leaps) total += r.days * fdiv(y - 1, r.every);
    return total;
  }
  function weekDaysBefore(cal, y) {
    let total = (y - 1) * baseWeekYear(cal);
    for (const r of cal.leaps) if (cal.months[r.month].week) total += r.days * fdiv(y - 1, r.every);
    return total;
  }

  /* A date as {year (shown), month (0-based), day (1-based)} to a day number. */
  function toDayNumber(cal, date) {
    const y = internal(cal, date.year);
    let n = daysBefore(cal, y);
    for (let m = 0; m < date.month; m++) n += monthDays(cal, y, m);
    return n + date.day - 1;
  }

  function yearOfDay(cal, n) {
    const avg = averageYear(cal);
    if (!(avg > 0)) throw new RangeError("The year has no days");
    let y = Math.floor(n / avg) + 1;
    while (daysBefore(cal, y) > n) y--;
    while (daysBefore(cal, y + 1) <= n) y++;
    return y;
  }

  /* A day number to {year, month, day, dayOfYear} with a shown year. */
  function fromDayNumber(cal, n) {
    const y = yearOfDay(cal, n);
    let rest = n - daysBefore(cal, y);
    const dayOfYear = rest + 1;
    for (let m = 0; m < cal.months.length; m++) {
      const len = monthDays(cal, y, m);
      if (rest < len) return { year: shown(cal, y), month: m, day: rest + 1, dayOfYear };
      rest -= len;
    }
    throw new RangeError("Day outside its year");
  }

  /* Day d (1-based) of shown year to a date, or null when the year is shorter. */
  function fromDayOfYear(cal, year, d) {
    const y = internal(cal, year);
    if (!(d >= 1 && d <= yearDays(cal, y))) return null;
    return fromDayNumber(cal, daysBefore(cal, y) + d - 1);
  }

  function dayOfYear(cal, date) {
    return toDayNumber(cal, date) - daysBefore(cal, internal(cal, date.year)) + 1;
  }

  /* The weekday index of a date, or −1 for a day outside the week. */
  function weekday(cal, date) {
    if (!cal.months[date.month].week) return -1;
    const y = internal(cal, date.year);
    let n = weekDaysBefore(cal, y);
    for (let m = 0; m < date.month; m++) if (cal.months[m].week) n += monthDays(cal, y, m);
    return mod(cal.epochWeekday + n + date.day - 1, cal.week.length);
  }

  function isValidDate(cal, date) {
    return Number.isInteger(date.year) && Math.abs(date.year) <= LIMITS.year * 2 &&
      Number.isInteger(date.month) && date.month >= 0 && date.month < cal.months.length &&
      Number.isInteger(date.day) && date.day >= 1 &&
      date.day <= monthDays(cal, internal(cal, date.year), date.month);
  }

  /* Moon age as a fraction of its cycle (0 new, 0.5 full) at midday of day n. */
  function moonPhase(moon, n) {
    return mod((n + 0.5 + moon.phase) / moon.period, 1);
  }
  /* The principal phase that falls during day n, as [fraction, name], or null. */
  function moonEvent(moon, n) {
    const start = mod((n + moon.phase) / moon.period, 1);
    const end = start + 1 / moon.period;
    // Half-open days [start, end): a phase exactly at midnight belongs to the
    // day that begins then. The tolerance absorbs rounding at large day numbers.
    const eps = 1e-7;
    for (const [f, name] of PHASES) {
      const k = Math.ceil(start - f - eps);
      if (f + k < end - eps) return [f, name];
    }
    return null;
  }
  function phaseName(fraction) {
    const f = mod(fraction, 1);
    const names = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
    return names[Math.round(f * 8) % 8];
  }

  /* Seasons and festivals that touch the shown year, by day number.
     A festival on a day its month lacks this year (a leap day) is skipped. */
  function eventsIn(cal, year) {
    const y = internal(cal, year);
    const first = daysBefore(cal, y);
    const last = first + yearDays(cal, y) - 1;
    const festivals = [];
    const seasons = [];
    for (const yy of [y - 1, y]) {
      for (const e of cal.events) {
        if (e.day > monthDays(cal, yy, e.month)) continue;
        const start = toDayNumber(cal, { year: shown(cal, yy), month: e.month, day: e.day });
        if (e.kind === "season") {
          seasons.push({ event: e, start });
        } else {
          const end = start + e.length - 1;
          if (end >= first && start <= last) festivals.push({ event: e, start, end });
        }
      }
    }
    seasons.sort((a, b) => a.start - b.start);
    festivals.sort((a, b) => a.start - b.start || a.event.name.localeCompare(b.event.name));
    return { first, last, festivals, seasons };
  }

  /* The season in force on day n: the latest season start on or before it. */
  function seasonOn(cal, n) {
    const order = cal.events.filter((e) => e.kind === "season");
    if (!order.length) return null;
    const { year } = fromDayNumber(cal, n);
    const { seasons } = eventsIn(cal, year);
    let found = null;
    for (const s of seasons) if (s.start <= n) found = s;
    if (found) return found.event;
    // Before the first start of the previous year too: the last season of
    // the year before that is still running.
    const earlier = eventsIn(cal, year - 1).seasons;
    return earlier.length ? earlier[earlier.length - 1].event : null;
  }

  function festivalsOn(cal, n, cache) {
    const { year } = fromDayNumber(cal, n);
    const list = (cache && cache[year]) || eventsIn(cal, year).festivals;
    if (cache) cache[year] = list;
    return list.filter((f) => f.start <= n && f.end >= n).map((f) => f.event);
  }

  function yearLabel(cal, year) {
    return cal.era.abbr ? `${year} ${cal.era.abbr}` : `Year ${year}`;
  }

  /* Share codes: the calendar as compact JSON. The page may deflate it. */
  function toJSON(cal) {
    return JSON.stringify(cal);
  }
  function base64url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = typeof btoa === "function" ? btoa(bin) : Buffer.from(bin, "binary").toString("base64");
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unbase64url(s) {
    if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error("Not a share code");
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
    const bin = typeof atob === "function" ? atob(b64) : Buffer.from(b64, "base64").toString("binary");
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  root.CalendarCore = {
    LIMITS, MOON_COLOURS, THEMES, normalise, problems, averageYear, monthDays, yearDays, isLeap,
    daysBefore, toDayNumber, fromDayNumber, fromDayOfYear, dayOfYear, weekday, isValidDate,
    moonPhase, moonEvent, phaseName, eventsIn, seasonOn, festivalsOn, yearLabel, internal, shown,
    toJSON, base64url, unbase64url, mod,
  };
})(typeof window !== "undefined" ? window : globalThis);
