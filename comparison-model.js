'use strict';

(() => {
  const data = window.compareData;
  const home = 'Argentina';
  const restartTypes = ['Corner', 'Free Kick', 'Throw-in', 'Penalty'];
  const startTypes = ['Pass', 'Carry', 'Shot'];
  const saved = new Set(['Saved', 'Saved to Post']);
  const won = new Set(['Won', 'Success', 'Success In Play', 'Success Out']);
  const is = (kind) => (e) => e.kind === kind;
  const shot = is('Shot');
  const pass = is('Pass');
  const pressure = is('Pressure');
  const inBox = (p) => p && p[0] >= 102 && p[1] >= 18 && p[1] <= 62;
  const lane = (p) => Math.min(2, Math.floor(p[1] * 3 / 80));
  const xg = (rows) => rows.reduce((sum, e) => sum + e.xg, 0);
  const stateOf = ([a, b]) => a === b ? 'Level' : a > b ? 'Ahead' : 'Behind';
  const restart = (e) => pass(e) && data.restarts.includes(e.sub) || shot(e) && restartTypes.includes(e.sub);
  const recovery = (e) => e.kind === 'Ball Recovery' && e.out !== 'Failed' ||
    e.kind === 'Interception' && ['Won', 'Success', 'Success In Play'].includes(e.out);
  const control = (e) => e.ok || e.kind === 'Carry' || recovery(e) || e.kind === 'Dribble' && e.out === 'Complete';
  const tally = (rows, criteria) => rows.filter(criteria).length;
  const unique = (rows) => [...new Map(rows.map(e => [e.id, e])).values()];
  const eventLink = (match, e) => match.route + '#scout-event-' + e.id;
  const possessionLink = (match, e) => match.route + '#' +
    (match.id === '3857289' ? match.prefix + 'pos-' + e.pt + '-' + e.pos :
      match.prefix + 'pos-' + e.half + '-' + (match.id === '3857300' ? '' : e.pt + '-') + e.pos);

  function prepare(match) {
    const events = match.events.map(row => Object.fromEntries(data.fields.map((key, i) => [key, row[i]])));
    const groups = new Map();
    const byId = new Map(events.map(e => [e.id, e]));
    const periods = new Map();
    const goals = events.filter(e => shot(e) && e.out === 'Goal' || e.kind === 'Own Goal For');
    for (const e of events) {
      const key = [e.half, e.pt, e.pos].join('|');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
      if (e.kind === 'Half End') periods.set(e.half, e.elapsed);
    }
    const chains = [...groups.values()].map(all => {
      const own = all.filter(e => e.p && e.team === e.pt);
      const start = own.find(e => startTypes.includes(e.kind) || recovery(e));
      if (!start) return null;
      const segments = [];
      for (const e of own) {
        if (restart(e)) segments.push({start: e, rows: []});
        segments.at(-1)?.rows.push(e);
      }
      return {all, own, start, segments, startState: stateOf(all[0].score)};
    }).filter(Boolean);
    const byChain = new Map(chains.flatMap(c => c.all.map(e => [e.id, c])));
    const nearbyLosses = chains.flatMap((current, i) => {
      const previous = chains[i - 1];
      const start = current.start;
      const last = previous?.own.findLast(e => data.onBall.includes(e.kind));
      return last && last.team !== start.team && last.half === start.half && !restart(start) &&
        start.elapsed >= last.elapsed && start.elapsed - last.elapsed <= 5 ? [start] : [];
    });
    const playing = new Map();
    const begin = (id, e) => {
      if (!playing.has(id)) playing.set(id, []);
      playing.get(id).push({fromPeriod:e.half, from:e.elapsed, toPeriod:Infinity, to:Infinity});
    };
    const end = (id, e) => {
      const interval = playing.get(id)?.at(-1);
      if (interval && interval.toPeriod === Infinity) {
        interval.toPeriod = e.half;
        interval.to = e.elapsed;
      }
    };
    for (const e of events) {
      if (e.kind === 'Starting XI') {
        for (const [id] of e.xi) begin(id,e);
      } else if (e.kind === 'Substitution' && e.replacement) {
        end(e.pid,e);
        begin(e.replacement,e);
      } else if (['Red Card','Second Yellow'].includes(e.card)) {
        end(e.pid,e);
      }
    }
    return {...match, events, byId, periods, goals, chains, byChain, nearbyLosses, playing};
  }

  function exposure(match, periods, wanted, player) {
    const totals = {Level: 0, Ahead: 0, Behind: 0};
    for (const half of periods) {
      const end = match.periods.get(half);
      const periodGoals = match.goals.filter(e => e.half === half);
      const initial = match.events.find(e => e.half === half).score;
      const boundaries = [0, ...periodGoals.map(e => e.elapsed), end];
      const states = [stateOf(initial), ...periodGoals.map(e =>
        stateOf(e.score.map((n, i) => n + Number(e.team === (i === 0 ? home : match.opponent)))))];
      const intervals = player ? (match.playing.get(player.id) || []).flatMap(p => {
        if (p.fromPeriod > half || p.toPeriod < half) return [];
        return [[p.fromPeriod === half ? p.from : 0, p.toPeriod === half ? p.to : end]];
      }) : [[0, end]];
      states.forEach((state, i) => {
        totals[state] += intervals.reduce((total, [a, b]) => total +
          Math.max(0, Math.min(b, boundaries[i + 1]) - Math.max(a, boundaries[i])), 0) / 60;
      });
    }
    return {totals, minutes: wanted === 'all' ? Object.values(totals).reduce((a, b) => a + b, 0) : totals[wanted]};
  }

  function summarize(match, scope) {
    const periods = [...match.periods.keys()].filter(p => {
      if (scope.period === 'full') return true;
      if (scope.period === 'extra') return p > 2;
      if (scope.period === 'regulation') return p <= 2;
      return p === Number(scope.period);
    }).sort();
    const inPeriods = (e) => periods.includes(e.half);
    const phase = (e) => scope.phase === 'all' || scope.phase === e.phase;
    const state = (e) => scope.state === 'all' || scope.state === stateOf(e.score);
    const eventScope = (e) => inPeriods(e) && phase(e) && state(e);
    const rows = match.events.filter(eventScope);
    const starts = match.chains.filter(c => inPeriods(c.start) && phase(c.start) &&
      (scope.state === 'all' || c.startState === scope.state));
    const clock = exposure(match, periods, scope.state);
    const metrics = [];
    const add = (section, label, n, d, definition, unit = 'count', team = home) =>
      metrics.push({section, label, n, d, definition, unit, team});
    const count = (section, label, values, definition, team) => add(section, label, values.length, null, definition, 'count', team);
    const rate = (section, label, n, d, definition, team) => add(section, label, n, d, definition, '%', team);
    const model = (section, label, values, definition, team) => add(section, label, xg(values), values.length, definition, 'xG', team);
    const thirdPass = (e) => e.ok && e.p?.[0] >= 80 && e.q?.[0] >= 80;
    const teamData = {};
    for (const team of [home, match.opponent]) {
      const own = rows.filter(e => e.team === team);
      const other = rows.filter(e => e.team !== team);
      const chains = starts.filter(c => c.start.team === team);
      const shots = own.filter(shot);
      const np = shots.filter(e => e.sub !== 'Penalty');
      const f3 = own.filter(e => e.entry3);
      const box = own.filter(e => e.entryB);
      const progressive = own.filter(e => e.progressive);
      const clearlyOnTarget = shots.filter(e => e.out === 'Goal' || saved.has(e.out));
      const boxChains = match.chains.filter(c => c.start.team === team && c.own.some(e => e.entryB && eventScope(e)));
      const entryShots = boxChains.flatMap(c => {
        const entry = c.own.find(e => e.entryB && eventScope(e));
        return c.own.filter(e => shot(e) && e.index > entry.index && eventScope(e));
      });
      const possessionRateDef = 'First eligible controlled box entry in each period/team/possession; later eligible same-team shot in that possession.';
      count('Overview', 'Possession starts', chains, 'Provider period/team/possession with a located pass, carry, shot or qualifying recovery; phase at first eligible action and score at first provider record.', team);
      rate('Overview', 'Field tilt', tally(own, thirdPass), tally(rows, thirdPass), 'Completed passes starting and ending at x ≥80; team / both teams.', team);
      count('Overview', 'Controlled final-third entries', f3, 'Possession-team completed pass or carry crossing x=80 from outside.', team);
      count('Overview', 'Controlled box entries', box, 'Possession-team completed pass or carry entering x≥102 and y18–62 from outside.', team);
      rate('Overview', 'Box entry possessions → shot', tally(boxChains, c => entryShots.some(e => e.half === c.start.half && e.pos === c.start.pos)), boxChains.length, possessionRateDef, team);
      count('Overview', 'Non-penalty shots', np, 'Unique Shot records excluding in-match penalties and shootouts.', team);
      model('Overview', 'Non-penalty xG', np, 'Sum of StatsBomb pre-shot probabilities for non-penalty shots.', team);
      for (const [label, value] of [['Open-play xG', 'Open play'], ['Restart-origin xG', 'Restart origin']]) {
        model('Overview', label, shots.filter(e => e.phase === value),
          'Corner, free-kick and throw-in provider origins classify restart danger; penalties separate. Segment timings are a separate measure.', team);
      }
      count('Overview', 'Pressure events', own.filter(pressure), 'Recorded StatsBomb Pressure events; event count, not total pressing actions.', team);
      count('Attack', 'Unique final-third entry possessions', [...new Set(f3.map(e => e.half + ':' + e.pos))], 'Distinct period/possessions with a qualifying final-third entry.', team);
      count('Attack', 'Unique box entry possessions', boxChains, possessionRateDef, team);
      const centralBox = p => p && p[0] >= 102 && p[1] >= 30 && p[1] <= 50;
      count('Attack', 'Controlled central-box entries',
        own.filter(e => e.team === e.pt && e.p && (e.ok || e.kind === 'Carry') && !centralBox(e.p) && centralBox(e.q)),
        'Possession-team completed passes or carries entering x≥102 and y30–50 from outside.', team);
      for (const [label, test] of [['Defensive third', p => p[0] < 40], ['Middle third', p => p[0] >= 40 && p[0] < 80],
        ['Final third', p => p[0] >= 80], ['Box', inBox]]) {
        count('Attack', 'Possession origins · ' + label, chains.filter(c => test(c.start.p)), 'Opening event location. Box starts overlap with final-third starts.', team);
      }
      count('Attack', 'Final-third receipts', own.filter(e => e.kind === 'Ball Receipt*' && e.out !== 'Incomplete' && e.p?.[0] >= 80), 'Recorded completed ball receipts at x ≥80.', team);
      count('Attack', 'Progressive passes', progressive.filter(pass), 'Completed passes gaining ≥10 standardized metres toward goal.', team);
      count('Attack', 'Progressive carries', progressive.filter(is('Carry')), 'Carries gaining ≥10 standardized metres toward goal.', team);
      count('Attack', 'Deep completions', own.filter(e => e.deep), 'Completed pass ending within 20 standardized metres of goal centre.', team);
      count('Attack', 'Completed switches', own.filter(e => e.ok && e.tags.includes('switch')), 'Completed passes tagged Switch by StatsBomb.', team);
      count('Attack', 'Offside releases', own.filter(e => e.out === 'Pass Offside' || e.kind === 'Offside'), 'Pass Offside outcomes or standalone Offside records. Legal examples appear in match analysis.', team);
      count('Attack', 'Shots', shots, 'Playing-period Shot records, including in-match penalties.', team);
      count('Attack', 'In-match penalties', shots.filter(e => e.sub === 'Penalty'), 'Penalty Shot records in periods 1–4.', team);
      count('Attack', 'In-match penalty goals', shots.filter(e => e.sub === 'Penalty' && e.out === 'Goal'), 'Penalty Shot records with outcome Goal in periods 1–4.', team);
      count('Attack', 'Shot goals', shots.filter(e => e.out === 'Goal'), 'Shot outcome Goal, including in-match penalty goals.', team);
      count('Attack', 'Own goals credited', own.filter(is('Own Goal For')), 'Own Goal For records, counted once. No synthetic shot or xG.', team);
      model('Attack', 'Total xG', shots, 'Sum of StatsBomb pre-shot xG; in-match penalties included.', team);
      rate('Attack', 'Shot accuracy', clearlyOnTarget.length, shots.length, 'Goals and Saved / Saved to Post divided by Shot records.', team);
      for (const kind of ['Clearance', 'Block', 'Interception', 'Ball Recovery', 'Duel', 'Goal Keeper']) {
        count('Defending', kind + ' events', own.filter(is(kind)), 'Provider event kind; intervention counts can overlap within sequences.', team);
      }
      const faced = other.filter(shot);
      rate('Defending', 'Save rate', tally(faced, e => saved.has(e.out)),
        tally(faced, e => saved.has(e.out) || e.out === 'Goal'), 'Opposition Saved / Saved to Post divided by saved shots plus shot goals.', team);
      const pressured = own.filter(e => pass(e) && e.tags.includes('under_pressure'));
      rate('Defending', 'Pressured pass completion', tally(pressured, e => e.ok), pressured.length,
        'Completed passes / pass attempts with the provider under_pressure flag.', team);
      count('Defending', 'Counterpress pressures', own.filter(e => pressure(e) && e.tags.includes('counterpress')), 'Pressure events tagged counterpress.', team);
      const duels = own.filter(is('Duel'));
      rate('Defending', 'Recorded duel success', tally(duels, e => won.has(e.out)), duels.length,
        'Won and provider Success outcome variants / all Duel records; excludes aerial tags on other records.', team);
      const escapes = match.chains.flatMap(c => {
        const start = c.own.find(e => e.team === team && e.p[0] < 80 && data.onBall.includes(e.kind) && e.tags.includes('under_pressure'));
        return start && eventScope(start) ? [c.own.filter(e => e.index > start.index)] : [];
      });
      for (const [label, test] of [['final-third entry', e => e.entry3], ['box entry', e => e.entryB], ['shot', shot]]) {
        rate('Defending', 'Press-escape proxy → ' + label, tally(escapes, seq => seq.some(test)), escapes.length,
          'First tagged pressured on-ball action outside final third sets scope; subsequent outcome in same possession and period.', team);
      }
      for (const duration of [10, 15]) {
        const losses = match.nearbyLosses.filter(e => e.team !== team && eventScope(e));
        const responses = losses.map(start => {
          const result = [];
          for (const e of match.events.slice(match.events.indexOf(start))) {
            if (e.half !== start.half || e.elapsed - start.elapsed > duration ||
                e.index > start.index && restart(e)) break;
            if (e.team === team) result.push(e);
          }
          return result;
        });
        for (const [label, test] of [['pressure', pressure], ['counterpress tag', e => e.tags.includes('counterpress')],
          ['controlled response', control], ['explicit recovery', recovery]]) {
          rate('Defending', 'Nearby loss → ' + label + ' ≤' + duration + 's', tally(responses, seq => seq.some(test)), losses.length,
            'Opposition non-restart opening within five seconds of the prior team possession’s last on-ball event. Scope at opposing opening; stops at next restart or period boundary.', team);
        }
        for (const [label, windows] of [
          ['New non-restart start', chains.filter(c => !restart(c.start)).map(c => ({start: c.start, rows: c.own}))],
          ['Later same-possession recovery', match.chains.filter(c => c.start.team === team).flatMap(c => {
            const anchors = c.own.filter(e => e.index > c.start.index && recovery(e));
            return anchors.flatMap((start, i) => eventScope(start) ?
              [{start, rows: c.own.filter(e => e.index < (anchors[i + 1]?.index ?? Infinity))}] : []);
          })],
        ]) {
          const attempts = windows.map(({start, rows}) => rows.filter(e => shot(e) && e.index >= start.index && e.elapsed - start.elapsed <= duration));
          rate('Defending', label + ' → shot ≤' + duration + 's', tally(attempts, a => a.length), windows.length,
            'Anchor sets score and phase; same-period possession window; later recovery windows stop before the next recovery. Windows can overlap across metrics.', team);
          model('Defending', label + ' · xG ≤' + duration + 's', unique(attempts.flat()),
            'Pre-shot xG, deduplicated by event within this window family.', team);
        }
      }
      const boxDelivery = (e) => pass(e) && e.p && inBox(e.q) && (!inBox(e.p) || e.tags.some(t => ['cross', 'cut_back'].includes(t)));
      const segments = match.chains.flatMap(c => c.segments).filter(s => s.start.team === team && eventScope(s.start));
      for (const type of restartTypes) {
        const eligible = segments.filter(s => s.start.sub === type);
        const first = eligible.flatMap(s => s.rows.filter(e => shot(e) && e.elapsed - s.start.elapsed <= 10));
        const later = eligible.flatMap(s => s.rows.filter(e => shot(e) && e.elapsed - s.start.elapsed > 10));
        rate('Restarts', type + ' starts → shot', tally(eligible, s => s.rows.some(shot)), eligible.length,
          'Same-team shot before the next restart or the end of the period/possession. Phase and score at restart.', team);
        count('Restarts', type + ' shots ≤10s', unique(first), 'Early timing bucket; may include an actual second delivery.', team);
        count('Restarts', type + ' shots >10s', unique(later), 'Later timing bucket; elapsed time does not establish a second ball.', team);
        for (const [i, side] of ['left', 'central', 'right'].entries()) {
          count('Restarts', type + ' box deliveries · ' + side, eligible.flatMap(s => s.rows.filter(e => boxDelivery(e) && lane(e.p) === i)),
            'Box-directed pass attempts from the named origin lane in eligible segments.', team);
        }
      }
      for (const tag of ['cross', 'cut_back']) {
        count('Defending', 'Open-play box deliveries · ' + tag, own.filter(e => e.phase === 'Open play' && boxDelivery(e) && e.tags.includes(tag)),
          'Tagged pass attempts into the box. Read the opposing column for deliveries faced.', team);
      }
      const deliveries = other.filter(e => e.phase === 'Open play' && boxDelivery(e) &&
        e.tags.some(t => ['cross', 'cut_back'].includes(t)));
      const contacts = deliveries.map(delivery => {
        const later = (match.byChain.get(delivery.id)?.all || []).filter(e => e.index > delivery.index);
        const nextDelivery = later.find(e => e.team === delivery.team && e.tags.some(t => ['cross', 'cut_back'].includes(t)));
        const candidates = later.filter(e => e.team === team && e.index < (nextDelivery?.index ?? Infinity) &&
          e.elapsed - delivery.elapsed <= 3 && ['Clearance','Block','Interception','Duel','Ball Recovery','Goal Keeper'].includes(e.kind) &&
          !['Shot Faced','Goal Conceded'].includes(e.sub));
        const first = candidates.find(e => delivery.relations.includes(e.id) || e.relations.includes(delivery.id)) || candidates[0];
        const next = first && later.find(e => e.index > first.index && control(e));
        return {delivery, first, next};
      });
      for (const [label, test] of [
        ['defender next control', c => c.next?.team === team],
        ['attacker next control', c => c.next && c.next.team !== team],
        ['unresolved next control', c => !c.next],
      ]) {
        rate('Restarts', 'Open-play delivery faced → ' + label, tally(contacts, test), contacts.length,
          'Tagged cross/cutback into box; related intervention preferred over earliest candidate within three seconds and before next delivery. Next controlled action inside the provider possession; unresolved does not establish an exit.', team);
      }
      teamData[team] = {own, shots, f3, box, progressive, clearlyOnTarget, contacts};
    }
    return {match, periods, clock, metrics, teamData, rows, starts};
  }

  function playerSummary(sample, scope) {
    const {match, periods, rows} = sample;
    const player = match.players.find(p => p.team === home && String(p.id) === scope.player);
    if (!player || !match.playing.has(player.id)) return null;
    const raw = rows.filter(e => e.team === home && e.pid === player.id);
    const p = raw.filter(pass);
    const direct = unique(p.flatMap(e => {
      const target = match.byId.get(e.related);
      return target && shot(target) && target.team === home && target.half === e.half && target.pos === e.pos ? [target] : [];
    }));
    const links = new Map();
    for (const e of rows.filter(e => e.team === home && e.ok && e.rid && [e.pid, e.rid].includes(player.id))) {
      const key = [e.pid, e.rid].join('>');
      links.set(key, (links.get(key) || 0) + 1);
    }
    return {player, clock: exposure(match, periods, scope.state, player), raw, passes: p,
      direct, links: [...links].sort((a, b) => b[1] - a[1]), shots: raw.filter(shot)};
  }

  window.comparisonModel = {home, prepare, summarize, playerSummary, eventLink, possessionLink, stateOf, exposure,
    shot, pass, pressure, lane, xg, control, inBox, saved};
})();
