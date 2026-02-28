const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();

const PHASE_TIMINGS = {
  memoryMs: 3000,
  reconstructMs: 20000,
  holdMinMs: 5000,
  holdMaxMs: 25000
};

function generateCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function randomGrid() {
  return Array.from({ length: 25 }, () => (Math.random() > 0.6 ? 1 : 0));
}

function createRoom(hostSocketId) {
  const code = generateCode();
  const room = {
    code,
    hostSocketId,
    players: new Map(),
    round: 0,
    stage: 'lobby',
    targetGrid: randomGrid(),
    reconstructedGrid: Array(25).fill(0),
    glitchPlayerId: null,
    exposeVotes: new Map(),
    holdUnlockAt: null,
    sabotageUsed: false,
    scoreboardCorruptPlayerId: null
  };

  rooms.set(code, room);
  return room;
}

function getRoomBySocket(socketId) {
  for (const room of rooms.values()) {
    if (room.players.has(socketId)) {
      return room;
    }
  }
  return null;
}

function roomSnapshot(room) {
  const players = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    score: p.score,
    isConnected: p.isConnected
  }));

  return {
    code: room.code,
    round: room.round,
    stage: room.stage,
    players
  };
}

function chooseGlitch(room) {
  const ids = Array.from(room.players.keys());
  if (!ids.length) return null;
  return ids[Math.floor(Math.random() * ids.length)];
}

function chooseCorruptedScorePlayer(room) {
  const ids = Array.from(room.players.keys());
  if (!ids.length) return null;
  return ids[Math.floor(Math.random() * ids.length)];
}

function emitRoomState(room) {
  io.to(room.code).emit('room:update', roomSnapshot(room));
}

function beginRound(room) {
  room.round += 1;
  room.stage = 'memory';
  room.targetGrid = randomGrid();
  room.reconstructedGrid = Array(25).fill(0);
  room.glitchPlayerId = chooseGlitch(room);
  room.scoreboardCorruptPlayerId = chooseCorruptedScorePlayer(room);
  room.exposeVotes.clear();
  room.sabotageUsed = false;

  emitRoomState(room);

  for (const [id] of room.players) {
    io.to(id).emit('round:role', {
      isGlitch: id === room.glitchPlayerId
    });

    io.to(id).emit('score:corruption', {
      corruptedPlayerId: room.scoreboardCorruptPlayerId
    });
  }

  io.to(room.code).emit('round:memory', {
    grid: room.targetGrid,
    durationMs: PHASE_TIMINGS.memoryMs,
    round: room.round
  });

  setTimeout(() => {
    room.stage = 'reconstruct';
    emitRoomState(room);
    io.to(room.code).emit('round:reconstruct', {
      durationMs: PHASE_TIMINGS.reconstructMs,
      grid: room.reconstructedGrid
    });

    setTimeout(() => {
      beginHoldPhase(room);
    }, PHASE_TIMINGS.reconstructMs);
  }, PHASE_TIMINGS.memoryMs);
}

function beginHoldPhase(room) {
  room.stage = 'hold';
  emitRoomState(room);
  const holdDuration =
    PHASE_TIMINGS.holdMinMs +
    Math.floor(Math.random() * (PHASE_TIMINGS.holdMaxMs - PHASE_TIMINGS.holdMinMs));

  room.holdUnlockAt = Date.now() + holdDuration;

  io.to(room.code).emit('round:hold', {
    minMs: PHASE_TIMINGS.holdMinMs,
    maxMs: PHASE_TIMINGS.holdMaxMs
  });

  setTimeout(() => {
    io.to(room.code).emit('hold:unlocked');
  }, holdDuration);
}

function finishRound(room) {
  const similarity = room.targetGrid.reduce((sum, value, idx) => {
    if (value === room.reconstructedGrid[idx]) return sum + 1;
    return sum;
  }, 0);

  const accuracy = similarity / room.targetGrid.length;
  const basePoints = Math.floor(accuracy * 100);

  for (const player of room.players.values()) {
    if (player.id === room.glitchPlayerId) {
      player.score += Math.floor((1 - accuracy) * 75);
    } else {
      player.score += basePoints;
    }
  }

  room.stage = 'vote';
  emitRoomState(room);

  io.to(room.code).emit('round:vote', {
    accuracy,
    targetGrid: room.targetGrid,
    reconstructedGrid: room.reconstructedGrid,
    glitchSuspects: Array.from(room.players.values()).map((p) => ({ id: p.id, name: p.name }))
  });
}

function processVotes(room) {
  const counts = new Map();
  for (const target of room.exposeVotes.values()) {
    counts.set(target, (counts.get(target) || 0) + 1);
  }

  let top = null;
  let topVotes = -1;

  for (const [candidate, votes] of counts.entries()) {
    if (votes > topVotes) {
      topVotes = votes;
      top = candidate;
    }
  }

  const glitchExposed = top && top === room.glitchPlayerId;

  for (const player of room.players.values()) {
    const votedFor = room.exposeVotes.get(player.id);
    if (!votedFor) continue;

    if (votedFor === room.glitchPlayerId) {
      player.score += 25;
    } else {
      player.score -= 10;
    }
  }

  if (glitchExposed) {
    const glitch = room.players.get(room.glitchPlayerId);
    if (glitch) glitch.score -= 30;
  }

  io.to(room.code).emit('vote:result', {
    accusedId: top,
    glitchId: room.glitchPlayerId,
    glitchExposed,
    room: roomSnapshot(room)
  });

  emitRoomState(room);
}

io.on('connection', (socket) => {
  socket.on('room:create', ({ name }) => {
    const room = createRoom(socket.id);
    room.players.set(socket.id, {
      id: socket.id,
      name: (name || 'Player').slice(0, 24),
      score: 0,
      isConnected: true
    });

    socket.join(room.code);
    socket.emit('room:joined', { room: roomSnapshot(room), selfId: socket.id });
    emitRoomState(room);
  });

  socket.on('room:join', ({ code, name }) => {
    const room = rooms.get((code || '').toUpperCase());
    if (!room) {
      socket.emit('error:toast', { message: 'Room not found.' });
      return;
    }

    room.players.set(socket.id, {
      id: socket.id,
      name: (name || 'Player').slice(0, 24),
      score: 0,
      isConnected: true
    });

    socket.join(room.code);
    socket.emit('room:joined', { room: roomSnapshot(room), selfId: socket.id });
    emitRoomState(room);
  });

  socket.on('round:start', () => {
    const room = getRoomBySocket(socket.id);
    if (!room) return;

    if (room.hostSocketId !== socket.id) {
      socket.emit('error:toast', { message: 'Only host can start.' });
      return;
    }

    if (room.players.size < 2) {
      socket.emit('error:toast', { message: 'Need at least 2 players.' });
      return;
    }

    beginRound(room);
  });

  socket.on('grid:update', ({ index, value }) => {
    const room = getRoomBySocket(socket.id);
    if (!room || room.stage !== 'reconstruct') return;
    if (index < 0 || index >= room.reconstructedGrid.length) return;

    room.reconstructedGrid[index] = value ? 1 : 0;

    io.to(room.code).emit('grid:sync', {
      index,
      value: room.reconstructedGrid[index],
      by: socket.id
    });
  });

  socket.on('sabotage:trigger', ({ type }) => {
    const room = getRoomBySocket(socket.id);
    if (!room || room.stage !== 'reconstruct') return;
    if (room.glitchPlayerId !== socket.id || room.sabotageUsed) return;

    room.sabotageUsed = true;
    io.to(room.code).emit('sabotage:event', { type });
  });

  socket.on('hold:confirm', () => {
    const room = getRoomBySocket(socket.id);
    if (!room || room.stage !== 'hold') return;

    const player = room.players.get(socket.id);
    if (!player) return;

    if (Date.now() < room.holdUnlockAt) {
      player.score -= 20;
      socket.emit('error:toast', { message: 'Too early. You lost 20 points.' });
      emitRoomState(room);
      return;
    }

    player.score += 30;
    finishRound(room);
    emitRoomState(room);
  });

  socket.on('vote:submit', ({ suspectId }) => {
    const room = getRoomBySocket(socket.id);
    if (!room || room.stage !== 'vote') return;

    room.exposeVotes.set(socket.id, suspectId);

    if (room.exposeVotes.size === room.players.size) {
      processVotes(room);
    }
  });

  socket.on('disconnect', () => {
    const room = getRoomBySocket(socket.id);
    if (!room) return;

    room.players.delete(socket.id);

    if (!room.players.size) {
      rooms.delete(room.code);
      return;
    }

    if (room.hostSocketId === socket.id) {
      room.hostSocketId = room.players.keys().next().value;
    }

    emitRoomState(room);
  });
});

server.listen(PORT, () => {
  console.log(`GLITCH server listening on http://localhost:${PORT}`);
});
