import { expect, it } from 'vitest';
import { matchBoard, matchLeaders, scoreRows } from '../../../src/presentation/match.js';
import type { MatchView } from '../../../src/presentation/match.js';

function view(rows: MatchView['rows'], localId = 'r1'): MatchView {
  return { localId, rows, remaining: 120, lobbyCode: 'ABC-1', mode: 'teams' };
}

const rows: MatchView['rows'] = [
  ['r1', { name: 'red one', kills: 5, deaths: 1, team: 'red' }],
  ['r2', { name: 'red two', kills: 4, deaths: 2, team: 'red' }],
  ['b1', { name: 'blue one', kills: 3, deaths: 3, team: 'blue' }],
  ['r3', { name: 'red three', kills: 2, deaths: 4, team: 'red' }],
  ['b2', { name: 'blue two', kills: 1, deaths: 5, team: 'blue' }],
  ['r4', { name: 'red four', kills: 0, deaths: 6, team: 'red' }],
];

it('keeps team totals and shows up to three players per team in the compact view', () => {
  const html = matchLeaders(view(rows));
  expect(html).toContain('<span>RED (you)</span><b>11</b>');
  expect(html).toContain('<span>BLUE</span><b>4</b>');
  expect(html).toContain('red one');
  expect(html).toContain('red three');
  expect(html).not.toContain('red four');
  expect(html).toContain('blue one');
  expect(html).toContain('blue two');
  expect(html).toContain('<div class="scoreboard-hint"></div>');
});

it('omits the full-scoreboard hint when every team fits in the compact view', () => {
  const html = matchLeaders(view(rows.slice(0, 5)));
  expect(html).toContain('red three');
  expect(html).not.toContain('<div class="scoreboard-hint"></div>');
});

it('groups every player under their team on the full scoreboard', () => {
  const html = matchBoard(view(rows), 'TEAM MATCH');
  expect(html).toContain('red four');
  expect(html).toContain('blue two');
  expect(html).toContain('5 K · 1 D');
  expect(html).not.toContain('[RED]');
  expect(html).not.toContain('scoreboard-hint');
  expect(html.indexOf('RED (you)')).toBeLessThan(html.indexOf('red four'));
  expect(html.indexOf('BLUE')).toBeLessThan(html.indexOf('blue one'));
});

it('keeps the free-for-all compact board unchanged', () => {
  const ffa: MatchView['rows'] = Array.from({ length: 6 }, (_, i) => [
    `p${i}`,
    { name: `player ${i}`, kills: 6 - i, deaths: i },
  ]);
  const html = matchLeaders({ ...view(ffa, 'p5'), mode: 'ffa' });
  expect(html).toContain('player 0');
  expect(html).not.toContain('player 4');
  expect(html).toContain('player 5');
  expect(html).toContain('6.');
});

it('colors team headers and player rows, including a local blue player', () => {
  for (const html of [matchLeaders(view(rows, 'b1')), matchBoard(view(rows, 'b1'), 'TEAM MATCH')]) {
    expect(html).toContain('team-head team-red');
    expect(html).toContain('team-head team-blue');
    expect(html).toContain('member team-red"><span class="name">red one');
    expect(html).toContain('member team-blue me"><span class="name">blue one (you)');
  }
  const html = scoreRows(rows, 'b1');
  expect(html).toContain('team-red"><span>red one</span>');
  expect(html).toContain('me team-blue"><span>blue one</span>');
  expect(html).not.toMatch(/\[(RED|BLUE)\]/);
});

it('colors only the local name with the selected FFA ink in both leaderboards', () => {
  const ffa: MatchView = {
    ...view(
      [
        ['local', { name: '<ink>', kills: 2, deaths: 0 }],
        ['other', { name: 'rival', kills: 0, deaths: 2 }],
      ],
      'local',
    ),
    mode: 'ffa',
    localColor: 'green',
  };
  for (const html of [matchLeaders(ffa), matchBoard(ffa, 'FREE FOR ALL')]) {
    expect(html).toContain('<span class="name" data-ink="green">&lt;ink&gt; (you)</span>');
    expect(html).toContain('<span class="name">rival</span>');
  }
});
