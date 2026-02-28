const socket = io();

const nameInput = document.getElementById('nameInput');
const codeInput = document.getElementById('codeInput');
const createBtn = document.getElementById('createBtn');
const joinBtn = document.getElementById('joinBtn');
const roomInfo = document.getElementById('roomInfo');
const startRoundBtn = document.getElementById('startRoundBtn');
const phaseLabel = document.getElementById('phaseLabel');
const statusText = document.getElementById('statusText');
const grid = document.getElementById('grid');
const playersList = document.getElementById('players');
const roleLabel = document.getElementById('roleLabel');
const confirmBtn = document.getElementById('confirmBtn');
const sabotageBtn = document.getElementById('sabotageBtn');
const votePanel = document.getElementById('votePanel');
const voteButtons = document.getElementById('voteButtons');

const state = {
  selfId: null,
  room: null,
  isGlitch: false,
  revealTimer: null,
  corruptedPlayerId: null,
  canConfirm: false,
  inReconstruct: false,
  sabotageReady: false
};

const cells = Array.from({ length: 25 }, (_, i) => {
  const tile = document.createElement('button');
  tile.className = 'tile';
  tile.type = 'button';
  tile.dataset.index = String(i);
  tile.addEventListener('click', () => {
    if (!state.inReconstruct) return;
    const next = tile.classList.contains('on') ? 0 : 1;
    updateTile(i, next);
    socket.emit('grid:update', { index: i, value: next });
  });
  grid.appendChild(tile);
  return tile;
});

function updateTile(index, value) {
  cells[index].classList.toggle('on', value === 1);
}

function paintGrid(values) {
  values.forEach((value, index) => updateTile(index, value));
}

function setPhase(label) {
  phaseLabel.textContent = label;
}

function refreshPlayers(room) {
  playersList.innerHTML = '';

  room.players.forEach((player) => {
    const li = document.createElement('li');
    const fakeScore =
      state.corruptedPlayerId === player.id
        ? player.score + Math.floor(Math.random() * 21 - 10)
        : player.score;

    if (state.corruptedPlayerId === player.id) {
      li.classList.add('corrupt');
    }

    li.innerHTML = `<span>${player.name}</span><span>${fakeScore}</span>`;
    playersList.appendChild(li);
  });
}

function glitchUI() {
  const driftX = Math.floor(Math.random() * 12 - 6);
  const driftY = Math.floor(Math.random() * 12 - 6);
  grid.style.transform = `translate(${driftX}px, ${driftY}px)`;
  setTimeout(() => {
    grid.style.transform = 'translate(0,0)';
  }, 250);
}

createBtn.addEventListener('click', () => {
  socket.emit('room:create', { name: nameInput.value.trim() || 'Player' });
});

joinBtn.addEventListener('click', () => {
  socket.emit('room:join', {
    name: nameInput.value.trim() || 'Player',
    code: codeInput.value.trim().toUpperCase()
  });
});

startRoundBtn.addEventListener('click', () => {
  socket.emit('round:start');
});

confirmBtn.addEventListener('click', () => {
  socket.emit('hold:confirm');
});

sabotageBtn.addEventListener('click', () => {
  if (!state.sabotageReady) return;
  const choices = ['swap_tiles', 'fake_duplicate', 'offscreen_button'];
  const type = choices[Math.floor(Math.random() * choices.length)];
  socket.emit('sabotage:trigger', { type });
  sabotageBtn.disabled = true;
  state.sabotageReady = false;
});

socket.on('room:joined', ({ room, selfId }) => {
  state.selfId = selfId;
  state.room = room;
  roomInfo.textContent = `Room ${room.code}`;
  statusText.textContent = 'Ready. Host can start round.';
  refreshPlayers(room);
  startRoundBtn.disabled = room.players[0]?.id !== selfId;
});

socket.on('room:update', (room) => {
  state.room = room;
  refreshPlayers(room);
  const me = room.players.find((player) => player.id === state.selfId);
  if (!me) return;
  roomInfo.textContent = `Room ${room.code} | Round ${room.round}`;
  startRoundBtn.disabled = room.players[0]?.id !== state.selfId;
});

socket.on('round:role', ({ isGlitch }) => {
  state.isGlitch = isGlitch;
  roleLabel.textContent = isGlitch ? 'Role: GLITCH' : 'Role: CREW';
  sabotageBtn.disabled = !isGlitch;
  state.sabotageReady = isGlitch;
});

socket.on('score:corruption', ({ corruptedPlayerId }) => {
  state.corruptedPlayerId = corruptedPlayerId;
  if (state.room) refreshPlayers(state.room);
});

socket.on('round:memory', ({ grid: target, durationMs, round }) => {
  setPhase(`Memory #${round}`);
  statusText.textContent = `Memorize for ${Math.floor(durationMs / 1000)} seconds.`;
  state.inReconstruct = false;
  votePanel.classList.add('hidden');
  confirmBtn.disabled = true;
  paintGrid(target);

  clearTimeout(state.revealTimer);
  state.revealTimer = setTimeout(() => {
    paintGrid(Array(25).fill(0));
  }, durationMs);
});

socket.on('round:reconstruct', ({ durationMs, grid: sharedGrid }) => {
  setPhase('Reconstruct');
  statusText.textContent = `Rebuild together (${Math.floor(durationMs / 1000)}s).`;
  state.inReconstruct = true;
  paintGrid(sharedGrid);
  glitchUI();

  if (Math.random() > 0.5) {
    const fake = grid.cloneNode(true);
    fake.classList.add('fake-grid');
    grid.parentElement.appendChild(fake);
    setTimeout(() => fake.remove(), 3000);
  }
});

socket.on('grid:sync', ({ index, value }) => {
  updateTile(index, value);
  if (Math.random() > 0.7) glitchUI();
});

socket.on('sabotage:event', ({ type }) => {
  statusText.textContent = `Possible sabotage detected: ${type}`;

  if (type === 'swap_tiles') {
    const a = Math.floor(Math.random() * 25);
    const b = Math.floor(Math.random() * 25);
    const aOn = cells[a].classList.contains('on');
    const bOn = cells[b].classList.contains('on');
    updateTile(a, bOn ? 1 : 0);
    updateTile(b, aOn ? 1 : 0);
  }

  if (type === 'offscreen_button') {
    confirmBtn.style.transform = 'translateX(140px)';
    setTimeout(() => {
      confirmBtn.style.transform = 'translateX(0)';
    }, 1200);
  }

  if (type === 'fake_duplicate') {
    const fake = grid.cloneNode(true);
    fake.classList.add('fake-grid');
    grid.parentElement.appendChild(fake);
    setTimeout(() => fake.remove(), 2400);
  }
});

socket.on('round:hold', ({ minMs, maxMs }) => {
  setPhase('The Hold');
  state.inReconstruct = false;
  confirmBtn.disabled = false;
  statusText.textContent = `Wait for real confirm window (${minMs / 1000}-${maxMs / 1000}s).`;
});

socket.on('hold:unlocked', () => {
  statusText.textContent = 'Now. Confirm is live.';
  confirmBtn.classList.add('armed');
  setTimeout(() => confirmBtn.classList.remove('armed'), 1000);
});

socket.on('round:vote', ({ accuracy, glitchSuspects }) => {
  setPhase('Vote');
  votePanel.classList.remove('hidden');
  statusText.textContent = `Round accuracy ${(accuracy * 100).toFixed(0)}%. Vote for the Glitch.`;
  confirmBtn.disabled = true;
  voteButtons.innerHTML = '';

  glitchSuspects.forEach((suspect) => {
    const btn = document.createElement('button');
    btn.textContent = suspect.name;
    btn.addEventListener('click', () => {
      socket.emit('vote:submit', { suspectId: suspect.id });
      voteButtons.innerHTML = '<p>Vote locked.</p>';
    });
    voteButtons.appendChild(btn);
  });
});

socket.on('vote:result', ({ glitchExposed, glitchId, accusedId }) => {
  const result = glitchExposed
    ? `Glitch exposed (${glitchId.slice(0, 4)}).`
    : `Wrong accusation (${accusedId ? accusedId.slice(0, 4) : 'none'}).`;

  statusText.textContent = `${result} Host may start next round.`;
  votePanel.classList.add('hidden');
  setPhase('Lobby');
});

socket.on('error:toast', ({ message }) => {
  statusText.textContent = message;
});
