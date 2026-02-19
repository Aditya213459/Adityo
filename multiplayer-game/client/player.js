export class Player {
  constructor({ id, name, x, y, color }) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.x = x; this.y = y;
    this.prevX = x; this.prevY = y;
    this.vx = 0; this.vy = 0;
    this.w = 44; this.h = 64;
    this.health = 100;
    this.maxHealth = 100;
    this.onGround = false;
    this.jumpsUsed = 0;
    this.dashTimer = 0;
    this.attackCooldown = 0;
    this.rangedCooldown = 0;
    this.alive = true;
    this.reviveTimer = 0;
    this.ultMeter = 0;
    this.animationState = 'idle';
  }

  snapshot() {
    return {
      id: this.id,
      x: this.x,
      y: this.y,
      velocityX: this.vx,
      velocityY: this.vy,
      action: this.animationState,
      health: this.health,
    };
  }
}
