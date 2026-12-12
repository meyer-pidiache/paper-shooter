// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { Net } from '../../../src/network/peer-transport.js';
import { applicationFixture } from '../../support/application.js';
import { flushMessages, peerNetwork } from '../../support/peer-network.js';

const fixtures = [];
const clients = [];
const initialURL = location.href;
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const find = (selector) => document.querySelector(selector);
const copied = () => find('#inviteStatus').textContent;

function useClipboard(value) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value });
}

function application(options) {
  const fixture = applicationFixture('district', options);
  fixtures.push(fixture);
  return fixture;
}

function network() {
  const { Peer } = peerNetwork();
  return () => {
    const net = new Net({ PeerClass: Peer, options: async () => ({}), namespace: 'invite-test-' });
    clients.push(net);
    return net;
  };
}

async function migratedPrivateHost(net = network()()) {
  const fixture = application({ net });
  await net.host({ code: 'ABCDE-2', isPublic: false });
  fixture.lobby.isPublic = false;
  fixture.app.session.enterLobby();
  return fixture;
}

afterEach(() => {
  for (const fixture of fixtures.splice(0).reverse()) fixture.app.dispose();
  for (const client of clients.splice(0)) client.leave();
  history.replaceState(null, '', initialURL);
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
  else Reflect.deleteProperty(navigator, 'clipboard');
  vi.useRealTimers();
});

it('copies the exact displayed base code and a clean link only on click, after awaiting success', async () => {
  history.replaceState(null, '', '/games/paper/?discard=1#unrelated');
  let finish;
  const writeText = vi.fn(() => new Promise((resolve) => (finish = resolve)));
  useClipboard({ writeText });
  await migratedPrivateHost();
  expect(find('.code').textContent).toBe('ABCDE');
  expect(find('#copyCodeBtn').textContent).toBe('Copy code');
  expect(find('#shareInviteBtn').textContent).toBe('Share invite link');
  expect(find('#inviteStatus').getAttribute('role')).toBe('status');
  expect(writeText).not.toHaveBeenCalled();
  for (const [button, text, message] of [
    ['#copyCodeBtn', 'ABCDE', 'Code copied.'],
    ['#shareInviteBtn', `${location.origin}/games/paper/#invite=ABCDE`, 'Invite link copied.'],
  ]) {
    find(button).click();
    expect(writeText).toHaveBeenLastCalledWith(text);
    expect(copied()).toBe('');
    finish();
    await flushMessages();
    expect(copied()).toBe(message);
  }
  expect(writeText).toHaveBeenCalledTimes(2);
});

it('leaves the exact manual code available for denied and unavailable clipboards', async () => {
  const writeText = vi.fn().mockRejectedValue(new Error('permission denied'));
  useClipboard({ writeText });
  await migratedPrivateHost();
  find('#shareInviteBtn').click();
  await flushMessages();
  expect(copied()).toBe('Could not copy. Select and copy the code manually.');
  useClipboard(undefined);
  find('#copyCodeBtn').click();
  await flushMessages();
  expect(copied()).toBe('Could not copy. Select and copy the code manually.');
  expect(find('.code').textContent).toBe('ABCDE');
  expect(find('#status').textContent).toBe('');
  expect(writeText).toHaveBeenCalledOnce();
});

it('does not announce a pending copy after the lobby has rendered again', async () => {
  let finish;
  useClipboard({ writeText: () => new Promise((resolve) => (finish = resolve)) });
  const { app } = await migratedPrivateHost();
  find('#copyCodeBtn').click();
  const oldStatus = find('#inviteStatus');
  app.screens.renderLobby();
  expect(oldStatus.isConnected).toBe(false);
  finish();
  await flushMessages();
  expect(oldStatus.textContent).toBe('');
  expect(copied()).toBe('');
});

it('opens the copied invite without joining or discovering, and only a manual join enters the private room', async () => {
  vi.useFakeTimers();
  const makeClient = network();
  const host = makeClient();
  const guest = makeClient();
  const writeText = vi.fn().mockResolvedValue(undefined);
  useClipboard({ writeText });
  history.replaceState(null, '', '/games/paper/index.html');
  await migratedPrivateHost(host);
  find('#shareInviteBtn').click();
  await flushMessages();
  history.replaceState(null, '', writeText.mock.calls[0][0]);
  const join = vi.spyOn(guest, 'join');
  const browse = vi.spyOn(guest, 'listLobbies');
  application({ net: guest });
  expect(find('h1').textContent).toBe('PLAY ONLINE');
  expect(find('#joinFlow').open).toBe(true);
  expect(find('#codeBox').value).toBe('ABCDE');
  expect(join).not.toHaveBeenCalled();
  expect(browse).not.toHaveBeenCalled();
  expect(host.peerIds).toEqual([]);
  const discovery = makeClient().listLobbies();
  await vi.runAllTimersAsync();
  expect(await discovery).toEqual({ rows: [], incomplete: false });
  find('#joinBtn').click();
  await vi.waitFor(() => expect(find('h1').textContent).toBe('LOBBY'));
  expect(join).toHaveBeenCalledExactlyOnceWith(
    'ABCDE',
    expect.objectContaining({ name: 'player' }),
  );
  expect(guest.hostId).toBe(host.id);
  expect(guest.isPublic).toBe(false);
  expect(find('.code').textContent).toBe('ABCDE');
});

it('keeps the normal unavailable error and returns to ordinary online navigation on Back', async () => {
  const net = network()();
  const join = vi.spyOn(net, 'join').mockRejectedValue(new Error('no lobby with that code'));
  history.replaceState(null, '', '/games/paper/?unrelated=1#invite=abcde');
  application({ net });
  expect(find('#codeBox').value).toBe('ABCDE');
  expect(join).not.toHaveBeenCalled();
  find('#codeBox').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await flushMessages();
  expect(join).toHaveBeenCalledOnce();
  expect(find('#status').textContent).toBe('no lobby with that code · check it with your friend');
  expect(find('#codeBox').value).toBe('ABCDE');
  expect(find('#joinBtn').disabled).toBe(false);
  find('#backBtn').click();
  expect(find('h1').textContent).toBe('PAPER SHOOTER');
  find('#onlineBtn').click();
  expect(find('#joinFlow').open).toBe(false);
  expect(find('#codeBox').value).toBe('');
  expect(find('#status').textContent).toBe('');
  expect(join).toHaveBeenCalledOnce();
});

it.each(['', 'ABCD', 'ABCDE-2', '%3Cimg%3E', 'ABCDE&invite=FGHIJ'])(
  'ignores a malformed invite (%s) and keeps the ordinary main menu',
  (invite) => {
    history.replaceState(null, '', `/games/paper/#invite=${invite}`);
    application();
    expect(find('h1').textContent).toBe('PAPER SHOOTER');
    expect(find('#joinFlow')).toBeNull();
  },
);

it('does not offer private share actions in public lobbies', async () => {
  const fixture = application({ net: network()() });
  await fixture.app.multiplayer.createLobby(true);
  expect(find('h1').textContent).toBe('LOBBY');
  expect(find('.code').textContent).toBe('PUB0');
  expect(find('#copyCodeBtn')).toBeNull();
  expect(find('#shareInviteBtn')).toBeNull();
});
