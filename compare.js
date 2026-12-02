'use strict';

(() => {
  const data = window.compareData;
  const M = window.comparisonModel;
  const evidence = window.comparisonEvidence;
  const fixtures = Object.fromEntries(data.order.map(id => [id, M.prepare(data.fixtures[id])]));
  const $ = (id) => document.getElementById(id);
  const form = $('compare-controls');
  const sectionLinks = [...$('compare-tabs').querySelectorAll('a')];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
  const num = (v, places = 1) => v.toLocaleString('en-GB', {maximumFractionDigits: places});
  const option = (v, label) => `<option value="${esc(v)}">${esc(label)}</option>`;
  const playerNames = new Map(data.order.flatMap(id => fixtures[id].players.filter(p => p.team === M.home).map(p => [String(p.id), p.name])));
  const fixtureOptions = data.order.map(id => option(id, fixtures[id].opponent + ' · ' + fixtures[id].date)).join('');
  const input = (name) => form.elements.namedItem(name);
  const view = () => sectionLinks.find(a => a.hash === location.hash)?.dataset.section ?? 'overview';
  let samples = [];
  let scope;

  $('compare-fixtures').insertAdjacentHTML('afterbegin', data.order.map(id =>
    `<a href="${fixtures[id].route}">Argentina vs ${esc(fixtures[id].opponent)}</a>`).join(''));
  input('a').innerHTML = input('b').innerHTML = fixtureOptions;
  input('player').innerHTML = option('', 'Select a player') + [...playerNames.entries()].sort((a, b) =>
    a[1].localeCompare(b[1])).map(([id, name]) => option(id, name)).join('');

  function restore() {
    const params = new URLSearchParams(location.search);
    for (const [key, fallback] of Object.entries({a: data.order[4], b: data.order[6], period: 'regulation', phase: 'all', state: 'all', player: ''})) {
      const select = input(key);
      const candidate = params.get(key);
      select.value = [...select.options].some(o => o.value === candidate) ? candidate : fallback;
    }
  }

  const table = (caption, headers, rows, className = '') =>
    `<div class="table-wrap ${className}"><table><caption>${esc(caption)}</caption><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.length ? rows.map(([label, ...cells]) => `<tr><th scope="row">${esc(label)}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('') :
      `<tr><td colspan="${headers.length}">No eligible records in this scope.</td></tr>`}</tbody></table></div>`;
  const panel = (title, note, body) => `<section class="scout-panel"><div class="scout-section-header"><div><h2>${esc(title)}</h2><p>${esc(note)}</p></div></div>${body}</section>`;
  const pair = (render) => `<div class="compare-grid">${samples.map((s, i) => `<article class="compare-card"><h3>${'AB'[i]} · ${esc(s.match.opponent)}</h3>${render(s, i)}</article>`).join('')}</div>`;
  const fmtExposure = (sample) => sample.periods.length ? `${num(sample.clock.minutes)} elapsed min` : 'No extra time played';
  const hasSample = (s) => s.periods.length > 0 && (s.clock.minutes > 0 || s.rows.length > 0);
  const metricValue = (m, s) => {
    if (!hasSample(s)) return 'Not available';
    if (m.unit === '%') return (m.d ? num(100 * m.n / m.d) + '%' : 'N/A') + `<small>${m.n} / ${m.d}</small>`;
    const eligibleRate = scope.phase === 'all' && s.clock.minutes > 0;
    const rate = eligibleRate ? ` · ${num(m.n * 90 / s.clock.minutes, 2)} / 90` : '';
    return num(m.n, 3) + (m.unit === 'xG' ? ' xG' : '') + `<small>${m.d === null ? rate.slice(3) : m.d + ' shots' + rate}</small>`;
  };
  const metricHeaders = () => ['Metric', ...samples.map((s, i) => 'AB'[i] + ' · ' + s.match.opponent + ' · ' + fmtExposure(s))];

  function metricTable(title, sections, team = 'home', showDefinition = false, keep = () => true) {
    const [a, b] = samples;
    const select = s => s.metrics.filter(m => sections.includes(m.section) && m.team ===
      (team === 'home' ? M.home : s.match.opponent) && keep(m));
    const rowsA = select(a);
    const rowsB = select(b);
    return table(title, [...metricHeaders(), ...(showDefinition ? ['Definition'] : [])],
      rowsA.map((m, i) => [m.label, metricValue(m, a), metricValue(rowsB[i], b),
        ...(showDefinition ? [esc(m.definition)] : [])]), showDefinition ? '' : 'compare-overview');
  }

  function context(s, i) {
    const {match, periods, clock} = s;
    const goals = match.goals.filter(e => periods.includes(e.half));
    const score = [M.home, match.opponent].map(team => goals.filter(e => e.team === team).length);
    return `<article class="compare-card"><p class="compare-context-label">Match ${'AB'[i]} · ${esc(match.stage)} · ${match.date}</p>
      <h3>Argentina vs ${esc(match.opponent)}</h3>
      <strong class="compare-score">${match.score.join('–')}</strong>
      <small>${match.shootout ? ' after extra time · Argentina won ' + match.shootout.join('–') + ' on penalties' : ' full time'}</small>
      <p class="scout-note">${fmtExposure(s)}${periods.length ? ` · Periods ${periods.join(', ')} · Period result ${score.join('–')}` : ''}
        ${periods.length && scope.state !== 'all' ? ` · ${scope.state}` : ''}${scope.phase !== 'all' ? ' · Phase counts only' : ''}</p>
      ${periods.length && clock.minutes === 0 ? '<p class="scout-note">This score state had zero clock exposure.</p>' : ''}
      <p><a href="${match.route}">View full match</a></p></article>`;
  }

  function resolve(match, key) {
    if (typeof key === 'string') return match.byId.get(key);
    return match.chains.find(c => c.start.team === key[0] && c.start.pos === key[1])?.start;
  }

  const eventLabel = (s, e) => `P${e.pos} · ${e.team} · period ${e.half} · event clock ${e.clock}${s.match.official[e.id] ? ' · official ' + s.match.official[e.id] : ''}`;
  const review = (s, e, label = eventLabel(s, e)) => `<a href="${M.eventLink(s.match, e)}">${esc(label)}</a>`;
  const sequence = (s, e) => s.match.byChain.has(e.id) ?
    ` · <a href="${esc(M.possessionLink(s.match, e))}">Review possession P${e.pos}</a>` : '';

  function notes(section) {
    return pair(s => {
      const note = evidence[s.match.id];
      const examples = note.samples.filter(([tag]) => section === 'Overview' || section === tag);
      return (section === 'Overview' ? `<p>${esc(note.context)}</p><p><strong>Opponent preparation.</strong> ${esc(note.cue)}</p>` : '') +
        `<ul class="compare-evidence-list">${examples.map(([, key, detail]) => {
          const e = resolve(s.match, key);
          return e ? `<li>${esc(detail)} <br>${review(s, e)}${sequence(s,e)}</li>` : '';
        }).join('')}</ul>` + sourceLinks(s, section);
    });
  }

  function sourceLinks(s, section) {
    const {match} = s;
    if (match.id === '3857300') {
      const ids = {Overview:['match-closeout'], Attack:['settled-build-up','offside-review'],
        Defending:['press-review','reverse-press','defensive-transition','settled-defense','cover-review'],
        Restarts:['set-piece-review','box-defense']};
      return (ids[section] || ['match-closeout']).map(id => `<a href="${match.route}#${id}">${esc(id.replaceAll('-', ' '))}</a>`).join(' · ');
    }
    const topics = {Overview:['game-plan','closeout'], Attack:['attacking','build-up','offside'], Defending:['pressing','transition','settled-defending','cover'],
      Restarts:['restart','set-piece','box-defending'], Players:['substitution','score-state']};
    if (match.id === '3857289') {
      const stages = {Overview:[16], Attack:[2, 8, 14], Defending:[4, 5, 6, 7, 9, 10, 15], Restarts:[11, 12], Players:[13]};
      return (stages[section] || [16]).map(n => `<a href="${match.route}#mexico-3857289-stage-${n}">Match analysis · stage ${n}</a>`).join(' · ');
    }
    const ids = match.analysis.filter(id => (topics[section] || []).some(topic => id.includes(topic)));
    const fallback = {Overview:match.analysis.filter(i => /batch-[45]$/.test(i)).slice(-1), Attack:match.analysis.filter(i => /batch-2$/.test(i)),
      Defending:match.analysis.filter(i => /batch-[234]$/.test(i)), Restarts:match.analysis.filter(i => /batch-[23]$/.test(i)),
      Players:match.analysis.filter(i => /batch-4$/.test(i))};
    return (ids.length ? ids : fallback[section] || []).map(id =>
      `<a href="${match.route}#${id}">${esc(id.split(match.id + '-').at(-1).replaceAll('-', ' '))}</a>`).join(' · ');
  }

  function overview() {
    const interpretations = samples.map(s => {
      if (!hasSample(s)) return `${s.match.opponent} has no eligible comparison sample.`;
      const {f3, box, shots} = s.teamData[M.home];
      const lanes = ['left', 'central', 'right'].map((name, i) => ({name, count: f3.filter(e => M.lane(e.q) === i).length}));
      const max = Math.max(...lanes.map(l => l.count));
      const leaders = lanes.filter(l => l.count === max).map(l => l.name).join(' and ');
      const strongest = shots.filter(e => e.sub !== 'Penalty').sort((a, b) => b.xg - a.xg)[0];
      return `<p><strong>${esc(s.match.opponent)}.</strong> ${max ? `${leaders[0].toUpperCase() + leaders.slice(1)} led final-third entries (${max} of ${f3.length}).` : 'Zero final-third entries.'}
        Argentina recorded ${box.length} controlled box entries and ${shots.length} shots.
        ${strongest ? `Its largest non-penalty chance was ${num(strongest.xg, 3)} xG (${review(s, strongest, strongest.clock + ' · P' + strongest.pos)}).` : ''}</p>`;
    }).join('');
    const twoGoalLeads = samples.every(s => s.match.goals.some(e => e.half <= 2 && e.score[0] === 1 &&
      e.score[1] === 0 && e.team === M.home) && s.match.goals.some(e => e.half === 2 && e.team !== M.home &&
      e.score[0] === 2 && e.score[1] === 1));
    const sharedPattern = twoGoalLeads ? '<p>Both matches reached 2–0 and returned to 2–2 in regulation. The Netherlands equalized from a short free kick. France equalized after Coman’s tackle. The same score change came through different sequences.</p>' : '';
    return panel('Overview', 'Argentina event output · matched filters · StatsBomb', metricTable('Argentina side by side', ['Overview']) +
      '<h3>Territory and chance quality</h3>' + interpretations +
      '<p class="scout-note">Compare event volume alongside elapsed exposure, score state and restart mix. The largest chance shows how much one opportunity can influence the comparison.</p>' +
      '<h3>Reviewed match interpretation</h3><p class="scout-note">Examples retain their original periods and score states.</p>' + sharedPattern + notes('Overview'));
  }

  function pitch(s, layer, maxXg) {
    const attack = s.teamData[M.home];
    const defending = s.teamData[s.match.opponent];
    let marks = '';
    if (layer === 'shots') {
      marks = [...attack.shots, ...defending.shots].filter(e => e.p).sort((a, b) => b.xg - a.xg).map(e => {
        const color = e.team === M.home ? '#155e92' : '#a33845';
        const label = `${e.team} · ${e.clock} · ${e.out} · ${num(e.xg, 3)} xG`;
        return `<a href="${M.eventLink(s.match, e)}" aria-label="${esc(label)}"><title>${esc(label)}</title>
          ${e.q ? `<path d="M${e.p[0]} ${e.p[1]} L${e.q[0]} ${e.q[1]}" stroke="${color}" stroke-opacity=".45" stroke-width=".33"/>` : ''}
          <circle cx="${e.p[0]}" cy="${e.p[1]}" r="${1.2 + 2.9 * Math.sqrt(e.xg / maxXg)}" fill="${color}" fill-opacity=".72" stroke="#fff" stroke-width=".35"/></a>`;
      }).join('');
    } else {
      marks = attack.progressive.filter(e => e.p && e.q).map(e => {
        const color = e.kind === 'Carry' ? '#a36a14' : '#155e92';
        const label = `${e.clock} · ${e.kind} · ${playerNames.get(String(e.pid)) || 'Argentina'}`;
        return `<a href="${M.eventLink(s.match, e)}" tabindex="-1" aria-label="${esc(label)}"><title>${esc(label)}</title>
          <path d="M${e.p[0]} ${e.p[1]} L${e.q[0]} ${e.q[1]}" stroke="${color}" stroke-opacity=".43" stroke-width=".6"/>
          <circle cx="${e.q[0]}" cy="${e.q[1]}" r=".65" fill="${color}"/></a>`;
      }).join('');
    }
    return `<figure><svg viewBox="-4 -4 128 88" role="group" aria-label="${esc(s.match.opponent + ' ' + layer + ' map')}">${window.comparePitch}${marks}</svg>
      <figcaption class="scout-note">${hasSample(s) ? (layer === 'shots' ? 'Blue Argentina · red opponent · line to recorded endpoint · common xG marker scale' :
        'Blue completed pass · amber carry · dot at destination') : 'No eligible sample'} · Each actor attacks left to right.</figcaption></figure>`;
  }

  function timelines() {
    const boundaries = samples.map(s => {
      let offset = 0;
      return s.periods.map(half => {
        const period = {half, offset, duration: s.match.periods.get(half) / 60};
        offset += period.duration;
        return period;
      });
    });
    const duration = Math.max(1, ...boundaries.map(b => b.reduce((sum, p) => sum + p.duration, 0)));
    const max = Math.max(.1, ...samples.flatMap(s => Object.values(s.teamData).map(t => M.xg(t.shots))));
    return pair((s, i) => {
      const x = minute => 32 + 312 * minute / duration;
      const y = value => 126 - 105 * value / max;
      const paths = Object.values(s.teamData).map((t, j) => {
        let total = 0;
        return `<path fill="none" stroke="${j ? '#f7a9bd' : '#9ecbff'}" stroke-width="2" d="M32 126${t.shots.map(e => {
          const p = boundaries[i].find(p => p.half === e.half);
          total += e.xg;
          return `H${x(p.offset + e.elapsed / 60)}V${y(total)}`;
        }).join('')}H${x(boundaries[i].reduce((sum,p) => sum + p.duration, 0))}"/>`;
      });
      return `<figure><svg class="compare-xg-chart" viewBox="0 0 360 153" role="img" aria-label="Cumulative pre-shot xG, Argentina ${num(M.xg(s.teamData[M.home].shots), 3)}, opponent ${num(M.xg(s.teamData[s.match.opponent].shots), 3)}">
        <path d="M32 20V126H344" stroke="#678493" fill="none"/>
        ${boundaries[i].slice(1).map(p => `<path d="M${x(p.offset)} 20V126" stroke="#a1b4bc" stroke-dasharray="3 3"/>`).join('')}
        ${hasSample(s) ? paths.join('') : ''}<text x="1" y="24" font-size="11">${num(max)}</text>
        <text x="32" y="145" font-size="11">0 min</text><text x="345" y="145" text-anchor="end" font-size="11">${num(duration)} min</text></svg>
        <figcaption class="scout-note">Blue Argentina · red opponent · common axes · x-axis retains all selected period time · dashed period boundaries.</figcaption></figure>`;
    });
  }

  function attack() {
    const laneCounts = samples.map(s => ['f3','box'].map(zone => [0, 1, 2].map(i =>
      s.teamData[M.home][zone].filter(e => M.lane(e.q) === i).length)));
    const max = Math.max(1, ...laneCounts.flat(2));
    const maxXg = Math.max(.01, ...samples.flatMap(s => Object.values(s.teamData).flatMap(t => t.shots.map(e => e.xg))));
    return panel('Attack & Build-up', 'Argentina entries and progression · shots from both teams',
      '<div class="compare-figures"><h3>Entry lanes</h3>' + pair((s, i) => ['Final third', 'Box'].map((title, j) => `<h4>${title}</h4>
        <div class="compare-bars">${['Left','Central','Right'].map((name, k) => `<div class="compare-bar-row"><span>${name}</span>
          <span class="compare-bar-track" aria-hidden="true"><i class="compare-bar" style="--width:${100 * laneCounts[i][j][k] / max}%"></i></span>
          <span>${hasSample(s) ? laneCounts[i][j][k] : 'N/A'}</span></div>`).join('')}</div>`).join('')) +
      '<h3>Shot maps</h3>' + pair(s => pitch(s, 'shots', maxXg)) +
      '<h3>Cumulative pre-shot xG</h3>' + timelines() +
      '<details><summary>Shot outcomes and recorded endpoints</summary>' + pair(s => table('Shots in event order',
        ['Clock','Team','Outcome','xG','Endpoint'], s.rows.filter(M.shot).map(e =>
          [e.clock,esc(e.team),review(s,e,e.out),num(e.xg,3),e.q ? e.q.map(n => num(n,1)).join(', ') : 'Not available']))) +
      '<p class="scout-note">Endpoints use the 120 × 80 event grid and include height when recorded. Shot quality is the StatsBomb pre-shot model.</p></details>' +
      '<h3>Progressive passes and carries</h3>' + pair(s => pitch(s, 'progression', maxXg)) + '</div>' +
      metricTable('Argentina progression, origins and outcomes', ['Attack']) +
      '<h3>Directed passing partnerships</h3>' + pair(s => {
        const groups = new Map();
        for (const e of s.teamData[M.home].own.filter(e => e.ok && e.pid && e.rid)) {
          const key = e.pid + ':' + e.rid;
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(e);
        }
        return table('Leading completed links in this scope', ['Direction','Completed','Entries to final third / box','Direct shots / xG'],
          [...groups.values()].sort((a,b) => b.length - a.length).slice(0, 8).map(passes => {
            const [e] = passes;
            const shots = [...new Set(passes.map(p => p.related).filter(Boolean))]
              .map(id => s.match.byId.get(id)).filter(a => a && M.shot(a) && a.team === M.home);
            return [playerNames.get(String(e.pid)) + ' → ' + playerNames.get(String(e.rid)), passes.length,
              passes.filter(p => p.entry3).length + ' / ' + passes.filter(p => p.entryB).length,
              shots.length + ' / ' + num(M.xg(shots),3)];
          }));
      }) +
      '<h3>What happened after progression?</h3>' + pair(s => {
        const targets = s.teamData[M.home].progressive.filter(e => s.match.byChain.has(e.id));
        const nextThree = e => s.match.byChain.get(e.id).own.filter(a => a.index > e.index &&
          ['Pass','Carry','Shot','Dribble','Miscontrol','Dispossessed'].includes(a.kind)).slice(0,3);
        return table('Selected actions and next three on-ball events', ['Route','Progression','Next actions'],
          [targets.find(e => e.tags.includes('switch') && nextThree(e).length),
            targets.find(e => e.entry3 && nextThree(e).some(M.shot)),
            targets.find(e => e.entry3 && nextThree(e).length && !nextThree(e).some(M.shot))].flatMap((e,i) =>
              e ? [[['Switch','Entry followed by a shot','Entry without a shot in the next three'][i],
                review(s,e,e.clock) + sequence(s,e), nextThree(e).map(a => review(s,a,[a.clock,a.kind,a.out].filter(Boolean).join(' · '))).join('<br>')]] : []));
      }) +
      '<h3>Settled routes and selected releases</h3>' + notes('Attack'));
  }

  function sequenceSection(section) {
    const isDefending = section === 'Defending';
    return panel(isDefending ? 'Defending & Transitions' : 'Restarts & Box Defending',
      'Argentina and opposition counts use their own possession and action records.',
      metricTable('Argentina', [section]) + metricTable('Opponents', [section], 'away') +
      `<h3>Reviewed sequences</h3><p class="scout-note">${isDefending ?
        'Use the full reports for linked block, cover and escape samples. Selected 360 snapshots cover visible players at a single instant.' :
        'Early and late are timing buckets. Re-deliveries, clearance exits and second contacts require ordered review.'}</p>` + notes(section) +
      (isDefending ? '' : '<h3>After the first box intervention</h3>' + pair(s => {
        const contacts = s.teamData[M.home].contacts.filter(c => c.first);
        const cases = [contacts.find(c => c.next?.team === M.home), contacts.find(c => c.next?.team === s.match.opponent),
          contacts.find(c => !c.next)];
        return table('Open-play deliveries faced in scope', ['Delivery','Intervention','Next recorded control'],
          cases.flatMap(c => c ? [[c.delivery.clock, review(s,c.first,c.first.kind + ' · ' + c.first.clock) + sequence(s,c.first),
            c.next ? review(s,c.next,c.next.team + ' · ' + c.next.kind + ' · ' + c.next.clock) : 'Unresolved within this possession']] : []));
      })));
  }

  function players() {
    return panel('Players & Changes', 'Argentina player selection applies to profiles and their passing links.',
      pair(s => {
        const name = (id) => playerNames.get(String(id)) || String(id);
        const p = M.playerSummary(s, scope);
        const selected = scope.player ? !p ? '<p>No appearance · N/A rates.</p>' : (() => {
          const c = p.clock;
          const metrics = [
            ['Shots', p.shots.length], ['Pre-shot xG', M.xg(p.shots)], ['Pass attempts', p.passes.length],
            ['Completed passes', p.passes.filter(e => e.ok).length], ['Direct shot assists', p.direct.length],
            ['Directly assisted xG', M.xg(p.direct)], ['Progressive actions', p.raw.filter(e => e.progressive).length],
            ['Ball receipts', p.raw.filter(e => e.kind === 'Ball Receipt*' && e.out !== 'Incomplete').length],
            ...['Pressure','Interception','Clearance','Block','Duel','Goal Keeper'].map(kind => [kind + ' events', p.raw.filter(e => e.kind === kind).length]),
          ];
          const published = s.match.publishedPlayers.filter(m => String(m.player) === scope.player &&
            (/distance|speed|sprint|runs/i.test(m.metric)));
          return `<p><strong>${esc(p.player.name)}</strong> · ${esc(p.player.positions[0].start_reason)} · ${num(c.minutes)} elapsed player min in this period and score scope.
            <br>${esc([...new Set(p.player.positions.map(p => p.position))].join(' · '))}</p>` +
            (!c.minutes ? '<p class="scout-note">No player clock exposure in the selected period and score state.</p>' : '') +
            table('Player output', ['Metric','Raw','Per 90 player min'], metrics.map(([label,n]) =>
              [label, hasSample(s) ? num(n, 3) : 'N/A', c.minutes && scope.phase === 'all' ? num(n * 90 / c.minutes, 2) : 'N/A'])) +
            table('Completed passing links in scope', ['Direction','Completed'], p.links.slice(0, 10).map(([key,n]) =>
              [key.split('>').map(name).join(' → '), n])) +
            table('Contribution by phase in scope', ['Phase','Passes completed / attempted','Shots','Directly assisted xG'],
              ['Open play','Restart origin','Penalty'].filter(phase => scope.phase === 'all' || scope.phase === phase).map(phase => {
                const passes = p.passes.filter(e => e.phase === phase);
                return [phase, passes.filter(e => e.ok).length + ' / ' + passes.length,
                  p.shots.filter(e => e.phase === phase).length, num(M.xg(p.direct.filter(e => e.phase === phase)),3)];
              })) +
            (published.length ? table('FIFA whole-match physical measures', ['Measure','Published value','Source'],
              published.map(m => [m.metric, esc(m.value + ' ' + m.unit), esc(m.source)])) :
              '<p class="scout-note">Published physical measures unavailable in the portal transcription for this player.</p>');
        })() : '<p>Select an Argentina player to compare roles, actions and passing partners.</p>';
        const changes = s.rows.filter(e => e.team === M.home && ['Starting XI','Tactical Shift','Substitution'].includes(e.kind));
        return selected + table('Score-state clock across selected periods', ['State','Elapsed min'],
          Object.entries(s.clock.totals).map(([k,v]) => [k, s.periods.length ? num(v) : 'N/A'])) +
          table('Recorded Argentina changes in filtered event sample', ['Event','Change','Score before'],
            changes.map(e => [e.kind, review(s,e,e.clock) + ' · ' + esc(e.replacement ? name(e.pid) + ' → ' + name(e.replacement) : String(e.formation || '')) +
              (e.xi.length ? `<details><summary>Roles</summary>${e.xi.map(([id, role]) => esc(name(id) + ' · ' + role)).join('<br>')}</details>` : ''), e.score.join('–')])) +
          '<p>' + sourceLinks(s, 'Players') + '</p>';
      }));
  }

  const coverageRows = [
    ['Facts, lineups and changes', 'Playing periods, score before action, provider lineups and roles. Full-match facts retain official results.'],
    ['Territory, entries, progression and finishing', 'Both teams’ event and pre-shot xG coverage · common definitions. Map locations are events.'],
    ['Player performance and partnerships', 'Stable player IDs, lineup intervals, directed completed passes and direct shot links. Shared possession involvement stays in sequence review.'],
    ['FIFA physical and build-up figures', 'Published report and transcriptions by fixture. Some tables are absent or lack a comparable basis.'],
    ['Settled defending and cover', 'Match-specific shape, depth, shifts and interventions. Freeze-frame selection varies by game.'],
    ['Pressing and transitions', 'Bidirectional event tags, outcome proxies, timed windows and reviewed sequences.'],
    ['Restarts and open-play box defending', 'All fixtures have events and reviewed sequence samples. First contact, secure exits and rebounds depend on sequence evidence.'],
    ['Offside and legal releases', 'Flagged event outcomes and selected legal comparisons. Unserved or off-camera runs remain unverified.'],
    ['Game management', 'Period and score exposure, substitutions and linked examples. Changes are observed associations.'],
    ['Goalkeeping and placement', 'Shot outcomes, endpoints, keeper events, saves and selected visual examples. Post-shot xG unavailable.'],
  ];
  function methods() {
    return panel('Evidence & Data', 'Definitions, provenance and exports for the selected pair',
      '<p><button type="button" id="compare-export">Export current pair CSV</button></p>' +
      pair(s => {
        const m = s.match;
        const f = m.fifa;
        const possession = f.possession;
        return `<p><a href="${m.report}">FIFA post-match report</a> · <a href="${encodeURI(m.ledger)}">Original metric ledger (${num(m.ledgerRows)} rows)</a>
          · <a href="data/${m.id}/events.json">StatsBomb events</a> · <a href="data/${m.id}/lineups.json">Lineups</a>
          · <a href="data/${m.id}/three-sixty.json">360 snapshots</a></p>
          <p>${num(m.frames)} 360 snapshots and ${num(m.shotFrames)} shot freeze frames in the shared match workspace.</p>
          <p>FIFA whole-match possession · Argentina ${possession[0]}% · opponent ${possession[1]}% · in contest ${f.contest}%.</p>
          <p>FIFA Argentina line breaks · ${f['line-completed'][0]}/${f['line-attempt'][0]} completed · ${f['line-method-through'] ?
            ['through','around','over'].map(k => k + ' ' + f['line-method-' + k][0]).join(' · ') : 'Route split unavailable in the shared transcription'}.</p>
          <p>${m.physical.length ? m.physical.map(p => `<a href="${p}">${esc(p.split('/').at(-1).replace('.csv',''))}</a>`).join(' · ') :
            'No physical or player summary CSV in this match folder. See the published report.'}</p>`;
      }) +
      table('Coverage across the seven finished fixtures', ['Topic','Coverage and limits'], coverageRows.map(([a,b]) => [a,esc(b)])) +
      table('Fixture inputs', ['Opponent','Event records (periods 1–4)','360 snapshots','Ledger rows','FIFA material'],
        data.order.map(id => {
          const m = fixtures[id];
          return [m.opponent, m.events.length, m.frames, m.ledgerRows,
            `<a href="${m.report}">Published report</a> · ${m.publishedPlayers.length} transcribed Argentina player rows`];
        })) +
      '<details open><summary>Scope and normalization</summary><p>Clock exposure sums StatsBomb period timestamps to Half End, including stoppage. Score changes at the goal timestamp. Player exposure intersects lineup intervals with score and period boundaries. Original reports may use nominal 90/120 minutes. A phase selection filters eligible actions or anchors and suppresses per-90 rates because phase clock exposure is unavailable. Raw recorded counts and model values retain that scope.</p><p>Event metrics use the score before an action. Possession starts use the first eligible opening action and the score at that point. Press, recovery and restart ratios use their named anchor, then follow the recorded period/possession. Eligible windows may overlap across definitions. Shootout events are excluded from every event metric.</p></details>' +
      ['home','away'].map(team => `<details><summary>${team === 'home' ? 'Argentina' : 'Opponent'} full metric dictionary and values</summary>${metricTable(
        'Numerators, denominators and definitions', ['Overview','Attack','Defending','Restarts'], team, true)}</details>`).join(''));
  }

  function exportCsv() {
    const columns = ['Match', 'Match ID', 'Opponent', 'Team', 'Period', 'Periods covered', 'Phase', 'Score state', 'Elapsed minutes',
      'Section', 'Metric', 'Unit', 'Numerator', 'Denominator', 'Value', 'Per 90', 'Availability', 'Source', 'Definition'];
    const rows = samples.flatMap((s, i) => {
      const eventMetrics = s.metrics.map(m => {
      const available = hasSample(s);
      return ['AB'[i], s.match.id, s.match.opponent, m.team, scope.period, s.periods.join(' '), scope.phase,
        scope.state, s.clock.minutes, m.section, m.label, m.unit, available ? m.n : '', available ? m.d : '',
        available ? (m.unit === '%' ? m.d ? 100 * m.n / m.d : 'N/A' : m.n) : '',
        available && scope.phase === 'all' && s.clock.minutes && m.unit !== '%' ? m.n * 90 / s.clock.minutes : '',
        !available ? 'Not available' : m.unit === '%' && !m.d ? 'N/A' : 'Available', 'StatsBomb', m.definition];
      });
      if (!scope.player) return eventMetrics;
      const p = M.playerSummary(s, scope);
      const addPlayer = (label, n, unit, definition, eligible = Boolean(p)) =>
        ['AB'[i], s.match.id, s.match.opponent, M.home, scope.period, s.periods.join(' '), scope.phase, scope.state,
          p?.clock.minutes ?? '', 'Player ' + scope.player, label, unit, eligible ? n : '', '', eligible ? n : '',
          eligible && p?.clock.minutes && scope.phase === 'all' ? n * 90 / p.clock.minutes : '',
          eligible ? 'Available' : 'No appearance or period', 'StatsBomb', definition];
      return [...eventMetrics,
        addPlayer('Shots', p?.shots.length, 'count', 'Playing-period shot events within the selected scope.', Boolean(p && s.periods.length)),
        addPlayer('Directly assisted xG', p ? M.xg(p.direct) : null, 'xG',
          'Unique same-possession shots explicitly linked to a scoped pass.', Boolean(p && s.periods.length)),
        ...(p?.links || []).map(([key,n]) => addPlayer('Completed passes ' + key, n, 'count',
          'Passer → recipient provider ID; completed passes in the selected scope.')),
      ];
    });
    const csv = [columns, ...rows].map(r => r.map(v => '"' + String(v ?? '').replaceAll('"','""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff',csv], {type:'text/csv;charset=utf-8'}));
    const a = Object.assign(document.createElement('a'), {href:url, download:`argentina-${scope.a}-${scope.b}-${scope.period}.csv`});
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const renderers = {overview, attack, defending: () => sequenceSection('Defending'), restarts: () => sequenceSection('Restarts'), players, evidence: methods};

  function renderSection() {
    const active = view();
    for (const a of sectionLinks) {
      if (a.dataset.section === active) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    $('compare-content').innerHTML = samples.length ? renderers[active]() : '';
    $('compare-export')?.addEventListener('click', exportCsv);
  }

  function update() {
    scope = Object.fromEntries(new FormData(form));
    $('compare-status').textContent = scope.a === scope.b ? 'Choose two different matches to compare.' : '';
    samples = scope.a === scope.b ? [] : [scope.a, scope.b].map(id => M.summarize(fixtures[id], scope));
    $('compare-context').innerHTML = samples.map(context).join('');
    renderSection();
  }

  function showPendingFilters() {
    const pending = new FormData(form);
    const changed = Object.entries(scope).some(([key, value]) => pending.get(key) !== value);
    $('compare-status').textContent = pending.get('a') === pending.get('b') ? 'Choose two different matches to compare.' :
      changed ? 'Select Apply Filters to refresh the comparison.' : '';
  }

  restore();
  update();
  form.addEventListener('change', showPendingFilters);
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (input('a').value === input('b').value) {
      showPendingFilters();
      return;
    }
    const url = new URL(location.href);
    url.search = new URLSearchParams(new FormData(form)).toString();
    if (url.href === location.href) location.reload();
    else location.assign(url.href);
  });
  $('compare-swap').addEventListener('click', () => {
    [input('a').value, input('b').value] = [input('b').value, input('a').value];
    showPendingFilters();
  });
  window.addEventListener('hashchange', renderSection);
  window.addEventListener('popstate', () => { restore(); update(); });
})();
