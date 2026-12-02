// setRoomOptions: the host changes the seat count and the map after creating the room.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connect, shutdown, start, type Player, type RoomMsg } from './helpers';

let url: string;
let server: import('../src/main').ServerHandle;
let players: Player[] = [];

beforeEach(async () => {
  const s = await start();
  server = s.server;
  url = s.url;
});

afterEach(async () => {
  await shutdown(server, players);
  players = [];
});

async function roomOf2(): Promise<{ host: Player; guest: Player; code: string }> {
  const host = await connect(url, 'host');
  const guest = await connect(url, 'guest');
  players = [host, guest];
  host.client.send({ type: 'createRoom', playerCount: 4 });
  const { code } = (await host.client.next((m) => m.type === 'room')) as RoomMsg;
  guest.client.send({ type: 'joinRoom', code });
  await guest.client.next((m) => m.type === 'room');
  await host.client.next((m) => m.type === 'room' && m.seats.length === 2);
  return { host, guest, code };
}

describe('setRoomOptions', () => {
  it('lets the host change seats and map; everyone sees it and humans must ready again', async () => {
    const { host, guest } = await roomOf2();
    guest.client.send({ type: 'setReady', ready: true });
    host.client.send({ type: 'addBot', level: 'easy' });
    await host.client.next((m) => m.type === 'room' && m.seats.length === 3 && m.seats[1].ready);
    host.client.send({ type: 'setRoomOptions', playerCount: 3, options: { tidelands: 'firstLandfall', expansion: 'strongholds' } });
    const seen = (await guest.client.next((m) => m.type === 'room' && m.playerCount === 3)) as RoomMsg;
    expect(seen.options).toEqual({ tidelands: 'firstLandfall', expansion: 'strongholds' });
    expect(seen.seats.map((s) => s.ready)).toEqual([false, false, true]);
    // The new setup actually starts.
    host.client.send({ type: 'setReady', ready: true });
    guest.client.send({ type: 'setReady', ready: true });
    await host.client.next((m) => m.type === 'room' && m.seats.every((s) => s.ready));
    host.client.send({ type: 'startGame' });
    const st = await host.client.state();
    expect((st.view as { players: unknown[] }).players).toHaveLength(3);
  });

  it('refuses fewer seats than seated players, non-hosts and bad combos', async () => {
    const { host, guest } = await roomOf2();
    host.client.send({ type: 'addBot', level: 'easy' });
    await host.client.next((m) => m.type === 'room' && m.seats.length === 3);
    host.client.send({ type: 'setRoomOptions', playerCount: 2, options: {} });
    await host.client.error('SEATS_TAKEN');
    guest.client.send({ type: 'setRoomOptions', playerCount: 5, options: {} });
    await guest.client.error('NOT_HOST');
    host.client.send({ type: 'setRoomOptions', playerCount: 5, options: { highlands: 'starter' } });
    const err = await host.client.error('BAD_MESSAGE');
    expect(err.message).toMatch(/2-4/);
  });

  it('is refused once the game has started', async () => {
    const host = await connect(url, 'host');
    players = [host];
    host.client.send({ type: 'createRoom', playerCount: 2 });
    await host.client.next((m) => m.type === 'room');
    host.client.send({ type: 'addBot', level: 'easy' });
    host.client.send({ type: 'setReady', ready: true });
    await host.client.next((m) => m.type === 'room' && m.seats.length === 2 && m.seats.every((s) => s.ready));
    host.client.send({ type: 'startGame' });
    await host.client.state();
    host.client.send({ type: 'setRoomOptions', playerCount: 3, options: {} });
    await host.client.error('GAME_STARTED');
  });
});
