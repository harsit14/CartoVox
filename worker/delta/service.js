// CartoVox Delta service: a Cloudflare Worker over a D1 database.
//
// Delta builds (up to Delta V16.1, the last) call two routes:
//   POST /v1/activate  register a computer under an access code's digest
//   POST /v1/events    a batch of usage events (empty = a check-in)
// CartoVox 1.0 has no access codes. Its usage report is opt-in, off by
// default, and registers with
//   POST /v1/register  {install_id, facts} -> {token, status}
// then sends the same /v1/events batches, and may ask
//   POST /v1/forget    {install_id, token} -> {status: "forgotten", deleted}
// for everything it sent to be deleted. No route stores an IP address.
// An anonymous install carries no
// code and belongs to no person's slot: it sits under the reserved slot
// "anonymous", known only by the random 32-hex id the app made when the
// author opted in (a Reset makes a new one), with the same facts and event
// shapes a Delta build sends.
// Every answer carries the status of the install's code (or of the reserved
// row), which is how a code is revoked and anonymous reports switched off.
//
// The owner reads the results at /admin (the dashboard in admin.js, which
// asks for the admin token once) or through /v1/admin/report;
// /v1/admin/codes/<slot> revokes, restores or changes how many computers a
// code may unlock.

import { ADMIN_HEADERS, ADMIN_PAGE, ADMIN_SCRIPT } from './admin.js';
import CODES from './codes.js';

const KINDS = new Set(['session', 'feature', 'error', 'perf']);

// The tables, one statement each (D1 runs a batch of prepared statements).
// Applied on the first request an isolate serves; every statement is
// idempotent; login assets and authentication do not need these writes.
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS codes (
    digest TEXT PRIMARY KEY, slot TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
    max_installs INTEGER NOT NULL DEFAULT 3, note TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')))`,
  `CREATE TABLE IF NOT EXISTS installs (
    id TEXT PRIMARY KEY, slot TEXT NOT NULL REFERENCES codes(slot), token_hash TEXT NOT NULL,
    first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, app_version TEXT, release TEXT,
    os TEXT, os_version TEXT, arch TEXT, cpu_count INTEGER, memory_gb REAL,
    event_count INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS installs_slot ON installs(slot)',
  // Bounds the daily anonymous-registration count to the last day's rows.
  'CREATE INDEX IF NOT EXISTS installs_slot_first_seen ON installs(slot, first_seen)',
  `CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT, install_id TEXT NOT NULL, slot TEXT NOT NULL,
    at TEXT NOT NULL, received_at TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL,
    session TEXT, props TEXT)`,
  'CREATE INDEX IF NOT EXISTS events_slot_at ON events(slot, at)',
  'CREATE INDEX IF NOT EXISTS events_kind_name ON events(kind, name)',
  'CREATE INDEX IF NOT EXISTS events_install_received ON events(install_id, received_at)',
  'CREATE INDEX IF NOT EXISTS events_at ON events(at)',
  'CREATE INDEX IF NOT EXISTS events_kind_at ON events(kind, at)',
];

const readiness = new WeakMap();

// The reserved codes row every anonymous install hangs from. Its digest is
// not 32 hex, so /v1/activate can never match it; revoking the slot through
// /v1/admin/codes/anonymous switches anonymous reports off.
export const ANON_SLOT = 'anonymous';
const ANON_DIGEST = 'anonymous';

// Tables, then every issued Delta code (codes.js, frozen since Delta
// ended), then the anonymous row. INSERT OR IGNORE never brings a
// withdrawn code, or switched-off anonymous reports, back.
export async function ensureReady(env) {
  let ready = readiness.get(env.DB);
  if (!ready) {
    ready = (async () => {
      const statements = SCHEMA.map(sql => env.DB.prepare(sql));
      const rows = Object.entries(CODES.codes || {});
      // D1 allows 100 bound values per statement: 33 codes use 99.
      // One batch also keeps cold-start setup plus a report under the free
      // plan's 50-query limit for the current issued-code list.
      for (let i = 0; i < rows.length; i += 33) {
        const group = rows.slice(i, i + 33);
        statements.push(env.DB.prepare('INSERT OR IGNORE INTO codes (digest, slot, max_installs) VALUES '
          + group.map(() => '(?, ?, ?)').join(', '))
          .bind(...group.flatMap(([digest, slot]) => [digest, slot, Number(CODES.max_installs || 3)])));
      }
      statements.push(env.DB.prepare(`INSERT OR IGNORE INTO codes (digest, slot, max_installs, note)
        VALUES (?, ?, 0, 'CartoVox 1.0 opt-in reports')`).bind(ANON_DIGEST, ANON_SLOT));
      await env.DB.batch(statements);
    })().catch(error => { readiness.delete(env.DB); throw error; });
    readiness.set(env.DB, ready);
  }
  return ready;
}
const HEX32 = /^[0-9a-f]{32}$/;
const MAX_BODY_BYTES = 256 * 1024;
const MAX_EVENTS = 400;
const MAX_PROPS_BYTES = 6000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function now() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes = 32) {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return [...values].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function sameText(a, b) {
  const left = String(a || '');
  const right = String(b || '');
  let difference = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return difference === 0;
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return [null, json({ error: 'That batch is too large.' }, 413)];
  try {
    const body = JSON.parse(text || '{}');
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('not an object');
    return [body, null];
  } catch (_error) {
    return [null, json({ error: 'The request was not valid JSON.' }, 400)];
  }
}

function clip(value, length) {
  return typeof value === 'string' ? value.slice(0, length) : null;
}

function number(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

async function activate(request, env) {
  const [body, failure] = await readJson(request);
  if (failure) return failure;
  const digest = String(body.digest || '');
  const installId = String(body.install_id || '');
  if (!HEX32.test(digest) || !HEX32.test(installId)) {
    return json({ error: 'That request did not come from CartoVox.' }, 400);
  }
  const code = await env.DB.prepare('SELECT slot, status, max_installs FROM codes WHERE digest = ?')
    .bind(digest).first();
  if (!code) return json({ error: 'That access code is not recognised.', status: 'unknown' }, 403);
  if (code.status === 'revoked') {
    return json({ error: 'This access code has been withdrawn. Ask the project owner for a new one.',
      status: 'revoked' }, 403);
  }
  const existing = await env.DB.prepare('SELECT slot FROM installs WHERE id = ?').bind(installId).first();
  if (!existing || existing.slot !== code.slot) {
    const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM installs WHERE slot = ?')
      .bind(code.slot).first();
    if ((used?.n || 0) >= code.max_installs) {
      return json({ error: `This access code has already unlocked ${code.max_installs} computers. `
        + 'Ask the project owner to free one.', status: 'limit' }, 403);
    }
  }
  const token = randomHex(32);
  const facts = body.facts && typeof body.facts === 'object' ? body.facts : {};
  const stamp = now();
  await env.DB.prepare(`INSERT INTO installs (id, slot, token_hash, first_seen, last_seen, app_version,
      release, os, os_version, arch, cpu_count, memory_gb)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET slot = excluded.slot, token_hash = excluded.token_hash,
      last_seen = excluded.last_seen, app_version = excluded.app_version, release = excluded.release,
      os = excluded.os, os_version = excluded.os_version, arch = excluded.arch,
      cpu_count = excluded.cpu_count, memory_gb = excluded.memory_gb`)
    .bind(installId, code.slot, await sha256(token), stamp, stamp, clip(facts.app_version, 40),
      clip(facts.release, 40), clip(facts.os, 40), clip(facts.os_version, 80), clip(facts.arch, 40),
      number(facts.cpu_count), number(facts.memory_gb))
    .run();
  return json({ ok: true, token, slot: code.slot, status: 'active' });
}

// CartoVox 1.0: an opt-in install registers with no code. A known anonymous
// id is re-keyed (new token, fresh facts); an id a Delta code registered is
// never moved; at most ANON_DAILY_REGISTRATIONS new ids a day, so a script
// cannot fill the free D1 plan with endless installs.
async function register(request, env) {
  const [body, failure] = await readJson(request);
  if (failure) return failure;
  const installId = String(body.install_id || '');
  if (!HEX32.test(installId)) return json({ error: 'That request did not come from CartoVox.' }, 400);
  const anonymous = await env.DB.prepare('SELECT status FROM codes WHERE slot = ?').bind(ANON_SLOT).first();
  if (!anonymous || anonymous.status === 'revoked') {
    return json({ error: 'Anonymous usage reports are switched off.', status: 'revoked' }, 403);
  }
  const existing = await env.DB.prepare('SELECT slot FROM installs WHERE id = ?').bind(installId).first();
  if (existing && existing.slot !== ANON_SLOT) {
    return json({ error: 'That install id is already registered.', status: 'taken' }, 409);
  }
  if (!existing) {
    const since = new Date(Date.now() - 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const recent = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM installs WHERE slot = ? AND first_seen >= ?').bind(ANON_SLOT, since).first();
    if ((recent?.n || 0) >= Number(env.ANON_DAILY_REGISTRATIONS || 2000)) {
      return json({ error: 'The usage service is busy. CartoVox will try again later.', status: 'busy' }, 429);
    }
  }
  const token = randomHex(32);
  const facts = body.facts && typeof body.facts === 'object' ? body.facts : {};
  const stamp = now();
  // The WHERE keeps a Delta install where it is even if one registered
  // between the check above and this write.
  const written = await env.DB.prepare(`INSERT INTO installs (id, slot, token_hash, first_seen, last_seen,
      app_version, release, os, os_version, arch, cpu_count, memory_gb)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET token_hash = excluded.token_hash,
      last_seen = excluded.last_seen, app_version = excluded.app_version, release = excluded.release,
      os = excluded.os, os_version = excluded.os_version, arch = excluded.arch,
      cpu_count = excluded.cpu_count, memory_gb = excluded.memory_gb
    WHERE installs.slot = excluded.slot`)
    .bind(installId, ANON_SLOT, await sha256(token), stamp, stamp, clip(facts.app_version, 40),
      clip(facts.release, 40), clip(facts.os, 40), clip(facts.os_version, 80), clip(facts.arch, 40),
      number(facts.cpu_count), number(facts.memory_gb))
    .run();
  if (written?.meta && written.meta.changes === 0) {
    return json({ error: 'That install id is already registered.', status: 'taken' }, 409);
  }
  return json({ ok: true, token, status: 'active' });
}

async function events(request, env) {
  const [body, failure] = await readJson(request);
  if (failure) return failure;
  const installId = String(body.install_id || '');
  if (!HEX32.test(installId) || typeof body.token !== 'string') {
    return json({ error: 'That request did not come from CartoVox.', status: 'unknown_install' }, 401);
  }
  const install = await env.DB.prepare(`SELECT installs.slot, installs.token_hash, codes.status
      FROM installs JOIN codes ON codes.slot = installs.slot WHERE installs.id = ?`)
    .bind(installId).first();
  if (!install || !sameText(install.token_hash, await sha256(body.token))) {
    return json({ error: 'This computer is not registered for Delta.', status: 'unknown_install' }, 401);
  }
  if (install.status === 'revoked') {
    return json({ error: install.slot === ANON_SLOT ? 'Anonymous usage reports are switched off.'
      : 'This access code has been withdrawn.', status: 'revoked' }, 403);
  }
  const batch = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS) : [];
  const stamp = now();
  const since = new Date(Date.now() - 86400000).toISOString();
  const today = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM events WHERE install_id = ? AND received_at >= ?')
    .bind(installId, since).first();
  const room = Math.max(0, Number(env.DAILY_EVENT_LIMIT || 20000) - (today?.n || 0));
  const statements = [];
  let session = null;
  for (const event of batch.slice(0, room)) {
    if (!event || typeof event !== 'object' || !KINDS.has(event.k) || typeof event.n !== 'string') continue;
    const props = JSON.stringify(event.p && typeof event.p === 'object' ? event.p : {});
    if (props.length > MAX_PROPS_BYTES) continue;
    if (event.k === 'session' && event.n === 'start') session = event.p || {};
    statements.push(env.DB.prepare(`INSERT INTO events (install_id, slot, at, received_at, kind, name,
        session, props) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(installId, install.slot, clip(event.t, 40) || stamp, stamp, event.k,
        event.n.slice(0, 120), clip(event.s, 40), props));
  }
  statements.push(env.DB.prepare(`UPDATE installs SET last_seen = ?, event_count = event_count + ?,
      app_version = COALESCE(?, app_version), release = COALESCE(?, release) WHERE id = ?`)
    .bind(stamp, statements.length, clip(session?.app_version, 40), clip(session?.release, 40), installId));
  await env.DB.batch(statements);
  return json({ ok: true, status: 'active', accepted: statements.length - 1 });
}

// CartoVox 1.1.5: an author who turns reports off can ask for what their
// install sent to be deleted. The install's own token proves the id is
// theirs; every event under it, and the install row, go. An id the service
// does not know (already deleted, never registered) answers the same, so a
// retry after a lost reply is harmless. Only anonymous installs: a Delta
// computer's history stays the owner's to free (/v1/admin/codes/<slot>).
async function forget(request, env) {
  const [body, failure] = await readJson(request);
  if (failure) return failure;
  const installId = String(body.install_id || '');
  if (!HEX32.test(installId) || typeof body.token !== 'string') {
    return json({ error: 'That request did not come from CartoVox.' }, 400);
  }
  const install = await env.DB.prepare('SELECT slot, token_hash FROM installs WHERE id = ?')
    .bind(installId).first();
  if (!install) return json({ ok: true, status: 'forgotten', deleted: 0 });
  if (!sameText(install.token_hash, await sha256(body.token))) {
    return json({ error: 'This computer is not registered.', status: 'unknown_install' }, 401);
  }
  if (install.slot !== ANON_SLOT) {
    return json({ error: 'Only anonymous usage reports can be deleted here.', status: 'refused' }, 403);
  }
  const [removed] = await env.DB.batch([
    env.DB.prepare('DELETE FROM events WHERE install_id = ?').bind(installId),
    env.DB.prepare('DELETE FROM installs WHERE id = ?').bind(installId),
  ]);
  return json({ ok: true, status: 'forgotten', deleted: Number(removed?.meta?.changes || 0) });
}

function authorised(request, env) {
  // Both sides trimmed: a secret pasted with a trailing line break or space
  // could never match a header, and the owner saw only "Not authorised".
  const token = String(env.ADMIN_TOKEN || '').trim();
  const header = (request.headers.get('authorization') || '').trim();
  return Boolean(token) && sameText(header, `Bearer ${token}`);
}

const DAY_MS = 86400000;
// The per-minute workspace counts a Delta V2 page sends (not the per-tab
// ones, which count the same minutes again).
const ACTIVE_KEY = "'ui:time:%' AND key NOT LIKE 'ui:time:tab:%'";
// A Delta code's slot, or the reserved one CartoVox 1.0's anonymous reports use.
const SLOT = /^(D-\d{3,5}|anonymous)$/;

// ?days=7|30|90 (anything else: all time), ?tz=<minutes east of UTC> for the
// owner's own calendar days, ?exclude=D-051,... to leave test codes out, and
// ?slot=D-012 for one tester's numbers alone (exclude is then ignored).
// "anonymous" works in both: ?slot=anonymous for 1.0 reports alone,
// ?exclude=anonymous for Delta testers alone.
export function reportOptions(url) {
  const days = [7, 30, 90].includes(Number(url.searchParams.get('days')))
    ? Number(url.searchParams.get('days')) : 0;
  const tz = Number(url.searchParams.get('tz') || 0);
  const exclude = (url.searchParams.get('exclude') || '').split(',')
    .map(slot => slot.trim()).filter(slot => SLOT.test(slot)).slice(0, 20);
  const slot = SLOT.test(url.searchParams.get('slot') || '') ? url.searchParams.get('slot') : null;
  return { days, tz: Number.isInteger(tz) && Math.abs(tz) <= 840 ? tz : 0, exclude, slot };
}

// Event times are UTC ISO strings from the app ("2026-09-24T12:00:00+00:00"),
// so a bare "YYYY-MM-DDTHH:MM:SS" bound compares correctly as text and the
// events_at index keeps a ranged report from reading the whole table.
function stamp(ms) {
  return new Date(ms).toISOString().slice(0, 19);
}

function localDay(ms, tz) {
  return new Date(ms + tz * 60000).toISOString().slice(0, 10);
}

function round(value, places = 1) {
  const scale = 10 ** places;
  return Math.round((Number(value) || 0) * scale) / scale;
}

async function report(env, { days = 0, tz = 0, exclude = [], slot = null } = {}) {
  const nowMs = Date.now();
  const todayStart = Date.parse(`${localDay(nowMs, tz)}T00:00:00Z`) - tz * 60000;
  const sinceMs = days ? todayStart - (days - 1) * DAY_MS : null;
  const since = days ? stamp(sinceMs) : '0000';
  const until = '9999';
  const shift = `${tz >= 0 ? '+' : ''}${tz} minutes`;
  if (slot) exclude = [];
  const skipped = new Set(exclude);
  const inScope = code => (slot ? code === slot : !skipped.has(code));
  // Which events count: one tester's, or everyone's but the excluded codes.
  const scope = slot ? 'slot = ?'
    : exclude.length ? `slot NOT IN (${exclude.map(() => '?').join(', ')})` : '1 = 1';
  const binds = slot ? [slot] : exclude;

  // One D1 round trip for the report, with every SELECT in the same snapshot.
  const query = (sql, ...values) => env.DB.prepare(sql).bind(...values);
  const queries = {
    rollup: query(`SELECT slot, date(at, ?) AS day,
      CASE WHEN kind = 'feature' THEN CAST(strftime('%H', at, ?) AS INTEGER) END AS hour,
      kind, CASE WHEN kind IN ('session', 'perf') THEN name ELSE '' END AS name,
      COUNT(*) AS n, COUNT(DISTINCT install_id) AS computers,
      SUM(CASE WHEN kind = 'feature' THEN COALESCE((SELECT SUM(value)
        FROM json_each(events.props, '$.counts') WHERE key LIKE ${ACTIVE_KEY}), 1) END) AS active,
      SUM(json_extract(props, '$.seconds')) AS seconds,
      MAX(json_extract(props, '$.seconds')) AS longest,
      MAX(json_extract(props, '$.peak_rss_mb')) AS peak,
      SUM(kind = 'perf' AND COALESCE(json_extract(props, '$.status'), '') != 'completed') AS failed,
      SUM(kind = 'perf' AND json_extract(props, '$.status') = 'completed') AS completed,
      SUM(kind = 'perf' AND json_extract(props, '$.status') = 'cancelled') AS cancelled,
      SUM(kind = 'perf' AND json_extract(props, '$.status') = 'failed') AS failed_jobs,
      MAX(at) AS last_at
    FROM events WHERE at >= ? AND at < ? AND ${scope}
    GROUP BY slot, day, hour, kind, 5`, shift, shift, since, until, ...binds),
    runs: query(`SELECT slot, date(MAX(at), ?) AS day,
      MAX(json_extract(props, '$.seconds')) AS seconds
    FROM events WHERE kind = 'session' AND name IN ('end', 'alive') AND at >= ? AND at < ? AND ${scope}
    GROUP BY slot, session`, shift, since, until, ...binds),
    codes: query(`SELECT codes.slot, codes.status, codes.note, codes.max_installs,
      COUNT(installs.id) AS computers, MAX(installs.last_seen) AS last_seen,
      MIN(installs.first_seen) AS first_seen, MAX(installs.app_version) AS app_version,
      GROUP_CONCAT(DISTINCT installs.os) AS os
    FROM codes LEFT JOIN installs ON installs.slot = codes.slot
    GROUP BY codes.slot ORDER BY codes.slot`),
    machines: query(`SELECT slot, os, os_version, arch, cpu_count, memory_gb, app_version,
      release, first_seen, last_seen FROM installs ORDER BY last_seen DESC`),
    counted: query(`SELECT feature.key AS name, SUM(feature.value) AS uses,
      COUNT(DISTINCT events.slot) AS testers
    FROM events, json_each(events.props, '$.counts') AS feature
    WHERE events.kind = 'feature' AND events.name = 'counts' AND events.at >= ? AND events.at < ?
      AND ${scope.replace('slot', 'events.slot')}
    GROUP BY feature.key ORDER BY uses DESC LIMIT 600`, since, until, ...binds),
    jobTimings: query(`WITH ranked AS (
      SELECT name, CAST(json_extract(props, '$.seconds') AS REAL) AS seconds,
        ROW_NUMBER() OVER (PARTITION BY name ORDER BY CAST(json_extract(props, '$.seconds') AS REAL)) AS position,
        COUNT(*) OVER (PARTITION BY name) AS samples
      FROM events WHERE kind = 'perf' AND at >= ? AND at < ? AND ${scope}
        AND json_type(props, '$.seconds') IN ('integer', 'real') AND json_extract(props, '$.seconds') >= 0)
      SELECT name, COUNT(*) AS timed_runs, AVG(seconds) AS mean_seconds, MAX(seconds) AS longest_seconds,
        AVG(CASE WHEN position IN ((samples + 1) / 2, (samples + 2) / 2) THEN seconds END) AS median_seconds,
        MAX(CASE WHEN position = (samples * 95 + 99) / 100 THEN seconds END) AS p95_seconds
      FROM ranked GROUP BY name`, since, until, ...binds),
    failures: query(`SELECT name, COALESCE(json_extract(props, '$.failure'), '') AS failure,
      COALESCE(json_extract(props, '$.status'), '') AS status, COUNT(*) AS runs,
      ROUND(AVG(json_extract(props, '$.progress')), 0) AS mean_progress,
      ROUND(AVG(json_extract(props, '$.seconds')), 0) AS mean_seconds,
      MAX(json_extract(props, '$.message')) AS message
    FROM events WHERE kind = 'perf' AND COALESCE(json_extract(props, '$.status'), '') != 'completed'
      AND at >= ? AND at < ? AND ${scope}
    GROUP BY 1, 2, 3 ORDER BY runs DESC LIMIT 30`, since, until, ...binds),
    errors: query(`SELECT slot, at, name, json_extract(props, '$.where') AS place,
      json_extract(props, '$.type') AS type,
      json_extract(props, '$.message') AS message, json_extract(props, '$.stack') AS stack
    FROM events WHERE kind = 'error' AND at >= ? AND at < ? AND ${scope}
    ORDER BY id DESC LIMIT 60`, since, until, ...binds),
    errorGroups: query(`SELECT name, json_extract(props, '$.type') AS type,
      json_extract(props, '$.message') AS message, MAX(json_extract(props, '$.where')) AS place,
      COUNT(*) AS count, COUNT(DISTINCT slot) AS testers,
      GROUP_CONCAT(DISTINCT slot) AS slots, MIN(at) AS first_at, MAX(at) AS last_at,
      MAX(json_extract(props, '$.stack')) AS stack
    FROM events WHERE kind = 'error' AND at >= ? AND at < ? AND ${scope}
    GROUP BY 1, 2, 3 ORDER BY count DESC, last_at DESC LIMIT 40`, since, until, ...binds),
    gates: query(`SELECT COALESCE(json_extract(props, '$.state'), '') AS state,
      COUNT(*) AS shown, COUNT(DISTINCT slot) AS testers
    FROM events WHERE kind = 'session' AND name = 'gate' AND at >= ? AND at < ? AND ${scope}
    GROUP BY 1 ORDER BY shown DESC`, since, until, ...binds),
    unlocks: query(`SELECT COALESCE(json_extract(props, '$.ok'), 0) AS ok,
      COALESCE(json_extract(props, '$.reason'), '') AS reason, COUNT(*) AS attempts,
      COUNT(DISTINCT slot) AS testers,
      ROUND(AVG(json_extract(props, '$.seconds_on_gate')), 0) AS mean_seconds_on_gate,
      ROUND(MAX(json_extract(props, '$.seconds_on_gate')), 0) AS longest_seconds_on_gate,
      SUM(COALESCE(json_extract(props, '$.had_install'), 0)) AS had_install
    FROM events WHERE kind = 'session' AND name = 'unlock' AND at >= ? AND at < ? AND ${scope}
    GROUP BY 1, 2 ORDER BY ok DESC, attempts DESC`, since, until, ...binds),
    displays: query(`SELECT json_extract(props, '$.screen_width') AS width,
      json_extract(props, '$.screen_height') AS height,
      ROUND(json_extract(props, '$.pixel_ratio'), 2) AS scale, COUNT(DISTINCT install_id) AS computers
    FROM events WHERE kind = 'session' AND name = 'ui:window' AND json_extract(props, '$.screen_width') > 0
      AND at >= ? AND at < ? AND ${scope}
    GROUP BY 1, 2, 3 ORDER BY computers DESC LIMIT 12`, since, until, ...binds),
    gpus: query(`SELECT json_extract(props, '$.gpu') AS gpu, COUNT(DISTINCT install_id) AS computers,
      COUNT(DISTINCT slot) AS testers
    FROM events WHERE kind = 'session' AND name = 'ui:window' AND COALESCE(json_extract(props, '$.gpu'), '') != ''
      AND at >= ? AND at < ? AND ${scope}
    GROUP BY 1 ORDER BY computers DESC LIMIT 20`, since, until, ...binds),
    screens: query(`SELECT json_extract(props, '$.width') AS width,
      json_extract(props, '$.height') AS height, COUNT(DISTINCT install_id) AS computers
    FROM events WHERE kind = 'session' AND name = 'ui:window' AND at >= ? AND at < ? AND ${scope}
    GROUP BY 1, 2 ORDER BY computers DESC LIMIT 12`, since, until, ...binds),
    feed: query(`SELECT slot, at, kind, name, json_extract(props, '$.seconds') AS seconds,
      json_extract(props, '$.message') AS message, json_extract(props, '$.status') AS status,
      json_extract(props, '$.ok') AS ok, json_extract(props, '$.reason') AS reason,
      json_extract(props, '$.seconds_on_gate') AS seconds_on_gate,
      json_extract(props, '$.progress') AS progress
    FROM events WHERE at >= ? AND at < ? AND ${scope}
      AND ((kind = 'session' AND name IN ('start', 'end', 'unclean', 'unlock')) OR kind = 'error'
        OR (kind = 'perf' AND COALESCE(json_extract(props, '$.status'), '') != 'completed'))
    ORDER BY at DESC LIMIT 30`, since, until, ...binds)
  };
  if (days) {
    const from = stamp(sinceMs - days * DAY_MS);
    queries.before = query(`SELECT COUNT(DISTINCT slot) AS testers,
        COALESCE(SUM(kind = 'session' AND name = 'start'), 0) AS sessions,
        COALESCE(SUM(kind = 'error'), 0) AS errors, COALESCE(SUM(kind = 'perf'), 0) AS runs,
        COALESCE(SUM(CASE WHEN kind = 'feature' THEN COALESCE((SELECT SUM(value)
          FROM json_each(events.props, '$.counts') WHERE key LIKE ${ACTIVE_KEY}), 1) END), 0) AS active_minutes
      FROM events WHERE at >= ? AND at < ? AND ${scope}`, from, since, ...binds);
    queries.open = query(`SELECT ROUND(COALESCE(SUM(seconds), 0) / 3600.0, 1) AS hours
      FROM (SELECT MAX(json_extract(props, '$.seconds')) AS seconds FROM events
        WHERE kind = 'session' AND name IN ('end', 'alive') AND at >= ? AND at < ? AND ${scope}
        GROUP BY session)`, from, since, ...binds);
  }
  if (slot) queries.sessions = query(`SELECT session, MIN(at) AS started, MAX(at) AS last_at,
      MAX(CASE WHEN kind = 'session' AND name IN ('end', 'alive') THEN json_extract(props, '$.seconds') END) AS seconds,
      MAX(kind = 'session' AND name = 'end') AS closed,
      SUM(CASE WHEN kind = 'feature' THEN COALESCE((SELECT SUM(value)
        FROM json_each(events.props, '$.counts') WHERE key LIKE ${ACTIVE_KEY}), 1) END) AS active_minutes,
      SUM(kind = 'perf') AS jobs,
      SUM(kind = 'perf' AND COALESCE(json_extract(props, '$.status'), '') != 'completed') AS unfinished,
      SUM(kind = 'error') AS errors, MAX(json_extract(props, '$.app_version')) AS app_version
    FROM events WHERE slot = ? AND at >= ? AND at < ? AND session IS NOT NULL AND session != ''
    GROUP BY session ORDER BY started DESC LIMIT 60`, slot, since, until);
  const names = Object.keys(queries);
  const results = await env.DB.batch(Object.values(queries));
  const data = Object.fromEntries(names.map((name, i) => [name, results[i].results || []]));

  // One pass over the range does the totals, the days, each tester's
  // activity, the performance table and the hour-of-week grid. Feature rows
  // ("counts", flushed once a minute while someone clicks) are the bulk of
  // the table. Active minutes: Delta V2 pages count each minute with input
  // as ui:time:<workspace>; a Delta V1 row, which has none, counts as one.
  const rollup = data.rollup;

  const totals = { testers: 0, computers: 0, sessions: 0, hours: 0, errors: 0, runs: 0,
    failed_runs: 0, completed_jobs: 0, cancelled_jobs: 0, failed_jobs: 0, other_jobs: 0, active_minutes: 0, unclean: 0 };
  const byDay = new Map();
  const bySlot = new Map();
  const byJob = new Map();
  const heatmap = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const activeSlots = new Set();
  for (const row of rollup) {
    if (!row.day) continue;
    activeSlots.add(row.slot);
    const day = byDay.get(row.day) || { day: row.day, slots: new Set(), sessions: 0, seconds: 0,
      errors: 0, runs: 0, failed: 0, active_minutes: 0, unclean: 0 };
    byDay.set(row.day, day);
    day.slots.add(row.slot);
    const tester = bySlot.get(row.slot) || { sessions: 0, seconds: 0, errors: 0, runs: 0,
      active_minutes: 0, unclean: 0, last_event: '', days: {} };
    bySlot.set(row.slot, tester);
    if (row.last_at > tester.last_event) tester.last_event = row.last_at;
    if (row.kind === 'session' && row.name === 'start') {
      day.sessions += row.n; tester.sessions += row.n;
    } else if (row.kind === 'session' && row.name === 'unclean') {
      day.unclean += row.n; tester.unclean += row.n;
    } else if (row.kind === 'error') {
      day.errors += row.n; tester.errors += row.n;
    } else if (row.kind === 'perf') {
      day.runs += row.n; day.failed += row.failed || 0; tester.runs += row.n;
      totals.failed_runs += row.failed || 0;
      totals.completed_jobs += row.completed || 0;
      totals.cancelled_jobs += row.cancelled || 0;
      totals.failed_jobs += row.failed_jobs || 0;
      const job = byJob.get(row.name) || { name: row.name, runs: 0, seconds: 0, longest: 0, peak: null,
        unfinished: 0, completed: 0, cancelled: 0, failed: 0, slots: new Set() };
      byJob.set(row.name, job);
      job.runs += row.n; job.seconds += row.seconds || 0; job.unfinished += row.failed || 0;
      job.completed += row.completed || 0; job.cancelled += row.cancelled || 0; job.failed += row.failed_jobs || 0;
      job.longest = Math.max(job.longest, row.longest || 0);
      if (row.peak != null) job.peak = Math.max(job.peak || 0, row.peak);
      job.slots.add(row.slot);
    } else if (row.kind === 'feature') {
      const minutes = row.active ?? row.n;
      day.active_minutes += minutes; tester.active_minutes += minutes;
      tester.days[row.day] = (tester.days[row.day] || 0) + minutes;
      if (row.hour != null) heatmap[new Date(`${row.day}T00:00:00Z`).getUTCDay()][row.hour] += minutes;
    }
  }

  // How long each run was open: its clean end, or else the last heartbeat a
  // Delta V2 app sent before it crashed or was forced to quit. Counted on
  // the day the run was last heard from.
  const runs = data.runs;
  for (const run of runs) {
    const day = byDay.get(run.day);
    const tester = bySlot.get(run.slot);
    if (day) day.seconds += run.seconds || 0;
    if (tester) tester.seconds += run.seconds || 0;
  }
  for (const day of byDay.values()) {
    totals.sessions += day.sessions; totals.hours += day.seconds / 3600; totals.errors += day.errors;
    totals.runs += day.runs; totals.active_minutes += day.active_minutes; totals.unclean += day.unclean;
  }
  totals.testers = activeSlots.size;
  totals.hours = round(totals.hours);
  totals.other_jobs = Math.max(0, totals.runs - totals.completed_jobs - totals.cancelled_jobs - totals.failed_jobs);

  // Every calendar day in the range, empty ones included, so a quiet day
  // reads as zero instead of vanishing from the chart.
  const today = localDay(nowMs, tz);
  const first = days ? localDay(sinceMs, tz) : ([...byDay.keys()].sort()[0] || today);
  const firstMs = Math.max(Date.parse(`${first}T00:00:00Z`),
    Date.parse(`${today}T00:00:00Z`) - 399 * DAY_MS);
  const daily = [];
  for (let ms = firstMs; ms <= Date.parse(`${today}T00:00:00Z`); ms += DAY_MS) {
    const key = new Date(ms).toISOString().slice(0, 10);
    const day = byDay.get(key);
    daily.push({ day: key, testers: day ? day.slots.size : 0, sessions: day?.sessions || 0,
      hours: round((day?.seconds || 0) / 3600, 2), errors: day?.errors || 0, runs: day?.runs || 0,
      failed: day?.failed || 0, active_minutes: day?.active_minutes || 0, unclean: day?.unclean || 0 });
  }

  let previous = null;
  if (days) {
    const [before] = data.before;
    const [open] = data.open;
    previous = before ? { ...before, hours: open?.hours || 0 } : null;
  }

  const directory = data.codes.map(({ slot, status, note, computers }) => ({ slot, status, note, computers }));
  const codes = (data.codes).filter(code => inScope(code.slot));
  const testers = codes.map(code => {
    const seen = bySlot.get(code.slot);
    return { ...code, sessions: seen?.sessions || 0, hours: round((seen?.seconds || 0) / 3600),
      errors: seen?.errors || 0, runs: seen?.runs || 0, active_minutes: seen?.active_minutes || 0,
      unclean: seen?.unclean || 0,
      last_event: seen?.last_event || null, days: seen?.days || {} };
  });
  // The anonymous row is not an issued code.
  const issued = codes.filter(code => code.slot !== ANON_SLOT);
  totals.codes_issued = issued.length;
  totals.codes_activated = issued.filter(code => code.computers > 0).length;
  totals.codes_revoked = issued.filter(code => code.status === 'revoked').length;

  const machines = (data.machines)
    .filter(machine => inScope(machine.slot));
  totals.computers = machines.filter(machine => machine.last_seen >= since).length;
  const systems = [];
  for (const machine of machines) {
    const found = systems.find(row => row.os === machine.os && row.arch === machine.arch
      && row.app_version === machine.app_version);
    if (found) found.computers += 1;
    else systems.push({ os: machine.os, arch: machine.arch, app_version: machine.app_version, computers: 1 });
  }
  systems.sort((a, b) => b.computers - a.computers);

  const counted = data.counted;
  // Active minutes by workspace and by tab (Delta V2), apart from the clicks.
  const features = counted.filter(row => !row.name.startsWith('ui:time:')).slice(0, 500);
  const time = counted.filter(row => row.name.startsWith('ui:time:')).map(row => ({
    kind: row.name.startsWith('ui:time:tab:') ? 'tab' : 'workspace',
    name: row.name.replace(/^ui:time:(tab:)?/, ''), minutes: row.uses, testers: row.testers }));
  const failures = data.failures;
  const errors = data.errors;
  const errorGroups = data.errorGroups;
  // The unlock screen (Delta V2): why it came up, and how each Unlock went.
  const gates = data.gates;
  const unlocks = data.unlocks;
  // Screens and graphics processors (EULA 2.1, 6.3(a)): the window event a
  // Delta V2 page sends once per load.
  const displays = data.displays;
  const gpus = data.gpus;
  const screens = data.screens;
  const feed = data.feed;
  // One tester's sessions, newest first: when, how long, what happened.
  const sessions = slot ? data.sessions : [];
  for (const machine of machines) {
    if (machine.first_seen >= since) {
      feed.push({ slot: machine.slot, at: machine.first_seen, kind: 'activation', name: machine.os });
    }
  }
  feed.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));

  const timings = new Map(data.jobTimings.map(row => [row.name, row]));
  const performance = [...byJob.values()].map(job => {
    const timing = timings.get(job.name);
    return { name: job.name, runs: job.runs, timed_runs: timing?.timed_runs || 0,
      mean_seconds: timing ? round(timing.mean_seconds) : null,
      median_seconds: timing ? round(timing.median_seconds) : null,
      p95_seconds: timing ? round(timing.p95_seconds) : null,
      longest_seconds: timing ? round(timing.longest_seconds) : null,
      peak_mb: job.peak == null ? null : Math.round(job.peak), unfinished: job.unfinished,
      completed: job.completed, cancelled: job.cancelled, failed: job.failed,
      other: Math.max(0, job.runs - job.completed - job.cancelled - job.failed), testers: job.slots.size };
  }).sort((a, b) => b.runs - a.runs);

  return { generated_at: now(),
    range: { days, tz, exclude, slot, since: days ? stamp(sinceMs) : null,
      previous_since: days ? stamp(sinceMs - days * DAY_MS) : null },
    totals, previous, daily, heatmap, testers, features, performance, failures, errors,
    error_groups: errorGroups, systems, machines, screens, feed: feed.slice(0, 30), sessions, directory,
    time, gates, unlocks, displays, gpus,
    coverage: { first_day: [...byDay.keys()].sort()[0] || null,
      daily_truncated: Date.parse(first + 'T00:00:00Z') < firstMs,
      feature_limit: 500, features_truncated: counted.filter(row => !row.name.startsWith('ui:time:')).length > 500 || counted.length === 600, error_group_limit: 40, latest_error_limit: 60, session_limit: 60 } };
}

async function admin(request, env, path) {
  // Say which: a secret that never reached the Worker and a wrong password
  // both used to read "Not authorised", and the two need different fixes.
  if (!String(env.ADMIN_TOKEN || '').trim()) {
    return json({ error: 'The admin password (ADMIN_TOKEN) is not set on this service.' }, 503);
  }
  if (!authorised(request, env)) return json({ error: 'The admin token does not match this service. '
    + 'Use the cartovox Worker’s ADMIN_TOKEN; tester access codes cannot open this report.' }, 401);
  if (request.method === 'GET' && path === '/v1/admin/auth') return json({ ok: true });
  await ensureReady(env);
  if (request.method === 'GET' && path === '/v1/admin/report') {
    return json(await report(env, reportOptions(new URL(request.url))));
  }
  const match = path.match(/^\/v1\/admin\/codes\/(D-\d{3,5}|anonymous)$/);
  if (request.method === 'POST' && match) {
    const [body, failure] = await readJson(request);
    if (failure) return failure;
    const updates = [];
    if (body.status === 'active' || body.status === 'revoked') {
      updates.push(env.DB.prepare('UPDATE codes SET status = ? WHERE slot = ?').bind(body.status, match[1]));
    }
    if (Number.isInteger(body.max_installs) && body.max_installs >= 0 && body.max_installs <= 50) {
      updates.push(env.DB.prepare('UPDATE codes SET max_installs = ? WHERE slot = ?')
        .bind(body.max_installs, match[1]));
    }
    if (typeof body.note === 'string') {
      // A nickname for the owner's eyes only; blank clears it.
      const note = body.note.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40);
      updates.push(env.DB.prepare('UPDATE codes SET note = ? WHERE slot = ?').bind(note || null, match[1]));
    }
    if (body.free_computers === true) {
      updates.push(env.DB.prepare('DELETE FROM installs WHERE slot = ?').bind(match[1]));
    }
    if (!updates.length) return json({ error: 'Nothing to change.' }, 400);
    await env.DB.batch(updates);
    const code = await env.DB.prepare('SELECT slot, status, max_installs, note FROM codes WHERE slot = ?')
      .bind(match[1]).first();
    return code ? json({ ok: true, code }) : json({ error: 'No such code.' }, 404);
  }
  return json({ error: 'Not found.' }, 404);
}

export async function handle(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (path.startsWith('/v1/admin/')) return await admin(request, env, path);
      if (request.method === 'GET' && path === '/admin') {
        return new Response(ADMIN_PAGE, { headers: { 'content-type': 'text/html; charset=utf-8',
          ...ADMIN_HEADERS } });
      }
      if (request.method === 'GET' && path === '/admin/script') {
        return new Response(ADMIN_SCRIPT, { headers: {
          'content-type': 'application/javascript; charset=utf-8', ...ADMIN_HEADERS } });
      }
      if (['/v1/health', '/v1/activate', '/v1/register', '/v1/events', '/v1/forget'].includes(path)) {
        await ensureReady(env);
        if (request.method === 'GET' && path === '/v1/health') return json({ ok: true });
        if (request.method === 'POST' && path === '/v1/activate') return await activate(request, env);
        if (request.method === 'POST' && path === '/v1/register') return await register(request, env);
        if (request.method === 'POST' && path === '/v1/events') return await events(request, env);
        if (request.method === 'POST' && path === '/v1/forget') return await forget(request, env);
      }
      return json({ error: 'Not found.' }, 404);
    } catch (error) {
      const reason = error?.message || String(error);
      console.error('Delta request failed:', reason, error?.cause?.message || '');
      if (reason.includes('free tier daily row read limit')) {
        const retryAt = new Date((Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS).toISOString();
        return json({ error: 'Cloudflare’s daily database reading limit has been reached. '
          + 'Reporting resumes after the daily reset.', code: 'daily_read_limit', retry_at: retryAt }, 503);
      }
      return json({ error: 'The Delta service could not complete that request.' }, 500);
    }
}

export default { fetch: handle };
