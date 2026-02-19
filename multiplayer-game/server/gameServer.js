const TICK_RATE = 1000 / 30;
const ROOM_LIMIT = 2;

export class GameServer {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    setInterval(() => this.broadcastState(), TICK_RATE);
  }

  createRoom(hostSocket, { name, mode }) {
    const code = this.generateRoomCode();
    const room = { code, mode: mode || 'coop', started: false, players: [], lastPackets: new Map() };
    room.players.push(this.createPlayer(hostSocket.id, name || 'Player 1', 180, 420));
    this.rooms.set(code, room);
    hostSocket.join(code);
    this.syncRoom(code, hostSocket.id);
  }

  joinRoom(socket, { roomCode, name }) {
    const room = this.rooms.get(roomCode);
    if (!room) return socket.emit('room:error', { message: 'Room not found' });
    if (room.players.length >= ROOM_LIMIT) return socket.emit('room:error', { message: 'Room is full' });
    if (room.started) return socket.emit('room:error', { message: 'Match already started' });

    room.players.push(this.createPlayer(socket.id, name || 'Player 2', 260, 420));
    socket.join(roomCode);
    this.syncRoom(roomCode, socket.id);
  }

  startRoom(socket, { roomCode }) {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    if (room.players.length < 2) return socket.emit('room:error', { message: 'Need 2 players to start' });
    room.started = true;
    this.io.to(roomCode).emit('game:start', { room: this.sanitizeRoom(room) });
  }

  onInput(socket, packet) {
    const room = this.rooms.get(packet.roomCode);
    if (!room || !room.started) return;

    const player = room.players.find((p) => p.id === socket.id);
    if (!player) return;

    const dt = 1 / 30;
    const maxSpeed = 550;
    const nextX = packet.player.x;
    const nextY = packet.player.y;
    const speed = Math.hypot((nextX - player.x) / dt, (nextY - player.y) / dt);

    if (speed > maxSpeed) return; // anti speed-hack validation
    if (nextY > 900 || nextY < -300) return; // out-of-bounds sanity check

    player.x = nextX;
    player.y = nextY;
    player.velocityX = packet.player.velocityX;
    player.velocityY = packet.player.velocityY;
    player.health = Math.max(0, Math.min(100, packet.player.health));
    player.action = packet.player.action;
    player.alive = player.health > 0;

    room.lastPackets.set(socket.id, packet.timestamp);
  }

  onDisconnect(socket) {
    for (const [code, room] of this.rooms.entries()) {
      const index = room.players.findIndex((p) => p.id === socket.id);
      if (index === -1) continue;
      room.players.splice(index, 1);
      if (!room.players.length) this.rooms.delete(code);
      else this.io.to(code).emit('room:state', { room: this.sanitizeRoom(room), me: null });
    }
  }

  broadcastState() {
    for (const [code, room] of this.rooms.entries()) {
      if (!room.started) continue;
      this.io.to(code).emit('game:state', { players: room.players.map((p) => ({ ...p })) });
    }
  }

  syncRoom(code, me) {
    const room = this.rooms.get(code);
    if (!room) return;
    this.io.to(code).emit('room:state', { room: this.sanitizeRoom(room), me });
  }

  sanitizeRoom(room) {
    return { code: room.code, mode: room.mode, started: room.started, players: room.players.map((p) => ({ ...p })) };
  }

  createPlayer(id, name, x, y) {
    return {
      id,
      name,
      x,
      y,
      w: 44,
      h: 64,
      velocityX: 0,
      velocityY: 0,
      action: 'idle',
      health: 100,
      maxHealth: 100,
      alive: true,
      jumpsUsed: 0,
      dashCooldown: 0,
    };
  }

  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    do {
      code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    } while (this.rooms.has(code));
    return code;
  }
}
