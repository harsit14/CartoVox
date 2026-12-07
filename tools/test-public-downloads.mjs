// node tools/test-public-downloads.mjs — checks worker/public-downloads.js
// without Cloudflare: live counts, refusals, the D1 memory and the snapshot.
import assert from 'node:assert/strict';
import { handlePublicDownloads, tally, largest } from '../worker/public-downloads.js';

const release = (n) => [{ assets: [
  { name: 'CartoVox-1.1.5-Windows-Setup.exe', download_count: n },
  { name: 'CartoVox-1.1.5-macOS-arm64.dmg', download_count: 2 },
  { name: 'CartoVox-1.1.5-Linux-x64.deb', download_count: 1 },
  { name: 'cartovox-update.json', download_count: 999 },
  { name: 'SHA256SUMS.txt', download_count: 999 },
  { name: 'CartoVox-1.1.5-macOS-arm64-update.zip', download_count: 999 },
] }];

class FakeDB {
  constructor() { this.row = null; }
  prepare(sql) {
    const db = this;
    return {
      args: [],
      bind(...args) { this.args = args; return this; },
      async run() {
        if (sql.startsWith('INSERT')) {
          const [total, windows, macos, linux, updated] = this.args;
          if (!db.row || total >= db.row.total) db.row = { total, windows, macos, linux, updated };
        }
      },
      async first() { return db.row; },
    };
  }
}
const ok = (data) => async () => new Response(JSON.stringify(data));
const refused = async () => new Response('{"message":"API rate limit exceeded"}', { status: 403 });
const request = new Request('https://cartovox.org/downloads.json');
const run = async (env, fetcher, snapshot) => {
  const response = await handlePublicDownloads(request, null, env, fetcher, null, snapshot);
  return [response.status, await response.json()];
};

assert.deepEqual(tally(release(10)), { total: 13, windows: 10, macos: 2, linux: 1 });
assert.equal(largest(null, { total: 0, windows: 0, macos: 0, linux: 0 }), null);

const snapshot = { total: 5, windows: 3, macos: 1, linux: 1, updated: '2026-12-07T00:00:00Z' };
const db = new FakeDB();

// Refused with nothing remembered: the snapshot shows, marked stale.
let [status, data] = await run({ DB: db }, refused, snapshot);
assert.equal(status, 200); assert.equal(data.total, 5); assert.equal(data.stale, true);

// A live answer shows and is remembered.
[status, data] = await run({ DB: db }, ok(release(10)), snapshot);
assert.equal(status, 200); assert.equal(data.total, 13); assert.equal(data.stale, undefined);
assert.equal(db.row.total, 13);

// Refused again: the remembered count, not the older snapshot.
[status, data] = await run({ DB: db }, refused, snapshot);
assert.equal(data.total, 13); assert.equal(data.stale, true);

// A smaller live count never lowers the number.
[status, data] = await run({ DB: db }, ok(release(1)), snapshot);
assert.equal(data.total, 13); assert.equal(db.row.total, 13);

// The token is sent when set; pages are followed past 100 releases.
let seen = [];
const paged = async (url, init) => {
  seen.push([url, init.headers.authorization]);
  const page = Number(new URL(url).searchParams.get('page'));
  return new Response(JSON.stringify(page === 1 ? Array.from({ length: 100 }, () => release(1)[0]) : release(50)));
};
[status, data] = await run({ DB: new FakeDB(), GITHUB_TOKEN: 't' }, paged, snapshot);
assert.equal(seen.length, 2); assert.equal(seen[0][1], 'Bearer t');
assert.equal(data.total, 100 * 4 + 53);

// No token, no D1, no snapshot, refused: 503, and the page stays hidden.
[status] = await run({}, refused, null);
assert.equal(status, 503);

console.log('public downloads: all checks passed');
