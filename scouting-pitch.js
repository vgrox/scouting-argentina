'use strict';

window.createScoutingPitch = (root, D, {esc, fmt, options, roster}) => {
  const saved = new Set(['Saved','Saved to Post']);
  const missed = new Set(['Off T','Wayward','Post','Saved Off Target']);
  const won = new Set(['Won','Success','Success In Play','Success Out']);
  const defense = new Set(['Pressure','Interception','Block','Clearance','Duel','Ball Recovery','Foul Committed']);
  const onBall = new Set(['Pass','Carry','Shot','Dribble','Ball Receipt*','Miscontrol','Dispossessed']);
  const tackle = e => e.kind === 'Duel' && e.sub === 'Tackle';
  const interception = e => e.kind === 'Interception' && won.has(e.out);
  const regain = e => e.kind === 'Ball Recovery' && e.out !== 'Failed' || interception(e) || tackle(e) && won.has(e.out);
  const loss = e => ['Dispossessed','Miscontrol'].includes(e.kind) ||
    ['Pass','Dribble'].includes(e.kind) && e.out !== 'Complete';
  const shot = e => e.kind === 'Shot';
  const frame = e => Boolean(D.frames[e.id] || D.shotFrames[e.id]);
  const endpoint = e => e.q?.length === 3 && e.q[0] >= 119.5;
  const events = new Map(D.events.map(e => [e.id,e]));
  const chains = new Map();
  const periods = [['1','First half'],['2','Second half']];
  if (D.fixture?.duration > 90) periods.push(['3','Extra time, first half'],['4','Extra time, second half']);
  const chainId = e => e.half + '-' + (D.fixture ? e.pt + '-' : '') + e.pos;
  for (const e of D.events) {
    if (!chains.has(chainId(e))) chains.set(chainId(e), []);
    chains.get(chainId(e)).push(e);
  }
  const evidencePrefix = (D.fixture?.shootout || D.fixture?.scopedEvidence) ? '#' + D.fixture.evidencePrefix : '#scout-';
  const eventHash = e => evidencePrefix + 'event-' + e.id;
  const possessionHash = e => evidencePrefix + 'pos-' + chainId(e);
  const rec = (object, id) => object?.[id];
  const name = id => roster(id)?.name || '—';
  const clock = e => 'H' + e.half + ' · ' + e.clock;
  const outcome = e => e.card || e.out || 'Recorded';
  const eventTitle = e => [clock(e),e.team,name(e.pid),e.kind,outcome(e)].join(' · ');
  const byLayer = {
    Shots:shot, Goalmouth:shot, Passes:e => e.kind === 'Pass', 'Passing connections':e => e.kind === 'Pass' && e.out === 'Complete' && e.rid,
    Carries:e => e.kind === 'Carry', 'Possession wins':regain, 'Possession losses':loss,
    'Defensive actions':e => defense.has(e.kind), 'Action-location heatmap':e => onBall.has(e.kind),
    'Pass origin zones':e => e.kind === 'Pass', 'Take-ons':e => e.kind === 'Dribble',
    'Match events':e => e.card || e.kind === 'Own Goal For' || shot(e) && (e.out === 'Goal' || saved.has(e.out) || missed.has(e.out)),
    'Final-third entries':e => e.entry3, 'Box entries':e => e.entryB, 'Central-box entries':e => e.entryC,
    Restarts:e => e.kind === 'Pass' && ['Corner','Free Kick','Goal Kick','Throw-in','Kick Off'].includes(e.sub),
    Pressures:e => e.kind === 'Pressure', Goalkeeping:e => e.kind === 'Goal Keeper',
    'All events':() => true, 'Freeze frames':frame, 'Possession time':e => e.pos > 1 && e.team === e.pt && onBall.has(e.kind),
  };
  const presets = {
    '@saved':e => saved.has(e.out), '@goals':e => e.kind === 'Own Goal For' || shot(e) && e.out === 'Goal', '@miss':e => missed.has(e.out),
    '@yellow':e => ['Yellow Card','Second Yellow'].includes(e.card),
    '@red':e => ['Red Card','Second Yellow'].includes(e.card),
    '@nutmeg':e => e.tags.includes('nutmeg'), '@goal_assist':e => e.tags.includes('goal_assist'),
    '@linked_interception':e => e.tags.includes('linked_interception') && !['Complete','Pass Offside'].includes(e.out),
    '@tackle':tackle, '@int-win':interception,
  };
  const presetNames = {'@goals':'Goals', '@saved':'Saved shots','@miss':'Off-target shots','@yellow':'Yellow cards','@red':'Dismissals',
    '@nutmeg':'Tagged nutmegs','@goal_assist':'Goal assists','@linked_interception':'Linked interceptions',
    '@tackle':'Tackle duels','@int-win':'Successful interceptions'};

  root.innerHTML = `
    <div class="scout-map-layout">
      <div class="scout-map-figure">
        <div class="scout-map-toolbar">
          <div><strong id="scout-active-layer"></strong><small id="scout-map-count" role="status"></small></div>
          <div class="scout-map-buttons" aria-label="Pitch zoom and pan">
            <button type="button" data-camera="in" aria-label="Zoom in">+</button>
            <button type="button" data-camera="out" aria-label="Zoom out">−</button>
            <button type="button" data-camera="left" aria-label="Pan left">←</button>
            <button type="button" data-camera="right" aria-label="Pan right">→</button>
            <button type="button" data-camera="up" aria-label="Pan up">↑</button>
            <button type="button" data-camera="down" aria-label="Pan down">↓</button>
            <button type="button" data-camera="reset">Reset view</button>
          </div>
        </div>
        <div id="scout-pitch-display"></div>
        <p class="scout-map-note" id="scout-map-legend"></p>
        <p class="scout-map-preview" id="scout-preview" role="status">Select a mark or an event below.</p>
      </div>
      <aside class="scout-filter-panel" aria-label="Map filters">
        <div class="scout-filter-heading"><h3>Map filters</h3><button type="button" id="scout-map-reset">Reset filters</button></div>
        <div class="scout-controls">
          <label>Layer<select id="scout-layer">${options(Object.keys(D.maps))}</select></label>
          <label>Team<select id="scout-map-team">${options(['Both teams',...D.teams])}</select></label>
          <label>Player<select id="scout-map-player"></select></label>
          <label>${periods.length > 2 ? 'Period' : 'Half'}<select id="scout-map-half">${options([['',periods.length > 2 ? 'All playing periods' : 'Both halves'],...periods])}</select></label>
          <label>From minute<input id="scout-map-from" type="number" min="0" max="130" placeholder="0"></label>
          <label>Through minute<input id="scout-map-through" type="number" min="0" max="130" placeholder="Full time"></label>
          <label>Action type<select id="scout-map-action"></select></label>
          <label>Outcome<select id="scout-map-outcome"></select></label>
          <label>Phase<select id="scout-map-phase">${options([['','All phases'],'Open play / other','Restart origin','Penalty'])}</select></label>
          ${D.fixture ? '<label>Score state<select id="scout-map-state">' +
            options([['','All states'],'Level','Ahead','Behind', ...(D.fixture.stage ?
              [...new Set(D.events.map(e => e.score?.join('–')).filter(Boolean))].map(score => ['score:' + score, score]) : [])]) + '</select></label>' : ''}
          <label>Pressure<select id="scout-map-pressure">${options([['','Any pressure tag'],['yes','Tagged under pressure'],['no','No pressure tag']])}</select></label>
          <label class="scout-check"><input type="checkbox" id="scout-map-density"> Group by pitch cell</label>
          <label class="scout-check" id="scout-contact-label" hidden><input type="checkbox" id="scout-map-contact"> Include contact endpoints</label>
          <label class="scout-check" id="scout-faced-label" hidden><input type="checkbox" id="scout-map-faced"> Shots faced by selected keeper</label>
        </div>
        <p id="scout-active-filters" class="scout-map-note"></p>
        <div id="scout-event-detail"></div>
      </aside>
    </div>
    <div class="scout-sequence" id="scout-sequence" hidden>
      <div class="scout-filter-heading"><h3 id="scout-sequence-title">Possession review</h3>
        <button type="button" id="scout-close-sequence">Close possession</button></div>
      <p>Playback follows provider event order, including opposition actions. The filtered layer remains available when you close the possession.</p>
      <div class="scout-sequence-controls">
        <button type="button" id="scout-prev-action">Previous action</button>
        <button type="button" id="scout-play-action" aria-pressed="false">Play</button>
        <button type="button" id="scout-next-action">Next action</button>
        <span id="scout-sequence-step" role="status"></span>
      </div>
      <div class="scout-event-list" id="scout-sequence-events" aria-label="Possession actions" role="group"></div>
    </div>
    <div class="scout-event-section">
      <div class="scout-filter-heading"><h3 id="scout-event-list-title">Events in this layer</h3>
        <div><button type="button" id="scout-clear-zone" hidden>Clear region</button>
        <button type="button" id="scout-export-events">Export events CSV</button></div></div>
      <div class="scout-event-list" id="scout-event-list" aria-label="Filtered events" role="group"></div>
      <div class="scout-list-nav" id="scout-page-nav">
        <button type="button" id="scout-prev-page">Previous events</button>
        <span id="scout-list-count" role="status"></span>
        <button type="button" id="scout-next-page">Next events</button>
      </div>
    </div>`;
  const $ = id => root.querySelector('#scout-' + id);
  const size = 30;
  const colors = ['var(--scout-home)','var(--scout-away)'];
  let selected = null;
  let region = null;
  let possession = null;
  let position = 0;
  let activePreset = '';
  let frameEvent = null;
  let page = 0;
  let timer = null;
  let matches = [];
  let visibleList = [];
  let regionRows = new Map();
  let isGoal = false;
  let camera = {zoom:1,x:0,y:0};
  let pointer = null;

  const filter = key => $('map-' + key);
  const read = key => filter(key).value;
  const set = (key,value) => {filter(key).value = value;};
  const layers = () => $('layer').value;
  const changeOptions = (node, values, keep = node.value) => {
    node.innerHTML = options(values);
    if ([...node.options].some(o => o.value === keep)) node.value = keep;
  };
  function syncPlayers(keep = read('player')) {
    const team = read('team');
    const choices = D.players.filter(p => (team === 'Both teams' || p.team === team) && p.status !== 'Unused')
      .sort((a,b) => a.name.localeCompare(b.name));
    changeOptions(filter('player'), [['','All players'], ...choices.map(p => [p.id, p.name])], keep);
  }
  function getCandidates(layer) {
    const player = roster(read('player'));
    const faced = filter('faced').checked && player?.keeper && ['Shots','Goalmouth'].includes(layer);
    return D.events.filter(e => byLayer[layer](e) && (faced ? e.team !== player.team :
      (read('team') === 'Both teams' || e.team === read('team')) && (!player || e.pid === player.id)));
  }
  function syncFilterOptions() {
    // Use the layer-wide catalogue so a zero-result filter remains selectable.
    const layerEvents = D.events.filter(byLayer[layers()]);
    const action = [...new Set(layerEvents.map(e => e.kind))].sort();
    const outcomes = [...new Set(layerEvents.map(outcome))].sort();
    changeOptions(filter('action'), [['','All action types'], ...action]);
    changeOptions(filter('outcome'), [['','Any outcome'], ...outcomes]);
    filter('faced').disabled = !roster(read('player'))?.keeper;
    $('contact-label').hidden = layers() !== 'Goalmouth';
    $('faced-label').hidden = !['Shots','Goalmouth'].includes(layers()) || filter('faced').disabled;
    filter('density').disabled = ['Goalmouth','Possession time','Freeze frames','Passing connections','Action-location heatmap','Pass origin zones'].includes(layers());
  }
  function filtered(candidates) {
    const scoreFilter = D.fixture ? read('state') : '';
    const preset = presets[activePreset] || (e => !activePreset || outcome(e) === activePreset);
    return candidates.filter(e => (!read('half') || e.half === Number(read('half'))) &&
      (!read('from') || e.minute >= Number(read('from'))) && (!read('through') || e.minute <= Number(read('through'))) &&
      (!scoreFilter || (scoreFilter.startsWith('score:') ? e.score?.join('–') === scoreFilter.slice(6) : e.state === scoreFilter)) &&
      (!read('phase') || e.phase === read('phase')) && (!read('action') || e.kind === read('action')) &&
      (!read('outcome') || outcome(e) === read('outcome')) &&
      (!read('pressure') || e.tags.includes('under_pressure') === (read('pressure') === 'yes')) && preset(e));
  }

  const pitch = '<rect x="0" y="0" width="120" height="80" rx="1" fill="#dbece1" stroke="#56776c"/>' +
    [10,30,50,70,90,110].map(x => '<path d="M' + x + ' 0v80" stroke="#cbdfd1" stroke-width="10"/>').join('') +
    '<path d="M60 0v80M0 18h18v44H0 M120 18h-18v44h18 M0 30h6v20H0 M120 30h-6v20h6 ' +
    'M0 36h-2v8h2 M120 36h2v8h-2" fill="none" stroke="#56776c" stroke-width=".42"/>' +
    '<circle cx="60" cy="40" r="9.15" fill="none" stroke="#56776c" stroke-width=".42"/>' +
    [12,60,108].map(x => '<circle cx="' + x + '" cy="40" r=".55" fill="#56776c"/>').join('');
  const goal = '<rect x="40" y="35.4" width="40" height="14.6" fill="#e7f1ea" stroke="#47685b" stroke-width=".65"/>' +
    '<path d="M53.33 35.4v14.6M66.67 35.4v14.6M40 40.27h40M40 45.13h40" stroke="#9ebeb2" stroke-width=".35"/>' +
    '<text x="60" y="63" text-anchor="middle" fill="#244e41" font-size="3.5">Goal width · shooter’s view</text>';
  const transform = (point, actor, perspective) => !point || !perspective || actor === perspective ?
    point : [120-point[0],80-point[1],...point.slice(2)];
  const color = e => colors[D.teams.indexOf(e.team)] || '#334b52';
  const svg = (content,label,box = '-4 -5 128 90') => '<svg data-scout-svg viewBox="' + box +
    '" role="group" aria-label="' + esc(label) + '">' + content + '</svg>';
  const mark = (e, content) => '<g class="scout-mark' + (selected?.id === e.id ? ' is-selected' : '') +
    '" data-mark="' + e.id + '" tabindex="0" role="button" aria-pressed="' + (selected?.id === e.id) +
    '" aria-label="' + esc(eventTitle(e)) + '"><title>' + esc(eventTitle(e)) + '</title>' + content + '</g>';
  const circle = (p,r,ink,extra = '') => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + r + '" fill="' +
    ink + '" ' + extra + '/>';
  function arrow(p,q,ink,dashed = false,width = .55) {
    const dx = q[0] - p[0], dy = q[1] - p[1], length = Math.hypot(dx,dy);
    const line = '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] +
      '" stroke="' + ink + '" stroke-width="' + width + '" ' + (dashed ? 'stroke-dasharray="1.5 1.2"' : '') + '/>';
    if (length < 1.5) return line;
    return line + '<path d="M-2.5 -1.3L0 0l-2.5 1.3" fill="none" stroke="' + ink + '" stroke-width="' + width +
      '" transform="translate(' + q.slice(0,2).join(' ') + ') rotate(' + Math.atan2(dy,dx) * 180 / Math.PI + ')"/>';
  }
  function pitchMark(e,perspective = '',muted = false) {
    const p = transform(e.p,e.team,perspective);
    if (!p) return '';
    const q = transform(e.q,e.team,perspective);
    const ink = color(e);
    const radius = shot(e) ? 1.15 + 2.3 * Math.sqrt(e.xg ?? 0) : 1.05;
    const failed = ['Pass','Dribble'].includes(e.kind) && e.out !== 'Complete';
    const path = q && ['Pass','Carry','Shot'].includes(e.kind) ? arrow(p,q,ink,failed) : '';
    return mark(e,'<g opacity="' + (muted ? '.36' : '.9') + '">' + path +
      circle(p,radius,failed ? 'white' : ink,'stroke="' + ink + '" stroke-width=".45"') +
      circle(p,2.25,'transparent','class="scout-hit"') + '</g>');
  }
  function renderCells(rows) {
    for (const e of rows) {
      const x = Math.min(9,Math.floor(e.p[0]/12));
      const y = Math.min(7,Math.floor(e.p[1]/10));
      const key = x + ':' + y;
      if (!regionRows.has(key)) regionRows.set(key,[]);
      regionRows.get(key).push(e);
    }
    return [...regionRows].map(([key,cell]) => {
      const [x,y] = key.split(':').map(Number);
      const label = 'Zone ' + (x+1) + ', ' + (y+1) + ' · ' + cell.length + ' events';
      return '<g class="scout-mark scout-zone" data-region="' + key + '" tabindex="0" role="button" aria-pressed="' +
        (region === key) + '" aria-label="' + label + '"><title>' + label + '</title><rect x="' + x*12 + '" y="' + y*10 +
        '" width="12" height="10" stroke="#226b57" stroke-width=".23" fill="#127657" fill-opacity="' +
        (.16 + .64 * Math.min(cell.length,10)/10) + '"/><text x="' + (x*12+6) + '" y="' + (y*10+6.2) +
        '" font-size="2.75" text-anchor="middle" fill="' + (cell.length > 7 ? '#fff' : '#16382c') + '">' +
        cell.length + '</text></g>';
    }).join('');
  }
  function renderConnections(rows) {
    for (const e of rows) {
      const key = e.team + ':' + e.pid + ':' + e.rid;
      if (!regionRows.has(key)) regionRows.set(key,[]);
      regionRows.get(key).push(e);
    }
    const mean = (list,k) => [0,1].map(i => list.reduce((acc,e) => acc + e[k][i],0) / list.length);
    return [...regionRows].sort((a,b) => a[1].length - b[1].length).map(([key,pair]) => {
      const p = mean(pair,'p'), q = mean(pair,'q'), e = pair[0], ink = color(e);
      const title = name(e.pid) + ' → ' + name(e.rid) + ' · ' + pair.length + ' passes';
      return '<g class="scout-mark" data-region="' + esc(key) + '" tabindex="0" role="button" aria-label="' +
        esc(title) + '" aria-pressed="' + (region === key) + '"><title>' + esc(title) + '</title>' +
        arrow(p,q,ink,false,.45 + Math.min(pair.length,12)*.09) + circle(p,1.4,ink) +
        circle(p,2.25,'transparent','class="scout-hit"') + '</g>';
    }).join('');
  }
  function renderFrame(e,perspective = '') {
    const toPoint = p => transform(p,e.team,perspective);
    if (rec(D.frames,e.id)) {
      const [area,points] = D.frames[e.id];
      const polygon = [];
      for (let i = 0; i < area.length; i += 2) polygon.push(toPoint(area.slice(i,i+2)).join(','));
      return (polygon.length > 2 ? '<polygon points="' + polygon.join(' ') +
        '" fill="#fbfcf0" fill-opacity=".55" stroke="#346d55" stroke-width=".45" stroke-dasharray="1.3 .8"/>' : '') +
        points.map(([x,y,team,actor,keeper]) => circle(toPoint([x,y]),actor ? 1.55 : 1.14,
          colors[team ? D.teams.indexOf(e.team) : 1-D.teams.indexOf(e.team)],
          'stroke="' + (keeper ? '#142d28' : 'white') + '" stroke-width="' + (keeper ? '.62' : '.31') + '"')).join('');
    }
    return (rec(D.shotFrames,e.id) || []).map(p => circle(toPoint(p.location),1.25,
      colors[p.teammate ? D.teams.indexOf(e.team) : 1-D.teams.indexOf(e.team)],
      'stroke="' + (p.position?.name === 'Goalkeeper' ? '#142d28' : 'white') + '" stroke-width=".4"')).join('');
  }
  function fitCamera() {
    const target = root.querySelector('[data-scout-svg]');
    if (!target) return;
    const extent = isGoal ? [-4,-4,128,72] : [-4,-5,128,90];
    const [x,y,w,h] = extent;
    const width = w / camera.zoom, height = h / camera.zoom;
    camera.x = Math.max(-(w-width)/2,Math.min((w-width)/2,camera.x));
    camera.y = Math.max(-(h-height)/2,Math.min((h-height)/2,camera.y));
    target.setAttribute('viewBox',[x+(w-width)/2+camera.x,y+(h-height)/2+camera.y,width,height].join(' '));
    for (const b of root.querySelectorAll('[data-camera]')) {
      b.disabled = b.dataset.camera === 'in' ? camera.zoom >= 3 : camera.zoom <= 1;
    }
  }
  function renderPossessionTime(rows) {
    const halves = periods.map(([number, label]) => {
      const h = Number(number);
      const sample = rows.filter(e => e.half === h);
      const period = D.events.filter(e => e.half === h);
      const elapsed = e => e.timestamp.split(':').reduce((s,n) => s * 60 + Number(n),0);
      const duration = Math.max(...period.map(elapsed),1);
      return '<div><strong>' + label + '</strong><div class="scout-time-axis">' +
        sample.map(e => '<i aria-hidden="true" style="left:' + (100 * elapsed(e)/duration) +
          '%;background:' + color(e) + '"></i>').join('') + '</div><small>0:00 → ' + fmt(duration/60,1) +
          ' elapsed min · ' + sample.length + ' actions</small></div>';
    }).join('');
    return '<div class="scout-time-track">' + halves + '</div>';
  }
  function describeFrame(e) {
    return rec(D.frames,e.id) ?
      'StatsBomb 360 · dashed outline shows recorded visible area. Dark rims identify keepers. Players outside the visible area are unobserved.' :
      'Shot freeze frame · tagged player locations at the shot. This record has no visible-area polygon.';
  }
  function renderPlot() {
    const layer = layers();
    const zoneMode = ['Action-location heatmap','Pass origin zones'].includes(layer) ||
      filter('density').checked && !filter('density').disabled;
    let layerNote = D.maps[layer];
    let graphic = '';
    regionRows = new Map();
    isGoal = !possession && !frameEvent && layer === 'Goalmouth';
    let plotted = matches.filter(e => isGoal ? endpoint(e) || filter('contact').checked && e.q?.length === 3 : layer === 'Passing connections' ? e.p && e.q :
      layer === 'Possession time' ? Boolean(e.timestamp) : Boolean(e.p));
    const sequencing = possession?.[position];
    const frameSelected = frameEvent || (layer === 'Freeze frames' ? (matches.includes(selected) ? selected : matches[0]) : null);
    if (possession) {
      const context = possession[0].pt;
      const sequenceRows = possession.filter(e => e.p);
      graphic = pitch + (frameEvent ? renderFrame(frameEvent,context) : '') +
        sequenceRows.filter(e => e !== sequencing).map(e => pitchMark(e,context,true)).join('') +
        (sequencing ? pitchMark(sequencing,context) : '');
      layerNote = 'Possession team attacks right. Opponent events and frames rotate into that perspective. ' +
        'Faded marks provide context; the selected action is emphasized.' + (frameEvent ? ' ' + describeFrame(frameEvent) : '');
    } else if (layer === 'Possession time' && !frameSelected) {
      graphic = '';
      layerNote = 'Recorded possession-team action times by period. Multiple ticks can overlap. FIFA possession figures use a separate whole-match measure.';
    } else if (isGoal) {
      graphic = goal + plotted.map(e => {
        const p = [60+(e.q[1]-40)*5,50-e.q[2]*6];
        return mark(e,circle(p,1.5,endpoint(e) ? color(e) : 'white',
          'stroke="' + color(e) + '" stroke-width=".45"') + circle(p,3,'transparent','class="scout-hit"'));
      }).join('');
      layerNote = 'Solid marks show recorded endpoints at x ≥ 119.5. ' + (filter('contact').checked ?
        'Hollow marks show recorded y and height at contact before that threshold. They do not establish where a shot would cross the line.' :
        'Enable contact endpoints to see recorded height and width on saves made earlier.');
    } else if (frameSelected) {
      graphic = pitch + renderFrame(frameSelected) + pitchMark(frameSelected);
      layerNote = describeFrame(frameSelected);
    } else {
      graphic = pitch + (zoneMode ? renderCells(plotted) : layer === 'Passing connections' ?
        renderConnections(plotted) : plotted.filter(e => e !== selected).map(e => pitchMark(e)).join(''));
      if (selected && plotted.includes(selected)) graphic += pitchMark(selected);
      if (zoneMode) layerNote += ' · Fixed scale across teams and filters: 1 action to 10+, with actual counts printed on cells.';
      if (layer === 'Passing connections') layerNote += ' · Select a connection to list its passes.';
    }
    const pitchLabel = possession ? 'Possession P' + possession[0].pos : layer;
    const active = activePreset ? ' · ' + (presetNames[activePreset] || activePreset) : '';
    $('active-layer').textContent = pitchLabel + active;
    $('map-count').textContent = possession ? possession.filter(e => e.p).length + ' plotted / ' + possession.length + ' sequence actions' :
      (layer === 'Possession time' ? plotted.length + ' recorded action times' :
       (frameSelected ? '1 displayed frame · ' + (matches.includes(frameSelected) ? matches.length : matches.filter(frame).length) + ' matching events' :
        plotted.length + ' plotted / ' + matches.length + ' listed' + (plotted.length < matches.length ?
         ' · ' + (matches.length-plotted.length) + ' missing required coordinates' : '')));
    const labels = '<span class="scout-home">' + esc(D.teams[0]) + ' ●</span> · <span class="scout-away">' +
      esc(D.teams[1]) + ' ●</span>';
    $('map-legend').innerHTML = labels + ' <span>· ' + esc(layerNote) + '</span>' +
      (['Passes','Carries','Defensive actions','Action-location heatmap','Pass origin zones','Shots','Take-ons','Possession losses','Possession wins','Passing connections'].includes(layer) && !possession ?
        ' <span>Each team attacks right → in its own frame. Arrows point toward the endpoint; dashed paths mark unsuccessful passes.</span>' : '');
    const missing = !matches.length && !possession && !frameEvent;
    const noCoords = matches.length && !plotted.length && !possession && !frameEvent;
    $('pitch-display').innerHTML = (layer === 'Possession time' && !possession && !frameEvent ?
      renderPossessionTime(plotted) : svg(graphic, pitchLabel, isGoal ? '-4 -4 128 72' : '-4 -5 128 90')) +
      (missing || noCoords ? '<p class="scout-empty">' + (missing ?
       'No events match these filters. Clear a filter or choose a different layer.' :
       'No matching records have the coordinates this layer needs. Review them in the event list.') + '</p>' : '');
    $('pitch-display').classList.toggle('is-zoomed',camera.zoom > 1);
    if (layer === 'Possession time' && !possession && !frameEvent) {
      for (const b of root.querySelectorAll('[data-camera]')) b.disabled = true;
    } else fitCamera();
  }

  function eventButton(e, prefix = '') {
    const description = e.p ? '' : ' · No pitch coordinates';
    return '<button class="scout-event-row" type="button" data-pick="' + e.id + '" aria-pressed="' +
      (selected?.id === e.id) + '"><span>' + esc(prefix + clock(e)) + '</span><span><strong>' +
      esc(name(e.pid) === '—' ? e.team : name(e.pid)) + '</strong><small>' + esc(e.team + description) +
      '</small></span><span>' + esc(e.kind) + '<small>' + esc(outcome(e)) + '</small></span></button>';
  }
  function renderList() {
    if (region && !regionRows.has(region)) region = null;
    visibleList = region ? regionRows.get(region) : matches;
    page = Math.max(0,Math.min(page,Math.ceil(visibleList.length / size)-1));
    $('event-list-title').textContent = region ? 'Events in selected region · ' + visibleList.length : 'Events in this layer';
    $('clear-zone').hidden = !region;
    const pageRows = visibleList.slice(page*size,page*size+size);
    $('event-list').innerHTML = pageRows.length ? pageRows.map(e => eventButton(e)).join('') :
      '<p>No events in this selection.</p>';
    $('list-count').textContent = pageRows.length ? (page * size + 1) + '–' +
      (page * size + pageRows.length) + ' of ' + visibleList.length : '0 events';
    $('prev-page').disabled = page === 0;
    $('next-page').disabled = (page+1)*size >= visibleList.length;
    $('export-events').disabled = !visibleList.length;
  }
  function renderDetail() {
    const e = frameEvent || selected || (layers() === 'Freeze frames' && !possession ? matches[0] : null);
    if (!e) {
      $('event-detail').innerHTML = '<h3>Event review</h3><p>Pin a pitch mark or select a row to inspect the evidence.</p>';
      return;
    }
    const rows = [['Clock',clock(e) + ' (' + e.timestamp + ' period clock)'],['Team',e.team],['Player',name(e.pid)],
      ['Action',[e.kind,e.sub].filter(Boolean).join(' · ')],['Outcome',outcome(e)],['Phase',e.phase],
      ['Score before',e.score?.join('–')],['Recipient',e.rid ? name(e.rid) : null],['Shot xG',e.xg == null ? null : fmt(e.xg,3)],
      ['Origin',e.p?.join(', ') || 'No coordinates'],['Endpoint',e.q?.join(', ')],
      ['Pressure',e.tags.includes('under_pressure') ? 'Tagged under pressure' : null]];
    const identifier = eventHash(e);
    $('event-detail').innerHTML = '<h3>Event review</h3><dl>' + rows.filter(([,v]) => v != null).map(([k,v]) =>
      '<dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd>').join('') + '</dl>' +
      (!matches.includes(e) && !possession ? '<p class="scout-note">Pinned event is outside the active filters.</p>' : '') +
      '<div class="scout-event-links"><button type="button" data-open-pos="' + e.id + '">Open possession P' + e.pos + '</button>' +
      (frame(e) ? '<button type="button" data-frame-event="' + e.id + '">' +
       (frameEvent ? 'Hide freeze frame' : 'Show recorded freeze frame') + '</button>' : '') +
      '<a href="' + identifier + '">Direct event link</a>' +
      (e.link && events.has(e.link) ? '<a href="' + eventHash(events.get(e.link)) + '">Linked ' + (e.kind.startsWith('Own Goal') ? 'own-goal record' : shot(e) ? 'assisting pass' : 'shot') + '</a>' : '') +
      '</div>';
  }
  function renderSequence() {
    $('sequence').hidden = !possession;
    if (!possession) return;
    const start = possession[0];
    $('sequence-title').textContent = start.pt + ' · possession P' + start.pos + ' · H' + start.half;
    $('sequence-step').innerHTML = 'Action ' + (position+1) + ' of ' + possession.length +
      ' · <a href="' + possessionHash(start) + '">Direct possession link</a>';
    $('sequence-events').innerHTML = possession.map((e,i) => eventButton(e,(i+1) + ' · ')).join('');
    $('prev-action').disabled = position === 0;
    $('next-action').disabled = position >= possession.length-1;
    const play = $('play-action');
    play.disabled = possession.length < 2;
    play.textContent = timer ? 'Pause' : 'Play';
    play.setAttribute('aria-pressed',Boolean(timer));
  }
  function render() {
    const layer = layers(), candidate = getCandidates(layer);
    syncFilterOptions();
    matches = filtered(candidate);
    const rosterName = roster(read('player'))?.name;
    $('active-filters').textContent = 'Active · ' + [read('team'),rosterName,read('half') && 'Half ' + read('half'),
      (read('from') || read('through')) && (read('from') || '0') + '–' + (read('through') || 'end') + ' min',
      read('action'),read('outcome'),read('phase'),D.fixture && read('state').replace(/^score:/,'Score '),read('pressure') && filter('pressure').selectedOptions[0].textContent,
      activePreset && (presetNames[activePreset] || activePreset)].filter(Boolean).join(' · ');
    renderPlot();
    renderList();
    renderDetail();
    renderSequence();
  }
  function reset() {
    pause();
    possession = null;
    selected = null;
    frameEvent = null;
    region = null;
    page = 0;
    activePreset = '';
    set('team','Both teams');
    syncPlayers('');
    for (const k of ['half','from','through','phase','action','outcome','pressure']) set(k,'');
    if (D.fixture) set('state','');
    for (const k of ['density','faced','contact']) filter(k).checked = false;
    camera = {zoom:1,x:0,y:0};
    if (location.hash.startsWith('#scout-event-') || location.hash.startsWith('#scout-pos-')) {
      history.replaceState(null,'','#scout-maps');
    }
    $('preview').textContent = 'Select a mark or an event below.';
    render();
  }
  function openLayer(value,player,faced) {
    const [layer,preset = ''] = value.split('|');
    if (!Object.hasOwn(byLayer,layer)) return;
    pause();
    $('layer').value = layer;
    activePreset = preset;
    if (preset) {
      set('outcome','');
      set('action','');
    }
    region = null;
    frameEvent = null;
    possession = null;
    page = 0;
    if (player) {
      set('team',player.team);
      syncPlayers(String(player.id));
    }
    filter('faced').checked = Boolean(faced);
    render();
  }
  function select(e, focusTarget = '', setUrl = false) {
    if (!e) return;
    selected = e;
    frameEvent = null;
    if (possession?.includes(e)) position = possession.indexOf(e);
    const mainList = region ? regionRows.get(region) : matches;
    const index = mainList?.indexOf(e) ?? -1;
    if (index >= 0) page = Math.floor(index/size);
    if (setUrl) history.replaceState(null,'',eventHash(e));
    $('preview').textContent = eventTitle(e);
    render();
    if (focusTarget) root.querySelector(focusTarget)?.focus({preventScroll:true});
    const eventRow = $('event-list').querySelector('[data-pick="' + e.id + '"]');
    if (eventRow) {
      const box = $('event-list');
      if (eventRow.offsetTop < box.scrollTop || eventRow.offsetTop + eventRow.offsetHeight > box.scrollTop + box.clientHeight) {
        box.scrollTop = eventRow.offsetTop;
      }
    }
  }
  function openPossession(sequence, e, updateHash = true) {
    if (!sequence?.length) return;
    pause();
    possession = sequence;
    position = Math.max(0,sequence.indexOf(e));
    selected = sequence[position];
    frameEvent = null;
    camera = {zoom:1,x:0,y:0};
    if (updateHash) history.replaceState(null,'',possessionHash(sequence[0]));
    render();
  }
  function pause() {
    clearInterval(timer);
    timer = null;
    if (!$('sequence').hidden) {
      $('play-action').textContent = 'Play';
      $('play-action').setAttribute('aria-pressed','false');
    }
  }
  function step(amount) {
    if (!possession) return;
    position = Math.max(0,Math.min(possession.length-1,position+amount));
    if (position === possession.length-1) pause();
    select(possession[position]);
    const row = $('sequence-events').querySelector('[aria-pressed="true"]');
    if (row) $('sequence-events').scrollTop = row.offsetTop;
  }
  function fromHash(id) {
    if (id.startsWith('scout-event-')) {
      const e = events.get(id.slice('scout-event-'.length));
      if (!e) return;
      if (possession && !possession.includes(e)) {
        pause();
        possession = null;
      }
      if (!possession && !byLayer[layers()](e)) {
        activePreset = '';
        region = null;
        frameEvent = null;
        camera = {zoom:1,x:0,y:0};
        $('layer').value = shot(e) ? 'Shots' : e.kind === 'Pass' ? 'Passes' : e.kind === 'Carry' ? 'Carries' :
          e.card ? 'Match events' : defense.has(e.kind) ? 'Defensive actions' : onBall.has(e.kind) ? 'Action-location heatmap' : 'All events';
      }
      render();
      select(e);
    } else if (id.startsWith('scout-pos-')) {
      const sequence = chains.get(id.slice('scout-pos-'.length));
      if (sequence) openPossession(sequence,sequence.find(e => e.p && e.team === e.pt) || sequence[0],false);
    }
  }

  function openEvidence(id) {
    if (id.startsWith('pos-')) {
      const key = id.slice(4);
      let sequence = chains.get(key);
      if (!sequence) {
        const candidates = [...chains.values()].filter(rows => rows[0].pt + '-' + rows[0].pos === key);
        sequence = candidates.find(rows => rows.some(e => e.p && e.team === e.pt)) || candidates[0];
      }
      if (sequence) {
        openPossession(sequence, sequence.find(e => shot(e) && e.team === e.pt) ||
          sequence.find(e => e.p && e.team === e.pt), false);
      }
      return;
    }
    const showFrame = id.startsWith('frame-');
    const uid = id.slice(6);
    const e = events.get(uid);
    if (!e) return;
    fromHash('scout-event-' + uid);
    if (showFrame && frame(e)) {
      frameEvent = e;
      render();
    }
  }

  root.addEventListener('change', e => {
    if (!e.target.closest('.scout-controls')) return;
    if (e.target === filter('team')) syncPlayers();
    if (e.target === $('layer')) {
      frameEvent = null;
      activePreset = '';
      camera = {zoom:1,x:0,y:0};
    }
    if (e.target === filter('outcome')) activePreset = '';
    region = null;
    page = 0;
    render();
  });
  function selectClickable(node, focus) {
    if (node.dataset.region) {
      region = region === node.dataset.region ? null : node.dataset.region;
      page = 0;
      render();
      if (focus) [...root.querySelectorAll('[data-region]')].find(n => n.dataset.region === node.dataset.region)?.focus();
    } else {
      const id = node.dataset.mark || node.dataset.pick;
      const prefix = node.closest('#scout-sequence-events') ? '#scout-sequence-events ' : '';
      select(events.get(id),focus ? prefix + '[data-' + (node.dataset.mark ? 'mark' : 'pick') + '="' + id + '"]' : '',!possession);
    }
  }
  root.addEventListener('click', e => {
    const node = e.target.closest('[data-mark],[data-region],[data-pick],[data-open-pos],[data-frame-event],[data-camera]');
    if (!node || pointer?.moved) return;
    if (node.dataset.openPos) {
      const item = events.get(node.dataset.openPos);
      openPossession(chains.get(chainId(item)),item);
      $('sequence').scrollIntoView({block:'nearest'});
      ($('next-action').disabled ? $('prev-action') : $('next-action')).focus({preventScroll:true});
    } else if (node.dataset.frameEvent) {
      frameEvent = frameEvent ? null : events.get(node.dataset.frameEvent);
      render();
      root.querySelector('[data-frame-event]')?.focus({preventScroll:true});
    } else if (node.dataset.camera) {
      const action = node.dataset.camera;
      if (action === 'reset') camera = {zoom:1,x:0,y:0};
      if (action === 'in') camera.zoom = Math.min(3,camera.zoom*1.35);
      if (action === 'out') camera.zoom = Math.max(1,camera.zoom/1.35);
      if (action === 'left') camera.x -= 8;
      if (action === 'right') camera.x += 8;
      if (action === 'up') camera.y -= 5;
      if (action === 'down') camera.y += 5;
      fitCamera();
    } else selectClickable(node,e.detail === 0);
  });
  root.addEventListener('keydown', e => {
    const node = e.target.closest('[data-mark],[data-region]');
    if (node && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      selectClickable(node,true);
    }
  });
  function preview(e) {
    const node = e.target.closest('[data-mark],[data-region]');
    if (node) $('preview').textContent = node.getAttribute('aria-label');
  }
  root.addEventListener('pointerover',preview);
  root.addEventListener('focusin',preview);
  const plot = $('pitch-display');
  plot.addEventListener('pointerdown', e => {
    if (camera.zoom <= 1 || e.pointerType !== 'mouse' || e.button !== 0) return;
    pointer = {x:e.clientX,y:e.clientY,cx:camera.x,cy:camera.y,moved:false};
  });
  plot.addEventListener('pointermove', e => {
    if (!pointer || !e.buttons) return;
    const dx = e.clientX-pointer.x, dy = e.clientY-pointer.y;
    if (!pointer.moved && Math.hypot(dx,dy) < 4) return;
    pointer.moved = true;
    const scale = 128 / (plot.getBoundingClientRect().width * camera.zoom);
    camera.x = pointer.cx - dx*scale;
    camera.y = pointer.cy - dy*scale;
    fitCamera();
  });
  plot.addEventListener('pointerup', () => setTimeout(() => {pointer = null;},0));
  plot.addEventListener('pointerleave', () => {pointer = null;});
  $('map-reset').onclick = reset;
  $('clear-zone').onclick = () => {region = null; page = 0; render();};
  $('prev-page').onclick = () => {page--; renderList();};
  $('next-page').onclick = () => {page++; renderList();};
  $('prev-action').onclick = () => {pause(); step(-1);};
  $('next-action').onclick = () => {pause(); step(1);};
  $('close-sequence').onclick = () => {
    pause();
    possession = null;
    frameEvent = null;
    history.replaceState(null,'','#scout-maps');
    render();
    $('layer').focus({preventScroll:true});
  };
  $('play-action').onclick = () => {
    if (timer) {
      pause();
      return;
    }
    if (position >= possession.length-1) position = -1;
    timer = setInterval(() => step(1),850);
    step(1);
  };
  $('export-events').onclick = () => {
    const labels = ['id','half','clock','team','player','kind','outcome','possession','origin','endpoint','recipient','xG'];
    const cols = e => [e.id,e.half,e.clock,e.team,name(e.pid),e.kind,outcome(e),e.pos,e.p,e.q,e.rid ? name(e.rid) : '',e.xg];
    const csv = [labels,...visibleList.map(cols)].map(row => row.map(cell =>
      '"' + String(cell ?? '').replaceAll('"','""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
    Object.assign(document.createElement('a'),{href:url,download:'scouting-' + D.match + '-events.csv'}).click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  syncPlayers();
  return {render,pause,openLayer,fromHash,openEvidence};
};
