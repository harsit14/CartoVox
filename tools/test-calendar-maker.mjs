// Date arithmetic of the free calendar maker (js/calendar-core.js).
//
//     node tools/test-calendar-maker.mjs
//
// A Gregorian calendar built with the maker's own leap rules is checked
// against JavaScript's Date for thousands of days, including years before 1,
// then the parts Gregorian cannot reach: days outside the week, leap months
// that only exist in some years, era offsets, moons and share codes. The five
// example calendars on the page are checked too.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const here = new URL("../", import.meta.url);
const context = { Buffer };
vm.createContext(context);
vm.runInContext(readFileSync(new URL("js/calendar-core.js", here), "utf8"), context);
const C = context.CalendarCore;

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

const gregorian = C.normalise({
  name: "Gregorian",
  months: [["January", 31], ["February", 28], ["March", 31], ["April", 30], ["May", 31], ["June", 30],
    ["July", 31], ["August", 31], ["September", 30], ["October", 31], ["November", 30], ["December", 31]]
    .map(([name, days]) => ({ name, days })),
  week: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  // 1 January of year 1 (proleptic Gregorian) was a Monday.
  epochWeekday: 1,
  leaps: [{ every: 4, month: 1, days: 1 }, { every: 100, month: 1, days: -1 }, { every: 400, month: 1, days: 1 }],
});

function jsDate(year, month, day) {
  const d = new Date(Date.UTC(2000, 0, 1));
  d.setUTCFullYear(year, month, day);
  return d;
}
const DAY = 86400000;
const epoch = jsDate(1, 0, 1).getTime();

test("Gregorian: known dates", () => {
  assert.equal(C.weekday(gregorian, { year: 2026, month: 11, day: 12 }), 6, "12 Dec 2026 is a Saturday");
  assert.equal(C.weekday(gregorian, { year: 2000, month: 1, day: 29 }), 2, "29 Feb 2000 is a Tuesday");
  assert.deepEqual({ ...C.fromDayOfYear(gregorian, 2024, 200) }, { year: 2024, month: 6, day: 18, dayOfYear: 200 }, "day 200 of 2024 is 18 July");
  assert.equal(C.fromDayOfYear(gregorian, 2023, 366), null, "2023 has no day 366");
  assert.equal(C.yearDays(gregorian, 1900), 365);
  assert.equal(C.yearDays(gregorian, 2000), 366);
  assert.equal(C.yearDays(gregorian, 0), 366, "year 0 (1 BC) is a leap year");
  assert.equal(C.averageYear(gregorian), 365.2425);
});

test("Gregorian: every day of 1599-2401 and random days from -9999 to 9999 match Date", () => {
  const check = (year, month, day) => {
    const date = { year, month, day };
    const n = C.toDayNumber(gregorian, date);
    const t = jsDate(year, month, day).getTime();
    assert.equal(n, Math.round((t - epoch) / DAY), `day number of ${year}-${month + 1}-${day}`);
    assert.equal(C.weekday(gregorian, date), new Date(t).getUTCDay(), `weekday of ${year}-${month + 1}-${day}`);
    const back = C.fromDayNumber(gregorian, n);
    assert.deepEqual([back.year, back.month, back.day], [year, month, day], `round trip of ${n}`);
  };
  for (let t = jsDate(1599, 0, 1).getTime(); t <= jsDate(2401, 11, 31).getTime(); t += DAY) {
    const d = new Date(t);
    check(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
  let seed = 12345;
  const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 5000; i++) {
    const d = new Date(jsDate(-9999, 0, 1).getTime() + Math.floor(rand() * 7304000) * DAY);
    check(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }
});

test("Days outside the week leave the weekday alone; leap months come and go", () => {
  const cal = C.normalise({
    months: [{ name: "A", days: 10 }, { name: "Feast", days: 2, week: false }, { name: "B", days: 10 },
      { name: "Leap", days: 0, week: false }],
    week: ["One", "Two", "Three"],
    leaps: [{ every: 4, month: 3, days: 1 }],
  });
  assert.equal(C.weekday(cal, { year: 1, month: 0, day: 10 }), 0, "day 10 of A: (10-1) mod 3");
  assert.equal(C.weekday(cal, { year: 1, month: 1, day: 1 }), -1, "a feast day has no weekday");
  assert.equal(C.weekday(cal, { year: 1, month: 2, day: 1 }), 1, "B 1 follows A 10 directly");
  assert.equal(C.yearDays(cal, 3), 22);
  assert.equal(C.yearDays(cal, 4), 23);
  assert.equal(C.monthDays(cal, 4, 3), 1);
  // Year 4's leap day does not move the week: B 1 of year 5 is 4 × 20 days on.
  assert.equal(C.weekday(cal, { year: 5, month: 0, day: 1 }), (4 * 20) % 3);
  assert.deepEqual({ ...C.fromDayOfYear(cal, 4, 23) }, { year: 4, month: 3, day: 1, dayOfYear: 23 });
  for (let n = -400; n < 400; n++) {
    const d = C.fromDayNumber(cal, n);
    assert.equal(C.toDayNumber(cal, d), n);
    assert.equal(C.dayOfYear(cal, d), d.dayOfYear);
  }
});

test("An era offset renames years without moving days", () => {
  const source = { months: [{ name: "M", days: 30 }], week: ["a", "b", "c", "d", "e"], leaps: [{ every: 3, month: 0, days: 1 }] };
  const plain = C.normalise(source);
  const offset = C.normalise({ ...source, era: { name: "Age", abbr: "AA", offset: 1000 } });
  for (let y = -20; y < 20; y++) {
    for (const day of [1, 17, 30]) {
      const a = { year: y, month: 0, day };
      const b = { year: y + 1000, month: 0, day };
      assert.equal(C.toDayNumber(offset, b), C.toDayNumber(plain, a));
      assert.equal(C.weekday(offset, b), C.weekday(plain, a));
    }
  }
  assert.equal(C.yearLabel(offset, 1043), "1043 AA");
  assert.equal(offset.present, 1001, "the present year defaults to the era's first year");
});

test("Moons: phase, principal phases once per cycle, offsets", () => {
  const moon = { period: 29.5, phase: 0 };
  assert.ok(C.moonPhase(moon, 0) < 0.02);
  assert.ok(Math.abs(C.moonPhase(moon, 14.25) - 0.5) < 0.01);
  for (const [f, name] of [[0, "New moon"], [0.25, "First quarter"], [0.5, "Full moon"], [0.75, "Last quarter"]]) {
    let count = 0;
    for (let n = 0; n < 295; n++) {
      const e = C.moonEvent(moon, n);
      if (e && e[1] === name) {
        count++;
        assert.ok(Math.abs(C.mod(C.moonPhase(moon, n) - f + 0.5, 1) - 0.5) <= 0.5 / 29.5 + 1e-9, `${name} on day ${n}`);
      }
    }
    assert.equal(count, 10, `${name} ten times in ten cycles`);
  }
  assert.deepEqual([...C.moonEvent({ period: 10, phase: 5 }, 0)], [0.5, "Full moon"], "a phase offset of half a cycle starts full");
  // Whole-day periods put phases exactly on midnight: each must land on one day only.
  for (const m of [{ period: 9, phase: 2 }, { period: 8, phase: 0 }, { period: 28, phase: 7 }, { period: 17.25, phase: 0 }]) {
    for (const start of [0, 380582, -1234567]) {
      const seen = [];
      for (let n = start; n < start + 40 * m.period; n++) {
        const e = C.moonEvent(m, n);
        if (e) seen.push([n, e[1]]);
      }
      for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i][1], seen[i - 1][1], `period ${m.period}: ${seen[i][1]} on two days running near ${seen[i][0]}`);
      assert.equal(seen.filter(([, name]) => name === "Full moon").length, 40, `period ${m.period}: 40 full moons in 40 cycles from ${start}`);
    }
  }
  assert.equal(C.phaseName(0.5), "Full moon");
  assert.equal(C.phaseName(0.97), "New moon");
});

test("Seasons wrap round the year; festivals can span the new year", () => {
  const cal = C.normalise({
    months: [{ name: "A", days: 10 }, { name: "B", days: 10 }],
    week: ["x"],
    events: [
      { name: "Warm", kind: "season", month: 0, day: 5 },
      { name: "Cold", kind: "season", month: 1, day: 6 },
      { name: "Turning", kind: "festival", month: 1, day: 9, length: 4 },
    ],
  });
  const n = (year, month, day) => C.toDayNumber(cal, { year, month, day });
  assert.equal(C.seasonOn(cal, n(2, 0, 1)).name, "Cold", "early in the year it is still last year's winter");
  assert.equal(C.seasonOn(cal, n(2, 0, 5)).name, "Warm");
  assert.equal(C.seasonOn(cal, n(2, 1, 6)).name, "Cold");
  assert.deepEqual([...C.festivalsOn(cal, n(3, 0, 2)).map((e) => e.name)], ["Turning"], "a four-day festival from B 9 reaches A 2");
  assert.deepEqual([...C.festivalsOn(cal, n(3, 0, 3)).map((e) => e.name)], []);
});

test("normalise clamps hostile input and keeps the limits", () => {
  const cal = C.normalise({
    name: "<b>" + "x".repeat(500), months: Array.from({ length: 99 }, () => ({ days: 1e9 })),
    week: [], moons: Array.from({ length: 9 }, () => ({ period: -5, colour: "javascript:" })),
    leaps: [{ every: 0, month: 999, days: 0 }], epochWeekday: 99, era: { offset: "nope" },
  });
  assert.equal(cal.name.length, 60);
  assert.equal(cal.months.length, C.LIMITS.months);
  assert.equal(cal.months[0].days, C.LIMITS.monthDays);
  assert.deepEqual([...cal.week], ["Day 1"]);
  assert.equal(cal.moons.length, 3);
  assert.equal(cal.moons[0].period, 1);
  assert.ok(C.MOON_COLOURS.includes(cal.moons[0].colour));
  assert.equal(cal.leaps.length, 0, "a rule that adds no days is dropped");
  assert.equal(cal.epochWeekday, 0);
  assert.equal(cal.era.offset, 0);
  assert.equal(C.problems(C.normalise({ months: [{ days: 3 }], leaps: [{ every: 2, month: 0, days: -4 }] })).length, 1, "a month that can fall below 0 days");
  assert.equal(C.problems(C.normalise({ months: [{ days: 0 }], leaps: [{ every: 4, month: 0, days: 1 }, { every: 128, month: 0, days: -1 }] })).length, 0,
    "a leap month whose exceptions always meet its leap years is sound");
  assert.equal(C.problems(C.normalise({ months: [{ days: 0 }], leaps: [{ every: 4, month: 0, days: 1 }, { every: 6, month: 0, days: -1 }] })).length, 1,
    "every 6 years meets a year with no leap day (year 6)");
});

test("Themes survive a round trip and older files open on parchment", () => {
  assert.equal(C.normalise({}).theme, "Parchment");
  assert.equal(C.normalise({theme: "unknown"}).theme, "Parchment");
  for (const theme of C.THEMES) {
    assert.equal(C.normalise(JSON.parse(C.toJSON(C.normalise({theme})))).theme, theme);
  }
});

test("Share codes round-trip any text", () => {
  const cal = C.normalise({ name: "Ysseren · Ilse’s “almanac” — ñ 月", months: [{ name: "Ýlwen", days: 28 }] });
  const bytes = new TextEncoder().encode(C.toJSON(cal));
  const code = C.base64url(bytes);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  const back = JSON.parse(new TextDecoder().decode(C.unbase64url(code)));
  assert.deepEqual(back, JSON.parse(C.toJSON(cal)));
  assert.throws(() => C.unbase64url("not a code!"));
});

test("The page's five example calendars are sound", () => {
  const page = readFileSync(new URL("js/calendar.js", here), "utf8");
  const block = page.match(/const EXAMPLES = (\[[\s\S]*?\n {2}\]);/);
  assert.ok(block, "js/calendar.js declares const EXAMPLES = [...]");
  const examples = vm.runInNewContext(block[1]);
  assert.equal(examples.length, 5);
  for (const raw of examples) {
    const cal = C.normalise(raw);
    assert.deepEqual([...C.problems(cal)], [], `${cal.name} has no problems`);
    assert.equal(cal.months.length, raw.months.length, `${cal.name} keeps every month`);
    assert.equal(cal.events.length, raw.events.length, `${cal.name} keeps every event`);
    for (const e of raw.events) assert.ok(e.day <= raw.months[e.month].days || raw.leaps.some((r) => r.month === e.month), `${cal.name}: ${e.name} falls on a real day`);
    const first = C.toDayNumber(cal, { year: cal.present - 3, month: 0, day: 1 });
    for (let n = first; n < first + 3000; n++) {
      const d = C.fromDayNumber(cal, n);
      assert.equal(C.toDayNumber(cal, d), n, `${cal.name}: day ${n} round-trips`);
    }
  }
});

console.log(`ok - ${passed} calendar maker tests passed`);
