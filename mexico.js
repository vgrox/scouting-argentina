'use strict';

(() => {
  const D = window.matchDashboard || window.mexico3857289;
  const opponent = D.teams[1];
  const isMexico = D.match === 3857289;
  const $ = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
  const fmt = (value, digits = 3) => typeof value === 'number' ?
    value.toLocaleString('en-GB', {maximumFractionDigits: digits}) : value ?? '—';
  const player = new Map(D.players.map(p => [p.id, p]));
  const event = new Map(D.events.map(e => [e.id, e]));
  const nm = id => player.get(id)?.name || '—';
  const report = D.report || 'data/3857289/report_133014.pdf';
  const ns = opponent.toLowerCase() + '-' + D.match + '-';
  const reviewHash = new RegExp('^#' + ns + '(pos|event|frame)-');
  const posHash = (team, pos) => '#' + ns + 'pos-' + team + '-' + pos;
  const eventHash = id => '#' + ns + 'event-' + id;
  const eventLink = (id, label) => '<a href="' + eventHash(id) + '">' + escape(label) + '</a>';
  const table = (headers, rows) => '<table><thead><tr>' + headers.map(h =>
    '<th scope="col">' + escape(h) + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(row => '<tr>' + row.map(cell => '<td>' + cell + '</td>').join('') + '</tr>').join('') +
    '</tbody></table>';
  const options = (id, values, preferred = $(id).value) => {
    $(id).replaceChildren(...values.map(value => Array.isArray(value) ?
      new Option(value[1], value[0]) : new Option(value, value)));
    if (values.some(v => (Array.isArray(v) ? String(v[0]) : v) === String(preferred))) {
      $(id).value = preferred;
    }
  };
  const statusText = e => [e.sub, e.out, e.card].filter(Boolean).join(' · ') || 'Recorded';
  const time = e => 'H' + e.half + ' · ' + e.clock;
  const shape = formation => String(formation).split('').join('–');
  const stats = (team, pid = '') => D.ledger.filter(r => r.Team === team && r['Player ID'] === pid && (pid || r.Scope === team));
  const reportLink = (n, title) => '<a href="' + report + '#page=' + n + '">' + escape(title) + '</a>';

  function renderFacts() {
    const starts = D.events.filter(e => e.kind === 'Starting XI');
    $('mx-formations').innerHTML = '<div class="mx-rosters">' + starts.map(e => {
      const official = D.fifaShapes?.[e.team] || (e.team === 'Argentina' ? '4–4–2' : '5–3–2');
      return '<details class="mx-card"><summary>' + e.team + ' starting XI · StatsBomb ' +
        shape(e.formation) + ' · FIFA ' + official + '</summary>' +
        table(['#', 'Starter', 'StatsBomb role'], e.xi.map(([id, role]) =>
          [player.get(id).shirt, escape(nm(id)), escape(role)])) + '</details>';
    }).join('') + '</div><p class="notes">' + (isMexico ? 'Mexico’s StatsBomb 3–5–2 and FIFA 5–3–2 labels place wing-backs in different lines. ' : 'Lineup roles are provider labels for the opening setup. ') +
      reportLink(2, 'FIFA starting formations and squad list') + '</p>';

    const teams = D.teams.map(t => stats(t).filter(r => r.Unit !== 'per 90' && r.Status !== 'unavailable'));
    $('mx-team-stats').innerHTML = table(['Metric', 'Source', ...D.teams], teams[0].map(r => {
      const opposite = teams[1].find(s => s.Source === r.Source && s.Metric === r.Metric);
      const display = x => escape(fmt(x.Value)) + (['%', 'km', 'xG'].includes(x.Unit) ?
        ' ' + x.Unit : '') + (x.Denominator != null && x.Numerator != null ?
        ' (' + fmt(x.Numerator) + '/' + fmt(x.Denominator) + ')' : '');
      return [escape(r.Metric), r.Source, display(r), opposite ? display(opposite) : '—'];
    }));
  }

  const timelineRows = D.events.filter(e => ['Half Start', 'Half End'].includes(e.kind) ?
    e.team === 'Argentina' : ['Shot', 'Substitution', 'Tactical Shift', 'Own Goal For'].includes(e.kind) || e.card ||
      (!isMexico && e.kind === 'Goal Keeper'));
  const timelineType = e => e.card ? 'Card' : e.kind === 'Own Goal For' ? 'Own goal' : e.kind === 'Shot' && e.out === 'Goal' ? 'Goal' : e.kind;
  options('mx-timeline-filter', ['All', ...new Set(timelineRows.map(timelineType))]);
  const fifaMinutes = {
    Goal: {45: '46′', 66: '67′'},
    Card: {48: '49′', 77: '78′'},
    Substitution: {45: '46′', 58: '59′', 61: '62′', 72: '72′', 78: '79′'},
  };
  function publishedMinute(e) {
    if (D.fixture?.officialMinutes) return D.fixture.officialMinutes[e.id] || '—';
    if (timelineType(e) === 'Substitution' && e.clock.startsWith('82:')) {
      return e.team === 'Argentina' ? '84′' : '83′';
    }
    if (e.sub === 'Penalty' && e.kind === 'Shot') return '39′';
    return fifaMinutes[timelineType(e)]?.[parseInt(e.clock, 10)] || '—';
  }
  function renderTimeline() {
    const kind = $('mx-timeline-filter').value;
    const team = $('mx-timeline-team')?.value;
    const period = $('mx-timeline-period')?.value;
    $('mx-timeline').innerHTML = table(['Time', ...(D.fixture?.detailedClock || D.fixture?.shootout ? ['Period elapsed'] : []), ...(isMexico ? [] : ['FIFA minute']), 'Team', 'Score before', 'Event', 'Recorded detail', 'Evidence'],
      timelineRows.filter(e => (!period || period === 'All' || Number(period) === e.half) && (kind === 'All' || timelineType(e) === kind) && (!team || !D.teams.includes(team) || e.team === team)).map(e => [
        time(e), ...(D.fixture?.detailedClock || D.fixture?.shootout ? [escape(e.timestamp)] : []), ...(isMexico ? [] : [publishedMinute(e)]), escape(e.team), e.score.join('–'), escape(timelineType(e)),
        escape(D.fixture?.ownGoalAgainst?.[e.id] ? nm(D.fixture.ownGoalAgainst[e.id]) + ' · own goal' :
          e.replacement ? nm(e.pid) + ' → ' + nm(e.replacement) :
          e.formation ? shape(e.formation) + (!isMexico ? ' · ' + e.xi.map(([id, role]) => nm(id) + ' (' + role + ')').join(', ') : '') : (e.pid ? nm(e.pid) + ' · ' : '') + statusText(e)),
        eventLink(e.id, 'Event') + ' · <a href="' + posHash(e.pt, e.pos) + '">P' + e.pos + '</a>',
      ]));
  }

  function profileList() {
    const view = $('mx-roster').value;
    return D.players.filter(p => p.team === $('mx-profile-team').value && {
      Appeared: p.status !== 'Unused', Starters: p.status === 'Starter',
      Substitutes: p.status === 'Substitute', Goalkeepers: p.keeper,
    }[view]).sort((a,b) => a.shirt - b.shirt);
  }

  function renderProfile() {
    const p = player.get(Number($('mx-profile-player').value));
    if (!p) {
      $('mx-profile').textContent = 'No players in this selection.';
      return;
    }
    const rows = stats(p.team, p.id);
    const statRows = rows.filter(r => r.Source !== 'S' && r.Unit !== 'per 90');
    const published = rows.filter(r => r.Source === 'S' && r.Unit !== 'source table');
    const providerPages = rows.filter(r => r.Unit === 'source table');
    const status = p.status + ' · ' + fmt(p.minutes, 1) + ' nominal minutes';
    $('mx-profile').innerHTML = '<h3>#' + p.shirt + ' · ' + escape(p.name) + '</h3><p>' +
      escape(p.team + ' · ' + status) + '</p><p>' +
      escape([...new Set(p.positions.map(position => position.position))].join(' · ')) + '</p>' +
      '<div class="mx-controls"><button type="button" data-mx-profile-map="Action density">Player action density</button>' +
      '<button type="button" data-mx-profile-map="' + (p.keeper ? 'Goalkeeping' : 'Passes') + '">' +
      (p.keeper ? 'Goalkeeping map' : 'Player passes') + '</button></div>' +
      '<details><summary>Positions and recorded intervals</summary>' +
      table(['Role', 'From', 'To'], p.positions.map(x =>
        [escape(x.position), 'H' + x.from_period + ' · ' + x.from, x.to ?
          'H' + x.to_period + ' · ' + x.to : 'Full time'])) + '</details>' +
      '<details open class="mx-details"><summary>Calculated player metrics</summary><div class="table-wrap mx-scroll">' +
      table(['Metric', 'Value', 'Count / sample'], statRows.map(r => [
        escape(r.Metric), escape(fmt(r.Value)) + ' <small>' + escape(r.Unit) + ' · ' + r.Source + '</small>',
        r.Denominator == null ? '—' : escape((r.Numerator == null ? 'n=' : r.Numerator + '/') + r.Denominator),
      ])) + '</div></details><details class="mx-details"><summary>FIFA movement, physical and player source tables</summary><div class="table-wrap">' +
      table(['Published metric (S)','Value'], published.map(r =>
        [escape(r.Metric),escape(fmt(r.Value)) + ' ' + (r.Unit === 'count' ? '' : r.Unit)])) + '</div><ul>' +
      providerPages.map(r => '<li>' + reportLink(r.Value.match(/\d+/)[0], r.Metric) +
        ' · ' + (r.Status === 'unreadable' ? 'numeric glyphs unreadable in extraction' : 'source table') + '</li>').join('') +
      (p.keeper ? '<li>' + reportLink(D.keeperPages?.[p.team] || (p.team === 'Argentina' ? 34 : 35), 'FIFA goal prevention') + '</li>' : '') +
      '</ul></details>';
  }

  function renderRoster() {
    const list = profileList();
    options('mx-profile-player', list.map(p => [p.id, '#' + p.shirt + ' · ' + p.name]));
    $('mx-player-list').innerHTML = table(['#', 'Player', 'Role', 'Nominal min'], list.map(p => [
      p.shirt, '<button class="mx-table-button" data-mx-player="' + p.id + '">' + escape(p.name) +
      '</button>', p.keeper ? 'Goalkeeper' : p.status, fmt(p.minutes, 1),
    ]));
    renderProfile();
  }

  function renderUnused() {
    $('mx-unused').innerHTML = D.teams.map(team => '<div><h4>' + team + '</h4><ul>' +
      D.players.filter(p => p.team === team && p.status === 'Unused').sort((a,b) => a.shirt - b.shirt)
        .map(p => '<li>#' + p.shirt + ' · ' + escape(p.name) + '</li>')
        .join('') + '</ul></div>').join('');
  }

  const ledgerFields = Object.keys(D.ledger[0]);
  const normalize = text => String(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  function filterLedger() {
    const query = normalize($('mx-search').value.trim()).split(/\s+/).filter(Boolean);
    return D.ledger.filter(row =>
      ['team', 'category', 'source'].every(key => {
        const value = $('mx-ledger-' + key).value;
        return value === 'All' || value === row[key[0].toUpperCase() + key.slice(1)];
      }) && query.every(word => normalize(Object.values(row).join(' ')).includes(word)));
  }
  function renderLedger() {
    const rows = filterLedger();
    const cap = 300;
    $('mx-ledger-count').textContent = fmt(rows.length) + ' matching rows' +
      (rows.length > cap ? ' · first ' + cap + ' displayed. Export includes all matches.' : '.');
    $('mx-ledger').innerHTML = table(ledgerFields, rows.slice(0,cap).map(r =>
      ledgerFields.map(f => escape(fmt(r[f])))));
  }
  function exportLedger() {
    const csv = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
    const rows = [ledgerFields, ...filterLedger().map(r => ledgerFields.map(f => r[f]))];
    const url = URL.createObjectURL(new Blob(['\uFEFF', rows.map(r => r.map(csv).join(',')).join('\r\n')],
      {type:'text/csv;charset=utf-8'}));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'argentina-' + opponent.toLowerCase() + '-filtered-metric-ledger.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const pass = e => e.kind === 'Pass';
  const tag = key => e => pass(e) && e.tags.includes(key);
  const maps = {
    'Shot locations and endpoints': e => e.kind === 'Shot',
    'Cumulative pre-shot xG': e => e.kind === 'Shot',
    'Action density': e => D.onBall.includes(e.kind),
    'Passes': pass,
    'Progressive passes': e => pass(e) && e.progressive,
    'Carries': e => e.kind === 'Carry',
    'Progressive carries': e => e.kind === 'Carry' && e.progressive,
    'Dribbles': e => e.kind === 'Dribble',
    'Final-third entries': e => e.entry3,
    'Box entries': e => e.entryB,
    'Crosses': tag('cross'),
    'Cutbacks': tag('cut_back'),
    'Through balls': tag('through_ball'),
    'Switches': tag('switch'),
    'Offsides': e => e.kind === 'Offside' || e.out === 'Pass Offside',
    'Defensive actions': e => D.defense.includes(e.kind),
    'Goalkeeping': e => e.kind === 'Goal Keeper',
    'Restarts': e => pass(e) && D.restarts.includes(e.sub) || e.kind === 'Shot' &&
      ['Free Kick','Penalty'].includes(e.sub),
    'Passing connections': e => pass(e) && e.ok && e.rid && e.q,
    'Possessions': () => true,
    '360 snapshots': e => !!D.frames[e.id],
  };

  const groups = new Map();
  for (const e of D.events) {
    const key = posHash(e.pt, e.pos);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const first = rows => rows.find(e => e.team === e.pt && (
    ['Pass','Carry','Shot'].includes(e.kind) || (e.kind === 'Ball Recovery' && e.out !== 'Failed') ||
    (e.kind === 'Interception' && /^(Won|Success)/.test(e.out)))) ||
    rows.find(e => e.team === e.pt && e.p) || rows[0];
  const choice = id => $(id).value;
  const matchFilter = e => (choice('mx-half') === 'All' || choice('mx-half') === String(e.half)) &&
    (choice('mx-state') === 'All' || choice('mx-state') === e.state) &&
    (choice('mx-phase') === 'All' || choice('mx-phase') === e.phase);
  const playerFilter = (e, includeRecipient = false) => choice('mx-player') === 'All' ||
    choice('mx-player') === String(e.pid) || includeRecipient && choice('mx-player') === String(e.rid);

  const pitch = '<rect width="120" height="80" fill="#edf6f0" stroke="#778f85" stroke-width=".35"/>' +
    '<path d="M60 0v80 M0 18h18v44H0 M120 18h-18v44h18 M0 30h6v20H0 M120 30h-6v20h6" ' +
    'stroke="#778f85" stroke-width=".35" fill="none"/><circle cx="60" cy="40" r="9.15" stroke="#778f85" ' +
    'stroke-width=".35" fill="none"/><path d="M40 0v80 M80 0v80" stroke="#778f85" stroke-dasharray="1.4 1.4" ' +
    'stroke-width=".3"/><path d="M0 36v8 M120 36v8" stroke="#374f45" stroke-width=".8"/>' +
    '<text x="83" y="85" font-size="3" fill="#344c46">Attacking direction →</text>';
  const color = e => e.kind === 'Shot' ? ({Goal:'#007459',Saved:'#235f92',Blocked:'#9b541d'})[e.out] || '#b52f52'
    : e.kind === 'Pass' ? e.ok ? '#007568' : '#aa4560' : e.kind === 'Carry' ? '#236abd' : '#8549a0';
  const title = e => time(e) + ' · ' + nm(e.pid) + ' · ' + e.kind + ' · ' + statusText(e) + ' · P' + e.pos;

  function line(p, q, ink, width = .4, dash = false) {
    return '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] +
      '" stroke="' + ink + '" stroke-width="' + width + '"' + (dash ? ' stroke-dasharray="1.5 1"' : '') + '/>';
  }
  const dot = (p, radius, ink, style = '') => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' +
    radius + '" fill="' + ink + '" ' + style + '/>';
  function mark(e, options = {}) {
    const defensive = !!options.defensive;
    const transform = p => defensive ? [120-p[0],80-p[1]] : p;
    const p = transform(e.p), q = e.q && transform(e.q);
    const ink = defensive ? '#8549a0' : color(e);
    const segment = q && ['Shot','Pass','Carry','Goal Keeper'].includes(e.kind) ?
      line(p,q,ink,e.kind === 'Shot' ? .7 : .4, pass(e) && !e.ok) +
      (e.kind === 'Shot' ? dot(q,.85,ink,'stroke="white" stroke-width=".25"') : '') : '';
    return '<g class="mx-mark" tabindex="0" role="button" data-mx-event="' + e.id + '" aria-label="' +
      escape(title(e)) + '"><title>' + escape(title(e)) + '</title>' + segment +
      dot(p, options.number ? 1.75 : e.kind === 'Shot' ? 1.65 : 1.1, ink,
        'stroke="white" stroke-width=".30"') + (options.number ? '<text x="' + p[0] + '" y="' + (p[1]+.75) +
        '" font-size="2.25" fill="white" text-anchor="middle" pointer-events="none">' +
        options.number + '</text>' : '') + '</g>';
  }

  function density(rows) {
    const cells = new Map();
    for (const e of rows) {
      const x = Math.min(9, Math.floor(e.p[0] / 12)) * 12;
      const y = Math.min(7, Math.floor(e.p[1] / 10)) * 10;
      const key = x + ',' + y;
      if (!cells.has(key)) cells.set(key, {x,y,rows:[]});
      cells.get(key).rows.push(e);
    }
    const peak = Math.max(1, ...Array.from(cells.values(), c => c.rows.length));
    return Array.from(cells.values(), (cell, i) => '<g class="mx-mark" tabindex="0" role="button" ' +
      'data-mx-cell="' + i + '" aria-label="' + cell.rows.length + ' actions in this cell">' +
      '<title>' + cell.rows.length + ' actions</title><rect x="' + cell.x + '" y="' + cell.y +
      '" width="12" height="10" fill="#067b75" fill-opacity="' + (.15 + .8 * cell.rows.length / peak) +
      '" stroke="#d5e8e2" stroke-width=".2"/><text x="' + (cell.x+6) + '" y="' + (cell.y+6) +
      '" text-anchor="middle" font-size="2.7" fill="' + (cell.rows.length / peak > .50 ? 'white' : '#102b2e') +
      '">' + cell.rows.length + '</text></g>').join('');
  }

  function connections(rows) {
    const links = new Map();
    for (const e of rows) {
      const key = e.pid + ':' + e.rid;
      if (!links.has(key)) links.set(key, []);
      links.get(key).push(e);
    }
    const ranked = [...links.values()].sort((a,b) => b.length - a.length).slice(0,20);
    const average = (events, field) => [0,1].map(i => events.reduce((n,e) => n + e[field][i], 0) / events.length);
    const svg = ranked.map(moves => {
      const e = moves[0], start = average(moves,'p'), end = average(moves,'q');
      const label = nm(e.pid) + ' → ' + nm(e.rid) + ' · ' + moves.length + ' complete passes';
      return '<g class="mx-mark" tabindex="0" role="button" data-mx-event="' + e.id +
        '" aria-label="' + escape(label + ' · open first pass') + '"><title>' + escape(label) + '</title>' +
        line(start,end,'#007568',Math.min(1.5,.24 + .13 * moves.length)) +
        dot(start,1,'#235f92') + dot(end,.85,'#007568') + '</g>';
    }).join('');
    return {svg, ranked};
  }

  function timelineXg(rows) {
    const width = 640, height = 245, left = 43, top = 16, bottom = 204, right = 623;
    const lengths = D.events.filter(e => e.team === 'Argentina' && e.kind === 'Half End')
      .map(e => e.elapsed);
    const offsets = lengths.reduce((times, duration) => [...times, times.at(-1) + duration], [0]);
    const x = s => left + s / offsets.at(-1) * (right-left);
    const totals = D.teams.map(t => rows.filter(e => e.team === t).reduce((n,e) => n+e.xg,0));
    const max = Math.max(.1, ...totals) * 1.15;
    const y = value => bottom - value/max*(bottom-top);
    const svg = D.teams.map((t,i) => {
      const color = ['var(--scout-home,#236abd)','var(--scout-away,#ad4667)'][i];
      let value = 0, path = 'M' + left + ' ' + bottom;
      const marks = rows.filter(e => e.team === t).map(e => {
        const xx = x(e.elapsed + offsets[e.half - 1]);
        path += ' H' + xx + ' V' + y(value += e.xg);
        return '<g class="mx-mark" tabindex="0" role="button" data-mx-event="' + e.id +
          '" aria-label="' + escape(title(e)) + '"><title>' + escape(title(e)) + '</title>' +
          dot([xx,y(value)],4,color,'stroke="white" stroke-width="1"') + '</g>';
      });
      return '<path d="' + path + ' H' + right + '" fill="none" stroke="' + color +
        '" stroke-width="2.5"/>' + marks.join('');
    }).join('');
    const axis = line([left,top],[left,bottom],'#49606c',1) +
      line([left,bottom],[right,bottom],'#49606c',1) +
      offsets.slice(1,-1).map(offset => line([x(offset),top],[x(offset),bottom],'#9fb2bd',1,true)).join('');
    const ticks = [0,max/3,max*2/3,max].map(v => '<text x="38" y="' + (y(v)+4) +
      '" text-anchor="end" font-size="11">' + fmt(v,2) + '</text>').join('');
    return '<svg class="mx-chart" viewBox="0 0 ' + width + ' ' + height +
      '" role="group" aria-label="Cumulative pre-shot xG">' + axis + ticks + svg +
      offsets.slice(1,-1).map((offset,i) => '<text x="' + x(offset) +
        '" y="222" text-anchor="middle" font-size="12">' + ['Half time','Regulation','ET interval'][i] + '</text>').join('') +
      '<text x="' + right + '" y="222" text-anchor="end" font-size="12">Full time</text></svg>';
  }

  function detail(e) {
    if (!e) {
      $('mx-detail').innerHTML = '<h3>Event review</h3><p>Select a pitch mark or timeline event.</p>';
      return;
    }
    const metrics = [
      ['Time', time(e) + ' (' + e.timestamp + ' period clock)'], ['Team', e.team], ['Player', nm(e.pid)],
      ['Action', e.kind], ['Recorded outcome', statusText(e)], ['Score before', e.score.join('–')],
      ['Replacement', e.replacement ? nm(e.replacement) : null],
      ['Recorded formation', e.formation ? shape(e.formation) : null],
      ['Phase', e.phase], ['Pass height', e.height || null],
      ['Receiver', e.rid ? nm(e.rid) : null], ['Pre-shot xG', e.xg],
      ['Origin (x, y)', e.p?.join(', ')], ['Recorded endpoint', e.q?.join(', ')],
      ['Event UUID', e.id],
      ...(!isMexico ? [['Match ID', String(D.match)], ['Provider tags', e.tags.join(', ') || null],
        ['Play pattern', e.pattern]] : []),
    ].filter(([,value]) => value != null);
    const providerLinks = e.relations.filter(id => id !== e.related && event.has(id)).map(id => {
      const linked = event.get(id);
      return eventLink(id,linked.kind + ' ' + linked.clock + ' · ' + nm(linked.pid));
    });
    $('mx-detail').innerHTML = '<h3>Event review</h3><dl class="mx-metadata">' + metrics.map(([label,value]) =>
      '<dt>' + escape(label) + '</dt><dd>' + escape(fmt(value)) + '</dd>').join('') +
      '</dl><p><a href="' + posHash(e.pt,e.pos) + '">Open ' + e.pt + ' possession P' + e.pos +
      '</a> · ' + eventLink(e.id,'Direct event link') +
      (isMexico ? ' · <a href="#scout-event-' + e.id + '">Review in match workspace</a>' : '') + '</p>' +
      (e.related ? '<p>' + eventLink(e.related,e.kind === 'Shot' ? 'Direct assisting pass' : 'Directly assisted shot') +
        ' · <small>' + escape(e.related) + '</small></p>' : '') +
      (providerLinks.length ? '<p>Provider-related events · ' + providerLinks.join(' · ') + '</p>' : '') +
      (D.frames[e.id] ? '<button type="button" class="mx-button" data-mx-open-frame="' + e.id +
        '">Open 360 snapshot</button>' : '');
  }

  function renderChain(chain) {
    if (!chain?.length) return '';
    const opening = first(chain);
    return '<h3>' + opening.pt + ' possession P' + opening.pos + '</h3><p class="notes">Opening eligible event: ' +
      time(opening) + ' · score ' + opening.score.join('–') +
      '. Numbered marks show possession-team actions. The table includes both teams.</p>' +
      table(['#','Time','Team','Action','Player','Outcome','Event UUID'], chain.map((e,i) => [
        i+1,time(e),e.team,escape(e.kind),escape(nm(e.pid)),escape(statusText(e)),eventLink(e.id,e.id),
      ]));
  }

  function renderMap(preferred = null) {
    const view = choice('mx-map'), team = choice('mx-team');
    const rows = D.events.filter(e => (view === 'Cumulative pre-shot xG' || e.team === team) &&
      (e.p || view === 'Cumulative pre-shot xG') && maps[view](e) && matchFilter(e) &&
      (view === 'Cumulative pre-shot xG' || playerFilter(e,view === 'Passing connections')));
    $('mx-team').disabled = view === 'Cumulative pre-shot xG';
    $('mx-player').disabled = view === 'Cumulative pre-shot xG';
    $('mx-pos-control').hidden = view !== 'Possessions';
    $('mx-frame-control').hidden = view !== '360 snapshots';
    $('mx-chain-table').innerHTML = '';
    let svg = '', legend = '', selected = null;
    if (view === 'Cumulative pre-shot xG') {
      $('mx-plot').innerHTML = timelineXg(rows);
      $('mx-legend').textContent = 'Blue Argentina · ' + (isMexico ? 'green ' : 'red ') + opponent + '. Both teams are shown. Half, score-state and phase filters apply. The common axis concatenates recorded halves and includes stoppage time.';
      detail(preferred);
      return;
    }
    if (view === 'Possessions') {
      const chains = [...groups.values()].filter(chain => chain[0].pt === team &&
        matchFilter(first(chain)) && chain.some(e => e.p && e.team === team && playerFilter(e,true)));
      options('mx-possession', chains.map(chain => [chain[0].pos,'P' + chain[0].pos + ' · ' + time(first(chain))]),
        preferred?.pos ?? choice('mx-possession'));
      const chain = groups.get(posHash(team,choice('mx-possession')));
      const own = chain?.filter(e => e.p && e.team === team && D.onBall.includes(e.kind)) || [];
      const indexed = new Map(chain?.map((e,i) => [e.id,i+1]));
      svg = own.map(e => mark(e,{number:indexed.get(e.id)})).join('') +
        (chain?.filter(e => e.p && e.team !== team && e.kind === 'Pressure')
          .map(e => mark(e,{defensive:true})).join('') || '');
      $('mx-chain-table').innerHTML = renderChain(chain);
      selected = preferred || own.find(e => e.kind === 'Shot') || own[0];
      legend = 'Possession filters apply to its opening eligible event. Purple shows opponent pressure, rotated into the possession team’s frame.';
    } else if (view === '360 snapshots') {
      options('mx-frame', rows.map(e => [e.id,title(e)]),preferred?.id ?? choice('mx-frame'));
      selected = event.get(choice('mx-frame'));
      if (selected) {
        const [polygon,points] = D.frames[selected.id];
        const coords = Array.from({length:polygon.length/2},(_,i) =>
          polygon.slice(i*2,i*2+2).join(',')).join(' ');
        svg = '<polygon points="' + coords + '" fill="#b4dcce" fill-opacity=".55" stroke="#007568" ' +
          'stroke-width=".45" stroke-dasharray="1.4 1"/>' + points.map(([x,y,teammate,actor,keeper]) =>
          dot([x,y],actor ? 1.5 : 1.12,teammate ? '#236abd' : '#b52f52',
            keeper ? 'stroke="#102b2e" stroke-width=".55"' : 'stroke="white" stroke-width=".25"')).join('') +
          dot(selected.p,.53,'#101f23','stroke="white" stroke-width=".2"');
      }
      legend = 'Dashed outline: visible area. Blue: event actor’s teammates. Rose: opponents. Black rim: goalkeeper. One instant.';
    } else if (view === 'Action density') {
      svg = density(rows);
      legend = rows.length + ' recorded on-ball actions. Colour scales to the busiest cell in this selection. Action density measures event counts by location.';
    } else if (view === 'Passing connections') {
      const links = connections(rows);
      svg = links.svg;
      legend = 'Up to 20 directed passer–receiver pairs. Blue marks average origin. Teal marks average destination. Width increases with completed passes.';
      $('mx-chain-table').innerHTML = table(['Passer','Receiver','Completed passes','Evidence'],
        links.ranked.map(moves => [escape(nm(moves[0].pid)),escape(nm(moves[0].rid)),
          moves.length,eventLink(moves[0].id,'First pass')]));
    } else {
      svg = rows.map(e => mark(e)).join('');
      legend = rows.length + ' mapped events. ' + (view === 'Shot locations and endpoints' ?
        'Large circle: shot origin. Small circle: recorded endpoint. Green goal · blue saved · amber blocked · rose other. A save endpoint can be keeper contact.' :
        'Teal complete pass · dashed rose unsuccessful pass · blue carry · purple other action.');
    }
    $('mx-plot').innerHTML = '<svg class="mx-pitch" viewBox="-3 -3 126 91" role="group" aria-label="' +
      escape(view) + '">' + pitch + svg + '</svg>';
    $('mx-legend').textContent = legend;
    detail(selected || preferred);
    if (view === 'Action density') {
      const bins = new Map();
      for (const e of rows) {
        const key = Math.min(9,Math.floor(e.p[0]/12)) + ',' + Math.min(7,Math.floor(e.p[1]/10));
        if (!bins.has(key)) bins.set(key,[]);
        bins.get(key).push(e);
      }
      [...$('mx-plot').querySelectorAll('[data-mx-cell]')].forEach((node,i) => {
        const cells = [...bins.values()];
        const open = () => {
          $('mx-detail').innerHTML = '<h3>Cell actions</h3><div class="table-wrap mx-scroll">' +
            table(['Time','Player','Event'],cells[i].map(e =>
              [time(e),escape(nm(e.pid)),eventLink(e.id,e.kind)])) + '</div>';
        };
        node.onclick = open;
        node.onkeydown = key => {if (['Enter',' '].includes(key.key)) { key.preventDefault(); open(); }};
      });
    }
  }

  function mapPlayers(preferred = 'All') {
    options('mx-player', ['All', ...D.players.filter(p => p.team === choice('mx-team') &&
      p.status !== 'Unused').sort((a,b) => a.shirt - b.shirt).map(p => [p.id,'#' + p.shirt + ' · ' + p.name])],
    preferred);
  }
  function resetMap(team = 'Argentina') {
    $('mx-team').value = team;
    for (const id of ['mx-half','mx-state','mx-phase']) $(id).value = 'All';
    mapPlayers();
  }
  function showMap() {
    $('tactical-maps').scrollIntoView({block:'start'});
  }
  function openEvent(e, view = '') {
    if (!e) return;
    resetMap(e.team);
    $('mx-map').value = view || (e.kind === 'Shot' ? 'Shot locations and endpoints' :
      e.kind === 'Goal Keeper' ? 'Goalkeeping' : e.kind === 'Pass' ? 'Passes' :
      D.frames[e.id] ? '360 snapshots' : 'Possessions');
    if (choice('mx-map') === 'Possessions' && e.pt !== e.team) resetMap(e.pt);
    renderMap(e);
    showMap();
  }
  function handleHash() {
    if (location.hash === '#mx-xg' && $('mx-xg')) {
      $('mx-map').value = 'Cumulative pre-shot xG';
      renderMap();
      return;
    }
    const hash = location.hash;
    if (hash.startsWith('#' + ns + 'pos-')) {
      const chain = groups.get(hash);
      if (!chain) return;
      resetMap(chain[0].pt);
      $('mx-map').value = 'Possessions';
      renderMap(chain.find(e => e.team === e.pt && e.kind === 'Shot') || first(chain));
      showMap();
    } else if (hash.startsWith('#' + ns + 'event-')) {
      openEvent(event.get(hash.slice(1 + ns.length + 'event-'.length)));
    } else if (hash.startsWith('#' + ns + 'frame-')) {
      openEvent(event.get(hash.slice(1 + ns.length + 'frame-'.length)), '360 snapshots');
    }
  }

  if (isMexico) {
  const dangerLanes = ['Left', 'Centre', 'Right'];
  const lane = point => dangerLanes[Math.min(2,Math.floor(point[1] * 3 / 80))];
  const box = point => point[0] >= 102 && point[1] >= 18 && point[1] <= 62;
  const originName = e => e.kind === 'Ball Recovery' ? 'Ball recovery' :
    e.kind === 'Interception' ? 'Interception' :
    (D.restarts.includes(e.sub) || ['Free Kick','Penalty'].includes(e.sub)) ? e.sub :
    e.kind === 'Shot' ? 'Shot' : 'Other ' + e.kind.toLowerCase();
  const dangerAction = e => e.team === e.pt && (['Pass','Carry','Shot'].includes(e.kind) ||
    e.kind === 'Ball Recovery' && e.out !== 'Failed' ||
    e.kind === 'Interception' && /^(Won|Success)/.test(e.out));
  const fraction = (num,den) => num + '/' + den + (den ? ' · ' + fmt(100*num/den,1) + '%' : ' · N/A');
  const shotXg = rows => rows.reduce((sum,e) => sum + e.xg,0);
  const riskTable = (title, headers, rows) => '<h4>' + escape(title) + '</h4>' + table(headers,rows);
  const formats = {
    'Territory and entries': dangerTerritory,
    'Origins and score': dangerOrigins,
    'Shots and phases': dangerShots,
    'Players and partnerships': dangerPlayers,
  };

  function dangerTerritory({own, chains}) {
    const shots = own.filter(e => e.kind === 'Shot');
    const entries = [
      ['Final third', 'entry3', p => p[0] >= 80],
      ['Penalty box', 'entryB', box],
    ];
    const zoneTable = entries.map(([label,key,zone]) => {
      const actions = own.filter(e => e[key]);
      const penetrations = new Map();
      for (const e of actions) if (!penetrations.has(e.pos)) penetrations.set(e.pos,e.index);
      const later = shots.filter(e => penetrations.has(e.pos) && e.index > penetrations.get(e.pos));
      return [label, actions.length, actions.filter(pass).length, actions.filter(e => e.kind === 'Carry').length,
        penetrations.size, chains.filter(c => c.opening.p && zone(c.opening.p)).length,
        fraction(new Set(later.map(e => e.pos)).size,penetrations.size), later.length,fmt(shotXg(later))];
    });
    const progression = own.filter(e => e.progressive);
    const laneTable = dangerLanes.map(v => {
      const move = progression.filter(e => lane(e.q) === v);
      const byLane = own.filter(e => e.q && lane(e.q) === v);
      return [v, move.filter(pass).length,move.filter(e => e.kind === 'Carry').length,
        byLane.filter(e => e.entry3).length, byLane.filter(e => e.entryB).length];
    });
    return riskTable('Controlled entries and later shots', ['Zone','Entries','Pass','Carry','Entry possessions',
      'Starts inside','Possessions with later shot','Later shots','Later xG'], zoneTable) +
      '<p class="notes">Starts inside are counted separately and can overlap entry possessions if a team exits and re-enters. Follow from the first qualifying entry to the end of the provider possession. Shot totals count unique events.</p>' +
      riskTable('Destination lanes', ['Lane','Progressive completed passes','Progressive carries',
        'Final-third entries','Box entries'], laneTable) +
      '<p class="notes">Lanes are equal thirds of full pitch width. Progression requires 10 standardized metres of net upfield gain. Central-box entries (x ≥ 102, y 30–50): ' +
      own.filter(e => e.entryB && e.q[1] >= 30 && e.q[1] <= 50).length + '.</p>';
  }

  function dangerOrigins({own, chains}) {
    const originLabels = [...new Set(chains.map(c => originName(c.opening)))];
    const bands = [['Defensive',p => p[0]<40],['Middle',p => p[0]>=40 && p[0]<80],
      ['Final',p => p[0]>=80],['No location',() => false]];
    const sumEntries = (rows,key) => rows.filter(e => e[key]).length;
    const summarize = values => {
      const shots = values.filter(e => e.kind === 'Shot');
      return [sumEntries(values,'entry3'),sumEntries(values,'entryB'),shots.length,fmt(shotXg(shots))];
    };
    const origins = originLabels.map(label => {
      const group = chains.filter(c => originName(c.opening) === label);
      return [escape(label),group.length,...summarize(group.flatMap(c => c.actions))];
    }).sort((a,b) => b[1]-a[1]);
    const zones = bands.map(([title,test]) => {
      const group = chains.filter(c => c.opening.p ? test(c.opening.p) : title === 'No location');
      return [title,group.length,...summarize(group.flatMap(c => c.actions))];
    });
    const score = ['Level','Ahead','Behind'].map(state => {
      const number = chains.filter(c => c.opening.state === state).length;
      const actions = own.filter(e => e.state === state);
      if (!number && !actions.length) return [state,'No exposure','—','—','—','—'];
      return [state,number,...summarize(actions)];
    });
    const cols = ['Possessions','Final-third entries','Box entries','Shots','xG'];
    return riskTable('Recorded possession origins', ['First eligible action',...cols],origins) +
      riskTable('Where possessions started', ['Origin third',...cols],zones) +
      riskTable('Score state', ['State',...cols],score) +
      '<p class="notes">Possession total is by score at the opening action. Entries and shots use score immediately before the action. Recorded ball recoveries and successful interceptions describe the opening event where applicable. Other first actions do not establish a regain.</p>';
  }

  function dangerShots({own}) {
    const shots = own.filter(e => e.kind === 'Shot');
    const phases = ['Open play','Restart origin','Penalty'].map(phase => {
      const values = shots.filter(e => e.phase === phase);
      return [phase,values.length,values.filter(e => e.out === 'Goal').length,
        fmt(shotXg(values)),values.length ? fmt(shotXg(values)/values.length) : 'N/A'];
    });
    return riskTable('Chance quality and finishing', ['Shot phase','Shots','Goals','Pre-shot xG','xG per shot'],phases) +
      riskTable('All shots in provider order', ['Time','Player','Outcome','Shot zone','Phase','Score before','xG','Evidence'],
        shots.map(e => [time(e),escape(nm(e.pid)),escape(e.out),
          box(e.p) ? (e.p[1] >= 30 && e.p[1] <= 50 ? 'Central box' : 'Wide box') : 'Outside box',
          e.phase,e.score.join('–'),fmt(e.xg),
          '<a href="' + posHash(e.pt,e.pos) + '">P' + e.pos + '</a> · ' + eventLink(e.id,'Shot') +
          (e.related ? ' · ' + eventLink(e.related,'Direct pass') : '')])) +
      '<p class="notes">Goal kick and kickoff origins are visible in the possession table. Shots following normal play after them are classified as open play in the base dashboard. This is pre-shot xG.</p>';
  }

  function dangerPlayers({team,own,chains}) {
    const roles = D.players.filter(p => p.team === team && p.status !== 'Unused').map(p => {
      const rows = own.filter(e => e.pid === p.id);
      const incoming = own.filter(e => e.ok && e.rid === p.id && (e.entry3 || e.entryB));
      return [escape(p.name),rows.filter(e => e.ok && e.progressive).length,
        rows.filter(e => e.kind === 'Carry' && e.progressive).length,
        rows.filter(e => e.entry3).length,rows.filter(e => e.entryB).length,
        incoming.filter(e => e.entry3).length,incoming.filter(e => e.entryB).length,
        rows.filter(e => e.tags.includes('shot_assist')).length,
        rows.filter(e => e.kind === 'Shot').length];
    }).sort((a,b) => b[3]-a[3] || b[4]-a[4] || b[1]-a[1]);
    const pairs = new Map();
    for (const {actions} of chains) {
      const sequence = actions.filter(e => ['Pass','Carry','Shot','Dribble','Miscontrol','Dispossessed'].includes(e.kind));
      sequence.forEach((e,i) => {
        if (!e.ok || !e.rid) return;
        const key = e.pid + ':' + e.rid;
        if (!pairs.has(key)) pairs.set(key,{e,n:0,final:0,box:0,direct:new Map(),soon:new Map(),example:e});
        const p = pairs.get(key);
        p.n++;
        p.final += e.entry3;
        p.box += e.entryB;
        const direct = event.get(e.related);
        if (direct?.kind === 'Shot') p.direct.set(direct.id,direct);
        const following = sequence.slice(i+1,i+4).filter(a => a.kind === 'Shot');
        for (const shot of following) p.soon.set(shot.id,shot);
        if (e.entry3 || e.entryB || direct || following.length) p.example=e;
      });
    }
    const partnerships = [...pairs.values()].filter(p => p.final || p.box || p.direct.size || p.soon.size)
      .sort((a,b) => b.direct.size-a.direct.size || b.box-a.box || b.final-a.final || b.soon.size-a.soon.size);
    return riskTable('Player involvement', ['Player','Progressive passes','Progressive carries','F3 entries made',
      'Box entries made','F3 passes received','Box passes received','Shot-assist flags','Shots'],roles) +
      riskTable('Leading passer–receiver pairs', ['Passer','Receiver','Complete','F3 entries','Box entries',
        'Direct shots','Direct xG','Next-three shots','Next-three xG','Evidence'],partnerships.slice(0,18).map(p => [
          escape(nm(p.e.pid)),escape(nm(p.e.rid)),p.n,p.final,p.box,p.direct.size,fmt(shotXg([...p.direct.values()])),
          p.soon.size,fmt(shotXg([...p.soon.values()])),eventLink(p.example.id,'Pass'),
        ])) + '<p class="notes">Ranked by direct shots, box entries, final-third entries, then next-three shots. A shot can occur in both columns. Within each pair and column, shot UUIDs are unique. Next-three actions are recorded same-team on-ball actions within the same possession. Direct links use the pass’s assisted-shot UUID.</p>';
  }

  function renderDanger() {
    const team = choice('mx-danger-team');
    const chains = [...groups.values()].filter(rows => rows[0].pt === team).map(rows => ({
      actions:rows.filter(e => e.team === team), opening:rows.find(dangerAction),
    })).filter(c => c.opening);
    const own = D.events.filter(e => e.team === team && e.pt === team);
    $('mx-danger-output').innerHTML = formats[choice('mx-danger-view')]({team,own,chains});
  }

  function renderMexicoDefense() {
    const state = choice('mx-defense-state');
    const defendingState = state === 'Ahead' ? 'Behind' : state;
    const sample = D.events.filter(e => e.pt === 'Argentina' && e.phase === 'Open play');
    const attack = sample.filter(e => e.team === 'Argentina' && (state === 'All' || e.state === state));
    const defense = sample.filter(e => e.team === 'Mexico' &&
      (defendingState === 'All' || e.state === defendingState));
    const shots = attack.filter(e => e.kind === 'Shot');
    const f3 = attack.filter(e => e.entry3);
    const boxEntries = attack.filter(e => e.entryB);
    const entryRate = entries => {
      const after = shots.filter(s => entries.some(e => s.pos === e.pos && e.index < s.index));
      return fraction(new Set(after.map(e => e.pos)).size, new Set(entries.map(e => e.pos)).size);
    };
    const central = attack.filter(e => pass(e) && e.q && e.q[0] >= 80 && e.q[0] < 102 &&
      lane(e.q) === 'Centre');
    $('mx-defense-output').innerHTML = table(['Argentina attacking output','Count','Mexico defending actions','Count'],[
      ['Final-third entries (left / centre / right)', f3.length + ' (' +
        dangerLanes.map(l => f3.filter(e => lane(e.q) === l).length).join(' / ') + ')',
        'Pressure records',defense.filter(e => e.kind === 'Pressure').length],
      ['Final-third entry possessions with later shot',entryRate(f3),
        'Interception records',defense.filter(e => e.kind === 'Interception').length],
      ['Box entries',boxEntries.length,'Clearance records',defense.filter(e => e.kind === 'Clearance').length],
      ['Box entry possessions with later shot',entryRate(boxEntries),
        'Block records',defense.filter(e => e.kind === 'Block').length],
      ['Passes completed to central final-third band',fraction(central.filter(e => e.ok).length,central.length),
        'Tackle duels',defense.filter(e => e.kind === 'Duel' && e.sub === 'Tackle').length],
      ['Shots · pre-shot xG',shots.length + ' · ' + fmt(shotXg(shots)), '',''],
    ]);
  }

  function renderMexicoDefenseFrames() {
    const ids = ['936214a1-aea6-4418-8c64-30a10ea62049','6064bc50-1844-4960-a345-f316d27eed67'];
    $('mx-defense-frames').innerHTML = ids.map((id,i) => {
      const e = event.get(id), [visible,players] = D.frames[id];
      const coords = Array.from({length:visible.length/2},(_,n) => visible.slice(n*2,n*2+2).join(',')).join(' ');
      const closest = Math.min(...players.filter(p => !p[2] && !p[4]).map(([x,y]) =>
        Math.hypot((x-e.q[0])*105/120,(y-e.q[1])*68/80)));
      return '<div class="mx-card"><h4>' + escape(e.clock + ' · P' + e.pos + ' · ' +
        ['Mexico intercepts','Argentina connects'][i]) + '</h4><svg class="mx-pitch" viewBox="56 0 66 82" ' +
        'role="img" aria-label="Snapshot at the instant of the pass. Teal outline shows visible area. Rose dots are Mexico.">' +
        pitch + '<polygon points="' + coords + '" fill="#b4dcce" fill-opacity=".48" stroke="#007568" ' +
        'stroke-width=".45" stroke-dasharray="1.4 1"/>' +
        players.map(([x,y,teammate,actor,keeper]) => dot([x,y],actor ? 1.25 : 1,
          teammate ? '#236abd' : '#b52f52',keeper ? 'stroke="#102b2e" stroke-width=".4"' :
          'stroke="white" stroke-width=".25"')).join('') + line(e.p,e.q,'#142836',.5,true) +
        dot(e.q,2,'none','stroke="#142836" stroke-width=".55"') + '</svg><p>' +
        escape(nm(e.pid) + ' → ' + nm(e.rid) + ' · ' + e.out + ' · ' + fmt(closest,1) +
        ' m to closest visible Mexico outfielder') + '</p><p>' +
        eventLink(id,'Pass event') + ' · <a href="#' + ns + 'frame-' + id + '">Open full 360</a></p></div>';
    }).join('');
  }

  function renderMexicoThreat() {
    const state = choice('mx-threat-state');
    const view = choice('mx-threat-view');
    const own = D.events.filter(e => e.team === 'Mexico' && e.pt === 'Mexico' &&
      (state === 'All' || e.state === state));
    const shots = own.filter(e => e.kind === 'Shot');
    if (view === 'Chances') {
      $('mx-threat-output').innerHTML = (shots.length ? '' : '<p>No Mexico shots in this score state.</p>') +
        dangerShots({own});
      return;
    }

    const completed = own.filter(e => e.ok && e.p && e.q);
    const inside = e => e.p[0] >= 80 && e.q[0] >= 80;
    if (view === 'Outlet links') {
      const links = new Map();
      for (const e of completed) {
        if (!e.rid || !(e.entry3 || e.entryB || inside(e) || e.progressive)) continue;
        const key = e.pid + ':' + e.rid;
        if (!links.has(key)) links.set(key,{first:e,entry3:[],entryB:[],inside:[],progressive:[]});
        const pair = links.get(key);
        if (e.entry3) pair.entry3.push(e);
        if (e.entryB) pair.entryB.push(e);
        if (inside(e)) pair.inside.push(e);
        if (e.progressive) pair.progressive.push(e);
      }
      const ranked = [...links.values()].sort((a,b) => b.entry3.length-a.entry3.length ||
        b.inside.length-a.inside.length || b.entryB.length-a.entryB.length ||
        b.progressive.length-a.progressive.length);
      $('mx-threat-output').innerHTML = riskTable('Leading outlet and final-third links',
        ['Passer','Receiver','Progressive completions','Final-third entries','Box entries',
          'Completions wholly in final third','Sample event'],ranked.slice(0,20).map(p => [
          escape(nm(p.first.pid)),escape(nm(p.first.rid)),p.progressive.length,p.entry3.length,
          p.entryB.length,p.inside.length,eventLink((p.entry3[0] || p.entryB[0] || p.inside[0] ||
            p.first).id,'Pass'),
        ])) + '<p class="notes">Columns overlap when a pass qualifies for multiple metrics. Ranked by final-third entry passes, then passes wholly inside the final third, box entries and progressive completions.</p>';
      return;
    }

    const entries = ['entry3','entryB'].map(key => {
      const rows = own.filter(e => e[key]);
      const possessions = new Set(rows.map(e => e.pos));
      const later = shots.filter(s => rows.some(e => e.pos === s.pos && e.index < s.index));
      return [key === 'entry3' ? 'Final third' : 'Box',rows.length,
        rows.filter(pass).length,rows.filter(e => e.kind === 'Carry').length,possessions.size,
        fraction(new Set(later.map(e => e.pos)).size,possessions.size),fmt(shotXg(later))];
    });
    const lanes = dangerLanes.map(label => {
      const destinations = own.filter(e => e.q && lane(e.q) === label);
      return [label,destinations.filter(e => e.ok && e.progressive).length,
        destinations.filter(e => e.kind === 'Carry' && e.progressive).length,
        destinations.filter(e => e.entry3).length,destinations.filter(e => e.entryB).length];
    });
    const territory = D.events.filter(e => e.ok && e.p && e.q && inside(e) && (
      state === 'All' || e.state === (e.team === 'Mexico' ? state : state === 'Behind' ? 'Ahead' : 'Level')));
    const mexico = territory.filter(e => e.team === 'Mexico').length;
    $('mx-threat-output').innerHTML = '<p><strong>Mexico field tilt</strong> ' + fraction(mexico,territory.length) +
      ' of both teams’ completed passes wholly inside the final third. <strong>Mexico completed links within its own final-third attacks</strong> ' +
      completed.filter(inside).length + '.</p>' +
      riskTable('Controlled entries and later chances',['Zone','Entries','Pass','Carry','Possessions',
        'Possessions with later shot','Later xG'],entries) +
      riskTable('Progression by destination lane',['Lane','Progressive passes','Progressive carries',
        'Final-third entries','Box entries'],lanes);
  }

  function openMexicoThreatMap(view) {
    resetMap('Mexico');
    $('mx-state').value = choice('mx-threat-state');
    $('mx-map').value = view;
    renderMap();
    showMap();
  }

  const transitionRecovery = e => (e.kind === 'Ball Recovery' && e.out !== 'Failed') ||
    (e.kind === 'Interception' && ['Won','Success','Success In Play'].includes(e.out));
  const transitionRestart = e => D.restarts.includes(e.sub) || e.sub === 'Penalty';
  const transitionSamples = {new:[], internal:[]};
  for (const chain of groups.values()) {
    const located = chain.filter(e => e.team === e.pt && e.p);
    const eligible = located.filter(e => ['Pass','Carry','Shot'].includes(e.kind) || transitionRecovery(e));
    const opening = eligible[0];
    if (!opening) continue;
    const makeWindow = (start, end) => ({
      start,
      events:located.filter(e => e.half === start.half && e.index >= start.index &&
        e.index < end && e.elapsed - start.elapsed <= 15),
    });
    if (!transitionRestart(opening)) transitionSamples.new.push(makeWindow(opening,Infinity));
    const later = eligible.slice(1).filter(transitionRecovery);
    later.forEach((start,i) => transitionSamples.internal.push(makeWindow(start,later[i+1]?.index ?? Infinity)));
  }

  function transitionResults(team, sample, seconds) {
    return transitionSamples[sample].filter(({start}) => start.team === team).map(({start,events}) => {
      const actions = events.filter(e => e.elapsed - start.elapsed <= seconds);
      return {
        start,
        progressive:actions.find(e => e.ok && e.progressive),
        final:actions.find(e => e.entry3),
        box:actions.find(e => e.entryB),
        shots:actions.filter(e => e.kind === 'Shot'),
        offside:actions.find(e => e.out === 'Pass Offside'),
      };
    });
  }

  function renderTransitionSummary() {
    const rows = [];
    for (const [sample,label] of [['new','New possession'],['internal','Later recovery']]) {
      for (const team of D.teams) {
        for (const seconds of [10,15]) {
          const results = transitionResults(team,sample,seconds);
          const outsideF3 = results.filter(r => r.start.p[0] < 80);
          const shots = new Map(results.flatMap(r => r.shots.map(s => [s.id,s])));
          rows.push([team,label,seconds + ' s',results.length,
            fraction(results.filter(r => r.progressive).length,results.length),
            fraction(outsideF3.filter(r => r.final).length,outsideF3.length),
            fraction(results.filter(r => r.box).length,results.length),
            fraction(results.filter(r => r.shots.length).length,results.length),
            fmt(shotXg([...shots.values()])),
            fraction(results.filter(r => r.offside).length,results.length)]);
        }
      }
    }
    $('mx-transition-summary').innerHTML = table(['Team','Start type','Window','Starts','Progressive pass',
      'Final-third entry','Box entry','Start with shot','Shot xG','Flagged pass'],rows);
  }

  function renderTransitionReview() {
    const team = choice('mx-transition-team'), sample = choice('mx-transition-sample');
    const seconds = Number(choice('mx-transition-window'));
    const results = transitionResults(team,sample,seconds);
    const startZones = ['Defensive','Middle','Final'];
    const zoneCounts = startZones.map((zone,i) => zone + ' ' +
      results.filter(r => Math.min(2,Math.floor(r.start.p[0]/40)) === i).length);
    const evidence = results.map(r => {
      const {start} = r;
      const action = e => e ? eventLink(e.id,fmt(e.elapsed-start.elapsed,1) + ' s · ' +
        (e.kind === 'Shot' ? nm(e.pid) + ' · ' + e.out : e.kind === 'Pass' ?
          nm(e.pid) + ' → ' + nm(e.rid) : nm(e.pid) + ' · ' + e.kind)) : '—';
      return [
        '<a href="' + posHash(team,start.pos) + '">P' + start.pos + '</a>',
        eventLink(start.id,time(start) + ' · ' + nm(start.pid)),
        escape([start.sub,start.kind].filter(Boolean).join(' · ')),
        startZones[Math.min(2,Math.floor(start.p[0]/40))] + ' · ' + lane(start.p),
        action(r.progressive),action(r.final),action(r.box),
        r.shots.length ? r.shots.map(action).join('<br>') : '—',action(r.offside),
      ];
    });
    const locatedRecoveries = results.filter(r => transitionRecovery(r.start)).length;
    $('mx-transition-review').innerHTML = '<p class="notes">' + results.length +
      ' starts across ' + new Set(results.map(r => r.start.pos)).size + ' possessions. ' +
      locatedRecoveries + ' start with a successful recovery or interception record. Origins by third · ' +
      zoneCounts.join(' / ') + '.</p>' + table(['Chain','Start and actor','Recorded opening','Origin zone',
        'First progressive completion','First final-third entry','First box entry','Shot','Offside'],evidence);
  }

  const hasPressureTag = e => e.tags.includes('under_pressure');
  function passPressureSplit(team) {
    const passes = D.events.filter(e => e.team === team && pass(e));
    const completion = rows => fraction(rows.filter(e => e.ok).length,rows.length);
    return [completion(passes.filter(hasPressureTag)), completion(passes.filter(e => !hasPressureTag(e)))];
  }

  function pressEscapeRows(team) {
    return [...groups.values()].filter(chain => chain[0].pt === team).flatMap(chain => {
      const actions = chain.filter(e => e.team === team);
      const start = actions.find(e => e.p && e.p[0] < 80 && D.onBall.includes(e.kind) && hasPressureTag(e));
      if (!start) return [];
      const later = actions.filter(e => e.index > start.index && e.half === start.half);
      const pressure = chain.filter(e => e.team !== team && e.half === start.half && e.kind === 'Pressure');
      return [{
        start, pressure,
        progress:later.find(e => e.progressive),
        final:later.find(e => e.entry3),
        box:later.find(e => e.entryB),
        shots:later.filter(e => e.kind === 'Shot'),
      }];
    });
  }

  function setupPressSection(attacker, defender, id, fifaPress, fifaShares) {
    const escapes = pressEscapeRows(attacker);
    const press = D.events.filter(e => e.team === defender && e.kind === 'Pressure');
    const [tagged,untagged] = passPressureSplit(attacker);
    const count = key => fraction(escapes.filter(r => r[key]).length,escapes.length);
    const shots = escapes.flatMap(r => r.shots);
    const counterpressCount = events => events.filter(e => e.tags.includes('counterpress')).length;
    $(id + '-summary').innerHTML = table(['Source','Measure','Result'],[
      ['S','FIFA ' + defender + ' defensive pressures (direct)',fifaPress],
      ['S','FIFA ' + defender + ' high press / counterpress share',fifaShares],
      ['E','StatsBomb ' + defender + ' Pressure events (counterpress-tagged)',press.length + ' (' +
        counterpressCount(press) + ')'],
      ['E',attacker + ' pass completion under pressure',tagged],
      ['E',attacker + ' pass completion without a pressure tag',untagged],
      ['E','Pressured ' + attacker + ' possessions with later progression',count('progress')],
      ['E','Pressured ' + attacker + ' possessions with later final-third entry',count('final')],
      ['E','Pressured ' + attacker + ' possessions with later box entry',count('box')],
      ['E / X',attacker + ' possessions with later shot · shot xG',
        fraction(escapes.filter(r => r.shots.length).length,escapes.length) + ' · ' + fmt(shotXg(shots))],
    ]);

    function renderReview() {
      const filter = choice(id + '-filter');
      const rows = escapes.filter(r => filter === 'all' ||
        filter === 'entry' && r.final || filter === 'box' && r.box || filter === 'held' && !r.final);
      const action = e => e ? eventLink(e.id,time(e) + ' · ' + nm(e.pid)) : '—';
      $(id + '-review').innerHTML = '<p class="notes">' + rows.length + ' of ' + escapes.length +
        ' qualifying possessions.</p>' + table(['Chain','First ' + attacker + ' action tagged under pressure',
          defender + ' pressure records in chain','Later progressive action','Later final-third entry',
          'Later box entry','Later shots'],rows.map(r => [
        '<a href="' + posHash(attacker,r.start.pos) + '">P' + r.start.pos + '</a>',
        action(r.start) + ' · ' + escape(r.start.kind),
        r.pressure.length + ' (' + counterpressCount(r.pressure) +
          ' counterpress)' + (r.pressure.length ? '<br>' +
          r.pressure.slice(0,2).map(action).join('<br>') : ''),
        action(r.progress),action(r.final),action(r.box),r.shots.length,
      ]));
    }

    $(id + '-filter').onchange = renderReview;
    renderReview();
  }

  const lineBreaks = [
    ['Through',[22,26],[14,18]],
    ['Around',[60,69],[34,38]],
    ['Over',[9,30],[14,47]],
    ['Total',[91,125],[62,103]],
  ];
  const buildUpTeams = new Map(D.teams.map(team => [team,[]]));
  for (const chain of groups.values()) {
    const own = chain.filter(e => e.team === e.pt && e.p);
    const start = own.find(e => ['Pass','Carry','Shot'].includes(e.kind) || transitionRecovery(e));
    if (!start || start.p[0] >= 80) continue;
    const actions = own.filter(e => e.index >= start.index && e.half === start.half);
    const limit = actions.find(e => e.entry3 || e.kind === 'Shot')?.index ?? Infinity;
    const thirdPass = actions.filter(e => e.ok && e.index < limit && e.elapsed-start.elapsed <= 15)[2];
    if (!thirdPass) continue;
    const later = actions.filter(e => e.index > thirdPass.index);
    const progressive = later.find(e => e.ok && e.progressive);
    const next = progressive ? later.filter(e => e.index > progressive.index &&
      ['Pass','Carry','Shot','Dribble','Miscontrol','Dispossessed'].includes(e.kind)).slice(0,3) : [];
    buildUpTeams.get(start.team).push({
      start, thirdPass, progressive, next, final:later.find(e => e.entry3),
      box:later.find(e => e.entryB),
      shots:later.filter(e => e.kind === 'Shot'),
      switches:later.filter(e => pass(e) && e.tags.includes('switch')),
    });
  }

  function numericMedian(values) {
    const ordered = [...values].sort((a,b) => a-b);
    const middle = Math.floor(ordered.length/2);
    return ordered.length % 2 ? ordered[middle] : (ordered[middle-1]+ordered[middle])/2;
  }
  const buildUpMedian = values => values.length ? fmt(numericMedian(values),1) + ' s' : 'N/A';

  function renderBuildUpSummary() {
    $('mx-buildup-fifa').innerHTML = table(['FIFA route','Argentina completed / attempted',
      'Mexico completed / attempted'],lineBreaks.map(([route,a,m]) =>
      [route,fraction(...a),fraction(...m)]));
    $('mx-buildup-summary').innerHTML = table(['Event measure',...D.teams],[
      ['Qualifying possessions',r => r.length],
      ['Median to third completed pass',r => buildUpMedian(r.map(x => x.thirdPass.elapsed-x.start.elapsed))],
      ['Possessions with later final-third entry',r => fraction(r.filter(x => x.final).length,r.length)],
      ['First entry destinations (left / centre / right)',r => dangerLanes.map(l =>
        r.filter(x => x.final && lane(x.final.q) === l).length).join(' / ')],
      ['Median to first entry among entries',r => buildUpMedian(r.filter(x => x.final)
        .map(x => x.final.elapsed-x.start.elapsed))],
      ['Tagged switch completion after qualification',r => {
        const switches = r.flatMap(x => x.switches);
        return fraction(switches.filter(e => e.ok).length,switches.length);
      }],
      ['Possessions with later progressive pass',r => fraction(r.filter(x => x.progressive).length,r.length)],
      ['Final-third entries in next three actions after first progressive pass',r =>
        fraction(r.filter(x => x.next.some(e => e.entry3)).length,r.filter(x => x.progressive).length)],
      ['Box entries in next three actions after first progressive pass',r =>
        fraction(r.filter(x => x.next.some(e => e.entryB)).length,r.filter(x => x.progressive).length)],
      ['Shots in next three actions after first progressive pass',r =>
        fraction(r.filter(x => x.next.some(e => e.kind === 'Shot')).length,r.filter(x => x.progressive).length)],
      ['Possessions with later box entry',r => fraction(r.filter(x => x.box).length,r.length)],
      ['Later shots · pre-shot xG',r => {
        const shots = r.flatMap(x => x.shots);
        return shots.length + ' · ' + fmt(shotXg(shots));
      }],
    ].map(([label,calculate]) => [label,...D.teams.map(team => calculate(buildUpTeams.get(team)))]));
  }

  function renderBuildUpReview() {
    const team = choice('mx-buildup-team'), filter = choice('mx-buildup-outcome');
    const sample = buildUpTeams.get(team);
    const visible = sample.filter(r => filter === 'all' ||
      (filter === 'entry' ? !!r.final : !r.final));
    const timed = (start,e) => e ? eventLink(e.id,fmt(e.elapsed-start.elapsed,1) + ' s · ' +
      nm(e.pid) + (e.rid ? ' → ' + nm(e.rid) : '')) : '—';
    $('mx-buildup-review').innerHTML = '<p class="notes">' + visible.length + ' of ' + sample.length +
      ' qualifying possessions.</p>' + table(['Chain','Start','Third completed pass','First later progressive pass',
      'First final-third entry','First later box entry','Later shots'],visible.map(r => [
        '<a href="' + posHash(team,r.start.pos) + '">P' + r.start.pos + '</a>',
        eventLink(r.start.id,time(r.start) + ' · ' + nm(r.start.pid)), timed(r.start,r.thirdPass),
        timed(r.start,r.progressive),timed(r.start,r.final),timed(r.start,r.box),
        r.shots.length ? r.shots.map(e => timed(r.start,e)).join('<br>') : '0',
      ]));
  }

  const settledPairs = [
    ['Mexico P102 · defend the recycle',[
      ['01f10ddf-f3f3-4a32-ad11-d36f63b7e409','Lisandro finds Mac Allister left'],
      ['75df63ee-432a-4110-afd9-61ebde641cb3','Mac Allister recycles on the left'],
    ]],
    ['Mexico P105 · inside receiver',[
      ['bb81e0f2-52f8-4e7b-a2be-6bd8bc5dc3b1','Fernández sends the ball wide'],
      ['6064bc50-1844-4960-a345-f316d27eed67','Di María finds Messi inside'],
    ]],
    ['Argentina P24 · defend the switch',[
      ['9957d43e-d686-4ac4-b1d2-59313337032a','Moreno switches to Álvarez'],
      ['0ea66826-d1f1-4079-9cd1-649f22ba4091','Chávez recycles on the right'],
    ]],
    ['Argentina P152 · central target',[
      ['86be8bbe-002c-40fd-9031-7a8092ce9901','Araujo crosses to Jiménez'],
      ['61e65b07-e5f9-4cfe-bb62-aa1b172d2250','Jiménez tries to find Chávez'],
    ]],
  ];

  function renderSettledShapeSummary() {
    const dimensions = table(['FIFA shape','Argentina width × length','Argentina line height',
      'Mexico width × length','Mexico line height'],[
      ['High block / press','44 × 37 m','44 m','41 × 35 m','49 m'],
      ['Mid-block','43 × 29 m','35 m','42 × 28 m','39 m'],
      ['Low block','36 × 27 m','20 m','36 × 22 m','20 m'],
    ]);
    const phases = table(['FIFA defensive phase share','Argentina','Mexico'],[
      ['High press','4%','5%'],['High block','3%','4%'],
      ['Mid-block','22%','23%'],['Low block','22%','27%'],
    ]);
    $('mx-settled-shape').innerHTML = dimensions + phases;
  }

  function renderSettledShapeFrames() {
    const [,pair] = settledPairs[Number(choice('mx-shape-pair'))];
    $('mx-shape-frames').innerHTML = pair.map(([id,caption]) => {
      const e = event.get(id);
      const [visible,players] = D.frames[id];
      const defending = players.filter(p => !p[2] && !p[4]);
      const coords = Array.from({length:visible.length/2},(_,i) => visible.slice(i*2,i*2+2).join(',')).join(' ');
      const meanY = defending.reduce((total,p) => total + p[1],0)/defending.length;
      const area = '<polygon points="' + coords + '" fill="#b4dcce" fill-opacity=".48" stroke="#007568" ' +
        'stroke-width=".45" stroke-dasharray="1.4 1"/>';
      const people = players.map(([x,y,teammate,actor,keeper]) =>
        dot([x,y],actor ? 1.5 : 1.2,teammate ? '#236abd' : '#b52f52',
          keeper ? 'stroke="#102b2e" stroke-width=".55"' : 'stroke="white" stroke-width=".3"')).join('');
      return '<div class="mx-card"><h4>' + escape(e.clock + ' · ' + caption) +
        '</h4><svg class="mx-pitch" viewBox="-2 -2 124 90" role="img" aria-label="' +
        escape(caption + '. The visible outfield defender count is ' + defending.length + '.') +
        '">' + pitch + area + people + line(e.p,e.q,'#142836',.55,true) +
        dot(e.q,1.8,'none','stroke="#142836" stroke-width=".55"') + '</svg><p>' +
        defending.length + ' visible outfield defenders · lateral mean ' +
        (defending.length === 10 ? fmt(meanY,1) : 'partial sample') + '</p><p>' +
        eventLink(id,'Pass event') + ' · <a href="#' + ns + 'frame-' + id + '">Open full 360</a></p></div>';
    }).join('');
  }

  const lossChains = [...groups.values()];
  const eventPosition = new Map(D.events.map((e,i) => [e.id,i]));
  const turnoverStarts = lossChains.flatMap((chain,i) => {
    const prior = lossChains[i-1];
    const start = chain.find(e => e.team === e.pt && e.p &&
      (['Pass','Carry','Shot'].includes(e.kind) || transitionRecovery(e)));
    if (!prior || !start || transitionRestart(start) ||
        prior[0].pt === start.team || prior.at(-1).half !== start.half) return [];
    const team = prior[0].pt;
    const last = prior.findLast(e => e.team === team && e.p && D.onBall.includes(e.kind));
    return [{start,team,last}];
  });

  function defensiveTransition(team, seconds) {
    return turnoverStarts.filter(r => r.team === team).map(row => {
      const {start} = row;
      const events = [];
      for (let i = eventPosition.get(start.id); i < D.events.length; i++) {
        const e = D.events[i];
        if (e.half !== start.half || e.elapsed-start.elapsed > seconds ||
            (e.index > start.index && transitionRestart(e))) break;
        events.push(e);
      }
      const defending = events.filter(e => e.team === team);
      return {...row,
        pressure:defending.find(e => e.kind === 'Pressure'),
        counterpress:defending.find(e => e.tags.includes('counterpress')),
        next:events.find(e => e.team === start.team && e.kind === 'Pass'),
        response:defending.find(e => e.ok || e.kind === 'Carry' || transitionRecovery(e) ||
          e.kind === 'Dribble' && e.out === 'Complete'),
      };
    });
  }

  function renderLossSummary() {
    const stats = [5,10].flatMap(seconds => D.teams.map(team => {
      const rows = defensiveTransition(team,seconds);
      const n = key => fraction(rows.filter(r => r[key]).length,rows.length);
      const passes = rows.filter(r => r.next);
      return [team,seconds + ' s',rows.length,n('pressure'),n('counterpress'),
        fraction(passes.filter(r => r.next.ok).length,passes.length),n('response')];
    }));
    $('mx-loss-summary').innerHTML = table(['FIFA defensive phase share','Argentina','Mexico'],[
      ['Counterpress','11%','7%'],['Defensive transition','15%','11%'],['Recovery','1%','3%'],
    ]) + table(['Defending team','Window','Opponent starts','First Pressure recorded','Counterpress tag recorded',
      'Opponent first pass complete','Controlled response'],stats);
  }

  function renderLossReview() {
    const team = choice('mx-loss-team'), seconds = Number(choice('mx-loss-window'));
    const filter = choice('mx-loss-filter');
    const all = defensiveTransition(team,seconds);
    const rows = all.filter(r => filter === 'all' || r[filter]);
    const detail = (e,start) => e ? eventLink(e.id,time(e) + ' · ' + nm(e.pid) +
      ' · ' + fmt(e.elapsed-start.elapsed,1) + ' s') : '—';
    $('mx-loss-review').innerHTML = '<p class="notes">' + rows.length + ' of ' + all.length +
      ' qualifying starts. The prior action anchors the preceding provider possession.</p>' +
      table(['New opponent possession','Last recorded on-ball action in prior possession','Opponent start','First pressure',
        'First counterpress tag','Opponent first pass','First controlled response'],rows.map(r => [
        '<a href="' + posHash(r.start.team,r.start.pos) + '">P' + r.start.pos + '</a>',
        r.last ? eventLink(r.last.id,time(r.last) + ' · ' + nm(r.last.pid) + ' · ' + r.last.kind) : '—',
        detail(r.start,r.start),detail(r.pressure,r.start),detail(r.counterpress,r.start),
        detail(r.next,r.start) + (r.next ? ' · ' + escape(statusText(r.next)) : ''),
        detail(r.response,r.start) + (r.response ? ' · ' + escape(r.response.kind) : ''),
      ]));
  }

  function renderTurnoverFrames() {
    const samples = [
      ['d7bd3b84-3ff1-40c0-aade-547d35df8d10','Argentina defending P126'],
      ['93ca610b-7218-4739-b21c-f44cbdbebc7b','Mexico defending P127'],
    ];
    $('mx-loss-frames').innerHTML = samples.map(([id,label]) => {
      const e = event.get(id), [visible,players] = D.frames[id];
      const polygon = Array.from({length:visible.length/2},(_,i) => visible.slice(i*2,i*2+2).join(',')).join(' ');
      const defenders = players.filter(p => !p[2] && !p[4]);
      const goalside = defenders.filter(p => p[0] >= e.p[0]).length;
      const centralBox = defenders.filter(p => p[0] >= 102 && p[1] >= 30 && p[1] <= 50).length;
      return '<div class="mx-card"><h4>' + escape(e.clock + ' · ' + label) +
        '</h4><svg class="mx-pitch" viewBox="-2 -2 124 90" role="img" aria-label="' +
        escape(label + ', pass release and visible positions') + '">' + pitch +
        '<polygon points="' + polygon + '" fill="#b4dcce" fill-opacity=".48" stroke="#007568" ' +
        'stroke-width=".45" stroke-dasharray="1.4 1"/>' + players.map(([x,y,teammate,actor,keeper]) =>
        dot([x,y],actor ? 1.5 : 1.15,teammate ? '#236abd' : '#b52f52',
          keeper ? 'stroke="#102b2e" stroke-width=".50"' : 'stroke="white" stroke-width=".25"')).join('') +
        line(e.p,e.q,'#142836',.55,true) + dot(e.q,1.8,'none','stroke="#142836" stroke-width=".55"') +
        '</svg><p>' + escape(nm(e.pid) + ' → ' + nm(e.rid)) + ' · ' + goalside + ' of ' +
        defenders.length + ' visible defending outfielders goal-side of the ball’s x-coordinate, ' +
        centralBox + ' visible in the central box.' +
        '</p><p>' + eventLink(id,'Pass event') + ' · <a href="#' + ns + 'frame-' + id +
        '">Open full 360</a></p></div>';
    }).join('');
  }

  const deliveryTags = ['cross','cut_back'];
  const isDelivery = e => pass(e) && e.tags.some(tag => deliveryTags.includes(tag));
  const boxDefendingKinds = ['Clearance','Block','Interception','Duel','Ball Recovery','Goal Keeper'];
  const hasControl = e => e.ok || e.kind === 'Carry' && e.p || transitionRecovery(e) ||
    e.kind === 'Dribble' && e.out === 'Complete';
  const boxReview = new Map(D.teams.map(defender => {
    const attack = D.teams.find(team => team !== defender);
    const open = D.events.filter(e => e.pt === attack && e.phase === 'Open play');
    const attacking = open.filter(e => e.team === attack);
    const interventions = open.filter(e => e.team === defender && e.p && e.p[0] <= 18 &&
      e.p[1] >= 18 && e.p[1] <= 62 && boxDefendingKinds.includes(e.kind));
    const deliveries = attacking.filter(isDelivery).map(delivery => {
      const chain = groups.get(posHash(attack,delivery.pos));
      const later = chain.filter(e => e.half === delivery.half && e.index > delivery.index);
      const nextDelivery = later.find(e => e.team === attack && isDelivery(e))?.index ?? Infinity;
      const early = later.filter(e => e.team === defender && boxDefendingKinds.includes(e.kind) &&
        e.index < nextDelivery && e.elapsed-delivery.elapsed <= 3 &&
        (e.kind !== 'Goal Keeper' || !['Shot Faced','Goal Conceded'].includes(e.sub)));
      const linked = early.find(e => delivery.relations.includes(e.id) || e.relations.includes(delivery.id));
      const first = linked || early[0];
      const follow = first ? later.filter(e => e.index > first.index) : later;
      return {delivery, first, linked:!!linked, next:follow.find(hasControl),
        recycled:follow.find(e => e.team === attack && hasControl(e)),
        shot:later.find(e => e.team === attack && e.kind === 'Shot')};
    });
    return [defender,{attacking,interventions,deliveries}];
  }));

  function renderBoxSummary() {
    function teamStats(defender) {
      const {attacking,deliveries} = boxReview.get(defender);
      const entries = attacking.filter(e => e.entryB);
      const shots = attacking.filter(e => e.kind === 'Shot');
      const inBox = shots.filter(e => e.p && box(e.p));
      const rate = tag => {
        const tagged = deliveries.filter(r => r.delivery.tags.includes(tag));
        return fraction(tagged.filter(r => r.delivery.ok).length,tagged.length);
      };
      const entryPossessions = new Set(entries.map(e => e.pos)).size;
      return [entries.length + ' across ' + entryPossessions + (entryPossessions === 1 ? ' possession' : ' possessions'),
        rate('cross'),rate('cut_back'),deliveries.length,
        deliveries.filter(r => r.next && r.next.team !== defender).length,
        inBox.length + ' · ' + fmt(shotXg(inBox)),
        shots.length + ' · ' + fmt(shotXg(shots))];
    }
    const metrics = ['Controlled entries conceded','Crosses completed / attempted','Cutbacks completed / attempted',
      'Unique tagged deliveries faced','Attacking team next to record control after intervention',
      'Box shots faced · pre-shot xG','All open-play shots faced · pre-shot xG'];
    const data = D.teams.map(teamStats);
    $('mx-box-summary').innerHTML = table(['Open-play measure',...D.teams.map(t => t + ' defending')],
      metrics.map((label,i) => [label,...data.map(r => r[i])]));
  }

  function renderBoxReview() {
    const team = choice('mx-box-team'), filter = choice('mx-box-delivery');
    const {deliveries,interventions} = boxReview.get(team);
    const display = e => e ? eventLink(e.id,time(e) + ' · ' + nm(e.pid)) : '—';
    const rows = deliveries.filter(r => filter === 'all' || r.delivery.tags.includes(filter));
    const noRows = rows.length ? '' : '<p>No deliveries with this tag in the selected match sample.</p>';
    $('mx-box-review').innerHTML = noRows + table(['Chain','Delivery','First defending event',
      'Next control','Later attacking control','Later shot'],rows.map(r => [
      '<a href="' + posHash(r.delivery.team,r.delivery.pos) + '">P' + r.delivery.pos + '</a>',
      display(r.delivery) + ' · ' + r.delivery.tags.filter(t => deliveryTags.includes(t))
        .map(t => t === 'cut_back' ? 'Cutback' : 'Cross').join(' / ') + ' · ' + escape(r.delivery.out),
      display(r.first) + (r.first ? ' · ' + r.first.kind + (r.linked ? ' · Provider-linked' : ' · Timing proxy') : ''),
      display(r.next) + (r.next ? ' · ' + r.next.team : ''),display(r.recycled),display(r.shot),
    ])) + '<h4>Recorded own-box interventions in opposing open-play possessions</h4>' +
      table(['Time and player','Action','Outcome','Chain'],interventions.map(e => [
        display(e),escape([e.kind,e.sub].filter(Boolean).join(' · ')),escape(statusText(e)),
        '<a href="' + posHash(e.pt,e.pos) + '">P' + e.pos + '</a>',
      ]));
  }

  const setPieceTypes = ['Corner','Free Kick','Throw-in','Penalty'];
  const anyRestart = e => (pass(e) && D.restarts.includes(e.sub)) ||
    (e.kind === 'Shot' && ['Free Kick','Penalty'].includes(e.sub));
  const isBoxDelivery = e => pass(e) && e.q && e.p && box(e.q) && (!box(e.p) || isDelivery(e));
  const contactsByEvent = new Map();
  for (const e of D.events) {
    for (const related of e.relations) {
      if (!contactsByEvent.has(related)) contactsByEvent.set(related,[]);
      contactsByEvent.get(related).push(e);
    }
  }
  function deliveryContact(e) {
    const contacts = [...e.relations.map(id => event.get(id)), ...(contactsByEvent.get(e.id) || [])]
      .filter(r => r && r.index > e.index && r.half === e.half &&
        (r.kind === 'Ball Receipt*' && r.out !== 'Incomplete' ||
         ['Clearance','Block','Interception','Ball Recovery'].includes(r.kind) ||
         r.kind === 'Goal Keeper' && !['Shot Faced','Goal Conceded'].includes(r.sub)));
    return contacts.sort((a,b) => a.index-b.index)[0];
  }

  const setPieces = D.events.filter(e => anyRestart(e) && setPieceTypes.includes(e.sub)).map(start => {
    const chain = [start];
    for (let i = eventPosition.get(start.id)+1; i < D.events.length; i++) {
      const e = D.events[i];
      if (e.pos !== start.pos || e.half !== start.half || anyRestart(e)) break;
      chain.push(e);
    }
    const attacks = chain.filter(e => e.team === start.team);
    const deliveries = attacks.filter(isBoxDelivery);
    const firstDefense = chain.find(e => e.team !== start.team && ['Block','Clearance'].includes(e.kind));
    const defenseControl = chain.find(e => e.team !== start.team && hasControl(e));
    const shots = attacks.filter(e => e.kind === 'Shot');
    return {start,deliveries,firstDefense,defenseControl,shots};
  });

  function renderSetPieceSummary() {
    const metrics = setPieceTypes.flatMap(type => D.teams.map(team => {
      const rows = setPieces.filter(r => r.start.team === team && r.start.sub === type);
      const early = [], late = [];
      for (const r of rows) for (const shot of r.shots) {
        (shot.elapsed-r.start.elapsed <= 10 ? early : late).push(shot);
      }
      return [team,type,rows.length,fraction(rows.filter(r => r.shots.length).length,rows.length),
        early.length, rows.length ? fmt(shotXg(early)) : 'N/A',
        late.length, rows.length ? fmt(shotXg(late)) : 'N/A'];
    }));
    $('mx-restart-summary').innerHTML = table(['Attacking team','Restart','Taken','Produced a shot',
      'Shots ≤10 s','xG ≤10 s','Shots >10 s','xG >10 s'],metrics);
  }

  function renderSetPieceReview() {
    const team = choice('mx-restart-team'), type = choice('mx-restart-type');
    const outcome = choice('mx-restart-filter');
    const sample = setPieces.filter(r => r.start.team === team && r.start.sub === type);
    const rows = sample.filter(r => outcome === 'all' || (outcome === 'shot' ? !!r.shots.length : !r.shots.length));
    const label = e => time(e) + ' · ' + nm(e.pid);
    const contactLabel = e => {
      const c = deliveryContact(e);
      return c ? eventLink(c.id,label(c) + ' · ' + c.kind) : 'No linked contact';
    };
    const display = e => e ? eventLink(e.id,label(e) + ' · ' + e.kind) : '—';
    const deliveryLabel = e => eventLink(e.id,label(e) + ' · ' + e.out) + '<br>' + contactLabel(e);
    $('mx-restart-review').innerHTML = '<p class="notes">' + rows.length + ' of ' + sample.length +
      ' recorded ' + escape(type.toLowerCase()) + ' restarts.</p>' + table([
      'Chain','Restart, lane and outcome','First box delivery and linked contact',
      'Later box deliveries and linked contacts','First defensive clearance or block','First defending control',
      'Shots and elapsed time',
    ],rows.map(r => {
      const {start,deliveries,shots} = r;
      return [
        '<a href="' + posHash(start.team,start.pos) + '">P' + start.pos + '</a>',
        eventLink(start.id,label(start)) + ' · ' + (start.p ? lane(start.p) : 'Location unavailable') +
          ' · ' + escape(statusText(start)) + (start.rid ? ' → ' + escape(nm(start.rid)) : ''),
        deliveries.length ? deliveryLabel(deliveries[0]) : '—',
        deliveries.length > 1 ? deliveries.slice(1).map(deliveryLabel).join('<br>') : '—',
        display(r.firstDefense),display(r.defenseControl),
        shots.length ? shots.map(e => eventLink(e.id,label(e) + ' · ' + e.out + ' · ' +
          fmt(e.elapsed-start.elapsed,1) + ' s · ' + fmt(e.xg) + ' xG')).join('<br>') : '0',
      ];
    }));
  }

  const matchHalfEnd = [1,2].map(half => D.events.find(e => e.kind === 'Half End' && e.half === half).elapsed);
  const matchElapsed = e => e.elapsed + (e.half === 2 ? matchHalfEnd[0] : 0);
  const goals = D.events.filter(e => e.kind === 'Shot' && e.out === 'Goal');
  const markerTimes = [0,...goals.map(matchElapsed),matchHalfEnd[0]+matchHalfEnd[1]];
  const scoreSeconds = markerTimes.slice(1).map((time,i) => time-markerTimes[i]);
  const startsByState = [...groups.values()].map(chain => chain.find(dangerAction)).filter(Boolean);
  const scoreText = e => e.score.join('–');
  const displayDuration = elapsed => Math.floor(Math.round(elapsed)/60) + ':' +
    String(Math.round(elapsed)%60).padStart(2,'0');

  function renderScoreState() {
    const mode = choice('mx-state-view');
    const phases = ['Open play','Restart origin','Penalty'];
    const states = ['Level','Ahead','Behind'];
    const rows = D.teams.flatMap(team => {
      const teamEvents = D.events.filter(e => e.team === team);
      const teamStarts = startsByState.filter(e => e.team === team);
      const bands = mode === 'score' ? scoreSeconds.map((seconds,i) => [i + '–0',seconds]) :
        states.map(state => {
          const leading = team === 'Argentina' ? 'Ahead' : 'Behind';
          return [state,state === 'Level' ? scoreSeconds[0] :
            state === leading ? scoreSeconds[1]+scoreSeconds[2] : 0];
        });
      return bands.map(([label,seconds]) => {
        const band = e => mode === 'score' ? scoreText(e) === label : e.state === label;
        if (!seconds) return [team,label,'No exposure','0','0 · N/A','0 · N/A','0','0','N/A','0 / 0 / 0','0 / 0 / 0'];
        const events = teamEvents.filter(band);
        const shots = events.filter(e => e.kind === 'Shot');
        const passes = events.filter(pass);
        const restarts = setPieces.filter(r => r.start.team === team && band(r.start));
        const entryCount = key => {
          const count = events.filter(e => e[key]).length;
          return count + ' · ' + fmt(count*600/seconds,1) + ' /10 min';
        };
        return [team,label,displayDuration(seconds),teamStarts.filter(band).length,
          entryCount('entry3'),entryCount('entryB'),shots.length,fmt(shotXg(shots)),
          fraction(passes.filter(e => e.ok).length,passes.length),
          phases.map(phase => shots.filter(e => e.phase === phase).length).join(' / '),
          ['Corner','Free Kick','Throw-in'].map(type =>
            restarts.filter(r => r.start.sub === type).length).join(' / ')];
      });
    });
    $('mx-state-results').innerHTML = table(['Team','Score state','Exposure','Possessions starting',
      'Final-third entries','Box entries','Shots','Pre-shot xG','Pass completion',
      'Shots open / restart / penalty','Corners / free kicks / throws'],rows);
  }

  function renderScoreSubstitutions() {
    const team = choice('mx-state-subs');
    const subs = D.events.filter(e => e.team === team && e.kind === 'Substitution');
    const shifts = D.events.filter(e => e.team === team && ['Starting XI','Tactical Shift'].includes(e.kind));
    const substituteRows = subs.map(e => {
      const p = player.get(e.replacement);
      const actions = D.events.filter(a => a.team === team && a.pid === p.id && a.index > e.index);
      const passes = actions.filter(pass);
      const shots = actions.filter(a => a.kind === 'Shot');
      const assisted = passes.filter(a => event.get(a.related)?.kind === 'Shot');
      const output = shots.concat(assisted).sort((a,b) => a.index-b.index).map(a => eventLink(a.id,
        'P' + a.pos + ' · ' + (a.kind === 'Shot' ? a.out : 'Direct assisting pass') + ' · ' + a.clock));
      const entries = actions.filter(a => a.entry3 || a.entryB);
      if (entries.length) output.push(eventLink(entries[0].id,'P' + entries[0].pos + ' · First entry'));
      const roles = p.positions.map(r => escape(r.position) + ' · ' + r.from +
        (r.to ? '–' + r.to : '–FT')).join('<br>');
      return [eventLink(e.id,time(e)),scoreText(e),escape(nm(e.pid)) + ' → ' + escape(p.name),
        escape(e.out),roles,fraction(passes.filter(a => a.ok).length,passes.length),
        actions.filter(a => a.entry3).length + ' / ' + actions.filter(a => a.entryB).length,
        shots.length + ' / ' + shots.filter(a => a.out === 'Goal').length,
        assisted.length,output.join('<br>') || '—'];
    });
    $('mx-subs-review').innerHTML = table(['Time','Score before','Change','Provider reason',
      'Recorded roles','Pass completion','Final third / box entries','Shots / goals','Direct shot links','Evidence'],
      substituteRows) + '<h4>Starting and updated formations</h4>' + shifts.map(e =>
        '<details class="mx-details"><summary>' + escape(time(e) + ' · ' + e.kind + ' · ' +
        shape(e.formation) + ' · ' + scoreText(e)) + '</summary><p>' + eventLink(e.id,'Tactical record') + '</p>' +
        table(['Player','Recorded position'],e.xi.map(([pid,role]) =>
          [escape(nm(pid)),escape(role)])) + '</details>').join('');
  }

  const flaggedPasses = D.events.filter(e => e.out === 'Pass Offside');
  const offsidePairs = [
    ['Argentina · De Paul to Montiel','4d35d585-795f-481c-bf58-692573e456db','dc65598f-948a-437f-8a4b-93119baa145d'],
    ['Mexico · Jiménez to Antuna','044f2bd2-d789-4861-9e53-c5ea738e8940','b8b661ce-1351-45cb-b884-4ceb295b441f'],
    ['Mexico · Ochoa’s high outlet','a9e9e4df-cfec-4833-852a-2a050ad38f94','213f9030-8a13-49d6-9bfd-afe3853abfba'],
    ['Argentina · Lisandro to Lautaro','3faa32ed-3b26-46e0-959f-fce435ea143b','56b66a83-602d-433d-97c6-54ddddd60ccb'],
  ];
  const releaseAngle = e => Math.atan2((e.q[1]-e.p[1])*68/80,(e.q[0]-e.p[0])*105/120)*180/Math.PI;
  function renderOffsideSummary() {
    $('mx-offside-summary').innerHTML = table(['Event team','Flagged passes','First half',
      'Starts outside final third','High passes','Under-pressure tags','Through-ball tags',
      'Linked release frames','Standalone Offside events'],D.teams.map(team => {
        const rows = flaggedPasses.filter(e => e.team === team);
        const count = test => rows.filter(test).length;
        return [team,rows.length,count(e => e.half === 1),count(e => e.p && e.p[0] < 80),
          count(e => e.height === 'High Pass'),count(hasPressureTag),count(e => e.tags.includes('through_ball')),
          count(e => D.frames[e.id]),D.events.filter(e => e.team === team && e.kind === 'Offside').length];
      }));
  }

  function renderOffsideTable() {
    const team = choice('mx-offside-team');
    const rows = flaggedPasses.filter(e => team === 'All teams' || e.team === team);
    $('mx-offside-table').innerHTML = table(['Event team','Time','Passer → intended receiver','Score before','Phase',
      'Height','Angle','Under-pressure tag','Evidence'],rows.map(e => [
      e.team,time(e),escape(nm(e.pid) + ' → ' + nm(e.rid)),scoreText(e),e.phase,
      escape(e.height),e.p && e.q ? fmt(releaseAngle(e),1) + '°' : 'Unavailable',
      hasPressureTag(e) ? 'Tagged' : 'No tag',
      '<a href="' + posHash(e.pt,e.pos) + '">P' + e.pos + ' · ' + e.pt + '</a> · ' +
        eventLink(e.id,'Pass') + (D.frames[e.id] ? ' · <a href="#' + ns + 'frame-' + e.id +
          '">360</a>' : ' · 360 unavailable'),
    ]));
  }

  function renderOffsideFrames() {
    const [,flag,complete] = offsidePairs[Number(choice('mx-offside-pair'))];
    $('mx-offside-frames').innerHTML = [flag,complete].map(id => {
      const e = event.get(id);
      const receipt = e.relations.map(x => event.get(x)).find(r => r?.kind === 'Ball Receipt*' && r.pid === e.rid);
      const details = escape(nm(e.pid) + ' → ' + nm(e.rid) + ' · ' + e.height + ' · ' +
        fmt(releaseAngle(e),1) + '° · ' + (hasPressureTag(e) ? 'Under pressure' : 'No pressure tag'));
      const frame = D.frames[id];
      let drawing = '', covered = '360 release frame unavailable.';
      if (frame) {
        const [visible,players] = frame;
        const coords = Array.from({length:visible.length/2},(_,i) => visible.slice(i*2,i*2+2).join(',')).join(' ');
        const defenders = players.filter(p => !p[2] && !p[4]);
        const deepest = defenders.map(p => p[0]).sort((a,b) => b-a).slice(0,3);
        covered = defenders.length + ' visible opposing outfielders · deepest three x ' +
          fmt(deepest.at(-1),1) + '–' + fmt(deepest[0],1) + (defenders.length < 10 ? ' · partial sample' : '');
        drawing = '<polygon points="' + coords + '" fill="#b4dcce" fill-opacity=".48" stroke="#007568" ' +
          'stroke-width=".45" stroke-dasharray="1.4 1"/>' + players.map(([x,y,teammate,actor,keeper]) =>
            dot([x,y],actor ? 1.5 : 1.2,teammate ? '#236abd' : '#b52f52',
              keeper ? 'stroke="#102b2e" stroke-width=".55"' : 'stroke="white" stroke-width=".3"')).join('');
      }
      return '<div class="mx-card"><h4>' + escape(time(e) + ' · P' + e.pos + ' · ' + e.out) + '</h4>' +
        '<svg class="mx-pitch" viewBox="-2 -2 124 90" role="img" aria-label="' +
        escape('Pass diagram. ' + covered) + '">' + pitch + drawing + line(e.p,e.q,'#142836',.55,true) +
        dot(e.p,1.3,'#142836') + dot(e.q,1.8,'none','stroke="#142836" stroke-width=".55"') +
        '</svg><p>' + details + '</p><p>' + escape(covered) + '</p><p>' + eventLink(id,'Pass event') +
        (receipt ? ' · ' + eventLink(receipt.id,'Recorded receipt') : '') +
        (frame ? ' · <a href="#' + ns + 'frame-' + id + '">Open full 360</a>' : '') + '</p></div>';
    }).join('');
  }

  const coverExamples = [
    ['Argentina level · P28','468d3f64-01de-4008-b0bd-890f4ac2da53'],
    ['Argentina ahead · P115','c7a10328-3226-4ad6-8eb3-5cfe5682090d'],
    ['Mexico level · P41','09f5c5ad-e242-4b48-ac5f-f43f4b4185ae'],
    ['Mexico behind · P126','d7bd3b84-3ff1-40c0-aade-547d35df8d10'],
  ];
  const behindBall = (p,e) => p[2] && !p[3] && !p[4] && p[0] <= e.p[0]-.5;
  const coverPasses = D.events.filter(e => e.team === e.pt && pass(e) && e.p && e.p[0] >= 60 &&
    e.p[0] < 100 && e.phase === 'Open play' && !transitionRestart(e) && D.frames[e.id]).map(e => {
      const [,players] = D.frames[e.id];
      return {e, attack:players.filter(p => p[2] && !p[4]), defend:players.filter(p => !p[2] && !p[4])};
    });

  function coverMedian(rows, measure) {
    const possessions = new Map();
    for (const r of rows) {
      if (!possessions.has(r.e.pos)) possessions.set(r.e.pos,[]);
      possessions.get(r.e.pos).push(measure(r));
    }
    return [rows.length + ' / ' + possessions.size,
      possessions.size ? fmt(numericMedian([...possessions.values()].map(numericMedian)),1) : 'N/A'];
  }

  function renderCoverSummary() {
    const rows = D.teams.flatMap(team => ['Level','Ahead','Behind'].map(state => {
      const opposite = {Level:'Level',Ahead:'Behind',Behind:'Ahead'}[state];
      const attack = coverPasses.filter(r => r.e.team === team && r.e.state === state && r.attack.length === 10);
      const defend = coverPasses.filter(r => r.e.team !== team && r.e.state === opposite && r.defend.length === 10);
      const deep = r => Math.max(...r.defend.map(p => p[0]));
      const behind = coverMedian(attack,r => r.attack.filter(p => behindBall(p,r.e)).length);
      const defending = coverMedian(defend,r => 120-deep(r));
      const [,length] = coverMedian(defend,r => deep(r)-Math.min(...r.defend.map(p => p[0])));
      const noExposure = (team === 'Argentina' && state === 'Behind') || (team === 'Mexico' && state === 'Ahead');
      return [team,noExposure ? state + ' · no exposure' : state,...behind,...defending,length];
    }));
    $('mx-cover-summary').innerHTML = table(['Team','Score state','Attacking frames / possessions',
      'Median behind ball (of 9)','Defending frames / possessions','Median deepest from own goal',
      'Median unit length'],rows);
  }

  function renderCoverExample() {
    const [label,id] = coverExamples[Number(choice('mx-cover-example'))];
    const e = event.get(id), [visible,players] = D.frames[id];
    const cols = players.filter(p => p[2] && !p[4] && !p[3]);
    const cover = cols.filter(p => behindBall(p,e));
    const center = cover.filter(p => lane(p) === 'Centre').length;
    const coords = Array.from({length:visible.length/2},(_,i) => visible.slice(i*2,i*2+2).join(',')).join(' ');
    $('mx-cover-frame').innerHTML = '<h4>' + escape(label + ' · ' + e.clock) +
      '</h4><svg class="mx-pitch" viewBox="-2 -2 124 90" role="img" aria-label="' +
      escape(label + '. Teal rings show visible outfield teammates behind the ball.') + '">' +
      pitch + '<polygon points="' + coords + '" fill="#b4dcce" fill-opacity=".45" stroke="#007568" ' +
      'stroke-width=".45" stroke-dasharray="1.4 1"/>' +
      line([e.p[0]-.5,0],[e.p[0]-.5,80],'#49606c',.4,true) +
      players.map(p => dot(p,p[3] ? 1.5 : 1.2,p[2] ? '#236abd' : '#b52f52',
        behindBall(p,e) ? 'stroke="#007568" stroke-width="1"' :
          p[4] ? 'stroke="#102b2e" stroke-width=".50"' : 'stroke="white" stroke-width=".25"')).join('') +
      line(e.p,e.q,'#142836',.55,true) + dot(e.q,1.8,'none','stroke="#142836" stroke-width=".55"') +
      '</svg><p>' + cover.length + ' of ' + cols.length + ' visible non-actor outfielders behind the ball · ' +
      center + ' in the centre lane.</p><p>' + eventLink(id,'Pass event') +
      ' · <a href="#' + ns + 'frame-' + id + '">Open full 360</a></p>';
  }

  const auditedShots = D.events.filter(e => e.kind === 'Shot');
  function renderFinishSummary() {
    $('mx-finish-summary').innerHTML = table(['Team','Shots','On target','Goals','Saved','Blocked','Off target',
      'Pre-shot xG','Goals − xG','Post-shot xG'],D.teams.map(team => {
      const shots = auditedShots.filter(e => e.team === team);
      const count = outcome => shots.filter(e => e.out === outcome).length;
      const goals = count('Goal'), xg = shotXg(shots);
      return [team,shots.length,goals+count('Saved')+count('Saved to Post'),goals,count('Saved'),
        count('Blocked'),count('Off T'),fmt(xg),fmt(goals-xg),'Unavailable'];
    }));
  }

  function renderFinishAudit() {
    const team = choice('mx-finish-team');
    const shots = auditedShots.filter(e => team === 'All teams' || e.team === team);
    const plane = shots.filter(e => e.q?.[0] === 120 && e.q.length === 3);
    const x = y => 50 + (y-35)*34, y = z => 177-z*27;
    const ticks = [35,40,45,50].map(v => '<text x="' + x(v) + '" y="195" font-size="11" text-anchor="middle">' +
      v + '</text>').join('') + [0,2,4,6].map(v => '<text x="41" y="' + (y(v)+4) +
      '" font-size="11" text-anchor="end">' + v + '</text>').join('');
    $('mx-finish-plane').innerHTML = '<p class="notes">Goal-line endpoints shown: ' + plane.length +
      ' of ' + shots.length + ' shots · green goal · rose off target.</p><svg class="mx-chart" ' +
      'viewBox="0 0 585 222" role="group" aria-label="Recorded lateral and height coordinates at x 120">' +
      line([50,177],[560,177],'#49606c',1) + line([50,177],[50,15],'#49606c',1) + ticks +
      '<text x="305" y="214" text-anchor="middle" font-size="12">Lateral coordinate y</text>' +
      '<text x="12" y="88" font-size="11">z</text>' +
      plane.map(e => '<a href="' + eventHash(e.id) + '" aria-label="' + escape(title(e)) +
        '"><title>' + escape(title(e)) + '</title>' + dot([x(e.q[1]),y(e.q[2])],5,
          e.out === 'Goal' ? '#007459' : '#b52f52','stroke="white" stroke-width="1"') + '</a>').join('') +
      '</svg>';
    $('mx-finish-table').innerHTML = table(['Shot','Team','Outcome','Origin x, y','Endpoint x, y, z',
      'Pre-shot xG','Provider-linked save, block or keeper record'],shots.map(e => {
      const records = e.relations.map(id => event.get(id)).filter(r =>
        r && ['Block','Goal Keeper'].includes(r.kind));
      return [eventLink(e.id,time(e) + ' · P' + e.pos + ' · ' + nm(e.pid)),e.team,escape(e.out),
        escape(e.p.join(', ')),escape(e.q ? e.q.join(', ') + (e.q.length < 3 ? ' · height missing' : '') :
          'Unavailable'),fmt(e.xg),records.map(r => eventLink(r.id,nm(r.pid) + ' · ' +
          (r.sub || r.kind) + (r.out ? ' · ' + r.out : ''))).join('<br>') || '—'];
    }));
  }

  options('mx-cover-example',coverExamples.map(([label],i) => [i,label]));
  $('mx-cover-example').onchange = renderCoverExample;
  options('mx-finish-team',['All teams',...D.teams]);
  $('mx-finish-team').onchange = renderFinishAudit;
  renderCoverSummary();
  renderCoverExample();
  renderFinishSummary();
  renderFinishAudit();
  options('mx-offside-team',['All teams',...D.teams]);
  options('mx-offside-pair',offsidePairs.map(([label],i) => [i,label]));
  $('mx-offside-team').onchange = renderOffsideTable;
  $('mx-offside-pair').onchange = renderOffsideFrames;
  renderOffsideSummary();
  renderOffsideTable();
  renderOffsideFrames();
  options('mx-state-subs',D.teams);
  $('mx-state-subs').onchange = renderScoreSubstitutions;
  $('mx-state-view').onchange = renderScoreState;
  renderScoreState();
  renderScoreSubstitutions();
  options('mx-restart-team',D.teams);
  for (const id of ['mx-restart-team','mx-restart-type','mx-restart-filter']) $(id).onchange = renderSetPieceReview;
  renderSetPieceSummary();
  renderSetPieceReview();
  options('mx-box-team',D.teams);
  $('mx-box-team').onchange = renderBoxReview;
  $('mx-box-delivery').onchange = renderBoxReview;
  renderBoxSummary();
  renderBoxReview();
  options('mx-loss-team',D.teams);
  for (const id of ['mx-loss-team','mx-loss-window','mx-loss-filter']) $(id).onchange = renderLossReview;
  renderLossSummary();
  renderLossReview();
  renderTurnoverFrames();
  options('mx-shape-pair',settledPairs.map(([label],i) => [i,label]));
  $('mx-shape-pair').onchange = renderSettledShapeFrames;
  renderSettledShapeSummary();
  renderSettledShapeFrames();
  options('mx-buildup-team',D.teams);
  $('mx-buildup-team').onchange = renderBuildUpReview;
  $('mx-buildup-outcome').onchange = renderBuildUpReview;
  renderBuildUpSummary();
  renderBuildUpReview();

  setupPressSection('Mexico','Argentina','mx-press','220 (43)','4% / 11%');
  setupPressSection('Argentina','Mexico','mx-reverse-press','327 (63)','5% / 7%');
  options('mx-transition-team', D.teams);
  for (const id of ['mx-transition-team','mx-transition-sample','mx-transition-window']) {
    $(id).onchange = renderTransitionReview;
  }
  renderTransitionSummary();
  renderTransitionReview();
  $('mx-threat-state').onchange = renderMexicoThreat;
  $('mx-threat-view').onchange = renderMexicoThreat;
  renderMexicoThreat();
  $('mx-defense-state').onchange = renderMexicoDefense;
  renderMexicoDefense();
  renderMexicoDefenseFrames();
  options('mx-danger-team', D.teams);
  $('mx-danger-team').onchange = renderDanger;
  $('mx-danger-view').onchange = renderDanger;
  renderDanger();
  document.addEventListener('click', e => {
    const threatMap = e.target.closest('[data-mx-threat-map]');
    if (threatMap) openMexicoThreatMap(threatMap.dataset.mxThreatMap);
  });
  }

  if (!isMexico) {
    maps.Pressures = e => e.kind === 'Pressure';
    maps['Central-box entries'] = e => e.entryC;
  }
  options('mx-profile-team', D.teams);
  options('mx-team', D.teams);
  options('mx-map', Object.keys(maps));
  options('mx-ledger-team', ['All', ...D.teams]);
  options('mx-ledger-category', ['All', ...new Set(D.ledger.map(r => r.Category))]);
  options('mx-ledger-source', ['All', ...new Set(D.ledger.map(r => r.Source))]);
  renderFacts();
  renderTimeline();
  if ($('mx-shootout')) {
    const kickRows = D.fixture.shootout.map((kick, index) => [
      index + 1, escape(kick.timestamp), escape(kick.team), escape(kick.taker),
      escape(kick.outcome === 'Saved' ? 'Saved by ' + kick.keeper : kick.outcome === 'Off T' ? 'Off target' : kick.outcome),
      kick.score.join('–'), escape(kick.id),
    ]);
    $('mx-shootout').innerHTML = table(['Kick','Shootout clock','Team','Taker','Outcome','Score after','Event ID'], kickRows);
    $('mx-shootout-cards').innerHTML = table(['Shootout clock','FIFA minute','Team','Player','Card','Event ID'],
      D.fixture.shootoutCards.map(row => [row.timestamp,row.minute,row.team,row.player,row.card,row.id].map(escape)));
  }
  renderRoster();
  renderUnused();
  renderLedger();
  resetMap();
  renderMap();
  $('mx-timeline-filter').onchange = renderTimeline;
  if ($('mx-timeline-period')) $('mx-timeline-period').onchange = renderTimeline;
  if ($('mx-timeline-team')) {
    options('mx-timeline-team', ['Both teams', ...D.teams]);
    $('mx-timeline-team').onchange = renderTimeline;
  }
  $('mx-profile-team').onchange = renderRoster;
  $('mx-roster').onchange = renderRoster;
  $('mx-profile-player').onchange = renderProfile;
  $('mx-search').oninput = renderLedger;
  for (const key of ['team','category','source']) $('mx-ledger-' + key).onchange = renderLedger;
  $('mx-export').onclick = exportLedger;
  $('mx-map-controls').onchange = e => {
    if (e.target.id === 'mx-team') mapPlayers();
    renderMap();
  };
  $('mx-possession').onchange = () => renderMap();
  $('mx-frame').onchange = () => renderMap();
  $('mx-map-reset').onclick = () => {resetMap();renderMap();};
  document.addEventListener('click', e => {
    const mark = e.target.closest('[data-mx-event]');
    if (mark) detail(event.get(mark.dataset.mxEvent));
    const roster = e.target.closest('[data-mx-player]');
    if (roster) {
      $('mx-profile-player').value = roster.dataset.mxPlayer;
      renderProfile();
    }
    const profileMap = e.target.closest('[data-mx-profile-map]');
    if (profileMap) {
      resetMap(choice('mx-profile-team'));
      mapPlayers(choice('mx-profile-player'));
      $('mx-map').value = profileMap.dataset.mxProfileMap;
      renderMap();
      showMap();
    }
    const frame = e.target.closest('[data-mx-open-frame]');
    if (frame) openEvent(event.get(frame.dataset.mxOpenFrame),'360 snapshots');
    const link = e.target.closest('a[href]');
    if (link && link.getAttribute('href') === location.hash &&
        reviewHash.test(location.hash)) {
      e.preventDefault();
      handleHash();
    }
  });
  document.addEventListener('keydown', e => {
    const mark = e.target.closest('[data-mx-event]');
    if (mark && ['Enter',' '].includes(e.key)) {
      e.preventDefault();
      detail(event.get(mark.dataset.mxEvent));
    }
  });
  window.addEventListener('hashchange',handleHash);
  if (reviewHash.test(location.hash)) {
    history.scrollRestoration = 'manual';
    window.addEventListener('pageshow', () => requestAnimationFrame(handleHash), {once:true});
  }
  handleHash();
})();
