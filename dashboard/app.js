// Token Radar dashboard: the board, its filters and the per-protocol detail view.
// Reads window.RADAR (written by data.js beside this page) and renders into
// <main id="board">. No network, no libraries, no framework: plain DOM calls.
// Views are addressable: #p=<slug> opens a protocol, #category=<name> filters it.

const feed = window.RADAR;
const mount = document.querySelector('#board');

/** Escape text before it is placed into the page. */
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** $2.75B, $569.7M, $699.5K, $42 — the compact money the board prints. */
function shortUsd(value) {
  if (value === null || value === undefined) return '—';
  const abs = Math.abs(value);
  if (abs >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  return `$${value}`;
}

/** +2.37%, -2.19%, or — when the snapshot records no change. */
function signedPct(value) {
  if (value === null || value === undefined) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

/** 543 days reads 1.5y, 45 days reads 45d, no date reads —. */
function ageLabel(days) {
  if (days === null || days === undefined) return '—';
  if (days >= 365) return `${(days / 365).toFixed(1)}y`;
  return `${days}d`;
}

/** A multiplier with at most four decimals, trailing zeroes trimmed: 1.2, 0.2049. */
function trimNum(value) {
  if (value === null || value === undefined) return '—';
  return String(Number(value.toFixed(4)));
}

/** A farm step is "<what to do>. Cost: <cost>. Time: <time>." — split it in two. */
function splitStep(step) {
  const at = step.indexOf(' Cost: ');
  if (at < 0) return { head: step, tail: '' };
  return { head: step.slice(0, at), tail: step.slice(at + 1) };
}

/** The page's state: what the reader typed, picked and sorted by. */
const view = {
  q: '',
  cat: '',
  kind: 'pre',
  key: 'rank',
  dir: 1,
  open: null,
};

const SORT_DEFAULT = { rank: 1, tvl: -1, change: -1, age: -1, value: -1, mcap: -1 };

/** Rows of the tab the reader is on: the ranked board, or the live-token set-aside. */
function tabRows() {
  return view.kind === 'live' ? feed.live : feed.rows;
}

/** The rows after the search box and the category picker have had their say. */
function shownRows() {
  const needle = view.q.trim().toLowerCase();
  return tabRows().filter((row) => {
    if (view.cat && row.category !== view.cat) return false;
    if (!needle) return true;
    const hay = [row.name, row.category, ...(row.chains || [])].join(' ').toLowerCase();
    return hay.includes(needle);
  });
}

/** Compare two numbers with missing values always last, in the given direction. */
function cmpNum(a, b, dir) {
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return (a - b) * dir;
}

/** The shown rows in the reader's sort order. */
function sortedRows() {
  const rows = [...shownRows()];
  const dir = view.dir;
  const by = {
    rank: (a, b) => (a.rank - b.rank) * dir,
    tvl: (a, b) => cmpNum(a.tvl_usd, b.tvl_usd, dir),
    change: (a, b) => cmpNum(a.change_7d, b.change_7d, dir),
    age: (a, b) => cmpNum(a.age_days, b.age_days, dir),
    value: (a, b) => cmpNum(a.implied_value_usd, b.implied_value_usd, dir),
    mcap: (a, b) => cmpNum(a.mcap_usd, b.mcap_usd, dir),
  };
  rows.sort(by[view.key] || by.rank);
  return rows;
}

/** The page chrome: brand, headline, the four facts and the model note. */
function paintShell() {
  const floorM = Math.round(feed.floor_usd / 1e6);
  mount.innerHTML = `
  <div class="shell">
    <header class="top">
      <div class="brand"><span class="mark"></span><span class="brand-name">Token Radar</span></div>
      <div class="top-meta">
        <span>Snapshot ${esc(feed.as_of)}</span>
        <span>DefiLlama protocol index</span>
        <span>${esc(feed.model_version)} model</span>
      </div>
    </header>
    <div class="lede">
      <div>
        <h1>${feed.board_size} pre-token protocols, ranked by implied value</h1>
        <p>The watchlist is the floor: all ${feed.watchlist_size} protocols with at least $${floorM}M of TVL
        and no token on record are ranked, plus ${feed.early_size} pre-token protocols below that floor,
        every rankable pre-token protocol in the snapshot. Implied value is a model, not a promise.</p>
      </div>
      <div class="facts">
        <div class="fact"><span>Watchlist covered</span><b>${feed.watchlist_size} / ${feed.watchlist_size}</b></div>
        <div class="fact"><span>Pre-token rows scored</span><b>${feed.board_size}</b></div>
        <div class="fact"><span>Early rows below the floor</span><b>${feed.early_size}</b></div>
        <div class="fact"><span>Live-token protocols set aside</span><b>${feed.live_size}</b></div>
      </div>
    </div>
    <div class="controls">
      <div class="field">
        <label for="q">Search</label>
        <input id="q" type="search" placeholder="Search name, category or chain" value="${esc(view.q)}">
      </div>
      <div class="field">
        <label for="cat">Category</label>
        <select id="cat"></select>
      </div>
      <div class="field">
        <label>Token status</label>
        <div class="tabs" role="group" aria-label="Token status">
          <button type="button" data-kind="pre" aria-pressed="${view.kind === 'pre'}">Pre-token</button>
          <button type="button" data-kind="live" aria-pressed="${view.kind === 'live'}">Live token</button>
        </div>
      </div>
      <span class="count" id="count"></span>
    </div>
    <section class="panel" aria-label="Protocols">
      <div class="table-wrap"><table>
        <caption class="sub" id="caption"></caption>
        <thead id="head"></thead>
        <tbody id="rows"></tbody>
      </table></div>
      <div class="empty" id="empty" style="display:none">
        <h2>No protocols match</h2>
        <p>Try a shorter search, or clear the category filter.</p>
        <button type="button" class="button" id="clear">Clear search and filters</button>
      </div>
    </section>
    <section class="panel model" aria-label="How the model works">
      <h2>How the model works</h2>
      <p class="formula">implied value = TVL × category multiple × growth × maturity × breadth</p>
      <p class="formula">The category multiple is the median market-cap / TVL of the live-token
      protocols in the same category, shrunk halfway toward the all-category median
      (${trimNum(feed.model.overall_median)}) and clamped to ${trimNum(feed.model.multiple_floor)}–${trimNum(feed.model.multiple_cap)}.
      Growth follows the seven-day TVL change (weight ${trimNum(feed.model.growth_weight)}, floored at
      ${feed.model.growth_floor}% and capped at ${feed.model.growth_cap}%). Maturity rewards time with no
      token, from ${trimNum(feed.model.maturity_floor)} up over ${feed.model.maturity_days} days; a protocol
      with no listing date counts as ${feed.model.unknown_age_days} days old. Breadth adds
      ${trimNum(feed.model.breadth_step)} per chain, capped at ${trimNum(feed.model.breadth_cap)}. No protocol
      name is special-cased: the same function scores every row.</p>
    </section>
    <dialog class="detail" id="detail"></dialog>
  </div>`;
  mount.setAttribute('aria-busy', 'false');
}

/** Fill the category picker with this tab's categories, keeping the current pick. */
function paintCategories() {
  const select = document.querySelector('#cat');
  const cats = [...new Set(tabRows().map((row) => row.category).filter(Boolean))].sort();
  select.innerHTML =
    `<option value="">All categories</option>` +
    cats.map((cat) => `<option value="${esc(cat)}"${cat === view.cat ? ' selected' : ''}>${esc(cat)}</option>`).join('');
}

/** One sortable column head: a button that flips the sort when the reader picks it. */
function headCell(label, key, mark) {
  return `<th><button type="button" data-sort="${key}">${label}${mark ? ' ∨' : ''}</button></th>`;
}

/** The table head for the tab the reader is on. */
function paintHead() {
  const head = document.querySelector('#head');
  if (view.kind === 'live') {
    head.innerHTML = `<tr>
      ${headCell('Protocol', 'rank', false)}
      ${headCell('TVL', 'tvl', false)}
      ${headCell('Market cap', 'mcap', false)}
      ${headCell('7d', 'change', false)}
      <th>Token</th>
    </tr>`;
    return;
  }
  head.innerHTML = `<tr>
    ${headCell('Rank', 'rank', true)}
    ${headCell('Protocol', 'rank', false)}
    ${headCell('TVL', 'tvl', false)}
    ${headCell('7d', 'change', false)}
    ${headCell('Age', 'age', false)}
    ${headCell('Implied value', 'value', true)}
    <th>Token</th>
  </tr>`;
}

/** A row's protocol cell: its name, and its category on its first two chains. */
function protocolCell(row) {
  const chains = (row.chains || []).slice(0, 2).join(', ');
  return `<td><span class="name"><b>${esc(row.name)}</b><span class="sub">${esc(row.category)} on ${esc(chains)}</span></span></td>`;
}

/** A seven-day change cell, green when up, red when down, — when unreported. */
function changeCell(value) {
  if (value === null || value === undefined) return `<td class="num">—</td>`;
  const cls = value >= 0 ? 'pos' : 'neg';
  return `<td class="num ${cls}">${signedPct(value)}</td>`;
}

/** The implied-value cell: a bar scaled to the strongest row on show, and the value. */
function valueCell(row, peak) {
  const pct = peak > 0 ? Math.max(1, (row.implied_value_usd / peak) * 100) : 0;
  return `<td><span class="implied"><span class="bar"><i style="width:${pct.toFixed(1)}%"></i></span><span class="num">${shortUsd(row.implied_value_usd)}</span></span></td>`;
}

/** The rows on show, in the reader's sort order, with the count and empty state. */
function paintRows() {
  const rows = sortedRows();
  const body = document.querySelector('#rows');
  const caption = document.querySelector('#caption');
  const empty = document.querySelector('#empty');
  const count = document.querySelector('#count');
  const peak = rows.reduce((top, row) => Math.max(top, row.implied_value_usd || 0), 0);
  count.textContent = `${rows.length} row${rows.length === 1 ? '' : 's'} shown`;
  empty.style.display = rows.length > 0 ? 'none' : '';
  if (view.kind === 'live') {
    caption.textContent = 'Live-token protocols, largest market cap first. They already trade, so they are set aside from the ranking.';
    body.innerHTML = rows
      .map(
        (row) => `<tr tabindex="0" data-slug="${esc(row.slug)}">
        ${protocolCell(row)}
        <td class="num">${shortUsd(row.tvl_usd)}</td>
        <td class="num">${shortUsd(row.mcap_usd)}</td>
        ${changeCell(row.change_7d)}
        <td><span class="status">token live</span></td>
      </tr>`,
      )
      .join('');
    return;
  }
  caption.textContent = 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.';
  body.innerHTML = rows
    .map(
      (row) => `<tr tabindex="0" data-slug="${esc(row.slug)}" data-selected="${view.open === row.slug}">
        <td class="num">${row.rank}</td>
        ${protocolCell(row)}
        <td class="num">${shortUsd(row.tvl_usd)}</td>
        ${changeCell(row.change_7d)}
        <td class="num">${ageLabel(row.age_days)}</td>
        ${valueCell(row, peak)}
        <td><span class="status">no token</span></td>
      </tr>`,
    )
    .join('');
}

/** Re-render the head and the rows after a state change, keeping the shell. */
function refresh() {
  paintHead();
  paintRows();
}

/** The detail panel for one pre-token row: its model, recomputed, and its farm plan. */
function profileHtml(row) {
  const recomputed = Math.round(
    row.tvl_usd * row.multiple * row.growth_multiplier * row.maturity_multiplier * row.breadth_multiplier,
  );
  const chains = (row.chains || []).join(', ');
  const equation = [
    ['TVL', shortUsd(row.tvl_usd)],
    ['Seven-day growth', signedPct(row.change_7d)],
    ['Age with no token', ageLabel(row.age_days)],
    ['Category multiple', trimNum(row.multiple)],
    ['Growth multiplier', trimNum(row.growth_multiplier)],
    ['Maturity multiplier', trimNum(row.maturity_multiplier)],
    ['Breadth multiplier', trimNum(row.breadth_multiplier)],
    ['Implied value', shortUsd(recomputed)],
  ];
  const steps = row.farm_steps
    .map((step) => {
      const part = splitStep(step);
      return `<li><b>${esc(part.head)}</b>${part.tail ? `<span class="cost">${esc(part.tail)}</span>` : ''}</li>`;
    })
    .join('');
  return `
    <div class="detail-head">
      <div>
        <span class="sub">Rank ${row.rank} of ${feed.board_size}</span>
        <h2>${esc(row.name)}</h2>
        <p class="sub">${esc(row.category)} on ${esc(chains)}</p>
      </div>
      <button type="button" class="close" id="close-detail">Close</button>
    </div>
    <div class="detail-section">
      <h3>Implied value</h3>
      <div class="equation">${equation.map(([label, value]) => `<div><span>${label}</span><b>${value}</b></div>`).join('')}</div>
      <p class="sub">Model ${esc(feed.model_version)}: the same function scores every protocol. The page
      recomputes this row as ${shortUsd(recomputed)}, the same number board.json carries. This is an
      estimate, not a price.</p>
    </div>
    <div class="detail-section">
      <h3>Farm plan</h3>
      <ol class="steps">${steps}</ol>
    </div>`;
}

/** The detail panel for a live-token row: its market, with no model and no plan. */
function liveHtml(row) {
  const chains = (row.chains || []).join(', ');
  return `
    <div class="detail-head">
      <div>
        <span class="sub">Live token · set aside from the ranking</span>
        <h2>${esc(row.name)}</h2>
        <p class="sub">${esc(row.category)} on ${esc(chains)}</p>
      </div>
      <button type="button" class="close" id="close-detail">Close</button>
    </div>
    <div class="detail-section">
      <h3>Market</h3>
      <div class="equation">
        <div><span>TVL</span><b>${shortUsd(row.tvl_usd)}</b></div>
        <div><span>Market cap</span><b>${shortUsd(row.mcap_usd)}</b></div>
        <div><span>Seven-day growth</span><b>${signedPct(row.change_7d)}</b></div>
      </div>
      <p class="sub">This protocol already has a token on record, so the radar sets it aside from the
      ranking instead of scoring it.</p>
    </div>`;
}

/** Open the detail panel for a slug, in either tab. */
function openProfile(slug) {
  const row = feed.rows.find((r) => r.slug === slug) || feed.live.find((r) => r.slug === slug);
  if (!row) return;
  view.open = slug;
  const panel = document.querySelector('#detail');
  panel.innerHTML = row.implied_value_usd === undefined ? liveHtml(row) : profileHtml(row);
  if (!panel.open) panel.showModal();
  document.querySelector('#close-detail').addEventListener('click', () => panel.close());
  writeHash();
  refresh();
}

/** The hash the address bar should show for the current view. */
function writeHash() {
  const params = new URLSearchParams();
  if (view.cat) params.set('category', view.cat);
  if (view.open) params.set('p', view.open);
  const next = params.toString();
  lastHash = next;
  history.replaceState(null, '', next ? `#${next}` : location.pathname + location.search);
}

let lastHash = '';

/** Read the address bar back into the view: a protocol, a category, or neither. */
function applyHash() {
  const raw = location.hash.startsWith('#') ? location.hash.slice(1) : '';
  if (raw === lastHash) return;
  lastHash = raw;
  const params = new URLSearchParams(raw);
  const slug = params.get('p');
  const cat = params.get('category') || '';
  if (cat !== view.cat) {
    view.cat = cat;
    paintCategories();
  }
  if (slug && slug !== view.open) openProfile(slug);
  else if (!slug && view.open) document.querySelector('#detail').close();
  refresh();
}

/** Wire the controls once the shell is on the page. */
function wire() {
  document.querySelector('#q').addEventListener('input', (event) => {
    view.q = event.target.value;
    paintRows();
  });
  document.querySelector('#cat').addEventListener('change', (event) => {
    view.cat = event.target.value;
    writeHash();
    paintRows();
  });
  document.querySelectorAll('.tabs button').forEach((button) => {
    button.addEventListener('click', () => {
      if (view.kind === button.dataset.kind) return;
      view.kind = button.dataset.kind;
      view.key = view.kind === 'live' ? 'mcap' : 'rank';
      view.dir = view.kind === 'live' ? -1 : 1;
      view.cat = '';
      document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      paintCategories();
      refresh();
      writeHash();
    });
  });
  document.querySelector('#head').addEventListener('click', (event) => {
    const button = event.target.closest('button[data-sort]');
    if (!button) return;
    const key = button.dataset.sort;
    if (view.key === key) view.dir = -view.dir;
    else {
      view.key = key;
      view.dir = SORT_DEFAULT[key] || 1;
    }
    refresh();
  });
  document.querySelector('#rows').addEventListener('click', (event) => {
    const row = event.target.closest('tr[data-slug]');
    if (row) openProfile(row.dataset.slug);
  });
  document.querySelector('#rows').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const row = event.target.closest('tr[data-slug]');
    if (row) {
      event.preventDefault();
      openProfile(row.dataset.slug);
    }
  });
  document.querySelector('#clear').addEventListener('click', () => {
    view.q = '';
    view.cat = '';
    document.querySelector('#q').value = '';
    paintCategories();
    refresh();
    writeHash();
    document.querySelector('#q').focus();
  });
  document.querySelector('#detail').addEventListener('close', () => {
    if (!view.open) return;
    view.open = null;
    writeHash();
    refresh();
  });
  window.addEventListener('hashchange', applyHash);
}

if (!feed || !mount) {
  if (mount) mount.innerHTML = '<div class="shell"><p>Token Radar could not load: data.js did not provide the board.</p></div>';
} else {
  paintShell();
  wire();
  paintCategories();
  refresh();
  applyHash();
}
