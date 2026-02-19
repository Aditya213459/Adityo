export const PHYSICS = {
  gravity: 1800,
  moveAccel: 2100,
  friction: 0.84,
  jumpForce: 730,
  maxSpeed: 360,
  dashSpeed: 700,
  dashCooldown: 1.2,
};

export function integratePlayer(player, input, dt, level) {
  if (!player.alive) return;

  if (input.left) player.vx -= PHYSICS.moveAccel * dt;
  if (input.right) player.vx += PHYSICS.moveAccel * dt;
  player.vx *= PHYSICS.friction;
  player.vx = Math.max(-PHYSICS.maxSpeed, Math.min(PHYSICS.maxSpeed, player.vx));

  if (input.jumpPressed) {
    if (player.onGround || player.jumpsUsed < 2) {
      player.vy = -PHYSICS.jumpForce;
      player.onGround = false;
      player.jumpsUsed += 1;
    }
  }

  player.dashTimer -= dt;
  if (input.dashPressed && player.dashTimer <= 0) {
    const dir = input.left ? -1 : 1;
    player.vx = PHYSICS.dashSpeed * dir;
    player.dashTimer = PHYSICS.dashCooldown;
  }

  player.vy += PHYSICS.gravity * dt;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  resolveCollisions(player, level.platforms);
}

function resolveCollisions(player, platforms) {
  player.onGround = false;
  for (const p of platforms) {
    const overlap = player.x < p.x + p.w && player.x + player.w > p.x && player.y < p.y + p.h && player.y + player.h > p.y;
    if (!overlap) continue;

    const prevBottom = player.prevY + player.h;
    if (prevBottom <= p.y) {
      player.y = p.y - player.h;
      player.vy = 0;
      player.onGround = true;
      player.jumpsUsed = 0;
    } else if (player.prevY >= p.y + p.h) {
      player.y = p.y + p.h;
      player.vy = 50;
    } else if (player.prevX + player.w <= p.x) {
      player.x = p.x - player.w;
      player.vx = 0;
    } else if (player.prevX >= p.x + p.w) {
      player.x = p.x + p.w;
      player.vx = 0;
    }
  }
}
