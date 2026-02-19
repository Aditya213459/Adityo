export class Enemy {
  constructor(x, y, type = 'grunt') {
    this.x = x; this.y = y;
    this.w = 50; this.h = 56;
    this.vx = 0;
    this.health = type === 'boss' ? 400 : 80;
    this.maxHealth = this.health;
    this.type = type;
    this.state = 'patrol';
    this.direction = 1;
    this.phase = 1;
    this.attackCooldown = 0;
  }

  update(dt, players) {
    const alivePlayers = players.filter((p) => p.alive);
    if (!alivePlayers.length) return;
    const target = alivePlayers.reduce((a, b) => (Math.abs(a.x - this.x) < Math.abs(b.x - this.x) ? a : b));
    const dist = target.x - this.x;

    if (this.type === 'boss') {
      if (this.health < this.maxHealth * 0.66) this.phase = 2;
      if (this.health < this.maxHealth * 0.33) this.phase = 3;
    }

    if (Math.abs(dist) < 70) {
      this.state = 'attack';
      this.vx = 0;
    } else if (Math.abs(dist) < 380) {
      this.state = 'chase';
      this.direction = Math.sign(dist) || 1;
      this.vx = this.direction * (this.type === 'boss' ? 130 : 90);
    } else {
      this.state = 'patrol';
      this.vx = this.direction * 60;
    }

    if (this.x < 60) this.direction = 1;
    if (this.x > 2600) this.direction = -1;
    this.x += this.vx * dt;
    this.attackCooldown -= dt;
  }
}
