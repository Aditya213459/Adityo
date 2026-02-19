import { Player } from './player.js';
import { Enemy } from './enemy.js';
import { integratePlayer } from './physics.js';
import { createNetworkLayer } from './network.js';
import { initUI, updateHUD, showGameOver } from './ui.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const ui = initUI();
const net = createNetworkLayer();

const input = { left: false, right: false, jumpPressed: false, dashPressed: false, attackPressed: false, rangedPressed: false };
const keys = new Set();
let roomCode = null;
let localId = null;
let mode = 'coop';
let frameId = 0;
let lastTs = performance.now();
let fps = 0;
let accumulator = 0;
const tickRate = 1 / 60;

const players = new Map();
const projectiles = [];
const enemies = [new Enemy(980, 470), new Enemy(1780, 470), new Enemy(2360, 420, 'boss')];
const level = {
  width: 3200,
  platforms: [
    { x: 0, y: 540, w: 3200, h: 120 },
    { x: 500, y: 450, w: 240, h: 20 },
    { x: 1100, y: 390, w: 200, h: 20 },
    { x: 1800, y: 470, w: 180, h: 20 },
  ],
};

const camera = { x: 0, y: 0, shake: 0 };

function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
addEventListener('resize', resize); resize();

function setControlState() {
  input.left = keys.has('a') || keys.has('ArrowLeft');
  input.right = keys.has('d') || keys.has('ArrowRight');
}
addEventListener('keydown', (e) => {
  keys.add(e.key);
  if (e.key === 'w' || e.key === 'ArrowUp') input.jumpPressed = true;
  if (e.key === 'Shift' || e.code === 'ShiftRight') input.dashPressed = true;
  if (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'l') input.attackPressed = true;
  if (e.key.toLowerCase() === 'g' || e.key === '.') input.rangedPressed = true;
  setControlState();
});
addEventListener('keyup', (e) => { keys.delete(e.key); setControlState(); });

function getLocalPlayer() { return players.get(localId); }

function createOrUpdatePlayer(state) {
  if (!players.has(state.id)) players.set(state.id, new Player(state));
  const p = players.get(state.id);
  Object.assign(p, state);
}

function attack(player) {
  if (player.attackCooldown > 0) return;
  player.attackCooldown = 0.35;
  for (const enemy of enemies) {
    if (Math.abs(enemy.x - player.x) < 90 && Math.abs(enemy.y - player.y) < 60) {
      enemy.health -= 14;
      camera.shake = 8;
      spawnDamage(enemy.x, enemy.y - 20, 14);
    }
  }
}

function ranged(player) {
  if (player.rangedCooldown > 0) return;
  player.rangedCooldown = 0.6;
  projectiles.push({ x: player.x + player.w / 2, y: player.y + 20, vx: player.vx >= 0 ? 500 : -500, ownerId: player.id, ttl: 1.8 });
}

const damages = [];
function spawnDamage(x, y, amount) { damages.push({ x, y, amount, t: 0.7 }); }

function physicsUpdate(dt) {
  const lp = getLocalPlayer();
  if (lp) {
    lp.prevX = lp.x; lp.prevY = lp.y;
    integratePlayer(lp, input, dt, level);
    lp.attackCooldown -= dt;
    lp.rangedCooldown -= dt;
    if (input.attackPressed) attack(lp);
    if (input.rangedPressed) ranged(lp);

    if (mode === 'coop') {
      const ally = [...players.values()].find((p) => p.id !== lp.id);
      if (ally && Math.hypot(lp.x - ally.x, lp.y - ally.y) < 60 && input.jumpPressed && ally.jumpPressed !== true) {
        ally.vy = -820; // boost mechanic
      }
    }
  }

  for (const pr of projectiles) {
    pr.x += pr.vx * dt;
    pr.ttl -= dt;
    for (const enemy of enemies) {
      if (Math.abs(enemy.x - pr.x) < enemy.w / 2 && Math.abs(enemy.y - pr.y) < enemy.h / 2) {
        enemy.health -= 8;
        pr.ttl = 0;
        spawnDamage(enemy.x, enemy.y, 8);
      }
    }
  }

  for (const enemy of enemies) {
    enemy.update(dt, [...players.values()]);
    for (const p of players.values()) {
      if (enemy.state === 'attack' && enemy.attackCooldown <= 0 && Math.abs(enemy.x - p.x) < 90) {
        p.health -= enemy.type === 'boss' ? 20 : 8;
        p.vx += Math.sign(p.x - enemy.x) * 220;
        p.vy = -250;
        enemy.attackCooldown = enemy.type === 'boss' ? 0.7 : 1.1;
      }
      if (p.health <= 0 && p.alive) {
        p.alive = false;
        p.reviveTimer = 5;
      }
      if (!p.alive) {
        p.reviveTimer -= dt;
        const ally = [...players.values()].find((pl) => pl.id !== p.id && pl.alive);
        if (ally && Math.hypot(ally.x - p.x, ally.y - p.y) < 55 && keys.has('e')) {
          p.health = 45;
          p.alive = true;
        }
      }
    }
  }

  for (const p of players.values()) {
    if (p.health < 100) p.ultMeter = Math.min(100, p.ultMeter + 8 * dt);
  }
  const pArr = [...players.values()];
  if (pArr.length === 2 && pArr.every((p) => p.ultMeter >= 100) && keys.has('q')) {
    pArr.forEach((p) => (p.ultMeter = 0));
    for (const enemy of enemies) enemy.health -= 55;
  }

  for (let i = enemies.length - 1; i >= 0; i--) if (enemies[i].health <= 0) enemies.splice(i, 1);
  for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].ttl <= 0) projectiles.splice(i, 1);
  for (let i = damages.length - 1; i >= 0; i--) {
    damages[i].y -= 30 * dt; damages[i].t -= dt;
    if (damages[i].t <= 0) damages.splice(i, 1);
  }

  input.jumpPressed = false;
  input.dashPressed = false;
  input.attackPressed = false;
  input.rangedPressed = false;
}

function networkUpdate() {
  const lp = getLocalPlayer();
  if (!lp || !roomCode) return;
  net.sendInput({ roomCode, player: lp.snapshot(), input, timestamp: performance.now() });
}

function renderBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, '#13294c'); g.addColorStop(1, '#060915');
  ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const layerSpeed = [0.2, 0.45, 0.75];
  layerSpeed.forEach((speed, i) => {
    ctx.fillStyle = `rgba(${60 + i * 40}, ${80 + i * 30}, ${140 + i * 20}, 0.35)`;
    for (let x = -200; x < canvas.width + 200; x += 260) {
      const px = x - ((camera.x * speed) % 260);
      ctx.fillRect(px, canvas.height - 250 - i * 70, 180, 240);
    }
  });
}

function render() {
  renderBackground();
  const lp = getLocalPlayer();
  if (lp) {
    camera.x = Math.max(0, Math.min(level.width - canvas.width, lp.x - canvas.width / 2));
    if (camera.shake > 0) camera.shake *= 0.85;
  }

  ctx.save();
  ctx.translate(-camera.x + (Math.random() - 0.5) * camera.shake, 0);

  ctx.fillStyle = '#2f3f5f';
  for (const p of level.platforms) ctx.fillRect(p.x, p.y, p.w, p.h);

  for (const enemy of enemies) {
    ctx.fillStyle = enemy.type === 'boss' ? '#d747ff' : '#ff8a65';
    ctx.fillRect(enemy.x, enemy.y, enemy.w, enemy.h);
  }

  for (const p of players.values()) {
    ctx.fillStyle = p.id === localId ? '#4bf1ff' : '#ff4be7';
    if (!p.alive) ctx.globalAlpha = 0.35;
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'white';
    ctx.fillText(p.name, p.x, p.y - 8);
  }

  ctx.fillStyle = '#ffe066';
  for (const pr of projectiles) ctx.fillRect(pr.x - 5, pr.y - 3, 10, 6);
  ctx.restore();

  ctx.fillStyle = '#fff';
  for (const d of damages) ctx.fillText(`-${d.amount}`, d.x - camera.x, d.y);
}

function update(ts) {
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;
  fps = 1 / dt;
  accumulator += dt;

  while (accumulator >= tickRate) {
    physicsUpdate(tickRate);
    accumulator -= tickRate;
  }

  networkUpdate();
  render();

  updateHUD(ui, [...players.values()], net.getPing(), fps);

  if (mode === 'pvp') {
    const alive = [...players.values()].filter((p) => p.alive);
    if (alive.length <= 1 && players.size >= 2) showGameOver(ui, alive[0]?.name, 'PvP elimination complete');
  } else if (![...players.values()].some((p) => p.alive)) {
    showGameOver(ui, null, 'Both runners were erased by the Rift.');
  }

  frameId = requestAnimationFrame(update);
}

function setOverlay(target) {
  for (const id of ['loadingScreen', 'lobbyScreen', 'gameOverScreen']) {
    document.getElementById(id).classList.toggle('active', id === target);
  }
}

function initLobbyUI() {
  const nameInput = document.getElementById('playerNameInput');
  const roomInput = document.getElementById('roomCodeInput');
  document.getElementById('modeSelect').addEventListener('change', (e) => (mode = e.target.value));

  document.getElementById('createRoomBtn').onclick = () => {
    net.socket.emit('room:create', { name: nameInput.value || 'Player', mode });
  };
  document.getElementById('joinRoomBtn').onclick = () => {
    net.socket.emit('room:join', { roomCode: roomInput.value.trim().toUpperCase(), name: nameInput.value || 'Player' });
  };
  document.getElementById('startGameBtn').onclick = () => {
    if (roomCode) net.socket.emit('room:start', { roomCode });
  };
  document.getElementById('returnLobbyBtn').onclick = () => {
    cancelAnimationFrame(frameId);
    location.reload();
  };
}

net.socket.on('connect', () => {
  ui.status.textContent = `Connected: ${net.socket.id}`;
  setOverlay('lobbyScreen');
  document.getElementById('loadingScreen').classList.remove('active');
});

net.socket.on('room:state', ({ room, me }) => {
  roomCode = room.code;
  mode = room.mode;
  localId = me;
  players.clear();
  room.players.forEach(createOrUpdatePlayer);
  ui.status.textContent = `Room ${room.code} • ${room.players.length}/2 players • ${room.mode}`;
});

net.socket.on('game:start', ({ room }) => {
  room.players.forEach(createOrUpdatePlayer);
  ui.lobby.classList.remove('active');
  ui.hud.classList.add('visible');
  requestAnimationFrame(update);
});

net.socket.on('game:state', ({ players: serverPlayers }) => {
  for (const s of serverPlayers) {
    if (!players.has(s.id)) createOrUpdatePlayer(s);
    if (s.id !== localId) {
      const p = players.get(s.id);
      p.x += (s.x - p.x) * 0.42;
      p.y += (s.y - p.y) * 0.42;
      p.vx = s.velocityX;
      p.vy = s.velocityY;
      p.health = s.health;
      p.alive = s.alive;
    }
  }
});

net.socket.on('room:error', ({ message }) => (ui.status.textContent = message));

initLobbyUI();
