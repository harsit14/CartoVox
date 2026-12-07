// Download clicks: every download link on the site goes through this script,
// which counts the click and sends the browser on to the same GitHub address
// the link used before.
//
//   /get/<tag>/<file>     → …/releases/download/<tag>/<file>  (the homepage's files)
//   /get/<tag>            → …/releases/tag/<tag>               ("All files")
//   /get/latest/<file>    → …/releases/latest/download/<file>
//   /get/latest, /download, /beta → …/releases/latest
//
// The path after /get/ is GitHub's own path after /releases/download/, so a
// release only changes the version in the link; tools/stamp-assets.py turns
// any direct GitHub release link in a page into this form.
//
// One row per click in the D1 table download_clicks: UTC time, file, version,
// platform (from the file name), the site page the link was on (or the other
// site's host, or 'direct') and the country Cloudflare reports. Never an IP
// address, user agent, cookie or identifier. The write runs after the redirect
// has been answered (ctx.waitUntil) and its failure is only logged, so
// counting can never delay or stop a download. The table is created on the
// first write an isolate makes (CREATE TABLE IF NOT EXISTS): no migration.
//
// The owner reads the counts at /stats/downloads (downloads-page.js), signed
// in with the same ADMIN_TOKEN as /admin; the data comes from
// /stats/downloads/data and /stats/downloads/csv with a bearer header.

import { STATS_HEADERS, STATS_PAGE, STATS_SCRIPT, STATS_STYLE } from './downloads-page.js';

const RELEASES = 'https://github.com/harsit14/cartovox-releases/releases';
const TAG = /^v\d+(?:\.\d+){0,3}(?:-[0-9A-Za-z.]{1,20})?$/;
const FILE = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,159}$/;
const SITE_HOSTS = new Set(['cartovox.org', 'www.cartovox.org']);
// Link unfurlers and crawlers fetch /download too; they are not people.
// The user agent is only tested here, never stored.
const ROBOT = /bot\b|bot\/|crawler|spider|slurp|preview|facebookexternalhit|embedly|curl\/|wget\/|python-requests|headless/i;

export const DOWNLOAD_PATH = /^\/(get(\/|$)|download\/?$|beta\/?$)/;

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS download_clicks (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, file TEXT NOT NULL,
    version TEXT NOT NULL, platform TEXT NOT NULL, source TEXT NOT NULL, country TEXT)`,
  'CREATE INDEX IF NOT EXISTS download_clicks_at ON download_clicks(at)',
];

const RELEASE_PAGE = 'release page';

export function platformOf(file) {
  if (!file || file === RELEASE_PAGE) return 'release-page';
  if (/SHA256SUMS/i.test(file)) return 'checksums';
  if (/macOS-arm64|macOS-aarch64/i.test(file)) return 'macos-arm64';
  if (/macOS-(x64|x86_64|intel)/i.test(file)) return 'macos-intel';
  if (/macOS|\.dmg$/i.test(file)) return 'macos';
  if (/Windows|\.exe$|\.msi$/i.test(file)) return 'windows';
  if (/\.AppImage$/i.test(file)) return 'linux-appimage';
  if (/\.deb$/i.test(file)) return 'linux-deb';
  if (/Linux.*portable|portable.*\.tar\.gz$/i.test(file)) return 'linux-portable';
  if (/Linux/i.test(file)) return 'linux';
  return 'other';
}

function versionOf(tag, file) {
  if (tag) return tag.slice(1);
  const match = /^CartoVox-(\d+(?:\.\d+){0,3})-/.exec(file || '');
  return match ? match[1] : 'latest';
}

// The GitHub address for a site path, or null: only release pages and
// release files of harsit14/cartovox-releases, built from a fixed prefix and
// checked segments, so no other address can come out of here.
export function resolveTarget(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  let url = null;
  let tag = null;
  let file = null;
  if (path === '/download' || path === '/beta' || path === '/get/latest') {
    url = `${RELEASES}/latest`;
  } else {
    const parts = path.split('/').slice(2);
    if (parts.length === 1 && TAG.test(parts[0])) {
      [tag] = parts;
      url = `${RELEASES}/tag/${tag}`;
    } else if (parts.length === 2 && FILE.test(parts[1]) && parts[0] === 'latest') {
      [, file] = parts;
      url = `${RELEASES}/latest/download/${file}`;
    } else if (parts.length === 2 && FILE.test(parts[1]) && TAG.test(parts[0])) {
      [tag, file] = parts;
      url = `${RELEASES}/download/${tag}/${file}`;
    }
  }
  if (!url || !new URL(url).href.startsWith(`${RELEASES}/`)) return null;
  const name = file || RELEASE_PAGE;
  return { url, file: name, version: versionOf(tag, file), platform: platformOf(name) };
}

const clip = (value, size) => String(value).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, size);

// The page a click came from: the path alone on this site (no query or
// fragment), the host alone for another site, 'direct' with no referrer.
export function sourceOf(request) {
  const referrer = request.headers.get('referer');
  if (!referrer) return 'direct';
  let from;
  try { from = new URL(referrer); } catch { return 'unknown'; }
  const host = from.hostname.toLowerCase();
  if (SITE_HOSTS.has(host) || host === new URL(request.url).hostname.toLowerCase()) {
    return clip(from.pathname, 200) || '/';
  }
  return clip(host, 120) || 'unknown';
}

const readiness = new WeakSet();

async function ensureTable(db) {
  if (readiness.has(db)) return;
  await db.batch(SCHEMA.map(sql => db.prepare(sql)));
  readiness.add(db);
}

export async function recordClick(db, row) {
  const insert = () => db.prepare('INSERT INTO download_clicks (at, file, version, platform, source, country) '
    + 'VALUES (?, ?, ?, ?, ?, ?)').bind(row.at, row.file, row.version, row.platform, row.source, row.country);
  if (readiness.has(db)) {
    try { await insert().run(); return; } catch (error) {
      if (!/no such table/i.test(error?.message || '')) throw error;
      readiness.delete(db);
    }
  }
  await db.batch([...SCHEMA.map(sql => db.prepare(sql)), insert()]);
  readiness.add(db);
}

export function handleDownload(request, env, ctx) {
  const target = resolveTarget(new URL(request.url).pathname);
  // Not a release address: the site's ordinary 404 page.
  if (!target) return env.ASSETS.fetch(request);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  if (request.method === 'GET' && !ROBOT.test(request.headers.get('user-agent') || '')) {
    try {
      const row = { at: new Date().toISOString(), file: target.file, version: target.version,
        platform: target.platform, source: sourceOf(request),
        country: request.cf?.country ? clip(request.cf.country, 4) : null };
      const write = Promise.resolve()
        .then(() => recordClick(env.DB, row))
        .catch(error => console.error('Download click not recorded:', error?.message || String(error)));
      ctx?.waitUntil?.(write);
    } catch (error) {
      console.error('Download click not recorded:', error?.message || String(error));
    }
  }
  return new Response(null, { status: 302, headers: {
    location: target.url,
    'cache-control': 'no-store',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-robots-tag': 'noindex',
  } });
}

// ---------- the owner's view ----------

function sameText(a, b) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) diff |= (left[i] || 0) ^ (right[i] || 0);
  return diff === 0;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: {
    'content-type': 'application/json; charset=utf-8', ...STATS_HEADERS } });
}

function refusal(env, request) {
  const token = String(env.ADMIN_TOKEN || '').trim();
  if (!token) return json({ error: 'The admin password (ADMIN_TOKEN) is not set on this service.' }, 503);
  const header = (request.headers.get('authorization') || '').trim();
  if (!sameText(header, `Bearer ${token}`)) {
    return json({ error: 'That is not the admin token for cartovox.org.' }, 401);
  }
  return null;
}

const DAY_MS = 86400000;
const COLUMNS = ['at', 'file', 'version', 'platform', 'source', 'country'];

export async function report(db, nowMs = Date.now()) {
  await ensureTable(db);
  const since90 = new Date(nowMs - 89 * DAY_MS).toISOString().slice(0, 10);
  const since30 = new Date(nowMs - 30 * DAY_MS).toISOString();
  const grouped = (columns) => db.prepare(`SELECT ${columns}, COUNT(*) AS total,
      SUM(CASE WHEN at >= ?1 THEN 1 ELSE 0 END) AS last_30
    FROM download_clicks GROUP BY ${columns} ORDER BY total DESC, ${columns} LIMIT 300`).bind(since30);
  const [totals, daily, files, platforms, versions, sources, countries, latest] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS total, SUM(CASE WHEN at >= ?1 THEN 1 ELSE 0 END) AS last_30,
      MIN(at) AS first_at FROM download_clicks`).bind(since30),
    db.prepare(`SELECT substr(at, 1, 10) AS day, COUNT(*) AS total FROM download_clicks
      WHERE at >= ?1 GROUP BY day ORDER BY day`).bind(since90),
    grouped('file, platform'),
    grouped('platform'),
    grouped('version'),
    grouped('source'),
    grouped('country'),
    db.prepare(`SELECT ${COLUMNS.join(', ')} FROM download_clicks ORDER BY id DESC LIMIT 200`),
  ]);
  const byDay = new Map(daily.results.map(row => [row.day, row.total]));
  const days = [];
  for (let i = 89; i >= 0; i -= 1) {
    const day = new Date(nowMs - i * DAY_MS).toISOString().slice(0, 10);
    days.push({ day, total: byDay.get(day) || 0 });
  }
  const row = totals.results[0] || {};
  return { generated_at: new Date(nowMs).toISOString(),
    totals: { total: row.total || 0, last_30: row.last_30 || 0, first_at: row.first_at || null },
    daily: days, files: files.results, platforms: platforms.results, versions: versions.results,
    sources: sources.results, countries: countries.results, latest: latest.results };
}

function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // A leading =, +, -, @ would be read as a formula by a spreadsheet.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function csv(db) {
  await ensureTable(db);
  const { results } = await db.prepare(`SELECT ${COLUMNS.join(', ')} FROM download_clicks
    ORDER BY id LIMIT 200000`).all();
  return '﻿' + [COLUMNS, ...results.map(row => COLUMNS.map(key => row[key]))]
    .map(cells => cells.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export const STATS_PATH = /^\/stats\/downloads(\/|$)/;

export async function handleStats(request, env) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  const asset = (body, type) => new Response(body, { headers: { 'content-type': type, ...STATS_HEADERS } });
  if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET' } });
  if (path === '/stats/downloads') return asset(STATS_PAGE, 'text/html; charset=utf-8');
  if (path === '/stats/downloads/script') return asset(STATS_SCRIPT, 'application/javascript; charset=utf-8');
  if (path === '/stats/downloads/style') return asset(STATS_STYLE, 'text/css; charset=utf-8');
  if (path !== '/stats/downloads/data' && path !== '/stats/downloads/csv') return json({ error: 'Not found.' }, 404);
  const refused = refusal(env, request);
  if (refused) return refused;
  try {
    if (path === '/stats/downloads/data') return json(await report(env.DB));
    return new Response(await csv(env.DB), { headers: { ...STATS_HEADERS,
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="cartovox-download-clicks-${new Date().toISOString().slice(0, 10)}.csv"` } });
  } catch (error) {
    console.error('Download report failed:', error?.message || String(error));
    return json({ error: 'The download report could not be read from the database.' }, 500);
  }
}
