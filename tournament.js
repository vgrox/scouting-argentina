'use strict';

(() => {
  const data = window.compareData;
  const M = window.comparisonModel;
  const fixtures = data.order.map(id => M.prepare(data.fixtures[id]));
  const evidence = window.comparisonEvidence;
  const $ = id => document.getElementById(id);
  const form = $('tournament-controls');
  const content = $('tournament-content');
  const tabLinks = [...$('tournament-tabs').querySelectorAll('a')];
  const names = new Map(fixtures.flatMap(m => m.players.filter(p => p.team === M.home).map(p => [p.id, p.name])));
  const defaults = {stage:'all', opponent:'all', period:'full', phase:'all', state:'all', player:'all'};
  const laneNames = ['Left', 'Central', 'Right'];
  const states = ['Level','Ahead','Behind'];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const fmt = (n, d = 1) => n == null ? 'N/A' : n.toLocaleString('en-GB',{maximumFractionDigits:d});
  const sum = (rows, f) => rows.reduce((n, row) => n + f(row), 0);
  const option = (v, label) => `<option value="${esc(v)}">${esc(label)}</option>`;
  const group = m => m.stage.startsWith('Group');
  const playerName = id => names.get(Number(id)) || String(id);
  const scopeLink = (s, title) => `<a href="${s.match.route}">${esc(title || s.match.opponent)}</a>`;
  const matchLink = m => `<a href="${m.route}">${esc(m.opponent)}</a>`;
  let scope, selected, samples, eligible, pooled, players, minutes;
  let ledgerQuery = '', ledgerTeam = 'all', rankBy = 'minutes', minMinutes = 180, contributionMode = 'count';

  $('tournament-fixtures').insertAdjacentHTML('afterbegin',fixtures.map(m => `<a href="${m.route}">Argentina vs ${esc(m.opponent)}</a>`).join(''));
  form.elements.opponent.insertAdjacentHTML('beforeend',fixtures.map(m => option(m.id,m.opponent)).join(''));
  form.elements.player.insertAdjacentHTML('beforeend',[...names.entries()].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,n])=>option(id,n)).join(''));

  function table(caption, headers, rows, cls = '') {
    return `<div class="table-wrap ${cls}"><table><caption>${esc(caption)}</caption><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.length ? rows.map(([heading,...cells])=>`<tr><th scope="row">${heading}</th>${cells.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('') :
        `<tr><td colspan="${headers.length}">No eligible records in this scope.</td></tr>`}</tbody></table></div>`;
  }
  const panel = (title,note,body) => `<section class="scout-panel"><div class="scout-section-header"><div><h2>${title}</h2><p>${note}</p></div></div>${body}</section>`;
  const showDetails = (title,body) => `<details><summary>${title}</summary>${body}</details>`;
  const per90 = (n,t = minutes) => t > 0 && scope.phase === 'all' ? n * 90 / t : null;
  const metric = (label, side = 'Argentina') => pooled.find(m=>m.label===label && m.side===side);
  const val = (label, side) => metric(label,side)?.n ?? null;
  const outcome = m => !m || !m.parts.length ? 'Not available' : fmt(metricValue(m), ['xG','xG/shot'].includes(m.unit)?3:1) + (m.unit==='%' && m.d ? '%' : '');
  const raw = m => m.parts.length ? fmt(m.n,3) + (m.d == null ? '' : ' / '+fmt(m.d,3)) : '—';
  const countStr = (n, t) => `${fmt(n,0)}<small>${fmt(per90(n,t),2)} / 90</small>`;
  const withCoverage = m => `${outcome(m)}<small>${m ? raw(m) : '—'}</small>`;

  function eligibleSample(s) {
    return s.periods.length && (s.clock.minutes > 0 || s.rows.length > 0);
  }

  function extraMetrics(s) {
    const result = [];
    for (const side of [M.home,s.match.opponent]) {
      const {own,shots,f3,box} = s.teamData[side];
      const add = (section,label,n,d,unit,definition) => result.push({section,label,n,d,unit,definition,team:side});
      const passes = own.filter(M.pass);
      const penalties = shots.filter(e=>e.sub==='Penalty');
      const np = shots.filter(e=>e.sub!=='Penalty');
      const shotGoals = shots.filter(e=>e.out==='Goal').length;
      const goalCount = shotGoals + own.filter(e=>e.kind==='Own Goal For').length;
      add('Overview','Goals including own goals',goalCount,null,'count','Shot goals plus credited Own Goal For events, excluding shootouts.');
      add('Attack','Pass completion',passes.filter(e=>e.ok).length,passes.length,'%','Completed StatsBomb passes divided by all pass attempts.');
      add('Attack','In-match penalty xG',M.xg(penalties),penalties.length,'xG','Sum of pre-shot xG from in-match penalty attempts.');
      add('Attack','Non-penalty shot goals',np.filter(e=>e.out==='Goal').length,null,'count','Non-penalty Shot events with outcome Goal.');
      add('Attack','Shots per 100 possessions',shots.length,s.starts.filter(c=>c.start.team===side).length,'per 100',
        'Shot events divided by scoped possession openings × 100. Shot and opening filters use their own score and phase anchors.');
      add('Attack','Non-penalty xG per shot',M.xg(np),np.length,'xG/shot','Non-penalty pre-shot xG divided by non-penalty attempts.');
      const firstBox = new Map();
      for (const e of box) {
        const chain = s.match.byChain.get(e.id);
        if (chain && !firstBox.has(chain)) firstBox.set(chain,e);
      }
      for (const [i,lane] of laneNames.entries()) {
        const entries = [...firstBox.entries()].filter(([,e])=>M.lane(e.q)===i);
        const follow = entries.flatMap(([chain,entry])=>shots.filter(e=>s.match.byChain.get(e.id)===chain && e.index>entry.index));
        add('Attack','Box-entry follow-up xG · '+lane,M.xg(follow),follow.length,'xG',
          'Pre-shot xG after the first scoped controlled box entry in the possession, grouped by its destination lane. Unique linked same-possession shots.');
        add('Attack','Box possessions by first entry lane · '+lane,entries.length,null,'count',
          'Unique controlled-entry possessions classified by destination lane of the first scoped box entry.');
        for (const [name,list] of [['Final-third',f3],['Box',box]]) {
          const actions = list.filter(e=>M.lane(e.q)===i);
          add('Attack',name+' entries · '+lane,actions.length,null,'count','Controlled entry by destination width third.');
        }
      }
      for (const phase of ['Open play','Restart origin','Penalty']) {
        const attempts = shots.filter(e=>e.phase===phase);
        add('Attack',phase+' shots',attempts.length,null,'count','Unique StatsBomb shots classified by the shared event phase.');
      }
      const starts = s.starts.filter(c=>c.start.team===side);
      for (const [label,min,max] of [['Defensive third',0,40],['Middle third',40,80],['Final third',80,121]]) {
        const origins = starts.filter(c=>c.start.p[0]>=min && c.start.p[0]<max);
        add('Defending','Non-restart openings · '+label,origins.filter(c=>!(M.pass(c.start)&&data.restarts.includes(c.start.sub)) &&
          !(M.shot(c.start)&&['Corner','Free Kick','Throw-in','Penalty'].includes(c.start.sub))).length,
          null,'count','Located non-restart possession openings by longitudinal third. Includes first qualifying pass, carry, shot or recovery.');
      }
    }
    return result;
  }

  function pool() {
    const rows = new Map();
    for (const s of samples) {
      for (const m of [...s.metrics,...extraMetrics(s)]) {
        const side = m.team === M.home ? M.home : 'Opponents';
        const key = [side,m.section,m.label].join('|');
        if (!rows.has(key)) rows.set(key,{...m,side,parts:[],n:0,d:m.d==null?null:0,mins:0,periods:0});
        if (!eligibleSample(s)) continue;
        const p = rows.get(key);
        p.parts.push({s,m});
        p.n += m.n;
        if (m.d != null) p.d += m.d;
        p.mins += s.clock.minutes;
        p.periods += s.periods.length;
      }
    }
    return [...rows.values()];
  }

  function result(s) {
    return s.match.score.join('–');
  }

  function evidenceEvent(m,key) {
    return typeof key === 'string' ? m.byId.get(key) : m.chains.find(c=>c.start.team===key[0] && c.start.pos===key[1])?.start;
  }
  function review(m,key,text) {
    const e = evidenceEvent(m,key);
    if (!e) return 'Sequence unavailable';
    const caption = m.official[e.id] ? `${m.official[e.id]} · event ${e.clock}` : `event ${e.clock}`;
    return `<a href="${M.eventLink(m,e)}">${esc(text || m.opponent)} · P${e.pos} · period ${e.half} · ${esc(caption)}</a>
      ${m.byChain.has(e.id) ? ` · <a href="${esc(M.possessionLink(m,e))}">Possession</a>` : ''}`;
  }
  function caseStudies(kind) {
    const rows = selected.flatMap(m=>evidence[m.id].samples.filter(([topic])=>topic===kind).map(([,key,note])=>
      `<li>${esc(note)} ${review(m,key)}</li>`));
    return rows.length ? `<ul class="tournament-evidence">${rows.join('')}</ul>` : '<p>No curated example for the selected fixtures in this section.</p>';
  }

  function comparisonRows(sections) {
    const rows = pooled.filter(m=>m.side===M.home && sections.includes(m.section));
    return rows.map(m=>[esc(m.label),withCoverage(m),withCoverage(metric(m.label,'Opponents')),
      m.parts.length+' fixtures']);
  }

  function overview() {
    const figures = [['Goals', 'Goals including own goals'],['Shots','Shots'],['Pre-shot xG','Total xG'],
      ['Non-penalty xG','Non-penalty xG'],['Controlled box entries','Controlled box entries'],
      ['Field tilt','Field tilt']];
    const kpis = figures.map(([title,label])=>{
      const a = metric(label), b = metric(label,'Opponents');
      return `<article class="compare-card"><h3>${title}</h3><p><strong>${outcome(a)} / ${outcome(b)}</strong></p>
      <p class="scout-note">${a && a.unit!=='%' && a.parts.length && scope.phase==='all' ?
        fmt(per90(a.n),2)+' / '+fmt(per90(b.n),2)+' per 90' : a?.parts.length ? 'Argentina / opponents' : 'No eligible sample'}</p></article>`;
    }).join('');
    return panel('Tournament verdict','Reviewed across all seven matches · independent of filters',
      `<p>Argentina repeatedly turned wide access into a central finish. The right led final-third entry volume in six fixtures and accounted for 185 of 399 entries. A left-sided runner still finished a move started on the right in the final. Argentina produced a later shot in 56 of 104 box-entry possessions. Protecting the first delivery alone left opponents exposed to cutbacks and repeat attacks. Argentina’s own lead protection was vulnerable when the next action came quickly after a foul, turnover or clearance.</p>
      <ul class="tournament-evidence">
      <li>Wide to central was repeatable. ${review(fixtures[2],'7a106f3b-d45b-4e5a-b272-eab6712a7aa9','Molina to Mac Allister')} · ${review(fixtures[6],'ef86f4d9-7acd-4ed0-a5ec-9129079e8fbe','Mac Allister across to Di María')}</li>
      <li>Volume alone had a limit. Argentina recorded 10 offsides against Saudi Arabia, while Mexico held Argentina to five shots. Argentina still broke through from outside the box against Mexico. ${review(fixtures[1],'70e7f361-0036-4d20-a401-2e4afbd31e5a','Messi’s breakthrough')}</li>
      <li>Two leads of 2–0 became 2–2 in regulation, through different sequences. ${review(fixtures[4],'1a46edaa-ca09-435a-b841-aa201d1f0e14','Dutch short free kick')} · ${review(fixtures[6],'03fb2918-e1e7-4ec8-89ff-7bc5531e853d','French regain and equalizer')}</li>
      </ul>`) +
      panel('Team output','Argentina / opponents · selected scope · StatsBomb',`<div class="tournament-kpis">${kpis}</div>` +
        table('Tournament fixtures in order · official score and scoped contribution',
          ['Opponent','Date and stage','Official score','Shootout','Scope periods','Elapsed min','Goals','Shots','xG'],
          samples.map(s=>[scopeLink(s),esc(s.match.date+' · '+s.match.stage),result(s),s.match.shootout?.join('–') ?? '—',
            s.periods.join(', ') || '—',s.periods.length?fmt(s.clock.minutes):'—',
            eligibleSample(s)?[M.home,s.match.opponent].map(t=>s.rows.filter(e=>e.team===t && (e.kind==='Own Goal For'||M.shot(e)&&e.out==='Goal')).length).join('–'):'—',
            eligibleSample(s)?Object.values(s.teamData).map(t=>t.shots.length).join(' / '):'—',
            eligibleSample(s)?Object.values(s.teamData).map(t=>fmt(M.xg(t.shots),3)).join(' / '):'—'])) +
        contribution() + table('Team totals and pooled ratios',['Metric','Argentina','Opponents','Fixtures'],comparisonRows(['Overview'])));
  }

  function contribution() {
    const parts = eligible.map(s=>{
      const xg = M.xg(s.teamData[M.home].shots);
      return [s.match.opponent,contributionMode==='rate'?per90(xg,s.clock.minutes):xg];
    });
    return `<div class="scout-controls"><label>Fixture xG contribution<select id="contribution-mode">
      <option value="count"${contributionMode==='count'?' selected':''}>Raw xG</option><option value="rate"${contributionMode==='rate'?' selected':''}>xG per 90 elapsed minutes</option></select></label></div>` +
      bars(parts, contributionMode==='rate'?'Argentina pre-shot xG per 90':'Argentina pre-shot xG by fixture',3);
  }

  function bars(rows,title,precision=0) {
    if (!rows.length) return '<p>No eligible records in this scope.</p>';
    const max = Math.max(0.01,...rows.map(([,n])=>n??0));
    return `<figure><figcaption>${esc(title)}</figcaption><div class="tournament-chart">${rows.map(([label,n])=>
      `<div class="compare-bar-row"><span>${esc(label)}</span><span class="compare-bar-track" aria-hidden="true"><i class="compare-bar" style="--width:${100*(n??0)/max}%"></i></span>
      <span>${fmt(n,precision)}</span></div>`).join('')}</div></figure>`;
  }

  function maps() {
    const teamShots = eligible.flatMap(s=>Object.entries(s.teamData).flatMap(([team,t])=>t.shots.map(e=>({m:s.match,team,e}))));
    const marks = teamShots.map(({m,team,e})=>{
      if (!e.p) return '';
      const color = team===M.home ? '#155e92' : '#a33845';
      const p = e.p;
      const label = `${m.opponent} · ${team} · ${e.clock} · ${e.out} · ${fmt(e.xg,3)} xG`;
      return `<a href="${M.eventLink(m,e)}" aria-label="${esc(label)}"><title>${esc(label)}</title>
        ${e.q?`<path d="M${p[0]} ${p[1]}L${e.q[0]} ${e.q[1]}" stroke="${color}" stroke-width=".25" opacity=".35"/>`:''}
        <circle cx="${p[0]}" cy="${p[1]}" r="${1+2.7*Math.sqrt(e.xg)}" fill="${color}" fill-opacity=".65" stroke="white" stroke-width=".25"/></a>`;
    }).join('');
    const cells = new Map();
    for (const s of eligible) for (const e of s.teamData[M.home].own) {
      if (!e.p || !data.onBall.includes(e.kind)) continue;
      const key = [Math.min(11,Math.floor(e.p[0]/10)),Math.min(7,Math.floor(e.p[1]/10))].join(',');
      cells.set(key,(cells.get(key)||0)+1);
    }
    const max = Math.max(1,...cells.values());
    const density = [...cells].map(([key,n])=>{
      const [x,y] = key.split(',').map(Number);
      return `<rect x="${x*10}" y="${y*10}" width="10" height="10" fill="#155e92" fill-opacity="${n/max*.75}">
        <title>x ${x*10}–${x*10+10}, y ${y*10}–${y*10+10} · ${n} actions</title></rect>`;
    }).join('');
    const pitch = (mark,label)=>`<svg class="tournament-map" viewBox="-4 -4 128 88" role="group" aria-label="${label}">${window.comparePitch}${mark}</svg>`;
    return `<div class="compare-grid"><figure class="compare-card"><h3>Shot map</h3>${pitch(marks,'Shot map')}
      <figcaption class="scout-note">${teamShots.length} shots. Blue Argentina · red opponents. Marker size reflects pre-shot xG. Select a shot to review it. Both teams attack left to right in their own event coordinates.</figcaption></figure>
      <figure class="compare-card"><h3>Argentina action counts</h3>${pitch(density,'Argentina on-ball action counts')}
      <figcaption class="scout-note">10 × 10 grid cells. Darkest cell contains ${cells.size?max:0} actions. Counts describe event locations.</figcaption></figure></div>`;
  }

  function fifa() {
    const routes = ['through','around','over'];
    const included = selected.filter(m=>routes.every(r=>m.fifa['line-method-'+r] != null));
    const rows = selected.map(m=>[matchLink(m),...(m.fifa.possession||[]).slice(0,2).map(n=>fmt(n)+'%'),
      ...routes.map(r=>m.fifa['line-method-'+r]?.[0] ?? 'Not available'),`<a href="${m.report}">FIFA match report</a>`]);
    return table('FIFA published full-match figures · selected fixtures',
      ['Fixture','ARG possession','OPP possession','Through','Around','Over','Source'],rows) +
      `<p class="scout-note">Argentina completed line-break route counts pooled across ${included.length}/${selected.length} selected fixtures with all three categories.
      ${included.length ? routes.map(r=>esc(r)+' '+sum(included,m=>m.fifa['line-method-'+r][0])).join(' · ') : 'Route totals unavailable.'}
      Possession percentages are reported fixture by fixture. FIFA figures retain whole-match coverage.</p>`;
  }

  function attack() {
    const rows = eligible.map(s=>{
      const {f3,box,shots} = s.teamData[M.home];
      return [scopeLink(s),...laneNames.map((_,i)=>f3.filter(e=>M.lane(e.q)===i).length),box.length,
        fmt(M.xg(shots),3),s.metrics.find(m=>m.team===M.home&&m.label==='Offside releases').n];
    });
    return panel('Attack & Build-up','Argentina event routes, terrain and chance quality',
      `<div class="compare-grid"><div>${bars(laneNames.map(l=>[l,val('Final-third entries · '+l)]),'Final-third entries by destination lane')}</div>
      <div>${bars(laneNames.map(l=>[l,val('Box entries · '+l)]),'Box entries by destination lane')}</div></div>` +
      table('Fixture contributions',['Fixture','Left','Central','Right','Box entries','xG','Offsides'],rows) + maps() +
      table('Opportunity after the first controlled box entry',['Destination','Argentina entries','Argentina possessions','Argentina later xG'],
        laneNames.map(lane=>[lane,fmt(val('Box entries · '+lane)),fmt(val('Box possessions by first entry lane · '+lane)),
          withCoverage(metric('Box-entry follow-up xG · '+lane))])) +
      bars(['Open play','Restart origin','Penalty'].map(p=>[p,val(p+' shots')]),'Argentina shots by event phase') +
      table('Chance creation by event phase',['Phase','ARG shots','OPP shots','ARG xG','OPP xG'],[
        ['Open play','Open-play xG'],['Restart origin','Restart-origin xG'],['Penalty','In-match penalty xG']].map(([p,xg])=>
          [p,fmt(val(p+' shots')),fmt(val(p+' shots','Opponents')),outcome(metric(xg)),outcome(metric(xg,'Opponents'))])) +
      showDetails('Finishing and goalkeeper outcomes',finishing()) +
      showDetails('Full attacking metric breakdown',table('StatsBomb data',['Metric','Argentina','Opponents','Fixtures'],comparisonRows(['Attack']))) +
      '<h3>Through, around and over</h3>'+fifa()+'<h3>Reviewed legal releases and finishes</h3>'+caseStudies('Attack') +
      '<p class="scout-note">Flagged releases are counted by provider outcome. The legal releases above are reviewed examples. Passes other than flagged releases cannot establish the frequency of legal runs behind the line.</p>');
  }

  function finishing() {
    const shots = eligible.flatMap(s=>Object.values(s.teamData).flatMap(t=>t.shots));
    const outcomes = [...new Set(shots.map(e=>e.out))].sort();
    return table('Shot outcomes and pre-shot xG',['Outcome','ARG shots','ARG xG','OPP shots','OPP xG'],outcomes.map(out=>[
      esc(out||'Unrecorded'),...[M.home,'Opponents'].flatMap(team=>{
        const rows = shots.filter(e=>e.out===out && (team===M.home)===(e.team===M.home));
        return [rows.length,fmt(M.xg(rows),3)];
      }),
    ])) + table('Goalkeeping and accuracy',['Metric','Argentina','Opponents','Fixtures'],
      comparisonRows(['Defending','Attack']).filter(([name])=>['Goal Keeper events','Save rate','Shot accuracy'].includes(name))) +
      '<p class="scout-note">The shot map links outcomes and recorded endpoints. Endpoint coordinates and pre-shot xG do not quantify post-shot execution or goalkeeper shot stopping above expectation.</p>';
  }

  function defending() {
    const escape = metric('Press-escape proxy → shot');
    const otherEscape = metric('Press-escape proxy → shot','Opponents');
    const compare = escape?.d && otherEscape?.d ? `<p>Argentina reached a later shot after ${raw(escape)} qualifying pressured openings. Opponents did so after ${raw(otherEscape)}. These are possession outcomes after a tagged action below the final third.</p>` : '';
    return panel('Defending & Transitions','Event-defined windows in both directions',
      compare + table('Pressure, escape and transition outcomes',['Metric','Argentina','Opponents','Fixtures'],comparisonRows(['Defending'])) +
      '<h3>Cover, recovery and late exposure</h3>'+caseStudies('Defending') +
      '<p class="scout-note">The linked sequences show where the first response succeeded, where cover was bypassed and where the next action stayed contested. Settled shape, line height and weak-side coverage depend on fixture-specific frames and reviewed play.</p>' +
      shapeEvidence());
  }

  function shapeEvidence() {
    return showDetails('Settled defence and frame coverage by fixture',table('Original match studies',
      ['Fixture','360 snapshots','Reviewed approach'],selected.map(m=>[matchLink(m),fmt(m.frames,0),esc(evidence[m.id].context)])));
  }

  function restarts() {
    return panel('Restarts & Box Play','Anchor-scoped delivery, shot and recovery outcomes',
      table('Restart and box outcomes',['Metric','Argentina','Opponents','Fixtures'],comparisonRows(['Restarts'])) +
      '<h3>First contact and what followed</h3>'+caseStudies('Restarts') +
      '<p class="scout-note">Early and late shots use the ten-second cutoff. Next controlled action after a delivery is an event proxy. Linked match examples provide the evidence for actual recycling and short routines.</p>' +
      table('In-match penalties and goals',['Metric','Argentina','Opponents','Fixtures'],
        comparisonRows(['Attack']).filter(([name])=>name.startsWith('In-match penalty')||name==='In-match penalties')) +
      table('Official shootout results · separate from playing periods',['Fixture','Result','Record'],selected.filter(m=>m.shootout).map(m=>
        [matchLink(m),m.shootout.join('–'),`<a href="data/${m.id}/shootout.json">Kick-by-kick data</a>`])));
  }

  function getPlayers() {
    const profiles = new Map();
    for (const s of eligible) {
      for (const p of s.match.players.filter(p=>p.team===M.home && s.match.playing.has(p.id))) {
        if (!profiles.has(p.id)) profiles.set(p.id,{id:p.id,parts:[],roles:new Set()});
        const row = profiles.get(p.id);
        const part = M.playerSummary(s,{...scope,player:String(p.id)});
        if (!part || (!part.clock.minutes && !part.raw.length)) continue;
        row.parts.push({s,part});
        for (const pos of p.positions) {
          if (s.periods.some(h=>h>=pos.from_period&&h<=(pos.to_period??4))) row.roles.add(pos.position);
        }
      }
    }
    return [...profiles.values()].filter(p=>p.parts.length).map(p=>{
      const events = p.parts.flatMap(({part})=>part.raw);
      const shots = events.filter(M.shot);
      const attempts = events.filter(M.pass);
      const direct = p.parts.flatMap(({part})=>part.direct);
      return {...p,events,shots,attempts,direct,minutes:sum(p.parts,({part})=>part.clock.minutes),
        goals:shots.filter(e=>e.out==='Goal').length,npxg:M.xg(shots.filter(e=>e.sub!=='Penalty')),
        completed:attempts.filter(e=>e.ok).length,pressures:events.filter(M.pressure).length,
        keeper:events.filter(e=>e.kind==='Goal Keeper').length};
    });
  }

  function playerTable() {
    const ranking = {
      minutes:p=>p.minutes,
      npxg:p=>per90(p.npxg,p.minutes),
      pressure:p=>per90(p.pressures,p.minutes),
      passing:p=>p.attempts.length ? p.completed/p.attempts.length : null,
    };
    const filtered = players.filter(p=>scope.player==='all'||String(p.id)===scope.player)
      .filter(p=>rankBy==='minutes'||scope.player!=='all'||p.minutes>=minMinutes && ranking[rankBy](p)!=null)
      .sort((a,b)=>(ranking[rankBy](b)??-1)-(ranking[rankBy](a)??-1));
    return `<div class="scout-controls"><label>Rank by<select id="player-rank">
      ${[['minutes','Elapsed minutes'],['npxg','Non-penalty xG per 90'],['pressure','Pressures per 90'],['passing','Pass completion']].map(([id,label])=>
      `<option value="${id}"${rankBy===id?' selected':''}>${label}</option>`).join('')}</select></label>
      <label>Minimum minutes for rate rankings<input id="player-min" type="number" min="0" step="1" value="${minMinutes}"></label></div>` +
      table('Argentina players · selected clock and event scope',['Player','Appearances','Elapsed min','Goals','Shots · per 90','npxG · per 90','Completed / attempted','Direct assists · xG','Pressure / 90','GK events'],
        filtered.map(p=>[`<button type="button" data-player="${p.id}">${esc(playerName(p.id))}</button>`,p.parts.length,fmt(p.minutes),p.goals,
          countStr(p.shots.length,p.minutes),`${fmt(p.npxg,3)}<small>${fmt(per90(p.npxg,p.minutes),3)} / 90</small>`,
          p.completed+' / '+p.attempts.length+(p.attempts.length?' · '+fmt(100*p.completed/p.attempts.length)+'%':' · N/A'),
          p.direct.length+' · '+fmt(M.xg(p.direct),3),countStr(p.pressures,p.minutes),p.keeper])) +
      (scope.player==='all'?'':playerDetail(filtered[0]));
  }

  function playerDetail(p) {
    if (!p) return '<p>No appearance or eligible records for this player in the selected scope.</p>';
    const fixturesRows = p.parts.map(({s,part})=>{
      const source = s.match.publishedPlayers.filter(r=>String(r.player)===String(p.id)).filter(r=>/distance|speed|sprint/i.test(r.metric));
      return [scopeLink(s),fmt(part.clock.minutes),part.shots.length,part.passes.length,fmt(M.xg(part.direct),3),
        source.length ? source.map(m=>esc(`${m.metric}: ${m.value} ${m.unit}`)).join('<br>') : 'Not available'];
    });
    const kinds = ['Carry','Ball Receipt*','Interception','Clearance','Block','Ball Recovery','Duel','Goal Keeper'];
    return `<h3>${esc(playerName(p.id))} · tracked roles</h3><p>${esc([...p.roles].join(' · '))}</p>` +
      table('Fixture contributions and separate FIFA whole-match physical observations',
        ['Fixture','Elapsed min','Shots','Pass attempts','Directly assisted xG','Published physical'],fixturesRows) +
      table('Player actions by event phase',['Phase','Shots','Completed passes','Progressive actions','Pressures','Receipts','Defensive interventions','Duels'],
        ['Open play','Restart origin','Penalty'].filter(phase=>scope.phase==='all'||phase===scope.phase).map(phase=>{
          const e = p.events.filter(e=>e.phase===phase);
          return [phase,e.filter(M.shot).length,e.filter(e=>e.ok).length,e.filter(e=>e.progressive).length,
            e.filter(M.pressure).length,e.filter(e=>e.kind==='Ball Receipt*').length,
            e.filter(e=>['Interception','Block','Clearance','Ball Recovery'].includes(e.kind)).length,
            e.filter(e=>e.kind==='Duel').length];
        })) + table('Recorded player actions',['Action','Count','Per 90 player minutes'],kinds.map(kind=>{
          const n = p.events.filter(e=>e.kind===kind).length;
          return [esc(kind),n,fmt(per90(n,p.minutes),2)];
        }));
  }

  function partnershipRows() {
    const partners = new Map();
    for (const s of eligible) for (const e of s.teamData[M.home].own) {
      if (!M.pass(e)||!e.pid||!e.rid || scope.player!=='all' && ![e.pid,e.rid].some(id=>String(id)===scope.player)) continue;
      const key = e.pid+'>'+e.rid;
      if (!partners.has(key)) partners.set(key,{pair:[e.pid,e.rid],n:0,shots:new Map(),matches:new Set(),examples:[]});
      const row = partners.get(key);
      row.n += Number(e.ok);
      if (e.ok) row.matches.add(s.match.id);
      const shot = s.match.byId.get(e.related);
      if (shot && M.shot(shot) && shot.team===M.home && shot.half===e.half && shot.pos===e.pos) {
        row.shots.set(s.match.id+':'+shot.id,shot);
        row.examples.push([s.match,shot.id]);
      }
    }
    return [...partners.values()].filter(p=>p.n||p.shots.size);
  }

  function scoreOutput() {
    return table('Pooled output by Argentina score state',['State','Elapsed min','ARG / OPP shots','ARG / OPP xG','ARG / OPP xG per 90'],
      states.filter(k=>scope.state==='all'||scope.state===k).map(k=>{
        const t = sum(samples,s=>s.clock.totals[k]);
        const shots = eligible.flatMap(s=>s.rows.filter(e=>M.shot(e)&&M.stateOf(e.score)===k));
        const sides = [shots.filter(e=>e.team===M.home),shots.filter(e=>e.team!==M.home)];
        return [k,fmt(t),sides.map(l=>l.length).join(' / '),sides.map(l=>fmt(M.xg(l),3)).join(' / '),
          sides.map(l=>fmt(per90(M.xg(l),t),2)).join(' / ')];
      }));
  }

  function changes() {
    return scoreOutput() + table('Elapsed score exposure by fixture · all score states in the selected periods',
      ['Fixture',...states,'Argentina changes in event scope'],samples.map(s=>[scopeLink(s),
        ...states.map(k=>s.periods.length?fmt(s.clock.totals[k]):'—'),s.rows.filter(e=>e.team===M.home &&
          ['Substitution','Tactical Shift'].includes(e.kind)).map(e=>review(s.match,e.id,e.replacement ? playerName(e.pid)+' → '+playerName(e.replacement) :
            'Tactical shift'+(e.formation?' · '+e.formation:''))).join('<br>')||'—'])) +
      '<p class="scout-note">Substitutions and shape changes are timed observations. The Dutch and French comeback sequences show identifiable contributions by players after changes, with opponent, score and period context in the match review.</p>';
  }

  function playerView() {
    const partnerships = partnershipRows().sort((a,b)=>b.n-a.n);
    const render = p=>[p.pair.map(id=>esc(playerName(id))).join(' → '),p.n,p.matches.size,p.shots.size,fmt(M.xg([...p.shots.values()]),3),
      p.examples[0]?review(...p.examples[0]):'—'];
    return panel('Players & Changes','Player rates use pooled player exposure within the selected match, period and score scope',
      playerTable()+table('Leading directed passing links',['Direction','Completed','Fixtures with completions','Direct shots','Direct xG','Example'],
        partnerships.slice(0,20).map(render)) +
      showDetails('Leading links by directly assisted xG',table('Scoped pass anchors · directly linked subsequent shots',
        ['Direction','Completed','Fixtures with completions','Direct shots','Direct xG','Example'],
        [...partnerships].filter(p=>p.shots.size).sort((a,b)=>M.xg([...b.shots.values()])-M.xg([...a.shots.values()])).slice(0,12).map(render))) +
      '<p class="scout-note">Direct xG follows provider pass-to-shot links. Shared possession involvement is reviewed separately.</p>' +
      '<h3>Score-state exposure and adjustments</h3>'+changes());
  }

  function metricValue(m) {
    if (!m.parts.length) return null;
    if (m.unit==='%'||m.unit==='per 100') return m.d ? 100*m.n/m.d : null;
    if (m.unit==='xG/shot') return m.d ? m.n/m.d : null;
    return m.n;
  }

  function filteredLedger() {
    const q = ledgerQuery.trim().toLowerCase();
    return pooled.filter(m=>(ledgerTeam==='all'||m.side===ledgerTeam)&&[m.section,m.label,m.side,m.definition].join(' ').toLowerCase().includes(q));
  }

  function ledgerTable() {
    return table('Scope ledger · open a row for fixture contributions',
      ['Metric','Side','Unit','Value','Numerator','Denominator','Per 90','Fixtures / periods','Minutes','Aggregation','Definition'],
      filteredLedger().map(m=>[
        `<details><summary>${esc(m.label)}</summary><ul>${m.parts.map(({s,m:part})=>
          `<li>${scopeLink(s)} · ${fmt(part.n,3)}${part.d==null?'':' / '+fmt(part.d,3)} · periods ${s.periods.join(', ')} · ${fmt(s.clock.minutes)} min</li>`).join('')}</ul></details>`,
        m.side,esc(m.unit),m.parts.length?fmt(metricValue(m),3):'Not available',m.parts.length?fmt(m.n,3):'—',m.parts.length&&m.d!=null?fmt(m.d,3):'—',
        m.parts.length&&['count','xG'].includes(m.unit)?fmt(per90(m.n,m.mins),3):'—',
        m.parts.length+' / '+m.periods,fmt(m.mins),['%','per 100','xG/shot'].includes(m.unit)?'Ratio of sums':'Sum',esc(m.definition),
      ]),'tournament-audit');
  }

  function coaching() {
    return `<ol class="tournament-evidence">
      <li>Allow lateral circulation between the centre-backs. Jump when the ball reaches a wide receiver facing their own goal, with a second player closing the return inside. Give your goalkeeper a supported outlet when Argentina jumps the short pass. ${review(fixtures[3],'a7ce988c-2d9b-4d78-8b34-95e4d2774ae0','Argentina presses Australia’s short return')}</li>
      <li>Screen Messi between the lines and track the wide runner beyond your first defender. The high line disrupted early balls in behind against Saudi Arabia, but a legal run behind can beat that approach. ${review(fixtures[4],'ba0291a6-1cd3-43f0-8394-b91c7cd6d4e2','Molina’s depth run')} · ${matchLink(fixtures[0])}</li>
      <li>Assign a weak-side defender to the far runner and keep midfield cover in front of the cutback. Shift the far-side assignment when Di María moves wide or Argentina changes its wing-back structure. ${review(fixtures[6],'ef86f4d9-7acd-4ed0-a5ec-9129079e8fbe','Di María arrives from the far side')} · ${review(fixtures[5],'60dc7f46-0b61-4198-ae9d-c11c096367dc','Messi’s cutback')}</li>
      <li>On a regain, look forward through the inside lane before Argentina restores cover. Keep a second outlet for the next pass if the first is contested. ${review(fixtures[0],'0751ad88-9cbe-4424-8322-cbad542842b4','Saudi equalizer')} · ${review(fixtures[6],'03fb2918-e1e7-4ec8-89ff-7bc5531e853d','France’s second goal')}</li>
      <li>Hold the top of the box after clearing and assign a player to the short option. If chasing, retain a target for a disguised delivery and a runner for the next contact. ${review(fixtures[3],'53d825ac-a98d-41ca-b81f-1015dee17376','Argentina recycles against Australia')} · ${review(fixtures[4],'1a46edaa-ca09-435a-b841-aa201d1f0e14','Dutch short routine')}</li>
      </ol><p class="scout-note">These are preparation cues supported by specific sequences. Their effectiveness across opponents and score states is unmeasured.</p>`;
  }

  function audit() {
    return panel('Evidence & Ledger','Download retains the current filters, search and eligible match breakdown',
      `<div class="scout-controls tournament-search"><label>Find metric<input id="ledger-search" type="search" value="${esc(ledgerQuery)}"></label>
      <label>Side<select id="ledger-side">${['all',M.home,'Opponents'].map(s=>`<option value="${s}"${ledgerTeam===s?' selected':''}>${s==='all'?'Both sides':s}</option>`).join('')}</select></label>
      <button id="tournament-export" type="button">Download scoped CSV</button></div><div id="tournament-ledger">${ledgerTable()}</div>` +
      '<p class="scout-note">Source: StatsBomb events, starting lineups and substitution intervals, including pre-shot xG. Additive inputs are summed before ratios and rates. Exposure is elapsed match time including stoppage. Extra time contributes only when selected. A shot linked to an own goal carries only its own provider outcome and xG. Own goals themselves add no shot or xG.</p>' +
      table('Source coverage and original fixture analyses',['Fixture','StatsBomb events','360 snapshots','Shot freeze frames','Ledger','FIFA report'],
        fixtures.map(m=>[matchLink(m),fmt(m.events.length,0),fmt(m.frames,0),fmt(m.shotFrames,0),`<a href="${esc(m.ledger)}">Original metric ledger</a>`,
          `<a href="${m.report}">Published report</a>`])) +
      showDetails('Coverage by tactical topic',table('Evidence coverage across the seven fixtures',['Topic','Common coverage','Fixture-dependent evidence'],[
        ['Match context and game state','All seven · period events, official scores, changes and lineup intervals','Two extra-time fixtures and two separate shootouts'],
        ['Attacking danger and progression','All seven · territory, progression, entries, event shot outcomes and pre-shot xG','FIFA line-break routes available on a common basis for six fixtures'],
        ['Players and partnerships','All seven · provider IDs, located actions, directed passes and directly linked shots','FIFA physical transcriptions vary by match and player'],
        ['Settled defence','All seven · recorded interventions and located events','Shape, line height, depth, lateral shifts and gaps from selected match evidence'],
        ['Pressing and transitions','All seven · pressure tags, recovery windows and escape proxies','Cover and coordinated movement from selected match evidence'],
        ['Restarts and box defending','All seven · segment starts, time-to-shot, tagged deliveries, next control and interventions','First contacts and true second deliveries from reviewed examples'],
        ['Offside and legal releases','All seven · recorded flagged releases','Legal releases from reviewed clips and event sequences'],
        ['Finishing and goalkeeping','All seven · event outcomes, pre-shot xG and recorded endpoints','Shot freeze frames where recorded'],
      ])) +
      '<p class="scout-note">FIFA physical and route coverage varies. Event density represents recorded actions. Sampled visuals support fixture-level shape observations. Continuous tracking, complete first-contact and legal-run counts, post-shot xG and pitch control are unavailable.</p>') +
      panel('Opponent game plan','Tournament-wide reviewed evidence · independent of filters',coaching());
  }

  function download() {
    const fields = ['Level','Opponent','Match ID','Stage filter','Opponent filter','Period filter','Included periods','Phase filter',
      'Score filter','Player filter','Side','Section','Metric','Unit','Numerator','Denominator','Value','Per 90','Fixtures','Periods',
      'Elapsed minutes','Source','Aggregation','Availability','Definition'];
    const record = (level,m,s) => {
      const id = s?.match.id ?? '';
      const part = s ? m.parts.find(p=>p.s===s)?.m : m;
      const covered = !!part && (s || m.parts.length);
      const value = covered ? metricValue({...part,parts:[true]}) : null;
      const t = s ? s.clock.minutes : m.mins;
      return [level,s?.match.opponent,id,scope.stage,scope.opponent,scope.period,
        s ? s.periods.join('|') : [...new Set(m.parts.flatMap(p=>p.s.periods))].join('|'),scope.phase,scope.state,scope.player,m.side,
        m.section,m.label,m.unit,covered?part.n:'',covered?part.d:'',value,
        covered&&['count','xG'].includes(m.unit)?per90(part.n,t):'',s ? Number(!!covered) : m.parts.length,
        s ? s.periods.length : m.periods,t,'StatsBomb events',
        ['%','per 100','xG/shot'].includes(m.unit)?'Ratio of summed inputs':'Sum of metric inputs',
        !covered?'No eligible scope':value==null?'N/A: zero eligible denominator':'Available',m.definition];
    };
    const rows = filteredLedger().flatMap(m=>[record('Tournament',m),...samples.map(s=>record('Fixture',m,s))]);
    if (scope.player!=='all' && !ledgerQuery.trim() && ledgerTeam!=='Opponents') {
      const profile = players.find(p=>String(p.id)===scope.player);
      if (profile) {
        for (const [label,kind] of [['Shots','Shot'],['Pressures','Pressure'],['Goalkeeper events','Goal Keeper']]) {
          const playerParts = profile.parts.map(({s,part})=>({s,m:{n:part.raw.filter(e=>e.kind===kind).length,d:null,unit:'count'},clock:part.clock.minutes}));
          const m = {side:M.home,section:'Player',label:playerName(profile.id)+' · '+label,unit:'count',d:null,
            n:sum(playerParts,p=>p.m.n),mins:profile.minutes,parts:playerParts,periods:sum(playerParts,p=>p.s.periods.length),
            definition:'Scoped player event count. Per 90 uses player clock exposure.'};
          rows.push(record('Tournament',m));
          for (const p of playerParts) {
            const row = record('Fixture',m,p.s);
            row[17] = per90(p.m.n,p.clock);
            row[20] = p.clock;
            rows.push(row);
          }
        }
      }
    }
    const quote = v => '"'+String(v??'').replaceAll('"','""')+'"';
    const csv = [fields,...rows].map(row=>row.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'argentina-2022-tournament.csv';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  const renderers = {overview,attack,defending,restarts,players:playerView,evidence:audit};
  function render() {
    const id = location.hash.slice(1);
    const section = Object.hasOwn(renderers,id) ? id : 'overview';
    for (const link of tabLinks) {
      if (link.dataset.section===section) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    content.innerHTML = renderers[section]();
  }

  function refresh() {
    scope = Object.fromEntries(new FormData(form));
    selected = fixtures.filter(m=>(scope.stage==='all'||(scope.stage==='group')===group(m)) &&
      (scope.opponent==='all'||scope.opponent===m.id));
    samples = selected.map(m=>M.summarize(m,scope));
    eligible = samples.filter(eligibleSample);
    minutes = sum(eligible,s=>s.clock.minutes);
    pooled = pool();
    players = getPlayers();
    const periods = sum(eligible,s=>s.periods.length);
    $('tournament-status').textContent = `${eligible.length} of ${selected.length} selected fixtures with eligible exposure · ${periods} periods · ${fmt(minutes)} elapsed minutes`+
      (scope.phase!=='all'?' of period/score exposure. Phase clock rates are unavailable.':'.')+
      (eligible.length?'':' No eligible sample in this scope.');
    render();
  }

  function readURL() {
    const query = new URLSearchParams(location.search);
    for (const [key,fallback] of Object.entries(defaults)) {
      const value = query.get(key);
      const select = form.elements[key];
      select.value = [...select.options].some(o=>o.value===value) ? value : fallback;
    }
  }

  function changeScope() {
    const query = new URLSearchParams();
    for (const [key,value] of new FormData(form)) if (value!==defaults[key]) query.set(key,value);
    history.replaceState(null,'',location.pathname+(query.size?'?'+query:'')+location.hash);
    refresh();
  }

  form.addEventListener('submit',e=>e.preventDefault());
  form.addEventListener('change',changeScope);
  form.addEventListener('reset',e=>{
    e.preventDefault();
    for (const [key,value] of Object.entries(defaults)) form.elements[key].value=value;
    changeScope();
  });
  window.addEventListener('hashchange',render);
  window.addEventListener('popstate',()=>{readURL();refresh();});
  content.addEventListener('input',e=>{
    if (e.target.id!=='ledger-search') return;
    ledgerQuery = e.target.value;
    $('tournament-ledger').innerHTML = ledgerTable();
  });
  content.addEventListener('change',e=>{
    if (e.target.id==='ledger-side') {
      ledgerTeam = e.target.value;
      $('tournament-ledger').innerHTML = ledgerTable();
    } else if (e.target.id==='player-rank') {
      rankBy = e.target.value;
      render();
    } else if (e.target.id==='player-min') {
      minMinutes = Math.max(0,Number(e.target.value));
      render();
    } else if (e.target.id==='contribution-mode') {
      contributionMode = e.target.value;
      render();
    }
  });
  content.addEventListener('click',e=>{
    if (e.target.id==='tournament-export') download();
    const player = e.target.closest('[data-player]');
    if (player) {
      form.elements.player.value = form.elements.player.value===player.dataset.player?'all':player.dataset.player;
      changeScope();
    }
  });
  readURL();
  refresh();
})();
