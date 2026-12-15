// The downloadable run report, laid out the way an Allure report is.
//
// Allure is the format QA teams already read without instructions: a dark
// sidebar, an Overview of widgets (status, suites, trend, categories,
// environment), a Suites tree whose test page shows the execution as steps
// with the failure and its attachment in place, then Graphs and a Timeline.
// This is not Allure (that is a separate tool fed by allure-results files);
// it is our own document in that shape.
//
// Everything — styles, charts, the interactivity — is inlined, so the file
// opens correctly offline, from an email, a year after the release it
// describes. Allure's own output is a folder that must be served over HTTP.
//
// Deliberately CommonJS and free of any React or DOM reference, like its
// neighbours: the app imports it, and a Node script can render the identical
// document from an exported workspace without a browser.

// Escaped everywhere a value is interpolated. Test names, suite names and step
// labels are recorded from a live application, so `<`, `&` and quotes all
// genuinely occur — an unescaped one swallows the rest of the row, and a name
// containing a tag would let recorded content write markup into a document
// somebody forwards.
const esc = (v) =>
  String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Data handed to the page's own script. `</script>` inside a string would end
// the block early however well the JSON is formed, which is the one escape
// JSON.stringify does not make for you.
const jsonScript = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

const when = (ts) => (ts ? new Date(ts).toLocaleString() : '—');
const day = (ts) => {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// Allure's status colours, so the charts read the way the reader expects:
// green passed, red failed, grey for a test that has not run.
const C = { passed: '#97cc64', failed: '#fd5a3e', none: '#aaaaaa' };
const statusOf = (r) => (!r.latest ? 'none' : r.latest.status === 'failed' ? 'failed' : 'passed');

function msText(n) {
  n = Number(n) || 0;
  if (n < 1000) return `${Math.round(n)}ms`;
  if (n < 60000) return `${(n / 1000).toFixed(1)}s`;
  return `${Math.floor(n / 60000)}m ${Math.round((n % 60000) / 1000)}s`;
}

const STYLE = `
  :root { color-scheme: light; --pass:#97cc64; --passInk:#4d8a1c; --fail:#fd5a3e; --failInk:#c4321b; --none:#aaaaaa;
          --ink:#2b2f36; --dim:#7a818c; --line:#e6e8ec; --card:#ffffff; --bg:#f2f3f5; --side:#343434; --accent:#6aa8f7; }
  * { box-sizing: border-box; }
  html, body { height:100%; }
  body { margin:0; background:var(--bg); color:var(--ink); display:flex;
         font:14px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
  .side { width:200px; flex:0 0 200px; background:var(--side); color:#cfd2d6; display:flex; flex-direction:column;
          position:sticky; top:0; height:100vh; }
  .brand { display:flex; align-items:center; gap:10px; padding:18px 16px 20px; color:#fff; font-weight:800; font-size:15px; }
  .brand .mark { width:28px; height:28px; border-radius:7px; background:#5ff0c4; color:#06281f;
                 display:grid; place-items:center; font-weight:900; }
  .side a { display:flex; align-items:center; gap:11px; padding:10px 18px; color:inherit; text-decoration:none;
            font-size:13.5px; border-left:3px solid transparent; }
  .side a:hover { background:#3f3f3f; color:#fff; }
  .side a.on { background:#454545; color:#fff; border-left-color:var(--accent); }
  .side svg { width:17px; height:17px; flex:0 0 17px; }
  .side .foot { margin-top:auto; padding:14px 16px; font-size:10.5px; color:#8d9196; line-height:1.45; }
  main { flex:1; min-width:0; }
  .page { padding:22px 26px 30px; }
  .page[hidden] { display:none; }
  .ptitle { font-size:20px; font-weight:700; margin:0 0 16px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(340px,1fr)); gap:16px; }
  .widget { background:var(--card); border-radius:4px; box-shadow:0 1px 2px rgba(0,0,0,.08); display:flex; flex-direction:column; min-width:0; }
  .widget > header { padding:12px 16px; border-bottom:1px solid var(--line); font-size:12px; font-weight:700;
                     letter-spacing:.06em; text-transform:uppercase; color:#555b64; display:flex; align-items:center; }
  .widget > header .more { margin-left:auto; font-weight:500; text-transform:none; letter-spacing:0; font-size:12px; }
  .widget > header .more a { color:#3c78c8; text-decoration:none; }
  .wbody { padding:14px 16px; flex:1; }
  .wide { grid-column:1 / -1; }
  .summary { display:flex; align-items:center; gap:30px; flex-wrap:wrap; }
  .summary h2 { margin:0; font-size:22px; font-weight:700; }
  .summary .sub { color:var(--dim); font-size:12.5px; margin-top:4px; }
  .summary .count { font-size:44px; font-weight:300; line-height:1; margin-top:12px; }
  .summary .count small { display:block; font-size:12px; color:var(--dim); font-weight:500; letter-spacing:.06em; text-transform:uppercase; margin-top:4px; }
  .legend { display:flex; gap:14px; flex-wrap:wrap; font-size:12px; color:#555b64; margin-top:8px; }
  .legend span { display:inline-flex; align-items:center; gap:6px; }
  .sq { width:10px; height:10px; border-radius:2px; display:inline-block; }
  .rowbar { display:grid; grid-template-columns:minmax(90px,170px) 1fr 54px; gap:10px; align-items:center; font-size:12.5px; margin:7px 0; }
  .rowbar .nm { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .rowbar .n { text-align:right; color:var(--dim); font:11.5px ui-monospace,SFMono-Regular,Menlo,monospace; }
  .bar { height:14px; border-radius:2px; background:#eceef1; overflow:hidden; display:flex; }
  .bar i { display:block; height:100%; }
  .kv { display:grid; grid-template-columns:150px 1fr; font-size:12.5px; }
  .kv div { padding:7px 0; border-bottom:1px solid #f0f1f3; }
  .kv div:nth-child(odd) { color:var(--dim); }
  .defect { display:grid; grid-template-columns:auto 1fr; gap:10px; align-items:start; padding:8px 0; border-bottom:1px solid #f0f1f3; font-size:12.5px; }
  .defect:last-child { border-bottom:0; }
  .cnt { min-width:26px; text-align:center; font-weight:700; font-size:11.5px; color:#fff; background:var(--fail); border-radius:3px; padding:1px 6px; }
  .tlist { font-size:11.5px; color:var(--dim); margin-top:3px; }
  .tlist a { color:#3c78c8; text-decoration:none; }
  .muted { color:var(--dim); font-size:12.5px; }
  .chart text { font:11px ui-sans-serif,system-ui,sans-serif; fill:#7a818c; }
  /* Suites: the tree on the left, the test page on the right, as in Allure. */
  .split { display:grid; grid-template-columns:minmax(300px,420px) 1fr; gap:16px; align-items:start; }
  .tree { background:var(--card); border-radius:4px; box-shadow:0 1px 2px rgba(0,0,0,.08); overflow:hidden; }
  .tools { padding:10px; border-bottom:1px solid var(--line); display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
  .tools input { flex:1 1 140px; min-width:0; font:inherit; font-size:12.5px; padding:6px 9px; border:1px solid var(--line); border-radius:3px; }
  .chip { font:inherit; font-size:11.5px; font-weight:700; padding:3px 9px; border-radius:3px; border:1px solid; cursor:pointer; background:#fff; }
  .chip.off { opacity:.35; }
  .chip.failed { color:var(--failInk); border-color:var(--fail); }
  .chip.passed { color:var(--passInk); border-color:var(--pass); }
  .chip.none { color:#777; border-color:var(--none); }
  .grp { width:100%; display:flex; align-items:center; gap:8px; padding:9px 12px; background:#fafbfc; border:0; border-bottom:1px solid var(--line);
         font:inherit; font-size:13px; font-weight:700; cursor:pointer; text-align:left; }
  .grp .caret { width:12px; color:#888; }
  .grp .nm { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .badge { font-size:10.5px; font-weight:700; color:#fff; border-radius:3px; padding:0 6px; line-height:17px; }
  .badge.failed { background:var(--fail); } .badge.passed { background:var(--pass); } .badge.none { background:var(--none); }
  .item { width:100%; text-align:left; background:#fff; border:0; border-bottom:1px solid #f0f1f3; padding:8px 12px 8px 32px;
          cursor:pointer; font:inherit; display:grid; grid-template-columns:16px 1fr auto; gap:9px; align-items:center; }
  .item > span { min-width:0; }
  .item:hover { background:#f6f8fa; }
  .item.on { background:#eaf2fd; box-shadow:inset 3px 0 0 var(--accent); }
  .item .nm { display:block; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .item .du { font:11px ui-monospace,SFMono-Regular,Menlo,monospace; color:var(--dim); white-space:nowrap; }
  .ic { font-weight:900; font-size:12px; }
  .p { color:var(--passInk); } .f { color:var(--failInk); } .s { color:var(--none); }
  .test { background:var(--card); border-radius:4px; box-shadow:0 1px 2px rgba(0,0,0,.08); min-height:320px; }
  .thead { padding:16px 20px 12px; border-bottom:1px solid var(--line); }
  .thead .st { display:inline-block; font-size:11px; font-weight:800; letter-spacing:.05em; text-transform:uppercase; color:#fff;
               border-radius:3px; padding:2px 8px; margin-bottom:8px; }
  .thead h3 { margin:0; font-size:18px; font-weight:600; display:flex; gap:12px; align-items:baseline; }
  .thead h3 .du { margin-left:auto; font:13px ui-monospace,SFMono-Regular,Menlo,monospace; color:var(--dim); font-weight:400; }
  .thead .path { font-size:12px; color:var(--dim); margin-top:4px; }
  .tabs { display:flex; gap:2px; padding:0 20px; border-bottom:1px solid var(--line); }
  .tabs button { font:inherit; font-size:13px; padding:9px 12px; border:0; background:none; cursor:pointer; color:var(--dim);
                 border-bottom:2px solid transparent; }
  .tabs button.on { color:var(--ink); border-bottom-color:var(--accent); font-weight:600; }
  .tbody { padding:16px 20px 22px; }
  .sect { font-size:11.5px; font-weight:800; letter-spacing:.07em; text-transform:uppercase; color:#555b64; margin:18px 0 8px; }
  .sect:first-child { margin-top:0; }
  .facts { display:grid; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); border:1px solid var(--line); border-radius:3px; }
  .facts > div { padding:8px 12px; border-right:1px solid #f0f1f3; border-bottom:1px solid #f0f1f3; min-width:0; }
  .facts b { display:block; font-size:10.5px; font-weight:700; letter-spacing:.05em; text-transform:uppercase; color:var(--dim); }
  .facts span { display:block; font-size:13px; overflow-wrap:anywhere; }
  .labels { display:flex; flex-wrap:wrap; gap:6px; }
  .lbl { font-size:11.5px; border:1px solid var(--line); border-radius:3px; padding:1px 8px; background:#fafbfc; }
  .lbl b { color:var(--dim); font-weight:600; margin-right:4px; }
  .statusDetails { border-left:3px solid var(--fail); background:#fff3f1; padding:10px 12px; border-radius:2px;
                   font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace; color:#8f2018; white-space:pre-wrap; word-break:break-word; }
  .exec { border:1px solid var(--line); border-radius:3px; }
  .exec > .eh { padding:8px 12px; background:#fafbfc; border-bottom:1px solid var(--line); font-weight:700; font-size:12.5px; display:flex; }
  .exec > .eh span:last-child { margin-left:auto; color:var(--dim); font-weight:400; font:12px ui-monospace,SFMono-Regular,Menlo,monospace; }
  .step { border-bottom:1px solid #f0f1f3; }
  .step:last-child { border-bottom:0; }
  .srow { display:grid; grid-template-columns:18px 26px auto 1fr auto; gap:8px; align-items:baseline; padding:7px 12px; font-size:12.5px; }
  .srow .idx { color:#aab1bb; font:700 11px ui-monospace,SFMono-Regular,Menlo,monospace; }
  .srow .verb { font:700 10.5px ui-monospace,SFMono-Regular,Menlo,monospace; color:#5b6470; background:#eef0f3; border-radius:3px; padding:1px 6px; }
  .srow .lab { min-width:0; word-break:break-word; }
  .srow .t { color:var(--dim); font:11.5px ui-monospace,SFMono-Regular,Menlo,monospace; white-space:nowrap; }
  .step.failed { background:#fffafa; }
  .sx { padding:0 12px 10px 64px; }
  .err { padding:8px 10px; border-radius:3px; background:#fff3f1; border:1px solid #f9d2cb;
         color:#8f2018; font:11.5px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace; white-space:pre-wrap; word-break:break-word; }
  details.att { margin-top:8px; border:1px solid var(--line); border-radius:3px; background:#fff; }
  details.att > summary { cursor:pointer; padding:6px 10px; font-size:12px; color:#3c5a80; list-style:none; display:flex; gap:7px; align-items:center; }
  details.att > summary::-webkit-details-marker { display:none; }
  details.att > summary .k { color:var(--dim); font-size:11px; }
  details.att[open] > summary { border-bottom:1px solid var(--line); }
  .shot { padding:8px; }
  /* The scaled snapshot. overflow:hidden because the iframe is laid out at the
     full captured width and only then shrunk by transform — the untransformed
     box would otherwise spill out of the cell. */
  .shotBad { font-size:11.5px; color:var(--dim); padding:10px 2px; }
  .shotScale { position:relative; width:100%; overflow:hidden; border-radius:3px; background:#fff; }
  .shotScale iframe { position:absolute; top:0; left:0; border:0; transform-origin:0 0; background:#fff; }
  /* A REST step's response. Deliberately quieter than .err — it appears on
     passing steps too, where it is a record rather than a problem. */
  .api { margin-top:6px; border:1px solid var(--line); border-radius:3px; overflow:hidden; }
  .api .apihead { display:flex; gap:8px; align-items:center; padding:5px 9px; background:#f6f8fa;
                  font:700 11px ui-monospace,SFMono-Regular,Menlo,monospace; color:#4b5563; }
  .api .apihead .code { padding:1px 6px; border-radius:3px; background:#e6ebf1; color:#1f2937; }
  .api .apihead .code.bad { background:#fdeceb; color:#8f2018; }
  .api .apihead .u { font-weight:400; color:#6b7280; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .api .apihead .t { margin-left:auto; font-weight:400; color:#9aa3ad; }
  .api ul { margin:0; padding:6px 9px 7px 26px; font:11.5px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace; }
  .api li.ok { color:#3f6212; } .api li.no { color:#8f2018; }
  .api pre.apibody { margin:0; padding:7px 9px; border-top:1px solid var(--line); background:#fcfcfd;
                     font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace; color:#4b5563; white-space:pre-wrap; word-break:break-word; }
  .iterbar { display:flex; flex-wrap:wrap; gap:5px; margin:0 0 10px; }
  .iterbar button { font:inherit; font-size:11.5px; font-weight:700; padding:3px 9px; border-radius:3px; border:1px solid var(--line); background:#fff; cursor:pointer; }
  .iterbar button.on { border-color:var(--accent); background:#eaf2fd; color:#1d4ed8; }
  .iterbar button.bad { border-color:#f6b3a8; color:var(--failInk); }
  table.hist { width:100%; border-collapse:collapse; font-size:12.5px; }
  table.hist th { text-align:left; font-size:10.5px; font-weight:800; letter-spacing:.06em; text-transform:uppercase; color:var(--dim);
                  padding:6px 8px; border-bottom:1px solid var(--line); }
  table.hist td { padding:7px 8px; border-bottom:1px solid #f0f1f3; }
  .empty { color:var(--dim); font-size:12.5px; padding:24px 4px; }
  /* Timeline: one lane per test, positioned by when it started. */
  .tl { background:var(--card); border-radius:4px; box-shadow:0 1px 2px rgba(0,0,0,.08); padding:14px 16px; }
  .lane { display:grid; grid-template-columns:minmax(120px,260px) 1fr; gap:12px; align-items:center; font-size:12.5px; margin:5px 0; }
  .lane .nm { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .lane .track { position:relative; height:16px; background:#f3f4f6; border-radius:2px; }
  .lane .track a { position:absolute; top:0; bottom:0; border-radius:2px; min-width:3px; }
  .axis { display:grid; grid-template-columns:minmax(120px,260px) 1fr; gap:12px; font-size:11px; color:var(--dim); margin-top:8px; }
  .axis div:last-child { display:flex; justify-content:space-between; }
  footer { margin-top:22px; font-size:11px; color:#9099a6; }
  @media (max-width: 860px) {
    body { display:block; }
    .side { position:static; width:auto; height:auto; flex-direction:row; flex-wrap:wrap; align-items:center; }
    .side .foot { display:none; }
    .split { grid-template-columns:1fr; }
  }
  /* Printing is one flow: every page, no sidebar, attachments open. */
  @media print {
    body { display:block; background:#fff; }
    .side, .tools, .tabs { display:none; }
    .page[hidden] { display:block; }
    .split { display:block; }
    .tree { display:none; }
    .widget, .test, .tl { box-shadow:none; border:1px solid var(--line); break-inside:avoid; }
    details.att > *:not(summary) { display:block; }
  }
`;

const ICON = {
  overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/></svg>',
  categories: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
  suites: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  graphs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>',
  timeline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>',
};

// The status donut, as inline SVG. Drawn with stroke-dasharray on circles
// rather than arc paths: no trigonometry to get wrong, and it degrades to a
// plain ring when there is nothing to show.
function donut(counts, size = 150) {
  const total = counts.passed + counts.failed + counts.none;
  const R = 52;
  const L = 2 * Math.PI * R;
  let offset = 0;
  const seg = (n, colour) => {
    if (n <= 0) return '';
    const len = (n / total) * L;
    const s = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${colour}" stroke-width="18"
       stroke-dasharray="${len.toFixed(2)} ${L.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 70 70)"/>`;
    offset += len;
    return s;
  };
  const rate = total ? Math.round((counts.passed / total) * 100) : null;
  return `<svg width="${size}" height="${size}" viewBox="0 0 140 140" role="img" aria-label="${counts.passed} passed, ${counts.failed} failed, ${counts.none} not run">
    <circle cx="70" cy="70" r="${R}" fill="none" stroke="#eceef1" stroke-width="18"/>
    ${seg(counts.passed, C.passed)}${seg(counts.failed, C.failed)}${seg(counts.none, C.none)}
    <text x="70" y="72" text-anchor="middle" font-size="24" font-weight="600" fill="#2b2f36">${rate == null ? '—' : `${rate}%`}</text>
    <text x="70" y="90" text-anchor="middle" font-size="10" fill="#7a818c">passed</text>
  </svg>`;
}

const legend = (counts) =>
  `<div class="legend">
    <span><i class="sq" style="background:${C.failed}"></i>Failed ${counts.failed}</span>
    <span><i class="sq" style="background:${C.passed}"></i>Passed ${counts.passed}</span>
    <span><i class="sq" style="background:${C.none}"></i>Not run ${counts.none}</span>
  </div>`;

const stackBar = (c) => {
  const total = c.passed + c.failed + c.none || 1;
  const w = (n) => `${((n / total) * 100).toFixed(2)}%`;
  return `<span class="bar"><i style="width:${w(c.failed)};background:${C.failed}"></i><i style="width:${w(c.passed)};background:${C.passed}"></i><i style="width:${w(c.none)};background:${C.none}"></i></span>`;
};

const widget = (title, body, { wide = false, more = '' } = {}) =>
  `<section class="widget${wide ? ' wide' : ''}"><header>${esc(title)}${more ? `<span class="more">${more}</span>` : ''}</header><div class="wbody">${body}</div></section>`;

/** Status counts per group key (suite, tag), worst first. */
function groupCounts(rows, keysOf) {
  const by = new Map();
  rows.forEach((r) =>
    keysOf(r).forEach((k) => {
      const c = by.get(k) || { key: k, passed: 0, failed: 0, none: 0 };
      c[statusOf(r)]++;
      by.set(k, c);
    }),
  );
  return [...by.values()].sort((a, b) => b.failed - a.failed || a.key.localeCompare(b.key));
}

const barRows = (groups, prefix = '') =>
  groups.length
    ? groups
        .map(
          (g) =>
            `<div class="rowbar"><span class="nm" title="${esc(prefix + g.key)}">${esc(prefix + g.key)}</span>${stackBar(g)}<span class="n">${g.passed}/${g.passed + g.failed + g.none}</span></div>`,
        )
        .join('')
    : '<div class="muted">Nothing to show.</div>';

// Drawn at about a widget's width, so the SVG is not scaled down and its
// axis text stays readable.
const CHART_W = 380;
const CHART_H = 200;

// Every run in the history, bucketed by day: the trend Allure draws from its
// history folder. Up to the last 14 days that had a run.
function trendChart(rows) {
  const byDay = new Map();
  rows.forEach((r) =>
    (r.history || []).forEach((h) => {
      if (!h || !h.startedAt) return;
      const d = new Date(h.startedAt);
      const k = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const c = byDay.get(k) || { passed: 0, failed: 0 };
      c[h.status === 'failed' ? 'failed' : 'passed']++;
      byDay.set(k, c);
    }),
  );
  const days = [...byDay.entries()].sort((a, b) => a[0] - b[0]).slice(-14);
  if (!days.length) return '<div class="muted">No run history yet.</div>';
  const W = CHART_W;
  const H = CHART_H;
  const top = Math.max(...days.map(([, c]) => c.passed + c.failed));
  const slot = (W - 30) / days.length;
  const bw = Math.min(44, slot * 0.6);
  const y = (n) => (n / top) * (H - 34);
  const bars = days
    .map(([k, c], i) => {
      const x = 30 + i * slot + (slot - bw) / 2;
      const hp = y(c.passed);
      const hf = y(c.failed);
      return `<g><title>${day(k)}: ${c.passed} passed, ${c.failed} failed</title>
        <rect x="${x.toFixed(1)}" y="${(H - 20 - hp).toFixed(1)}" width="${bw.toFixed(1)}" height="${hp.toFixed(1)}" fill="${C.passed}"/>
        <rect x="${x.toFixed(1)}" y="${(H - 20 - hp - hf).toFixed(1)}" width="${bw.toFixed(1)}" height="${hf.toFixed(1)}" fill="${C.failed}"/>
        <text x="${(x + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${day(k)}</text></g>`;
    })
    .join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Runs per day">
    <line x1="30" y1="${H - 20}" x2="${W}" y2="${H - 20}" stroke="#dfe2e6"/>
    <text x="24" y="16" text-anchor="end">${top}</text><text x="24" y="${H - 20}" text-anchor="end">0</text>${bars}</svg>`;
}

// Latest durations in six equal buckets: which tests are the slow tail.
function durationChart(rows) {
  const ds = rows.filter((r) => r.latest).map((r) => Number(r.latest.durationMs) || 0);
  if (!ds.length) return '<div class="muted">No runs yet.</div>';
  const max = Math.max(...ds, 1);
  const N = 6;
  const width = max / N;
  const buckets = Array.from({ length: N }, () => 0);
  ds.forEach((d) => buckets[Math.min(N - 1, Math.floor(d / width))]++);
  const W = CHART_W;
  const H = CHART_H;
  const top = Math.max(...buckets);
  const slot = (W - 30) / N;
  const bars = buckets
    .map((n, i) => {
      const h = (n / top) * (H - 34);
      const x = 30 + i * slot + slot * 0.12;
      return `<g><title>${msText(i * width)}–${msText((i + 1) * width)}: ${n} test${n === 1 ? '' : 's'}</title>
        <rect x="${x.toFixed(1)}" y="${(H - 20 - h).toFixed(1)}" width="${(slot * 0.76).toFixed(1)}" height="${h.toFixed(1)}" fill="#6aa8f7"/>
        <text x="${(x + slot * 0.38).toFixed(1)}" y="${H - 6}" text-anchor="middle">≤${msText((i + 1) * width)}</text></g>`;
    })
    .join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Duration distribution">
    <line x1="30" y1="${H - 20}" x2="${W}" y2="${H - 20}" stroke="#dfe2e6"/>
    <text x="24" y="16" text-anchor="end">${top}</text><text x="24" y="${H - 20}" text-anchor="end">0</text>${bars}</svg>`;
}

// Allure's "Categories": failures grouped by what went wrong, each linking to
// the tests that hit it. Falls back to one entry per failed test when the
// caller sends no grouping (the one-run report does not).
function categoriesBody(failures, rows, indexOf) {
  const list = (failures || []).length
    ? failures
    : rows.filter((r) => statusOf(r) === 'failed').map((r) => ({ verb: '', label: firstError(r) || 'Failed', tests: [r.name] }));
  if (!list.length) return '<div class="muted">No failures. Nothing to triage.</div>';
  return list
    .map(
      (f) =>
        `<div class="defect"><span class="cnt">${f.tests.length}</span><span><b>${f.verb ? `${esc(f.verb)} · ` : ''}${esc(f.label)}</b>
          <div class="tlist">${f.tests.map((n) => (indexOf(n) >= 0 ? `<a href="#suites/${indexOf(n)}">${esc(n)}</a>` : esc(n))).join(' · ')}</div></span></div>`,
    )
    .join('');
}

const stepsOfRow = (r) =>
  r.iterations && r.iterations.length ? (r.iterations[r.shotIteration || 0] || {}).steps || [] : r.steps || [];
const firstError = (r) => {
  const s = stepsOfRow(r).find((x) => x && x.status === 'failed');
  return s ? String(s.error || s.label || '').split('\n')[0] : '';
};

function timeline(rows) {
  const ran = rows
    .map((r, i) => ({ r, i }))
    .filter((x) => x.r.latest && x.r.latest.startedAt)
    .sort((a, b) => a.r.latest.startedAt - b.r.latest.startedAt);
  if (!ran.length) return '<div class="tl"><div class="muted">No runs yet.</div></div>';
  const t0 = ran[0].r.latest.startedAt;
  const t1 = Math.max(...ran.map((x) => x.r.latest.startedAt + (Number(x.r.latest.durationMs) || 0)));
  const span = Math.max(1, t1 - t0);
  const lanes = ran
    .map(({ r, i }) => {
      const left = ((r.latest.startedAt - t0) / span) * 100;
      const width = Math.max(0.4, ((Number(r.latest.durationMs) || 0) / span) * 100);
      return `<div class="lane"><span class="nm" title="${esc(r.name)}">${esc(r.name)}</span><span class="track">
        <a href="#suites/${i}" title="${esc(r.name)} · ${msText(r.latest.durationMs)} · ${esc(when(r.latest.startedAt))}"
           style="left:${Math.min(left, 99.6).toFixed(2)}%;width:${Math.min(width, 100 - left).toFixed(2)}%;background:${C[statusOf(r)]}"></a></span></div>`;
    })
    .join('');
  return `<div class="tl">${lanes}<div class="axis"><div></div><div><span>${esc(when(t0))}</span><span>${esc(msText(span))}</span><span>${esc(when(t1))}</span></div></div></div>`;
}

/**
 * The whole report as one standalone HTML document, in Allure's layout.
 *
 * @param {object} data `{ generatedAt, totals, failures, rows }` — the same
 *   values the Reports modal renders on screen, so the file cannot disagree
 *   with the view by being derived twice. Each row carries `steps` (or
 *   `iterations` for a data-driven run), `history`, and `shot` for a failure.
 * @returns {string} a complete HTML document with no external dependencies.
 */
function toReportHtml(data) {
  const { generatedAt, totals, failures, rows } = data || {};
  const t = totals || {};
  const list = rows || [];
  const counts = { passed: 0, failed: 0, none: 0 };
  list.forEach((r) => counts[statusOf(r)]++);
  const stamp = when(generatedAt || Date.now());
  const indexOf = (name) => list.findIndex((r) => r.name === name);
  const starts = list.filter((r) => r.latest && r.latest.startedAt).map((r) => r.latest.startedAt);
  const range = starts.length ? `${when(Math.min(...starts))} – ${when(Math.max(...starts))}` : 'No runs yet';
  const distinct = (key) => [...new Set(list.map((r) => r[key]).filter(Boolean))];
  const browsers = distinct('browser');
  const systems = distinct('os');
  const owners = distinct('owner');
  const suites = groupCounts(list, (r) => [r.suite || 'Unfiled']);
  const tags = groupCounts(list, (r) => r.tags || []);

  const environment = `<div class="kv">
    <div>Generated</div><div>${esc(stamp)}</div>
    <div>Browser${browsers.length === 1 ? '' : 's'}</div><div>${esc(browsers.join(', ') || '—')}</div>
    <div>Operating system${systems.length === 1 ? '' : 's'}</div><div>${esc(systems.join(', ') || 'Not recorded')}</div>
    <div>Owner${owners.length === 1 ? '' : 's'}</div><div>${esc(owners.join(', ') || '—')}</div>
    <div>Test cases</div><div>${esc(t.tests ?? list.length)}</div>
    <div>Runs recorded</div><div>${esc(t.runs ?? 0)}</div>
    <div>Runs passed</div><div>${t.rate == null ? '—' : `${esc(t.rate)}%`}</div>
    <div>Flaky</div><div>${esc(t.flaky ?? 0)}</div>
    <div>Locators healed</div><div>${esc(t.healed ?? 0)}</div>
  </div>`;

  const overview = `<div class="grid">
    ${widget(
      'Summary',
      `<div class="summary">${donut(counts)}<div><h2>TestExpress report</h2><div class="sub">${esc(range)}</div>
        <div class="count">${list.length}<small>test case${list.length === 1 ? '' : 's'}</small></div>${legend(counts)}</div></div>`,
      { wide: true },
    )}
    ${widget('Suites', barRows(suites), { more: `<a href="#suites">${suites.length} item${suites.length === 1 ? '' : 's'} total</a>` })}
    ${widget('Environment', environment)}
    ${widget('Trend', trendChart(list), { more: '<a href="#graphs">Graphs</a>' })}
    ${widget('Categories', categoriesBody(failures, list, indexOf), { more: '<a href="#categories">Open</a>' })}
    ${tags.length ? widget('Features by tag', barRows(tags, '@')) : ''}
  </div>`;

  const nav = ['overview', 'categories', 'suites', 'graphs', 'timeline']
    .map((p) => `<a href="#${p}" data-nav="${p}">${ICON[p]}<span>${p[0].toUpperCase()}${p.slice(1)}</span></a>`)
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>TestExpress report — ${esc(stamp)}</title>
<style>${STYLE}</style>
</head>
<body>
<nav class="side" aria-label="Report sections">
  <div class="brand"><span class="mark">T</span>TestExpress</div>
  ${nav}
  <div class="foot">Generated ${esc(stamp)}<br>Run history is kept in the browser that produced it, so this file is the record.</div>
</nav>
<main>
  <section class="page" data-page="overview">${overview}</section>
  <section class="page" data-page="categories" hidden>
    <h1 class="ptitle">Categories</h1>
    ${widget('Failures by cause', categoriesBody(failures, list, indexOf), { wide: true })}
  </section>
  <section class="page" data-page="suites" hidden>
    <h1 class="ptitle">Suites</h1>
    <div class="split">
      <div class="tree">
        <div class="tools">
          <input id="q" type="search" placeholder="Filter by name, suite or tag" aria-label="Filter tests">
          <button class="chip failed" data-st="failed" type="button">Failed ${counts.failed}</button>
          <button class="chip passed" data-st="passed" type="button">Passed ${counts.passed}</button>
          <button class="chip none" data-st="none" type="button">Not run ${counts.none}</button>
        </div>
        <div id="items"></div>
      </div>
      <div class="test" id="detail"></div>
    </div>
  </section>
  <section class="page" data-page="graphs" hidden>
    <h1 class="ptitle">Graphs</h1>
    <div class="grid">
      ${widget('Status', `<div class="summary">${donut(counts, 170)}${legend(counts)}</div>`)}
      ${widget('Duration', durationChart(list))}
      ${widget('Trend', trendChart(list))}
      ${widget('Suites', barRows(suites))}
    </div>
  </section>
  <section class="page" data-page="timeline" hidden>
    <h1 class="ptitle">Timeline</h1>
    ${timeline(list)}
  </section>
  <footer class="page" style="padding-top:0">Recorded with TestExpress. The app keeps only the most recent runs of each test.</footer>
</main>

<script>
// The page's own behaviour, inlined for the same reason the styles are: this
// file is going to be emailed, and a report that needs the network to be
// readable is a report that eventually is not.
var DATA = ${jsonScript(list)};
var items = document.getElementById('items');
var detail = document.getElementById('detail');
var q = document.getElementById('q');
var want = { failed: true, passed: true, none: true };
var closed = {};
var sel = DATA.findIndex(function (r) { return r.latest && r.latest.status === 'failed'; });
if (sel < 0) sel = 0;
var tab = 'overview';
var iterSel = 0;

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function ms(n) {
  n = Number(n) || 0;
  if (n < 1000) return Math.round(n) + 'ms';
  if (n < 60000) return (n / 1000).toFixed(1) + 's';
  return Math.floor(n / 60000) + 'm ' + Math.round((n % 60000) / 1000) + 's';
}
function statusOf(r) { return !r.latest ? 'none' : r.latest.status === 'failed' ? 'failed' : 'passed'; }
function icon(s) { return s === 'failed' ? '<span class="ic f">&#10007;</span>'
  : s === 'passed' ? '<span class="ic p">&#10003;</span>' : '<span class="ic s">&#9675;</span>'; }
var LABEL = { failed: 'Failed', passed: 'Passed', none: 'Not run' };
var COLOUR = { failed: '#fd5a3e', passed: '#97cc64', none: '#aaaaaa' };

// Pages, by hash: #suites/3 opens the Suites page on the fourth test, which is
// how the Categories and Timeline entries link to a test.
function route() {
  // A one-test report (a test case's Report button) opens on that test: the
  // dashboard of a single run says nothing the test page does not.
  var h = (location.hash || (DATA.length === 1 ? '#suites/0' : '#overview')).slice(1).split('/');
  var page = document.querySelector('[data-page="' + h[0] + '"]') ? h[0] : 'overview';
  if (page === 'suites' && h[1] != null && DATA[Number(h[1])]) { sel = Number(h[1]); iterSel = 0; tab = 'overview'; }
  Array.prototype.forEach.call(document.querySelectorAll('[data-page]'), function (p) { p.hidden = p.getAttribute('data-page') !== page; });
  Array.prototype.forEach.call(document.querySelectorAll('[data-nav]'), function (a) { a.classList.toggle('on', a.getAttribute('data-nav') === page); });
  if (page === 'suites') { renderList(); renderDetail(); }
  window.scrollTo(0, 0);
}

function visible(r) {
  if (!want[statusOf(r)]) return false;
  var text = q.value.trim().toLowerCase();
  if (!text) return true;
  return (r.name + ' ' + (r.suite || '') + ' ' + (r.tags || []).join(' ')).toLowerCase().indexOf(text) >= 0;
}

// The tree: one group per suite, its counts as badges, tests underneath.
function renderList() {
  var groups = {}, order = [];
  DATA.forEach(function (r, i) {
    if (!visible(r)) return;
    var g = r.suite || 'Unfiled';
    if (!groups[g]) { groups[g] = []; order.push(g); }
    groups[g].push(i);
  });
  if (!order.length) { items.innerHTML = '<div class="empty" style="padding:16px">Nothing matches.</div>'; return; }
  order.sort();
  items.innerHTML = order.map(function (g) {
    var n = { failed: 0, passed: 0, none: 0 };
    groups[g].forEach(function (i) { n[statusOf(DATA[i])]++; });
    var badges = ['failed', 'passed', 'none'].map(function (s) { return n[s] ? '<span class="badge ' + s + '">' + n[s] + '</span>' : ''; }).join('');
    var head = '<button class="grp" type="button" data-g="' + esc(g) + '"><span class="caret">' + (closed[g] ? '&#9656;' : '&#9662;') + '</span>' +
      '<span class="nm">' + esc(g) + '</span>' + badges + '</button>';
    if (closed[g]) return head;
    return head + groups[g].map(function (i) {
      var r = DATA[i];
      return '<button type="button" class="item' + (i === sel ? ' on' : '') + '" data-i="' + i + '">' + icon(statusOf(r)) +
        '<span><span class="nm">' + esc(r.name) + '</span></span>' +
        '<span class="du">' + (r.latest ? ms(r.latest.durationMs) : '—') + '</span></button>';
    }).join('');
  }).join('');
  Array.prototype.forEach.call(items.querySelectorAll('.item'), function (b) {
    b.addEventListener('click', function () { sel = Number(b.getAttribute('data-i')); iterSel = 0; tab = 'overview'; renderList(); renderDetail(); });
  });
  Array.prototype.forEach.call(items.querySelectorAll('.grp'), function (b) {
    b.addEventListener('click', function () { var g = b.getAttribute('data-g'); closed[g] = !closed[g]; renderList(); });
  });
}

// Is there actually a picture here?
//
// Both kinds can be present-but-empty. An image needs a data: URL with a
// payload after the comma - the encoder returns a bare "data:," for a canvas it
// could not read. A DOM capture needs a body with something in it; one taken
// while the page was navigating serialises to an empty shell that renders as a
// white rectangle.
function shotIsUsable(shot) {
  if (!shot) return false;
  if (shot.kind === 'image') {
    var u = String(shot.dataUrl || '');
    return u.indexOf('data:image/') === 0 && u.length > 64;
  }
  var d = String(shot.srcdoc || '');
  if (!d) return false;
  var body = /<body[^>]*>([\\s\\S]*)<\\/body>/i.exec(d);
  var text = (body ? body[1] : d).replace(/<[^>]*>/g, '').trim();
  // Text, or something that renders without any - a page that failed on an
  // image or an empty form is still worth looking at.
  return text.length > 0 || /<(img|svg|canvas|input|button)\\b/i.test(d);
}

// The screenshot as an Allure attachment under the step it was taken at, open
// by default: it is the evidence the reader came for.
//
// Two kinds arrive and neither can be a plain <img>: the remote engine stores a
// JPEG data URL, and the in-page engine stores the page itself, rebuilt into a
// document that goes in an iframe. The iframe is sandboxed to allow-same-origin
// and nothing else — no scripts, no forms, no navigation — because a snapshot of
// a real application must be able to be looked at and nothing more.
function shotBlock(shot) {
  // Nothing, rather than an empty frame: a blank box under a failure reads as
  // "the page was blank when it failed", a different and more alarming claim
  // than "no screenshot was kept".
  if (!shot || !shotIsUsable(shot)) return '';
  // A DOM snapshot is laid out at the width it was captured at, then scaled to
  // fit by fitShots(); aspect-ratio reserves the height meanwhile.
  var w = Number(shot.w) || 1280;
  var h = Number(shot.h) || 800;
  var image = shot.kind === 'image';
  var inner = image
    // The failure handler is bound in wireShots() rather than written inline:
    // the stored JPEG is checked for shape, not decoded, and a truncated one
    // would otherwise show as a broken-image icon as though the app drew it.
    ? '<img class="shotImg" src="' + esc(shot.dataUrl) + '" alt="Screenshot at the failing step" style="max-width:100%;border-radius:3px;display:block">' +
      '<div class="shotBad" hidden>The screenshot stored for this run could not be decoded.</div>'
    : '<div class="shotScale" data-w="' + w + '" style="aspect-ratio:' + w + ' / ' + h + '">' +
      '<iframe sandbox="allow-same-origin" loading="lazy" title="Page at the failing step" ' +
      'style="width:' + w + 'px;height:' + h + 'px" srcdoc="' + esc(shot.srcdoc) + '"></iframe></div>';
  return '<details class="att" open><summary>&#128206; ' + (image ? 'Screenshot' : 'Page snapshot') +
    ' <span class="k">' + (image ? 'image' : 'text/html') + ' · ' + w + '&times;' + h + '</span></summary><div class="shot">' + inner + '</div></details>';
}

// A REST step's response: the status line, one line per check, and the body
// when the step failed. Every check is listed, so a passing run still records
// what the test guarantees about the endpoint.
function apiBlock(a) {
  if (!a) return '';
  var bad = a.ok === false;
  var head = '<div class="apihead"><span>' + esc(a.method || '') + '</span>' +
    '<span class="code' + (bad ? ' bad' : '') + '">' + esc(String(a.status == null ? '—' : a.status)) + (a.statusText ? ' ' + esc(a.statusText) : '') + '</span>' +
    '<span class="u">' + esc(a.url || '') + '</span><span class="t">' + (a.ms == null ? '' : ms(a.ms)) + '</span></div>';
  var checks = (a.checks || []).length
    ? '<ul>' + a.checks.map(function (c) { return '<li class="' + (c.ok ? 'ok' : 'no') + '">' + (c.ok ? '&#10003; ' : '&#10007; ') + esc(c.text || '') + '</li>'; }).join('') + '</ul>'
    : '';
  // Only present on a failure: a passing call's body is deliberately not carried.
  var body = a.body ? '<pre class="apibody">' + esc(a.body) + '</pre>' : '';
  return '<div class="api">' + head + checks + body + '</div>';
}

function stepList(steps, shot, total) {
  if (!steps || !steps.length)
    return '<div class="empty">No step detail was stored for this run.</div>' + shotBlock(shot);
  return '<div class="exec"><div class="eh"><span>Test body</span><span>' + (total == null ? '' : ms(total)) + '</span></div>' +
    steps.map(function (s, i) {
      var st = s.status === 'failed' ? 'failed' : s.status === 'passed' ? 'passed' : 'none';
      // Attached to the step it was taken at: on a long recording, "which of
      // these 30 steps is this a picture of" is the question that matters.
      var here = shot && shot.stepIndex === i ? shotBlock(shot) : '';
      // Two digits, matching how the recorder numbers the same steps.
      var n = String(i + 1);
      var extra = (s.error ? '<div class="err">' + esc(s.error) + '</div>' : '') + apiBlock(s.api) + here;
      return '<div class="step ' + st + '"><div class="srow">' + icon(st) +
        '<span class="idx">' + (n.length < 2 ? '0' + n : n) + '</span>' +
        (s.verb ? '<span class="verb">' + esc(s.verb) + '</span>' : '<span></span>') +
        '<span class="lab">' + esc(s.label || '') + '</span>' +
        '<span class="t">' + (s.durationMs == null ? '' : ms(s.durationMs)) + '</span></div>' +
        (extra ? '<div class="sx">' + extra + '</div>' : '') + '</div>';
    }).join('') + '</div>' +
    // A shot whose step index no longer lines up is still shown, not dropped.
    (shot && (shot.stepIndex == null || shot.stepIndex >= steps.length) ? '<div style="margin-top:8px">' + shotBlock(shot) + '</div>' : '');
}

function renderDetail() {
  var r = DATA[sel];
  if (!r) { detail.innerHTML = '<div class="empty" style="padding:20px">Select a test.</div>'; return; }
  var s = statusOf(r);
  var head = '<div class="thead"><span class="st" style="background:' + COLOUR[s] + '">' + LABEL[s] + '</span>' +
    '<h3><span>' + esc(r.name) + '</span><span class="du">' + (r.latest ? ms(r.latest.durationMs) : '') + '</span></h3>' +
    '<div class="path">' + esc(r.suite || 'Unfiled') + (r.latest ? ' · ' + esc(new Date(r.latest.startedAt).toLocaleString()) : '') + '</div></div>' +
    '<div class="tabs"><button type="button" data-tab="overview" class="' + (tab === 'overview' ? 'on' : '') + '">Overview</button>' +
    '<button type="button" data-tab="history" class="' + (tab === 'history' ? 'on' : '') + '">History' + (r.history && r.history.length ? ' (' + r.history.length + ')' : '') + '</button></div>';

  var body;
  if (tab === 'history') {
    body = (r.history || []).length
      ? '<table class="hist"><thead><tr><th>Status</th><th>Started</th><th>Duration</th></tr></thead><tbody>' +
        r.history.map(function (h) {
          var hs = h.status === 'failed' ? 'failed' : 'passed';
          return '<tr><td>' + icon(hs) + ' ' + LABEL[hs] + '</td><td>' + esc(h.startedAt ? new Date(h.startedAt).toLocaleString() : '—') + '</td><td>' + ms(h.durationMs) + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<div class="empty">No earlier runs.</div>';
  } else {
    // Who owns it and where it ran: the first things asked of a failure.
    // "Not recorded" rather than blank, for runs made before the field existed.
    var fact = function (k, v) { return '<div><b>' + k + '</b><span title="' + esc(v) + '">' + esc(v) + '</span></div>'; };
    var facts = '<div class="facts">' +
      fact('Owner', r.owner || 'No owner recorded') +
      fact('Operating system', r.os || 'Not recorded') +
      fact('Browser', r.browser || (r.latest ? 'In-page' : '—')) +
      fact('Duration', r.latest ? ms(r.latest.durationMs) : '—') +
      fact('Started', r.latest && r.latest.startedAt ? new Date(r.latest.startedAt).toLocaleString() : '—') + '</div>';
    var labels = [];
    if (r.total) labels.push('<span class="lbl"><b>runs</b>' + r.passed + '/' + r.total + ' passed</span>');
    if (r.flaky) labels.push('<span class="lbl" style="border-color:#f6b3a8;color:#c4321b"><b>flaky</b>yes</span>');
    (r.tags || []).forEach(function (t) { labels.push('<span class="lbl"><b>tag</b>' + esc(t) + '</span>'); });

    var steps, shot;
    var iterBar = '';
    if (r.iterations && r.iterations.length) {
      if (iterSel >= r.iterations.length) iterSel = 0;
      iterBar = '<div class="iterbar">' + r.iterations.map(function (it, i) {
        return '<button type="button" class="' + (i === iterSel ? 'on ' : '') + (it.status === 'failed' ? 'bad' : '') + '" data-it="' + i + '">' +
          esc(it.label || ('Row ' + (i + 1))) + '</button>';
      }).join('') + '</div>';
      steps = r.iterations[iterSel].steps;
      shot = iterSel === (r.shotIteration || 0) ? r.shot : null;
    } else {
      steps = r.steps;
      shot = r.shot;
    }
    var failedStep = (steps || []).filter(function (x) { return x && x.status === 'failed'; })[0];
    body = (failedStep && failedStep.error ? '<div class="sect">Status details</div><div class="statusDetails">' + esc(failedStep.error) + '</div>' : '') +
      '<div class="sect">Details</div>' + facts +
      (labels.length ? '<div class="sect">Labels</div><div class="labels">' + labels.join('') + '</div>' : '') +
      '<div class="sect">Execution</div>' + iterBar + stepList(steps, shot, r.latest ? r.latest.durationMs : null);
  }
  detail.innerHTML = head + '<div class="tbody">' + body + '</div>';
  Array.prototype.forEach.call(detail.querySelectorAll('[data-tab]'), function (b) {
    b.addEventListener('click', function () { tab = b.getAttribute('data-tab'); renderDetail(); });
  });
  Array.prototype.forEach.call(detail.querySelectorAll('[data-it]'), function (b) {
    b.addEventListener('click', function () { iterSel = Number(b.getAttribute('data-it')); renderDetail(); });
  });
  fitShots();
  wireShots();
}

// Swap a screenshot that will not decode for a line saying so. Both paths are
// needed: an image inserted via innerHTML may already have failed, in which
// case no error event fires and only a zero natural width gives it away.
function wireShots() {
  Array.prototype.forEach.call(document.querySelectorAll('.shotImg'), function (img) {
    var fail = function () {
      img.style.display = 'none';
      if (img.nextElementSibling) img.nextElementSibling.hidden = false;
    };
    if (img.complete && !img.naturalWidth) fail();
    else img.addEventListener('error', fail);
  });
}

// Shrink each snapshot to its container: the factor is the measured box width
// over the captured width, and neither is known until layout.
function fitShots() {
  Array.prototype.forEach.call(document.querySelectorAll('.shotScale'), function (box) {
    var w = Number(box.getAttribute('data-w')) || 1280;
    var frame = box.querySelector('iframe');
    if (!frame || !box.clientWidth) return;
    frame.style.transform = 'scale(' + box.clientWidth / w + ')';
  });
}

q.addEventListener('input', renderList);
Array.prototype.forEach.call(document.querySelectorAll('[data-st]'), function (b) {
  b.addEventListener('click', function () {
    var s = b.getAttribute('data-st');
    want[s] = !want[s];
    b.classList.toggle('off', !want[s]);
    renderList();
  });
});
window.addEventListener('hashchange', route);
window.addEventListener('resize', fitShots);
// Printing shows every page, so the test page is rendered up front and the
// snapshots re-fitted at paper width.
window.addEventListener('beforeprint', function () { renderList(); renderDetail(); fitShots(); });
if (window.matchMedia) {
  try { window.matchMedia('print').addEventListener('change', fitShots); } catch (e) { /* older browsers */ }
}
route();
</script>
</body>
</html>
`;
}

module.exports = { toReportHtml };
