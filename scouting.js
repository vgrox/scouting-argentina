'use strict';

(() => {
  const D = window.scoutingMatch;
  const coverage = window.scoutingCoverage;
  if (!D || !coverage) return;

  const [home, away] = D.teams;
  const mexico = D.match === '3857289';
  const fixture = D.fixture;
  const sectionRoutes = mexico || Boolean(fixture);
  const coverageTeams = ['Mexico','Saudi Arabia','Poland','Australia','Netherlands','Croatia','France'].filter(team => coverage.some(r => r[team]));
  const main = document.querySelector('main');
  const nav = main.querySelector('.post-nav');
  const heading = main.querySelector('header');
  const score = fixture?.score || (mexico ? [2, 0] : [1, 2]);
  const shootout = fixture?.shootoutScore?.join('–');
  const report = fixture?.report || (mexico ? 'data/3857289/report_133014.pdf' :
    'https://www.fifatrainingcentre.com/media/native/world-cup-2022/M08%20ARG%20v%20KSA%20post-match%20report%201.1.pdf');
  const award = D.metrics.find(row => row.key === 'award');
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  const fmt = (value, digits = 2) => typeof value === 'number' ?
    value.toLocaleString('en-GB', {maximumFractionDigits: digits}) : value;
  const normalize = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const options = entries => entries.map(entry => {
    const [value, label] = Array.isArray(entry) ? entry : [entry, entry];
    return '<option value="' + esc(value) + '">' + esc(label) + '</option>';
  }).join('');
  const group = (id, names) => names.map((name, i) => '<button type="button" data-scout-category="' +
    id + '" data-value="' + esc(name) + '" aria-pressed="' + (i === 0) + '">' + esc(name) + '</button>').join('');
  const table = (headings, rows) => '<div class="scout-table" tabindex="0" role="region" aria-label="' +
    esc(headings.join(', ')) + '"><table><thead><tr>' + headings.map(h => '<th scope="col">' + esc(h) +
    '</th>').join('') + '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(cell =>
    '<td>' + cell + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const legacyButton = (label, view, sub = '') => '<button type="button" class="scout-link" data-scout-legacy="' +
    esc(view) + '" data-scout-sub="' + esc(sub) + '">' + esc(label) + ' ↗</button>';

  document.body.classList.add('scout-enabled');
  heading.classList.add('scout-hero');
  heading.innerHTML = '<div class="scout-brand"><span class="scout-brand-mark" aria-hidden="true"></span>' +
    '<span>Scouting Argentina</span><span class="scout-brand-meta">World Cup 2022 · ' + esc(fixture?.stage || 'Group C') + '</span></div>' +
    '<h1 class="scout-sr">' + home + ' vs ' + away + ' · ' + score.join('–') + (shootout ? ' after extra time · Argentina won ' + shootout + ' on penalties' : '') + '</h1>' +
    '<div class="scout-fixture" aria-hidden="true"><div class="scout-team scout-home"><i></i>' + home +
    '</div><div class="scout-score"><span>' + (shootout ? 'After extra time' : 'Full time') + '</span><strong>' + score.join(' – ') +
    '</strong>' + (shootout ? '<small>Argentina won ' + shootout + ' on penalties</small>' : '') + '<small>Half time ' + (fixture?.halfTime || (mexico ? '0–0' : '1–0')) + '</small></div><div class="scout-team scout-away">' +
    away + '<i></i></div></div><p class="scout-fixture-meta">' + esc(fixture?.venue || 'Lusail Stadium') + ' · ' +
    esc(fixture ? fixture.date + ' · ' + (fixture.stage || 'Matchday ' + fixture.day) :
      mexico ? '26 November 2022 · Matchday 2' : '22 November 2022 · Matchday 1') + '</p>';
  nav.insertAdjacentHTML('afterbegin', '<a class="scout-skip" href="#scout-facts">Skip to match workspace</a>');
  nav.querySelector('.match-tabs').insertAdjacentHTML('afterend',
    '<div class="scout-nav" aria-label="Match workspace">' +
    [['facts','Match Facts'],['players','Player Performance'],['maps','Tactical Maps'],
     ['analysis','Match Analysis'],['sources','Data & Sources'],['coverage','Metric Coverage']].map(([id,name]) =>
      '<a href="#scout-' + id + '" data-scout-view="' + id + '">' + name + '</a>').join('') + '</div>');
  const factsCats = ['Overview','Possession','Shooting','Passing','Defending','Events'];
  const profileCats = ['Summary','Possession','Shooting','Passing','Defending','Goalkeeping'];
  const sourceControl = '<a href="' + report + '">FIFA post-match report ↗</a>';
  const matchFolder = 'data/' + D.match;
  nav.insertAdjacentHTML('afterend', `
    <div class="scout-workspace" id="scout-workspace" hidden>
      <section class="scout-panel" data-panel="facts">
        <div class="scout-section-header"><div><h2>Match Facts</h2><p>Team comparison · ${shootout ? 'regulation and extra time' : 'whole match'}</p></div>
          ${legacyButton('Formations, official figures and timeline', 'Match facts')}${shootout ? '<a class="scout-link" href="#' + fixture.evidencePrefix + 'shootout">Shootout log ↗</a>' : ''}</div>
        <div class="scout-categories" aria-label="Match Facts categories">${group('facts', factsCats)}</div>
        <div id="scout-facts-body"></div>
      </section>
      <section class="scout-panel" data-panel="players" hidden>
        <div class="scout-section-header"><div><h2>Player Performance</h2><p>StatsBomb events, lineups${shootout ? '' : ' and FIFA physical data'}</p></div>
          ${legacyButton('Full squad and player reports', 'Player performance')}</div>
        <div class="scout-player-layout">
          <aside class="scout-roster">
            <div class="scout-controls">
              <label>Team<select id="scout-roster-team">${options(D.teams)}</select></label>
              <label>Roster<select id="scout-roster-type">${options(['Appeared','Goalkeepers','Full squad'])}</select></label>
              <label>Search roster<input type="search" id="scout-roster-search" placeholder="Player name or shirt"></label>
              <label>Sort<select id="scout-roster-sort">${options(['Shirt','Player name','Minutes played'])}</select></label>
            </div>
            <div id="scout-roster-list"></div>
          </aside>
          <div class="scout-profile"><div id="scout-player-heading"></div>
            <div class="scout-categories" aria-label="Player performance categories">${group('player', profileCats)}</div>
            <div id="scout-player-body"></div>
          </div>
        </div>
      </section>
      <section class="scout-panel" data-panel="maps" hidden>
        <div class="scout-section-header"><div><h2>Tactical Maps</h2><p>Review event locations and possessions</p></div>
          ${fixture?.replay ? '<div>' + legacyButton('Tactical dashboards', 'Tactical maps') +
            ' <a href="#mx-xg">Cumulative pre-shot xG ↗</a></div>' :
            legacyButton('Tactical dashboards', 'Tactical maps')}</div>
        <div id="scout-map-root"></div>
      </section>
      <section class="scout-panel" data-panel="analysis" hidden></section>
      <section class="scout-panel" data-panel="sources" hidden>
        <div class="scout-section-header"><div><h2>Data &amp; Sources</h2><p>Whole-match source totals, event evidence and exports</p></div>
          ${legacyButton('Original metric ledger and exports', 'Data & sources')}</div>
        <div class="scout-source-grid">
          <div><h3>Match inputs</h3><p>StatsBomb Open Data match ${D.match}. Event and lineup files define the action counts and participation. Shot xG is provided by StatsBomb.</p>
            <ul><li><a href="${matchFolder}/events.json">Event data</a></li><li><a href="${matchFolder}/lineups.json">Lineups</a></li>
              <li><a href="${matchFolder}/three-sixty.json">StatsBomb 360 frames</a></li><li>${sourceControl}</li>${fixture?.replay ?
              '<li><a href="' + esc(fixture.replay) + '">FIFA full match replay ↗</a></li>' : ''}${award ?
              '<li><a href="' + esc(D.awardUrl) + '">FIFA player of the match announcement</a></li>' : ''}</ul></div>
          <div><h3>Exports and definitions</h3><ul>
            <li><a href="${matchFolder}/scouting-metrics.csv" download>Download workspace metrics CSV</a></li>
            <li><a href="metric-coverage.csv" download>Download coverage matrix CSV</a></li>
            <li><a href="${encodeURI('Argentina vs ' + away + ' - metric ledger.csv')}" download>Download original metric ledger CSV</a></li>
            <li><a href="${fixture ? encodeURI(fixture.progress) : 'metric-audit.md'}">Metric audit and rebuild instructions</a></li>
            <li><a href="https://github.com/hudl/open-data">StatsBomb Open Data documentation ↗</a></li>
          </ul></div>
        </div>
        <details><summary>How to read the values</summary><p>FIFA values retain their whole-match scope when the pitch is filtered.
          StatsBomb xG is pre-shot xG. The chance-creation metric xG assisted sums the xG of directly linked shots.
          An event count of 0 means there were no matching records. Undefined rates have zero eligible attempts.
          Unavailable indicates a source gap. The original ledger retains its provider-specific and per-90 definitions.</p></details>
        <h3>Search workspace metrics</h3><div class="scout-controls">
          <label>Search metrics<input id="scout-ledger-search" type="search" placeholder="Metric, player or definition"></label>
          <label>Scope<select id="scout-ledger-scope">${options(['All','Team','Player'])}</select></label>
          <button type="button" id="scout-ledger-export">Export matching rows</button></div>
        <p id="scout-ledger-count" role="status"></p><div id="scout-ledger-body"></div>
      </section>
      <section class="scout-panel" data-panel="coverage" hidden>
        <div class="scout-section-header"><div><h2>Metric Coverage</h2><p>Reference checklist across the scouted matches</p></div>
        <a href="metric-coverage.csv" download>Download coverage matrix ↓</a></div>
        <div class="scout-controls">
          <label>Find a reference metric<input type="search" id="scout-coverage-search" placeholder="Try possession, xG or sliding"></label>
          <label>Scope<select id="scout-coverage-scope">${options(['All','Team','Player'])}</select></label>
          <label>This match<select id="scout-coverage-status">${options(['All','Available','Proxy','Partial','Unavailable'])}</select></label>
        </div>
        <p id="scout-coverage-count" role="status"></p>
        <div id="scout-coverage-body"></div>
        <p><a href="https://fifauteam.com/fc-27-stats/">Match Facts and Player Performance reference ↗</a></p>
      </section>
    </div>`);
  const workspace = $('scout-workspace');
  const analysis = workspace.querySelector('[data-panel="analysis"]');
  const analysisSource = $('match-analysis');
  const saudiTopics = window.scoutingAnalysisSections;
  const analysisSections = analysisSource ?
    [...analysisSource.querySelectorAll(':scope > article[id]')].map(section => [
      section, analysisSource.querySelector('a[href="#' + section.id + '"]')?.textContent.trim() ||
        section.querySelector('h3')?.textContent.trim(),
    ]) : Object.entries(saudiTopics || {}).map(([label, id]) => [$(id), label]);
  analysis.id = 'match-analysis';
  // Move the original nodes so IDs, controls and evidence remain attached.
  analysis.innerHTML = '<div class="scout-section-header"><h2>Match Analysis</h2></div>' +
    '<details class="scout-analysis-index"><summary>Jump to an analysis section</summary><ul></ul></details>' +
    '<div class="scout-controls scout-analysis-actions"><button type="button" data-analysis-toggle="open">Expand all</button>' +
    '<button type="button" data-analysis-toggle="closed">Collapse all</button></div>' +
    '<div class="scout-analysis-sections"></div>';
  if (analysisSource) analysisSource.remove();
  const gamePlan = analysisSections.flatMap(([section]) => section ?
    [...section.querySelectorAll('[id$="-game-plan"]')] : [])[0];
  if (gamePlan) {
    const shortcut = document.createElement('a');
    shortcut.href = '#' + gamePlan.id;
    shortcut.textContent = 'Opponent plan →';
    analysis.querySelector('.scout-section-header').append(shortcut);
  }
  const analysisIndex = analysis.querySelector('ul');
  const analysisCards = analysis.querySelector('.scout-analysis-sections');
  const analysisById = new Map(analysisSections.flatMap(([section]) => section ? [[section.id, section]] : []));
  const stage = n => 'mexico-3857289-stage-' + n;
  const fixtureTopic = name => (fixture?.evidencePrefix || '') + name;
  const topics = [
    ['attacking-danger','Attacking danger',
      ['patterns','links'],[2,4],['batch-2','attacking-danger']],
    ['settled-build-up','Settled build-up',
      ['settled-build-up'],[8],['settled-build-up']],
    ['settled-defending','Settled defending',
      ['saudi-defense','settled-defense'],[3,9],['settled-defending']],
    ['pressing','Pressing and escapes',
      ['press-review','reverse-press'],[6,7],['batch-3','pressing']],
    ['transitions','Attacking and defensive transitions',
      ['arg-transitions','saudi-transitions','defensive-transition'],[5,10],['transitions']],
    ['box-defending','Box defending',
      ['box-defense'],[11],['box-defending']],
    ['set-pieces','Set pieces',
      ['set-piece-review'],[12],['set-pieces']],
    ['offside','Offside and legal releases',
      ['offside-review'],[14],['offside']],
    ['game-state','Game state and substitutions',
      ['game-state'],[13],['batch-4','game-state','substitutions']],
    ['cover-audit','Defensive depth and cover',[],[],['cover-audit']],
    ['shot-audit','Shots, goalkeeping and discipline',[],[],['shot-audit']],
    ['closeout','Match closeout and opponent plan',
      ['cover-review','match-closeout'],[15,16],['batch-5','closeout','three-match','four-match','five-match','six-match','seven-match','game-plan']],
  ];
  // Poland's original batch anchors contain the topic anchors. Index both before
  // moving any sections so deep links into either level remain available.
  if (fixture) {
    for (const [section] of analysisSections) {
      for (const item of section.querySelectorAll(':scope > div[id]')) {
        analysisById.set(item.id,item);
      }
    }
  }
  const assigned = new Set();
  function addAnalysisCard(id, label, contents) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = '#' + id;
    link.textContent = label;
    item.append(link);
    analysisIndex.append(item);

    const card = document.createElement('details');
    card.className = 'scout-analysis-card';
    if (id !== contents[0].id) card.id = id;
    const summary = document.createElement('summary');
    summary.textContent = label;
    card.append(summary);
    for (const content of contents) {
      content.classList.add('scout-analysis-content');
      content.hidden = false;
      card.append(content);
    }
    analysisCards.append(card);
  }
  for (const [key, label, saudi, mexicoStages, poland] of topics) {
    const ids = saudiTopics ? saudi : mexico ? mexicoStages.map(stage) : poland.map(fixtureTopic);
    const sections = ids.map(id => analysisById.get(id)).filter(Boolean);
    if (!sections.length) continue;
    sections.forEach(section => assigned.add(section.id));
    addAnalysisCard('analysis-' + key,label,sections);
  }
  for (const [section, label] of analysisSections) {
    if (section && !assigned.has(section.id)) addAnalysisCard(section.id,label,[section]);
  }
  analysis.addEventListener('click', e => {
    const toggle = e.target.closest('[data-analysis-toggle]');
    if (toggle) {
      for (const card of analysisCards.children) card.open = toggle.dataset.analysisToggle === 'open';
    }
  });
  const watched = new Map(D.players.map(p => [p.id, p]));
  const roster = id => watched.get(Number(id));
  const display = (r, unit = true) => {
    if (!r) return '<span class="scout-value scout-unavailable">Unavailable</span>';
    if (r.value == null) return '<span class="scout-value scout-undefined">Undefined</span>';
    return '<span class="scout-value' + (r.value === 0 ? ' scout-zero' : '') + '">' +
      esc(fmt(r.value, r.unit === 'xG' ? 3 : 2)) +
      (unit && !['count','award'].includes(r.unit) ? ' <small>' + esc(r.unit) + '</small>' : '') + '</span>';
  };
  const sample = r => r?.denominator == null ? '' : r.unit === '%' ? fmt(r.numerator) + ' / ' + fmt(r.denominator) :
    'n = ' + fmt(r.denominator);
  const teamRows = D.metrics.filter(row => !row.player && row.key !== 'award');
  const teamRow = (team, key) => teamRows.find(r => r.team === team && r.key === key);
  const overview = ['possession','shots','on','xg','passes','complete','pass-accuracy','gk-saves'];
  const profileSummary = ['award','goals','assists','shots','xg','shot-accuracy','passes','complete','pass-accuracy',
    'dribbles','dribble-rate','tackle','tackle-rate','offside-player','fouls','win','loss','minutes','minutes-average',
    'distance','distance-average','speed','speed-average'];
  let factCategory = 'Overview';
  let playerCategory = 'Summary';
  let selectedPlayer = D.players.find(p => p.team === home && p.shirt === 10 && p.status !== 'Unused')?.id;

  function renderFacts() {
    const contest = teamRow(home,'contest')?.value;
    if (factCategory === 'Events') {
      const events = D.events.filter(e => e.card || e.kind === 'Own Goal For' || ['Substitution','Tactical Shift','Half Start','Half End'].includes(e.kind) ||
        e.kind === 'Shot' && ['Goal','Saved','Saved to Post','Off T','Wayward','Post','Saved Off Target'].includes(e.out));
      $('scout-facts-body').innerHTML = table(['Clock','Team','Action','Player','Evidence'], events.map(e =>
        [esc('H' + e.half + ' · ' + e.clock), esc(e.team), esc(e.card || e.out || e.kind),
         esc(roster(e.pid || fixture?.ownGoalAgainst?.[e.id])?.name || '—'), '<a href="#scout-event-' + e.id + '">Review event</a>']));
      return;
    }
    const keys = factCategory === 'Overview' ? overview : teamRows.filter(r => r.team === home &&
      (r.category === factCategory || factCategory === 'Defending' && r.key === 'gk-saves')).map(r => r.key);
    const mapLayers = {
      Possession:['Action-location heatmap','Possession wins','Possession losses','Possession time'],
      Shooting:['Shots','Goalmouth','Freeze frames'],
      Passing:['Passes','Pass origin zones','Passing connections'],
      Defending:['Defensive actions','Defensive actions|@tackle','Defensive actions|@int-win'],
    }[factCategory];
    $('scout-facts-body').innerHTML =
      '<div class="scout-compare-head"><span class="scout-home">' + home + '</span><span>' + (shootout ? 'Through extra time' : 'Whole match') + '</span>' +
      '<span class="scout-away">' + away + '</span></div>' +
      keys.map(key => {
        const a = teamRow(home,key);
        const b = teamRow(away,key);
        const total = a?.value + b?.value;
        const hasBar = total > 0 && typeof a?.value === 'number' && typeof b?.value === 'number' && key !== 'contest';
        const width = row => (row.unit === '%' ? row.value : row.value / total * 100).toFixed(2);
        return '<div class="scout-comparison" id="scout-team-' + key + '"><div>' + display(a) +
          '<small>' + esc(sample(a)) + '</small></div><div><strong>' + esc(a.metric) + '</strong><small>' +
          esc(a.source === b.source ? a.source : a.source + ' / ' + b.source) + '</small></div><div>' + display(b) +
          '<small>' + esc(sample(b)) + '</small></div>' +
          (hasBar ? '<div class="scout-bars" aria-hidden="true"><span><i style="width:' + width(a) +
           '%"></i></span><span><i style="width:' + width(b) + '%"></i></span></div>' : '') + '</div>';
      }).join('') +
      (factCategory === 'Overview' && award ? '<p>FIFA player of the match · <a href="' + esc(D.awardUrl) +
        '">' + esc(award.value) + ' ↗</a></p>' : '') +
      (['Overview','Possession'].includes(factCategory) && contest != null ?
        '<p class="scout-note">FIFA records ' + esc(fmt(contest)) + '% of this match in contest.</p>' : '') +
      (mapLayers ? '<div class="scout-controls scout-map-shortcuts" aria-label="Category maps">' +
        mapLayers.map(layer => '<button type="button" data-scout-open-map="' + layer + '">' +
          ({'Defensive actions|@tackle':'Tackle zones','Defensive actions|@int-win':'Interception zones',
            'Possession time':'Possession event timeline'}[layer] || layer) + ' →</button>').join('') + '</div>' : '') +
      '<details><summary>Metric definitions</summary><dl class="scout-definition-list">' + keys.map(key =>
        '<dt>' + esc(teamRow(home,key).metric) + '</dt><dd>' + esc(teamRow(home,key).definition) + '</dd>').join('') + '</dl></details>';
  }

  function renderRoster(chooseFirst = false) {
    const team = $('scout-roster-team').value;
    const mode = $('scout-roster-type').value;
    const q = normalize($('scout-roster-search').value.trim());
    const sort = $('scout-roster-sort').value;
    const pool = D.players.filter(p => p.team === team && (mode === 'Full squad' || p.status !== 'Unused') &&
      (mode !== 'Goalkeepers' || p.keeper));
    const rows = pool.filter(p => normalize(p.name + ' ' + p.full + ' ' + p.shirt).includes(q)).sort((a,b) =>
      sort === 'Player name' ? a.name.localeCompare(b.name) :
      sort === 'Minutes played' ? b.minutes - a.minutes || a.shirt - b.shirt : a.shirt - b.shirt);
    if (chooseFirst && !pool.some(p => p.id === selectedPlayer)) selectedPlayer = rows[0]?.id ?? pool[0]?.id;
    $('scout-roster-list').innerHTML = rows.length ? rows.map(p =>
      '<button type="button" class="scout-roster-row" data-scout-player="' + p.id + '" aria-pressed="' +
      (p.id === selectedPlayer) + '"><span class="scout-shirt">' + p.shirt + '</span><span><b>' + esc(p.name) +
      '</b><small>' + esc(p.positions[0]?.position || p.status) + '</small></span><span class="scout-roster-min">' +
      fmt(p.minutes, 1) + '′</span></button>').join('') : '<p>No players match this roster search.</p>';
    renderPlayer();
  }

  function renderPlayer() {
    const p = roster(selectedPlayer);
    if (!p) {
      $('scout-player-heading').textContent = 'Select a player';
      $('scout-player-body').textContent = '';
      return;
    }
    $('scout-player-heading').innerHTML = '<div class="scout-selected ' + (p.team === home ? 'scout-home' : 'scout-away') +
      '"><span class="scout-shirt">' + p.shirt + '</span><div><h3>' + esc(p.name) + '</h3><p>' + esc(p.team) +
      ' · ' + esc([...new Set(p.positions.map(x => x.position))].join(' / ') || p.status) + ' · ' +
      fmt(p.minutes,1) + ' nominal min</p></div></div>';
    const rows = D.metrics.filter(r => r.player === p.id);
    const data = playerCategory === 'Summary' ? profileSummary.map(k => rows.find(r => r.key === k)).filter(Boolean) :
      rows.filter(r => r.category === playerCategory);
    const mapLayer = {Summary:'Action-location heatmap', Possession:'Action-location heatmap', Shooting:'Shots',
      Passing:'Passes', Defending:'Defensive actions', Goalkeeping:'Goalmouth'}[playerCategory];
    const mapLink = '<p><button type="button" data-scout-open-map="' + mapLayer + '" data-player="' + p.id +
      '"' + (playerCategory === 'Goalkeeping' ? ' data-faced="true"' : '') + '>' +
      (playerCategory === 'Goalkeeping' ? 'Review shots faced' : 'Review player on pitch') + ' →</button></p>';
    $('scout-player-body').innerHTML = data.length ? mapLink + table(['Metric','Value','Sample','Source'],data.map(r =>
      ['<details><summary>' + esc(r.metric) + '</summary>' + esc(r.definition) + '</details>', display(r), esc(sample(r)),
       esc(r.source)])) : '<p>' + (p.status === 'Unused' ? 'Unused squad member. No appeared-player metrics.' :
       'Goalkeeping figures are available for the two starting keepers.') + '</p>' +
       (playerCategory === 'Goalkeeping' ? '<button type="button" id="scout-browse-keepers">Show goalkeepers</button>' : '');
  }

  const ledgerFields = Object.keys(D.metrics[0]);
  function ledgerRows() {
    const query = normalize($('scout-ledger-search').value).trim().split(/\s+/);
    const mode = $('scout-ledger-scope').value;
    return D.metrics.filter(r => (mode === 'All' || Boolean(r.player) === (mode === 'Player')) &&
      query.every(term => normalize(Object.values(r).join(' ')).includes(term)));
  }
  function renderLedger() {
    const rows = ledgerRows();
    $('scout-ledger-count').textContent = rows.length + ' rows' + (rows.length > 200 ? ' · first 200 shown' : '');
    const show = ['scope','metric','value','unit','numerator','denominator','source','status','definition'];
    $('scout-ledger-body').innerHTML = rows.length ? table(show.map(x => x[0].toUpperCase() + x.slice(1)),
      rows.slice(0,200).map(r => show.map(field => field === 'value' ? display(r,false) : esc(fmt(r[field],4))))) :
      '<p>No workspace metrics match this search.</p>';
  }
  function exportLedger() {
    const csv = cell => '"' + String(cell ?? '').replaceAll('"','""') + '"';
    const payload = [ledgerFields, ...ledgerRows().map(r => ledgerFields.map(f => r[f]))];
    const href = URL.createObjectURL(new Blob(['\uFEFF', payload.map(row => row.map(csv).join(',')).join('\r\n')],
      {type:'text/csv;charset=utf-8'}));
    const a = Object.assign(document.createElement('a'), {href, download:'scouting-' + D.match + '-filtered.csv'});
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  function renderCoverage() {
    const query = normalize($('scout-coverage-search').value).trim().split(/\s+/);
    const scope = $('scout-coverage-scope').value;
    const mode = $('scout-coverage-status').value;
    const rows = coverage.filter(r => (scope === 'All' || r.Scope === scope) &&
      (mode === 'All' || r[away] === mode) && query.every(term => normalize(Object.values(r).join(' ')).includes(term)));
    $('scout-coverage-count').textContent = rows.length + ' of ' + coverage.length + ' reference entries';
    $('scout-coverage-body').innerHTML = rows.length ? table(['Reference metric','Equivalent and source',...coverageTeams,'Definition and coverage'],
      rows.map(r => {
        const status = value => '<span class="scout-status scout-' + value.toLowerCase() + '">' + esc(value) + '</span>';
        const key = r['Workspace key'];
        const open = key && r[away] !== 'Unavailable' && (Object.hasOwn(D.maps,key.split('|')[0]) ?
          '<button type="button" class="scout-link" data-scout-open-map="' + esc(key) + '">Open map →</button>' :
          '<button type="button" class="scout-link" data-scout-open-metric="' + esc(key) + '">Find metric →</button>');
        return ['<strong>' + esc(r.Reference) + '</strong><br><small>' + esc(r.Scope + ' · ' + r.Category) + '</small>',
          esc(r.Equivalent || '—') + '<br><small>' + esc(r.Source) + '</small>' + (open ? '<br>' + open : '') +
            (r['Existing ' + away] ? '<br><small>Original portal · ' + esc(r['Existing ' + away]) + '</small>' : ''),
          ...coverageTeams.map(team => status(r[team] || 'Unavailable')), esc(r.Difference) + (r.Inclusion ? '<br><small>' + esc(r.Inclusion) + '</small>' : '')];
      })) : '<p>No reference metrics match this search.</p>';
  }

  const pitch = window.createScoutingPitch($('scout-map-root'), D, {esc, fmt, options, roster});
  const legacyIds = {'Match facts':'match-facts','Player performance':'player-performance','Tactical maps':'tactical-maps',
    'Match analysis':'match-analysis','Data & sources':'data-sources'};
  const legacyTabs = {'Match facts':'facts','Player performance':'players','Tactical maps':'maps',
    'Match analysis':'analysis','Data & sources':'sources'};

  function markTab(view) {
    for (const link of nav.querySelectorAll('[data-scout-view]')) {
      if (link.dataset.scoutView === view) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
  }

  function setPanel(view) {
    main.classList.add('scout-workspace-active');
    workspace.hidden = false;
    for (const node of workspace.querySelectorAll('[data-panel]')) node.hidden = node.dataset.panel !== view;
    markTab(view);
    if (view === 'maps') pitch.render();
  }
  function setLegacySection(id) {
    if (!fixture || !id) return;
    for (const section of main.querySelectorAll(':scope > section')) section.hidden = section.id !== id;
  }
  function openAnalysis(target = analysis, scroll = true) {
    pitch.pause();
    for (const [section] of analysisSections) {
      if (section) section.hidden = false;
    }
    for (let parent = target; parent && parent !== analysis; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS') parent.open = true;
    }
    setPanel('analysis');
    if (scroll) {
      analysis.style.setProperty('--scout-analysis-nav', nav.getBoundingClientRect().height + 'px');
      target.scrollIntoView();
    }
  }
  function showLegacy(view, sub = '', scroll = true) {
    pitch.pause();
    workspace.hidden = true;
    main.classList.remove('scout-workspace-active');
    markTab(legacyTabs[view]);
    if (!view) return;
    if (sectionRoutes) {
      const id = legacyIds[view];
      if (id) {
        setLegacySection(id);
        if (scroll) $(id).scrollIntoView();
      }
    } else {
      window.setView(view,sub,false);
      if (scroll) nav.scrollIntoView();
    }
  }
  function openPanel(view, push = true) {
    if (push) history.pushState(null,'','#scout-' + view);
    if (view === 'analysis') {
      openAnalysis();
      return;
    }
    if (view !== 'maps') pitch.pause();
    setPanel(view);
    if (push || location.hash === '#scout-' + view) workspace.scrollIntoView();
  }
  function route() {
    const id = location.hash.slice(1);
    const decoded = decodeURIComponent(id);
    const [legacyView, legacyTopic] = decoded.split('/');
    const target = $(decoded);
    if (target && analysis.contains(target)) {
      openAnalysis(target);
      return;
    }
    if (saudiTopics && legacyView === 'Match analysis') {
      openAnalysis($(saudiTopics[legacyTopic]) || analysis);
      return;
    }
    if (id.startsWith('scout-event-') || id.startsWith('scout-pos-')) {
      openPanel('maps',false);
      if (!(shootout || fixture?.scopedEvidence) || id.startsWith('scout-event-')) pitch.fromHash(id);
      workspace.scrollIntoView();
    } else if (['facts','players','maps','sources','coverage','analysis'].includes(id.slice(6)) && id.startsWith('scout-')) {
      openPanel(id.slice(6), false);
    } else if (fixture?.evidencePrefix && id.startsWith(fixture.evidencePrefix) &&
        /^(event|frame|pos)-/.test(id.slice(fixture.evidencePrefix.length))) {
      openPanel('maps',false);
      pitch.openEvidence(id.slice(fixture.evidencePrefix.length));
      workspace.scrollIntoView();
    } else if (id) {
      showLegacy();
      if (fixture) {
        if (!target) {
          openPanel('facts',false);
          return;
        }
        setLegacySection(target.closest('main > section')?.id);
        target.scrollIntoView();
        const section = target.closest('main > section');
        markTab(legacyTabs[Object.keys(legacyIds).find(view => legacyIds[view] === section?.id)]);
        return;
      }
      if (mexico) {
        if (/^mexico-3857289-(pos|event|frame)-/.test(id)) {
          markTab('maps');
          $('tactical-maps').scrollIntoView();
        } else {
          const section = $(id)?.closest('main > section');
          markTab(legacyTabs[Object.keys(legacyIds).find(view => legacyIds[view] === section?.id)]);
        }
      } else {
        const parts = [legacyView, legacyTopic];
        if (Object.hasOwn(legacyIds, parts[0])) {
          window.setView(parts[0],parts[1],false);
          markTab(legacyTabs[parts[0]]);
        }
      }
    } else {
      openPanel('facts',false);
    }
  }
  document.addEventListener('click', e => {
    if (analysis.contains(e.target)) {
      if (saudiTopics && e.target.closest('[data-pos]')) {
        showLegacy();
        markTab('maps');
      } else if (mexico && e.target.closest('[data-mx-threat-map]')) {
        history.pushState(null,'','#tactical-maps');
        showLegacy('Tactical maps');
      }
    }
    const node = e.target.closest('[data-scout-view],[data-scout-legacy],[data-scout-category],[data-scout-player],'+
      '[data-scout-open-map],[data-scout-open-metric],.scout-skip,#scout-browse-keepers');
    if (!node) return;
    const d = node.dataset;
    if (d.scoutView && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    e.preventDefault();
    if (d.scoutView || node.classList.contains('scout-skip')) {
      openPanel(d.scoutView || 'facts');
      const title = workspace.querySelector('section:not([hidden]) h2');
      if (!workspace.hidden && title) {
        title.tabIndex = -1;
        title.focus({preventScroll:true});
      }
    }
    if (d.scoutLegacy) {
      const fragment = sectionRoutes ? legacyIds[d.scoutLegacy] :
        encodeURIComponent(d.scoutLegacy + '/' + (d.scoutSub || ''));
      history.pushState(null,'','#' + fragment);
      showLegacy(d.scoutLegacy,d.scoutSub);
    }
    if (node.id === 'scout-browse-keepers') {
      $('scout-roster-type').value = 'Goalkeepers';
      $('scout-roster-search').value = '';
      renderRoster(true);
      $('scout-roster-list').querySelector('[aria-pressed="true"]')?.focus();
    }
    if (d.scoutCategory) {
      for (const sibling of node.parentElement.children) sibling.setAttribute('aria-pressed',String(sibling === node));
      if (d.scoutCategory === 'facts') {
        factCategory = d.value;
        renderFacts();
      } else {
        playerCategory = d.value;
        renderPlayer();
      }
    }
    if (d.scoutPlayer) {
      selectedPlayer = Number(d.scoutPlayer);
      renderRoster();
      $('scout-roster-list').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    }
    if (d.scoutOpenMap) {
      openPanel('maps');
      pitch.openLayer(d.scoutOpenMap, roster(d.player), Boolean(d.faced));
      $('scout-layer').focus({preventScroll:true});
    }
    if (d.scoutOpenMetric) {
      openPanel('sources');
      const match = D.metrics.find(r => r.key === d.scoutOpenMetric);
      $('scout-ledger-search').value = match?.metric || d.scoutOpenMetric;
      $('scout-ledger-scope').value = 'All';
      renderLedger();
      $('scout-ledger-search').focus();
    }
  });
  for (const id of ['roster-team','roster-type','roster-sort','roster-search']) $('scout-' + id).addEventListener(
    id.endsWith('search') ? 'input' : 'change', () => renderRoster(id === 'roster-team' || id === 'roster-type'));
  for (const id of ['coverage-search','coverage-scope','coverage-status']) $('scout-' + id).addEventListener(
    id.endsWith('search') ? 'input' : 'change', renderCoverage);
  $('scout-ledger-search').addEventListener('input',renderLedger);
  $('scout-ledger-scope').addEventListener('change',renderLedger);
  $('scout-ledger-export').addEventListener('click',exportLedger);
  window.addEventListener('hashchange',route);
  window.addEventListener('popstate',route);
  renderFacts();
  renderRoster();
  renderLedger();
  renderCoverage();
  route();
})();
