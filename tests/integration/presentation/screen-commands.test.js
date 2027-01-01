// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { applicationFixture } from '../../support/application.js';
let fixture;
afterEach(() => {
  fixture?.app.dispose();
  fixture = null;
});
function setup() {
  fixture = applicationFixture();
  vi.spyOn(fixture.net, 'listLobbies').mockResolvedValue({ rows: [], incomplete: false });
  return fixture;
}
it('persists menu map selection and requests checkpoint start without bubbling a second command', () => {
  const { app, state, values } = setup();
  const begin = vi.spyOn(app.session, 'begin');
  const checkpoint = vi.spyOn(app.session, 'beginAtWave');
  state.checkpoint = 10;
  app.screens.showStart();
  document.querySelector('[data-map="mexico"] i').click();
  expect(state.mapKey).toBe('mexico');
  expect(values.get('paper_map')).toBe('mexico');
  expect(begin).not.toHaveBeenCalled();
  document.querySelector('[data-cp="10"]').click();
  expect(checkpoint).toHaveBeenCalledOnce();
  expect(checkpoint).toHaveBeenCalledWith(10);
});
it('normalizes Enter joins, keeps Back enabled while locked and clears rejoin state', () => {
  const { app, lobby, state } = setup();
  const join = vi.spyOn(app.multiplayer, 'joinLobby').mockImplementation(() => {});
  lobby.rejoinCode = 'OLD01';
  document.querySelector('#onlineBtn').click();
  const code = document.querySelector('#codeBox');
  document.querySelector('#joinFlow').open = true;
  code.focus();
  code.value = ' abcd ';
  code.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(join).toHaveBeenLastCalledWith('ABCD');
  expect(document.activeElement).toBe(code);
  expect(document.querySelector('#joinBtn').disabled).toBe(true);
  expect(document.querySelector('#backBtn').disabled).toBe(false);
  app.screens.unlockButtons();
  document.querySelector('#rejoinBtn').click();
  expect(join).toHaveBeenLastCalledWith('OLD01');
  expect(lobby.rejoinCode).toBeNull();
  const cancel = vi.spyOn(app.multiplayer, 'cancelPending');
  document.querySelector('#backBtn').click();
  expect(cancel).toHaveBeenCalledOnce();
  expect(state.screen).toBe('main');
  expect(lobby.status).toBe('');
});
it('starts a different menu at the top but keeps the position on an in-place update', () => {
  const { app, hud } = setup();
  hud.el.panel.scrollTop = 100;
  app.screens.showStart();
  expect(hud.el.panel.scrollTop).toBe(100);
  document.querySelector('#onlineBtn').click();
  expect(hud.el.panel.scrollTop).toBe(0);
  hud.el.panel.scrollTop = 150;
  document.querySelector('#backBtn').click();
  expect(hud.el.panel.scrollTop).toBe(0);
});
it('accepts the on-screen keyboard’s Join action without changing the invite code', () => {
  const { app, lobby } = setup();
  const join = vi.spyOn(app.multiplayer, 'joinLobby').mockImplementation(() => {});
  document.querySelector('#onlineBtn').click();
  document.querySelector('#joinFlow').open = true;
  const code = document.querySelector('#codeBox');
  expect(code.getAttribute('autocapitalize')).toBe('characters');
  expect(code.getAttribute('autocorrect')).toBe('off');
  expect(code.getAttribute('spellcheck')).toBe('false');
  expect(code.getAttribute('enterkeyhint')).toBe('go');
  expect(code.form).not.toBeNull();
  expect(document.querySelector('#joinBtn').form).toBe(code.form);

  code.form.requestSubmit();
  expect(join).not.toHaveBeenCalled();
  expect(lobby.status).toBe('type the code your friend gave you');
  expect(document.querySelector('#joinBtn').disabled).toBe(false);
  code.value = ' ab12c ';
  code.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true }),
  );
  expect(join).not.toHaveBeenCalled();
  expect(code.value).toBe(' ab12c ');
  code.form.requestSubmit();
  code.form.requestSubmit();
  expect(join).toHaveBeenCalledExactlyOnceWith('AB12C');
  expect(code.value).toBe(' ab12c ');
  expect(document.querySelector('#joinBtn').disabled).toBe(true);
  expect(document.querySelector('#backBtn').disabled).toBe(false);
});
it('keeps lobby map authority and asks the host to start for a follower', () => {
  const { app, net, lobby, game } = setup();
  game.state = 'lobby';
  lobby.map = 'district';
  net.isHost = false;
  const send = vi.spyOn(net, 'send').mockImplementation(() => {});
  const broadcast = vi.spyOn(app.multiplayer, 'broadcastLobby');
  const start = vi.spyOn(app.session, 'hostStart').mockImplementation(() => {});
  app.screens.renderLobby();
  document.querySelector('[data-map="mexico"]').click();
  expect(lobby.map).toBe('district');
  expect(broadcast).not.toHaveBeenCalled();
  document.querySelector('#startBtn').click();
  expect(send).toHaveBeenLastCalledWith('startreq', {});
  expect(lobby.status).toBe('asking the host to start…');
  net.isHost = true;
  app.screens.renderLobby();
  document.querySelector('[data-map="mexico"]').click();
  expect(lobby.map).toBe('mexico');
  expect(broadcast).toHaveBeenCalledOnce();
  document.querySelector('#startBtn').click();
  expect(start).toHaveBeenCalledOnce();
});

function soloLobby() {
  const fixture = setup();
  const { app, net, lobby, scores } = fixture;
  net.id = 'local';
  net.isHost = true;
  lobby.hostId = net.id;
  lobby.players.set(net.id, { name: 'player', team: 'red' });
  lobby.teamBank = { red: 4, blue: 7 };
  scores.set(net.id, { name: 'player', kills: 8, deaths: 1, team: 'red' });
  app.session.enterLobby();
  return fixture;
}

it.each([
  ['host button', () => document.querySelector('#startBtn').click()],
  ['stale guest request', (net) => net._emit('startreq', {}, 'departed-guest')],
])('blocks a solo Teams start from the %s without resetting the match', (_source, start) => {
  const { net, game, lobby, scores } = soloLobby();
  const mode = document.querySelector('#matchMode');
  mode.value = 'teams';
  mode.dispatchEvent(new Event('change'));
  const send = vi.spyOn(net, 'send');
  const hint = [...document.querySelectorAll('#online .hint')].at(-1).textContent;
  start(net);

  expect.soft(game.state).toBe('lobby');
  expect.soft(net.inMatch).toBe(false);
  expect.soft(lobby.teamBank).toEqual({ red: 4, blue: 7 });
  expect
    .soft([...scores])
    .toEqual([['local', { name: 'player', kills: 8, deaths: 1, team: 'red' }]]);
  expect.soft(send.mock.calls.map(([kind]) => kind)).not.toContain('start');
  expect.soft(send.mock.calls.map(([kind]) => kind)).not.toContain('score');
  expect(hint).toBe('Teams needs at least one player on each team');
});

it('only offers Mix Teams to a Teams lobby host with at least three players', () => {
  const { app, net, lobby, game, scores } = soloLobby();
  const mix = () => document.querySelector('#mixTeamsBtn');
  lobby.players.set('one', { name: 'one', team: 'blue' });
  lobby.players.set('two', { name: 'two', team: 'red' });
  app.screens.renderLobby();
  expect(mix()).toBeNull();
  lobby.mode = 'teams';
  lobby.players.delete('two');
  app.screens.renderLobby();
  expect(mix()).toBeNull();
  lobby.players.set('two', { name: 'two', team: 'red' });
  app.screens.renderLobby();
  const button = mix();
  expect(button?.textContent).toBe('Mix Teams');

  const send = vi.spyOn(net, 'send');
  const snapshot = () => ({
    rows: app.multiplayer.lobbyRows(),
    scores: [...scores].map(([id, score]) => [id, { ...score }]),
    bank: { ...lobby.teamBank },
  });
  const before = snapshot();
  net.isHost = false;
  button.click();
  app.screens.renderLobby();
  expect(mix()).toBeNull();
  net.isHost = true;
  for (const phase of ['play', 'dying', 'over']) {
    game.state = phase;
    button.click();
  }
  game.state = 'lobby';
  lobby.mode = 'ffa';
  button.click();
  expect(send).not.toHaveBeenCalled();
  expect(snapshot()).toEqual(before);
});

it('still starts a solo host in Free for all', () => {
  const { net, game, lobby, scores } = soloLobby();
  const send = vi.spyOn(net, 'send');
  document.querySelector('#startBtn').click();

  expect(game.state).toBe('play');
  expect(net.inMatch).toBe(true);
  expect(lobby.teamBank).toEqual({ red: 0, blue: 0 });
  expect([...scores]).toEqual([['local', { name: 'player', kills: 0, deaths: 0 }]]);
  expect(send.mock.calls.filter(([kind]) => kind === 'start')).toEqual([
    ['start', expect.objectContaining({ spawns: { local: expect.any(Number) } })],
  ]);
});
