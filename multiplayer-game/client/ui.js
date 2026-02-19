export function initUI() {
  return {
    loading: document.getElementById('loadingScreen'),
    lobby: document.getElementById('lobbyScreen'),
    hud: document.getElementById('hud'),
    p1Name: document.getElementById('playerOneName'),
    p2Name: document.getElementById('playerTwoName'),
    p1Hp: document.getElementById('playerOneHealth'),
    p2Hp: document.getElementById('playerTwoHealth'),
    ping: document.getElementById('pingValue'),
    fps: document.getElementById('fpsValue'),
    status: document.getElementById('lobbyStatus'),
    gameOver: document.getElementById('gameOverScreen'),
    gameOverTitle: document.getElementById('gameOverTitle'),
    gameOverMessage: document.getElementById('gameOverMessage'),
  };
}

export function updateHUD(ui, players, pingMs, fps) {
  if (players[0]) {
    ui.p1Name.textContent = players[0].name;
    ui.p1Hp.style.width = `${(players[0].health / players[0].maxHealth) * 100}%`;
  }
  if (players[1]) {
    ui.p2Name.textContent = players[1].name;
    ui.p2Hp.style.width = `${(players[1].health / players[1].maxHealth) * 100}%`;
  }
  ui.ping.textContent = Math.max(0, Math.round(pingMs));
  ui.fps.textContent = Math.round(fps);
}

export function showGameOver(ui, winner, reason) {
  ui.gameOver.classList.add('active');
  ui.gameOverTitle.textContent = winner ? `${winner} wins` : 'Mission Failed';
  ui.gameOverMessage.textContent = reason;
}
