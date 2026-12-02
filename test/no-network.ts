// Loaded before every test file. Tests never reach the network: new sockets and the real fetch throw.
// Tests that need an answer stub fetch with stubFetch() in helpers.ts; vi.unstubAllGlobals() brings this guard back.
import net from 'node:net';
import tls from 'node:tls';

function refuse(): never {
  throw new Error('tests must not open network connections');
}

net.Socket.prototype.connect = refuse as unknown as typeof net.Socket.prototype.connect;
tls.connect = refuse as unknown as typeof tls.connect;
globalThis.fetch = (async () => refuse()) as unknown as typeof fetch;
