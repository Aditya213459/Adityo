import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import { GameServer } from './gameServer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const gameServer = new GameServer(io);

app.use('/client', express.static(path.join(rootDir, 'client')));
app.use('/assets', express.static(path.join(rootDir, 'assets')));
app.use('/style.css', express.static(path.join(rootDir, 'style.css')));
app.get('/', (_, res) => res.sendFile(path.join(rootDir, 'index.html')));

io.on('connection', (socket) => {
  socket.on('server:ping', ({ clientSentAt }) => socket.emit('server:pong', { clientSentAt, serverNow: Date.now() }));
  socket.on('room:create', (payload) => gameServer.createRoom(socket, payload));
  socket.on('room:join', (payload) => gameServer.joinRoom(socket, payload));
  socket.on('room:start', (payload) => gameServer.startRoom(socket, payload));
  socket.on('player:input', (packet) => gameServer.onInput(socket, packet));
  socket.on('disconnect', () => gameServer.onDisconnect(socket));
});

const port = process.env.PORT || 3000;
server.listen(port, () => {
  console.log(`Neon Pact server listening on http://localhost:${port}`);
});
