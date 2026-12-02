'use strict';

const fixtures = window.scoutingSummary;
const period = document.querySelector('#period');
const first = document.querySelector('#first');
const second = document.querySelector('#second');
const comparison = document.querySelector('#comparison');
const table = document.querySelector('#fixtures');
const totals = document.querySelector('#totals');
const metrics = ['goals', 'shots', 'xg'];

function combine(samples) {
  if (!samples.length) return null;
  return {
    milliseconds: samples.reduce((sum, item) => sum + item.milliseconds, 0),
    teams: [0, 1].map(team => Object.fromEntries(metrics.map(key => [
      key, samples.reduce((sum, item) => sum + item.teams[team][key], 0),
    ]))),
  };
}

function selectedScope(fixture) {
  if (period.value !== 'all') return fixture[period.value];
  return combine([fixture.regulation, fixture.extraTime].filter(Boolean));
}

function paired(sample, key) {
  if (!sample) return '—';
  return sample.teams.map(team => key === 'xg' ? team[key].toFixed(2) : team[key]).join('–');
}

function readURL() {
  const query = new URLSearchParams(location.search);
  period.value = [...period.options].some(option => option.value === query.get('period'))
    ? query.get('period') : 'all';
  first.value = fixtures.some(fixture => fixture.opponent === query.get('first'))
    ? query.get('first') : 'Netherlands';
  second.value = fixtures.some(fixture => fixture.opponent === query.get('second'))
    ? query.get('second') : 'France';
}

function render() {
  const pooled = combine(fixtures.map(selectedScope).filter(Boolean));
  totals.textContent = [
    `${paired(pooled, 'goals')} goals`,
    `${paired(pooled, 'shots')} shots`,
    `${paired(pooled, 'xg')} xG`,
    `${(pooled.milliseconds / 60000).toFixed(2)} elapsed minutes`,
  ].join(' · ');

  const rows = fixtures.map(fixture => {
    const sample = selectedScope(fixture);
    const tr = document.createElement('tr');
    const opponent = document.createElement('th');
    opponent.scope = 'row';
    opponent.textContent = fixture.opponent;
    tr.append(opponent);
    for (const value of [fixture.stage, ...metrics.map(key => paired(sample, key)), fixture.shootout?.join('–') ?? '—']) {
      tr.insertCell().textContent = value;
    }
    return tr;
  });
  table.replaceChildren(...rows);

  if (first.value === second.value) {
    comparison.textContent = 'Choose two different opponents to compare.';
    return;
  }
  comparison.replaceChildren(...[first.value, second.value].map(opponent => {
    const sample = selectedScope(fixtures.find(fixture => fixture.opponent === opponent));
    const article = document.createElement('article');
    const title = document.createElement('h3');
    title.textContent = opponent;
    const values = document.createElement('p');
    values.textContent = sample
      ? `${paired(sample, 'goals')} goals · ${paired(sample, 'shots')} shots · ${paired(sample, 'xg')} xG`
      : 'No playing time in this scope.';
    article.append(title, values);
    return article;
  }));
}

function update() {
  const query = new URLSearchParams({period: period.value, first: first.value, second: second.value});
  history.pushState(null, '', '?' + query);
  render();
}

function exportCSV() {
  const header = ['opponent', 'stage', 'scope', 'elapsed_minutes', 'argentina_goals', 'opponent_goals',
    'argentina_shots', 'opponent_shots', 'argentina_xg', 'opponent_xg', 'argentina_shootout', 'opponent_shootout'];
  const rows = fixtures.map(fixture => {
    const sample = selectedScope(fixture);
    return [fixture.opponent, fixture.stage, period.value, sample ? (sample.milliseconds / 60000).toFixed(4) : '',
      ...metrics.flatMap(key => sample ? sample.teams.map(team => team[key]) : ['', '']),
      ...(fixture.shootout ?? ['', ''])];
  });
  const csv = [header, ...rows].map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'scouting-argentina-fixtures.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

for (const select of [first, second]) {
  select.append(...fixtures.map(fixture => new Option(fixture.opponent, fixture.opponent)));
}
for (const select of [period, first, second]) select.addEventListener('change', update);
document.querySelector('#swap').addEventListener('click', () => {
  [first.value, second.value] = [second.value, first.value];
  update();
});
document.querySelector('#export').addEventListener('click', exportCSV);
window.addEventListener('popstate', () => { readURL(); render(); });
readURL();
render();
