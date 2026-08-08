import { WebSocketServer } from 'ws';

let wss = null;

export function initWs(server) {
  wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (socket) => {
    socket.send(JSON.stringify({ type: 'hello', ts: new Date().toISOString() }));
  });
  return wss;
}

export function broadcast(type, payload) {
  if (!wss) return;
  const msg = JSON.stringify({ type, payload, ts: new Date().toISOString() });
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(msg);
  }
}
