// Token Launch Radar's page. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board with its filters, a detail view for every protocol with the model's own arithmetic
// and the farm plan board.json carries, the calibration behind the multiples, and the live-token set
// aside. No network: every byte it shows arrived in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', tier: 'all', tab: 'pre', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) { return n.toFixed(2) + 'x'; }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The page recomputes a row from the snapshot figures with the model's constants, so a reader can
  // check the board's number against the page's arithmetic: they are the same function.
  function impliedOf(row) {
    var m = DATA.model;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    return Math.min(1e14, Math.max(1, Math.round(row.tvl_usd * row.peer_multiple * growthMult * maturity)));
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tier')) state.tier = params.get('tier');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.selected = params.get('p');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tier !== 'all') params.set('tier', state.tier);
    if (state.tab !== 'pre') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.tier !== 'all' && r.tier !== state.tier) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category || '', (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'multiple') { av = a.peer_multiple; bv = b.peer_multiple; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark' }),
        el('span', { class: 'brand-name' }, 'Token ', el('em', { text: 'Launch' }), ' Radar')
      ),
      el('div', { class: 'top-meta' },
        el('span', null, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', null, 'Universe ', el('b', { text: String(DATA.protocol_count) + ' protocols' })),
        el('span', null, 'Model ', el('b', { text: DATA.model_version }))
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', null, 'Which pre-token protocol is ', el('span', { class: 'hl', text: 'worth farming next' }), '?'),
        el('p', { text: 'Every protocol that records no token and is not a wrapped, staked or bridged product of one that trades, ranked by what its launch would be worth. The multiple behind each value is calibrated from the snapshot itself: the median market cap per dollar of TVL of the live protocols in the same category. The watchlist is the floor, never the ceiling.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Protocols ranked' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Market-wide peer multiple' }), el('b', { text: fmtMult(DATA.market_multiple) }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Uncategorised'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    function select(id, label, values, current, onChange) {
      var s = el('select', { id: id, 'aria-label': label },
        el('option', { value: 'all', text: label }),
        values.map(function (v) { return el('option', { value: v.value, text: v.text, selected: v.value === current ? 'selected' : null }); })
      );
      s.addEventListener('change', function () { onChange(s.value); writeHash(); render(); });
      return el('div', { class: 'field' }, el('label', { for: id, text: label }), s);
    }
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre' ? 'true' : 'false', text: 'Pre-token board', onclick: function () { state.tab = 'pre'; writeHash(); render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Already trading', onclick: function () { state.tab = 'live'; writeHash(); render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      select('category', 'All categories', categories.map(function (c) { return { value: c, text: c }; }), state.category, function (v) { state.category = v; }),
      select('chain', 'All chains', chains.map(function (c) { return { value: c, text: c }; }), state.chain, function (v) { state.chain = v; }),
      select('tier', 'All tiers', [{ value: 'watchlist', text: 'Watchlist (at the floor)' }, { value: 'early', text: 'Early radar (below it)' }], state.tier, function (v) { state.tier = v; }),
      el('div', { class: 'field' }, el('span', { class: 'lab', text: 'Board' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre' ? filteredRows().length + ' of ' + DATA.board_size + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(filteredRows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { class: 'sub', text: 'Clear the search or widen the filters to see the board again.' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.tier = 'all'; writeHash(); render(); } })
      ));
    }
    var max = Math.max.apply(null, list.map(function (r) { return r.implied_value_usd; }).concat([1]));
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        class: 'rowlink', 'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Uncategorised') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') : 'an unnamed chain') })
        )),
        el('td', null, el('span', { class: 'tier ' + r.tier, text: r.tier === 'watchlist' ? 'WATCHLIST' : 'EARLY' })),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num', text: fmtMult(r.peer_multiple) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        ))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Pre-token protocols ranked by implied value. Select any row for its model and its farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            el('th', { scope: 'col', text: 'Tier' }),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('multiple', 'Peer x'),
            sortHeader('implied', 'Implied value')
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Uncategorised') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 3).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'token trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'Already trading: the largest live-token protocols by market cap. Their value is the market\u2019s, not a model\u2019s, so they are set aside from the ranking; their market cap per TVL is what calibrates the board\u2019s multiples.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var m = DATA.model;
    var tbody = el('tbody');
    DATA.calibration.forEach(function (c) {
      tbody.appendChild(el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: String(c.peer_count) }),
        el('td', { class: 'num', text: c.peer_count > 0 ? fmtMult(c.peer_median) : 'none' }),
        el('td', { class: 'num', text: fmtMult(c.multiple) }),
        el('td', { class: 'num', text: String(c.board_rows) })
      ));
    });
    return el('section', { class: 'panel model' },
      el('div', { class: 'panel-head' }, el('h2', { text: 'How implied value is computed' })),
      el('div', { class: 'formula', text: 'implied = round( tvl x peer_multiple x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )' }),
      el('p', { text: 'The peer multiple is the median market cap per dollar of TVL among the snapshot\u2019s live-token protocols in the same category, blended geometrically toward the market-wide median of ' + fmtMult(DATA.market_multiple) + ' by the peer count (weight ' + m.peer_shrinkage + '), so one hot peer cannot carry a whole category, and clamped to [' + m.multiple_min + ', ' + m.multiple_max + ']. A category with no live peers uses the market-wide median. Age is the time since DefiLlama first tracked the protocol: how long it has run with no token. Nothing is keyed to a protocol\u2019s name, and the same function scores every row; run the program on a future snapshot and it ranks protocols that do not exist yet.' }),
      el('p', { text: 'Set aside, and counted honestly: ' + DATA.products_set_aside + ' pre-token records are wrapped, staked, bridged or versioned products of tokens that already trade, and ' + DATA.live_set_aside + ' protocols already have a token. A protocol here records no token on DefiLlama\u2019s record; that is a statement about the record, not proof none exists. Implied value is this board\u2019s own claim, not a price and not a promise.' }),
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { text: 'The calibration, category by category: the live peers behind each multiple.' }),
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Category' }),
            el('th', { scope: 'col', text: 'Live peers' }),
            el('th', { scope: 'col', text: 'Peer median' }),
            el('th', { scope: 'col', text: 'Multiple used' }),
            el('th', { scope: 'col', text: 'Board rows' })
          )),
          tbody
        )
      )
    );
  }

  function footer() {
    return el('footer', null,
      el('p', { text: 'Data: ' + DATA.source + '. Snapshot date ' + DATA.as_of + '; the board is computed from that frozen record and nothing else. Implied values are a model\u2019s estimates, stated so a reader can disagree with them.' })
    );
  }

  function openDetail(slug) {
    state.selected = slug;
    writeHash();
    render();
    window.scrollTo(0, 0);
  }
  function closeDetail() {
    state.selected = null;
    writeHash();
    render();
  }

  function detailView(row) {
    var idx = DATA.rows.indexOf(row);
    var prev = idx > 0 ? DATA.rows[idx - 1] : null;
    var next = idx >= 0 && idx < DATA.rows.length - 1 ? DATA.rows[idx + 1] : null;
    var check = impliedOf(row);
    var steps = el('ol', { class: 'steps' }, row.farm_steps.map(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 1) : '';
      return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
    }));
    return el('div', null,
      el('div', { class: 'detail-head' },
        el('div', null,
          el('a', { class: 'backlink', href: '#', text: '< Back to the board', onclick: function (e) { e.preventDefault(); closeDetail(); } }),
          el('h1', { text: row.name }),
          el('p', { class: 'sub', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' · ' + (row.category || 'Uncategorised') + ' · ' + (row.tier === 'watchlist' ? 'Watchlist tier (TVL at or above the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor)' : 'Early radar (below the watchlist floor)') })
        ),
        el('div', { class: 'detail-nav' },
          prev ? el('button', { class: 'button ghost', type: 'button', text: '< Rank ' + prev.rank, onclick: function () { openDetail(prev.slug); } }) : null,
          next ? el('button', { class: 'button ghost', type: 'button', text: 'Rank ' + next.rank + ' >', onclick: function () { openDetail(next.slug); } }) : null
        )
      ),
      el('div', { class: 'detail-grid' },
        el('div', { class: 'fact' }, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'TVL change, 7d' }), el('b', { text: fmtPct(row.change_7d) })),
        el('div', { class: 'fact' }, el('span', { text: 'Running with no token' }), el('b', { text: fmtAge(row.age_days) })),
        el('div', { class: 'fact' }, el('span', { text: 'Chains' }), el('b', { text: String((row.chains || []).length) }))
      ),
      el('section', { class: 'detail-section' },
        el('h2', { text: 'Why this value' }),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'TVL' }), el('b', { text: fmtUsd(row.tvl_usd) })),
          el('div', null, el('span', { text: 'Peer multiple (' + (row.category || 'category') + ')' }), el('b', { text: fmtMult(row.peer_multiple) })),
          el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { text: row.growth_multiplier.toFixed(2) + 'x' })),
          el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { text: row.maturity_multiplier.toFixed(2) + 'x' })),
          el('div', null, el('span', { text: 'First tracked' }), el('b', { text: row.listed_at || 'unknown' })),
          el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { text: fmtUsd(row.implied_value_usd) }))
        ),
        el('p', { class: 'sub', text: 'The multiple comes from ' + row.peer_count + ' live ' + (row.category || '') + ' peer' + (row.peer_count === 1 ? '' : 's') + ' in the same snapshot' + (row.peer_count === 0 ? ' (none, so the market-wide median applies)' : '') + '. This page recomputes the row as ' + fmtUsd(check) + (check === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' Chains: ' + ((row.chains || []).join(', ') || 'none recorded') + '. The protocol records no token; the value is what a launch at its peers\u2019 pricing would be worth, not a forecast that one comes.' })
      ),
      el('section', { class: 'detail-section' },
        el('h2', { text: 'Farm plan' }),
        steps
      )
    );
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    var selected = state.selected ? DATA.rows.filter(function (r) { return r.slug === state.selected; })[0] : null;
    if (selected) {
      shell.appendChild(detailView(selected));
    } else {
      shell.appendChild(lede());
      shell.appendChild(controls());
      shell.appendChild(state.tab === 'pre' ? boardTable() : liveTable());
      if (state.tab === 'pre') shell.appendChild(modelPanel());
    }
    shell.appendChild(footer());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
  }

  readHash();
  render();
})();
