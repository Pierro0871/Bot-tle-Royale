// Sert le jeu et relaie les messages entre les deux joueurs d'un même code.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { WebSocketServer } = require('ws');

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const PUBLIC = /^\/(index\.html|css\/[\w.-]+\.css|js\/[\w.-]+\.js|vendor\/[\w.-]+\.js)$/;
const MAX_ROOMS = 500, MAX_PER_SECOND = 60;

function createServer() {
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0], file = url === '/' ? '/index.html' : url;
    if (!PUBLIC.test(file) || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404).end(); return; }
    fs.readFile(path.join(__dirname, file), (err, data) => {
      if (err) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(data);
    });
  });
  const rooms = new Map(), wss = new WebSocketServer({ noServer: true, maxPayload: 8192 });

  server.on('upgrade', (req, socket, head) => {
    const m = /^\/duel\?code=([A-Z]{4})$/.exec(req.url);
    if (!m) { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => join(ws, m[1]));
  });

  function join(ws, code) {
    ws.on('error', () => {});
    if (!rooms.has(code) && rooms.size >= MAX_ROOMS) { ws.close(4002); return; }
    const room = rooms.get(code) || new Set();
    if (room.size >= 2) { ws.close(4001); return; }
    rooms.set(code, room.add(ws));
    const id = randomUUID();
    let count = 0, since = Date.now();
    ws.alive = true;
    ws.send(JSON.stringify({ you: id }));
    const others = (text) => { for (const o of room) if (o !== ws && o.readyState === 1 && o.bufferedAmount < 60000) o.send(text); };
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (raw) => {
      if (Date.now() - since > 1000) { since = Date.now(); count = 0; }
      if (++count > MAX_PER_SECOND) return;
      try { others(JSON.stringify({ id, data: JSON.parse(raw) })); } catch { /* message illisible : ignoré */ }
    });
    ws.on('close', () => {
      room.delete(ws);
      others(JSON.stringify({ id, left: true }));
      if (!room.size) rooms.delete(code);
    });
  }

  // Détecte les joueurs disparus sans prévenir.
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 15000);
  server.on('close', () => clearInterval(beat));
  return server;
}

module.exports = { createServer };
if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => console.log(`Bot-tle Royale : http://localhost:${port}`));
}
