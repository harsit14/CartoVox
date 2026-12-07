// The owner's download counts at /stats/downloads: one page, one stylesheet
// and one script, all served by the Worker under a CSP that allows nothing
// from anywhere else (no inline script or style, no third-party anything).
// The script is written below as an ordinary function and sent as its own
// source text. It asks for the admin token (the same ADMIN_TOKEN as /admin),
// sends it only as a bearer header to /stats/downloads/data and /csv, and
// keeps it for this tab, or on this browser when "Remember" is ticked. A
// token remembered by /admin opens this page too.

export const STATS_HEADERS = {
  'cache-control': 'no-store',
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex, nofollow',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; "
    + "img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

export const STATS_STYLE = `
:root{color-scheme:dark;--page:#101217;--card:#191c22;--line:#30343e;--ink:#eeeae2;--ink2:#bfc3cd;
--muted:#9198a6;--gold:#e9c46a;--bar:#5598e7;--bad:#ef7478;font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink)}[hidden]{display:none!important}
a{color:var(--gold)}button,input{font:inherit;color:var(--ink)}
button{padding:7px 12px;border-radius:6px;border:1px solid var(--line);background:#21252d;cursor:pointer}
button:hover{border-color:#59616e}button.primary{background:var(--gold);color:#211a0d;border-color:var(--gold);font-weight:650}
button:focus-visible,input:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
input[type=password]{padding:8px 11px;border-radius:6px;border:1px solid var(--line);background:#11141a;min-width:0;flex:1}
input[type=checkbox]{accent-color:var(--gold)}label{color:var(--ink2)}
.login{max-width:420px;margin:12vh auto;padding:26px;background:var(--card);border:1px solid var(--line);border-radius:8px}
.login h1{margin:0 0 6px;font:600 22px Georgia,serif;color:var(--gold)}.login p{margin:0 0 16px;color:var(--muted)}
.row{display:flex;gap:8px;margin-bottom:10px}#msg{min-height:1.5em;margin-top:8px;color:var(--bad)}
main{max-width:1180px;margin:0 auto;padding:22px 22px 60px}
.head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:18px}
.head h1{margin:0;font:600 24px Georgia,serif;color:var(--gold)}.head p{margin:2px 0 0;color:var(--muted);font-size:12.5px}
.actions{display:flex;gap:8px}
.totals{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px 16px;min-width:0}
.card h2{margin:0 0 10px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600}
.big{font-size:28px;font-weight:650;letter-spacing:-.02em}.sub{color:var(--muted);font-size:12px}
.chart{display:flex;align-items:flex-end;gap:2px;height:140px;border-bottom:1px solid var(--line)}
.chart span{flex:1;min-width:2px;background:var(--bar);border-radius:1px 1px 0 0}.chart span.zero{background:var(--line)}
.axis{display:flex;justify-content:space-between;color:var(--muted);font-size:11.5px;margin-top:4px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px;margin:12px 0}
.scroll{max-height:360px;overflow:auto}table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #262a33;vertical-align:top;overflow-wrap:break-word}
td:first-child{overflow-wrap:anywhere}
th{color:var(--muted);font-weight:600;font-size:12px;position:sticky;top:0;background:var(--card)}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.empty{color:var(--muted);margin:6px 0}
`;

export const STATS_PAGE = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Download clicks · CartoVox</title>
<link rel="stylesheet" href="/stats/downloads/style"></head><body>
<form id="login" class="login"><h1>Download clicks</h1><p>Every download click on cartovox.org.</p>
  <div class="row"><input id="token" type="password" placeholder="Admin token" aria-label="Admin token" autocomplete="current-password" required><button class="primary">Open</button></div>
  <label><input id="remember" type="checkbox"> Remember on this browser</label><div id="msg" role="alert"></div>
</form>
<main id="app" hidden>
  <div class="head"><div><h1>Download clicks</h1><p id="stamp"></p></div>
    <div class="actions"><button type="button" id="refresh">Refresh</button><button type="button" id="csv">Download CSV</button><button type="button" id="signout">Sign out</button></div></div>
  <div class="totals" id="totals"></div>
  <section class="card"><h2>Clicks per day, last 90 days (UTC)</h2><div class="chart" id="chart" role="img"></div><div class="axis" id="axis"></div></section>
  <div class="grid" id="tables"></div>
  <section class="card"><h2>Latest 200 clicks</h2><div class="scroll" id="latest"></div></section>
</main>
<script src="/stats/downloads/script"></script></body></html>`;

/* global document, sessionStorage, localStorage, fetch, URL */
function statsApp() {
  const KEY = 'cartovox-downloads-token';
  const ADMIN_KEY = 'cartovox-delta-admin-token';
  const $ = id => document.getElementById(id);
  const safe = fn => { try { return fn(); } catch (e) { return null; } };
  let token = safe(() => sessionStorage.getItem(KEY)) || safe(() => localStorage.getItem(KEY))
    || safe(() => localStorage.getItem(ADMIN_KEY)) || '';

  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (cls) node.className = cls;
    return node;
  };
  const num = v => (Number(v) || 0).toLocaleString();
  const PLATFORMS = { 'macos-arm64': 'macOS Apple Silicon', 'macos-intel': 'macOS Intel', macos: 'macOS',
    windows: 'Windows', 'linux-appimage': 'Linux AppImage', 'linux-deb': 'Linux .deb',
    'linux-portable': 'Linux portable', linux: 'Linux', checksums: 'Checksums', 'release-page': 'Release page',
    other: 'Other' };
  const platform = key => PLATFORMS[key] || key;

  function forget() {
    token = '';
    safe(() => sessionStorage.removeItem(KEY));
    safe(() => localStorage.removeItem(KEY));
  }

  async function call(path) {
    const response = await fetch(path, { headers: { authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (response.status === 401 || response.status === 503) {
      const body = await response.json().catch(() => ({}));
      forget();
      const error = new Error(body.error || 'Not signed in.');
      error.auth = true;
      throw error;
    }
    if (!response.ok) throw new Error('The report could not be loaded (' + response.status + ').');
    return response;
  }

  function grid(headers, rows) {
    if (!rows.length) return el('p', 'No clicks yet.', 'empty');
    const t = el('table');
    const head = el('tr');
    headers.forEach(([label, numeric]) => head.append(el('th', label, numeric ? 'n' : '')));
    const thead = el('thead');
    thead.append(head);
    const body = el('tbody');
    rows.forEach(cells => {
      const tr = el('tr');
      cells.forEach((cell, i) => tr.append(el('td', cell, headers[i][1] ? 'n' : '')));
      body.append(tr);
    });
    t.append(thead, body);
    return t;
  }

  function table(title, headers, rows) {
    const card = el('section', null, 'card');
    const wrap = el('div', null, 'scroll');
    wrap.append(grid(headers, rows));
    card.append(el('h2', title), wrap);
    return card;
  }

  function render(d) {
    $('stamp').textContent = 'Updated ' + new Date(d.generated_at).toLocaleString()
      + (d.totals.first_at ? ' · counting since ' + new Date(d.totals.first_at).toLocaleDateString() : '');
    const last7 = d.daily.slice(-7).reduce((sum, row) => sum + row.total, 0);
    const last90 = d.daily.reduce((sum, row) => sum + row.total, 0);
    $('totals').replaceChildren(...[['All time', d.totals.total], ['Last 7 days', last7],
      ['Last 30 days', d.totals.last_30], ['Last 90 days', last90]].map(([label, value]) => {
      const card = el('div', null, 'card');
      card.append(el('h2', label), el('div', num(value), 'big'));
      return card;
    }));

    const peak = Math.max(1, ...d.daily.map(row => row.total));
    $('chart').replaceChildren(...d.daily.map(row => {
      const bar = el('span', null, row.total ? '' : 'zero');
      bar.style.height = row.total ? Math.max(2, (row.total / peak) * 100) + '%' : '1px';
      bar.title = row.day + ': ' + num(row.total);
      return bar;
    }));
    $('chart').setAttribute('aria-label', 'Clicks per day for the last 90 days, at most ' + num(peak) + ' in a day');
    $('axis').replaceChildren(el('span', d.daily[0].day), el('span', 'peak ' + num(peak) + ' a day'),
      el('span', d.daily[d.daily.length - 1].day));

    const counts = [['All time', true], ['Last 30 days', true]];
    const rows = (list, label) => list.map(row => [...label(row), num(row.total), num(row.last_30)]);
    $('tables').replaceChildren(
      table('By file', [['File', false], ['Platform', false], ...counts], rows(d.files, r => [r.file, platform(r.platform)])),
      table('By platform', [['Platform', false], ...counts], rows(d.platforms, r => [platform(r.platform)])),
      table('By version', [['Version', false], ...counts], rows(d.versions, r => [r.version])),
      table('By page clicked on', [['Page or referring site', false], ...counts], rows(d.sources, r => [r.source])),
      table('By country', [['Country', false], ...counts], rows(d.countries, r => [r.country || 'unknown'])),
    );

    $('latest').replaceChildren(grid([['Time (UTC)', false], ['File', false], ['Version', false],
      ['Platform', false], ['Page', false], ['Country', false]], d.latest.map(r => [r.at.replace('T', ' ').slice(0, 19),
      r.file, r.version, platform(r.platform), r.source, r.country || ''])));
  }

  function showLogin(message) {
    $('app').hidden = true;
    $('login').hidden = false;
    $('msg').textContent = message || '';
    $('token').focus();
  }

  async function load() {
    try {
      const response = await call('/stats/downloads/data');
      render(await response.json());
      $('login').hidden = true;
      $('app').hidden = false;
    } catch (error) {
      if (error.auth) showLogin(error.message);
      else if ($('app').hidden) showLogin(error.message);
      else $('stamp').textContent = error.message;
    }
  }

  $('login').addEventListener('submit', event => {
    event.preventDefault();
    token = $('token').value.trim();
    $('token').value = '';
    safe(() => sessionStorage.setItem(KEY, token));
    if ($('remember').checked) safe(() => localStorage.setItem(KEY, token));
    load();
  });
  $('refresh').addEventListener('click', load);
  $('signout').addEventListener('click', () => { forget(); showLogin('Signed out.'); });
  $('csv').addEventListener('click', async () => {
    try {
      const response = await call('/stats/downloads/csv');
      const blob = await response.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'cartovox-download-clicks-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch (error) {
      if (error.auth) showLogin(error.message);
      else $('stamp').textContent = error.message;
    }
  });

  if (token) load(); else showLogin('');
}

// Wrangler's bundler (keepNames) rewrites named inner functions as
// __name(fn, "name"), and its helper is not inside statsApp's source text,
// so the served script defines a stand-in first (as /admin does).
export const STATS_SCRIPT = `var __name = function (fn) { return fn; };\n(${statsApp.toString()})();\n`;
