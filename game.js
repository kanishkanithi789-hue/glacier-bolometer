const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayDesc = document.getElementById("overlayDesc");
const startBtn = document.getElementById("startBtn");
const crystalCountEl = document.getElementById("crystalCount");
const heatCountEl = document.getElementById("heatCount");
const zoneLabelEl = document.getElementById("zoneLabel");
const livesCountEl = document.getElementById("livesCount");

const W = canvas.width;
const H = canvas.height;
const WORLD_WIDTH = 3600;
const GRAVITY = 1550;

// Input state
const keys = {};
const mouse = { x: W * 0.65, y: H * 0.45, angle: 0 };

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * W;
  mouse.y = ((e.clientY - rect.top) / rect.height) * H;
});
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
    e.preventDefault();
  }
  keys[e.code] = true;
  if (e.code === "KeyR" && gameState !== "menu") {
    resetGame();
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

let gameState = "menu"; // menu | playing | won | gameover
let lastTime = 0;
let cameraX = 0;
let globalTime = 0;

// Snowflakes & particles
const snowflakes = Array.from({ length: 110 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  r: 1 + Math.random() * 2.5,
  speedY: 25 + Math.random() * 55,
  speedX: -15 - Math.random() * 25,
  alpha: 0.35 + Math.random() * 0.55,
}));

let particles = [];

// Level definition: Frozen Ridge (0..1400) -> Dark Ice Caves (1400..2950) -> Summit Beacon (2950..3600)
const platforms = [
  // Starting Frozen Ridge
  { x: 0, y: 440, w: 340, h: 120, type: "ice" },
  { x: 400, y: 390, w: 170, h: 28, type: "ice" },
  { x: 630, y: 340, w: 160, h: 28, type: "crumble", timer: 0, broken: false },
  { x: 850, y: 370, w: 220, h: 190, type: "ice" },
  { x: 1130, y: 310, w: 160, h: 26, type: "ice" },

  // Cave Entrance & Dark Caves
  { x: 1360, y: 360, w: 260, h: 200, type: "cave" },
  { x: 1680, y: 410, w: 140, h: 26, type: "crumble", timer: 0, broken: false },
  { x: 1880, y: 350, w: 150, h: 26, type: "moving", baseX: 1880, range: 90, speed: 1.5, dir: 1 },
  { x: 2150, y: 300, w: 210, h: 240, type: "cave" },
  { x: 2420, y: 370, w: 150, h: 26, type: "ice" },
  { x: 2630, y: 310, w: 150, h: 26, type: "crumble", timer: 0, broken: false },
  { x: 2840, y: 360, w: 190, h: 200, type: "cave" },

  // Exit & Summit Beacon
  { x: 3090, y: 310, w: 140, h: 26, type: "ice" },
  { x: 3280, y: 270, w: 320, h: 290, type: "ice" },
];

const spikes = [
  { x: 920, y: 352, w: 48, h: 18 },
  { x: 1470, y: 342, w: 60, h: 18 },
  { x: 2230, y: 282, w: 54, h: 18 },
  { x: 2900, y: 342, w: 54, h: 18 },
];

const initialCrystals = [
  { x: 240, y: 395 },
  { x: 485, y: 345 },
  { x: 710, y: 295 },
  { x: 1010, y: 325 },
  { x: 1210, y: 265 },
  { x: 1430, y: 315 },
  { x: 1750, y: 365 },
  { x: 1960, y: 300 },
  { x: 2300, y: 255 },
  { x: 2495, y: 325 },
  { x: 2705, y: 265 },
  { x: 3160, y: 265 },
];

let crystals = [];
const initialHeatSources = [
  { x: 1540, y: 318, r: 18, label: "Geothermal Vent" },
  { x: 2510, y: 328, r: 18, label: "Thermal Core" },
];
let heatSources = [];
const beacon = { x: 3440, y: 195, w: 44, h: 75 };

const player = {
  x: 80,
  y: 360,
  w: 28,
  h: 42,
  vx: 0,
  vy: 0,
  facing: 1,
  onGround: false,
  coyoteTimer: 0,
  jumpBuffer: 0,
  lives: 3,
  invulnTimer: 0,
  animTime: 0,
  checkpointX: 80,
  checkpointY: 360,
};

function resetGame() {
  player.x = 80;
  player.y = 360;
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;
  player.onGround = false;
  player.lives = 3;
  player.invulnTimer = 0;
  player.checkpointX = 80;
  player.checkpointY = 360;

  platforms.forEach((p) => {
    if (p.type === "crumble") {
      p.timer = 0;
      p.broken = false;
    }
    if (p.type === "moving") {
      p.x = p.baseX;
    }
  });

  crystals = initialCrystals.map((c) => ({ ...c, collected: false }));
  heatSources = initialHeatSources.map((h) => ({ ...h, discovered: false, revealAlpha: 0, indicatorTimer: 0 }));
  particles = [];
  cameraX = 0;
  gameState = "playing";
  overlay.classList.add("hidden");
  updateHUD();
}

startBtn.addEventListener("click", () => {
  resetGame();
});

function spawnParticles(x, y, color, count = 8, speed = 80) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const mag = (0.3 + Math.random() * 0.7) * speed;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * mag,
      vy: Math.sin(angle) * mag - 25,
      life: 0.35 + Math.random() * 0.35,
      maxLife: 0.7,
      size: 2 + Math.random() * 3,
      color,
    });
  }
}

function updateHUD() {
  const collected = crystals.filter((c) => c.collected).length;
  crystalCountEl.textContent = `Crystals: ${collected} / ${crystals.length}`;

  const discoveredHeat = heatSources.filter((h) => h.discovered).length;
  heatCountEl.textContent = `Heat Sources: ${discoveredHeat} / ${heatSources.length}`;

  if (player.x < 1340) {
    zoneLabelEl.textContent = "Zone: Frozen Ridge";
  } else if (player.x < 3030) {
    zoneLabelEl.textContent = "Zone: Dark Ice Caves";
  } else {
    zoneLabelEl.textContent = "Zone: Summit Beacon";
  }

  livesCountEl.textContent = "Warmth: " + "♥".repeat(Math.max(0, player.lives));
}

function damagePlayer() {
  if (player.invulnTimer > 0) return;
  player.lives -= 1;
  player.invulnTimer = 1.2;
  spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#ff7b7b", 14, 140);
  updateHUD();

  if (player.lives <= 0) {
    gameState = "gameover";
    overlayTitle.textContent = "FROZEN IN THE DARK";
    overlayDesc.textContent = "Your warmth ran out in the glacier. Ready to try the expedition again?";
    startBtn.textContent = "Retry Expedition";
    overlay.classList.remove("hidden");
  } else {
    player.x = player.checkpointX;
    player.y = player.checkpointY;
    player.vx = 0;
    player.vy = 0;
  }
}

function update(dt) {
  globalTime += dt;

  // Update snowflakes
  for (const s of snowflakes) {
    s.x += s.speedX * dt;
    s.y += s.speedY * dt;
    if (s.y > H) {
      s.y = -5;
      s.x = Math.random() * W;
    }
    if (s.x < 0) s.x = W;
  }

  // Update particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 220 * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  if (gameState !== "playing") return;

  if (player.invulnTimer > 0) player.invulnTimer -= dt;

  // Update moving & crumbling platforms
  for (const p of platforms) {
    if (p.type === "moving") {
      p.x = p.baseX + Math.sin(globalTime * p.speed) * p.range;
    } else if (p.type === "crumble" && !p.broken && p.timer > 0) {
      p.timer += dt;
      if (p.timer > 0.55) {
        p.broken = true;
        spawnParticles(p.x + p.w / 2, p.y + 10, "#9be7ff", 12, 110);
      }
    }
  }

  // Horizontal movement with icy inertia
  const moveLeft = keys["ArrowLeft"] || keys["KeyA"];
  const moveRight = keys["ArrowRight"] || keys["KeyD"];
  const maxSpeed = 270;
  const accel = player.onGround ? 1200 : 850;
  const friction = player.onGround ? 520 : 120; // Slippery ice feel

  if (moveLeft) {
    player.vx = Math.max(-maxSpeed, player.vx - accel * dt);
    player.facing = -1;
  } else if (moveRight) {
    player.vx = Math.min(maxSpeed, player.vx + accel * dt);
    player.facing = 1;
  } else {
    if (Math.abs(player.vx) <= friction * dt) {
      player.vx = 0;
    } else {
      player.vx -= Math.sign(player.vx) * friction * dt;
    }
  }

  // Jump with coyote time and jump buffer
  const jumpPressed = keys["Space"] || keys["ArrowUp"] || keys["KeyW"];
  if (jumpPressed) {
    player.jumpBuffer = 0.12;
  } else if (player.jumpBuffer > 0) {
    player.jumpBuffer -= dt;
  }

  if (player.onGround) {
    player.coyoteTimer = 0.11;
  } else if (player.coyoteTimer > 0) {
    player.coyoteTimer -= dt;
  }

  if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
    player.vy = -575;
    player.onGround = false;
    player.coyoteTimer = 0;
    player.jumpBuffer = 0;
    spawnParticles(player.x + player.w / 2, player.y + player.h, "#e0f7ff", 7, 70);
  }

  // Gravity
  player.vy = Math.min(900, player.vy + GRAVITY * dt);

  // Move X & collide
  player.x += player.vx * dt;
  if (player.x < 0) {
    player.x = 0;
    player.vx = 0;
  }
  if (player.x + player.w > WORLD_WIDTH) {
    player.x = WORLD_WIDTH - player.w;
    player.vx = 0;
  }

  for (const p of platforms) {
    if (p.broken) continue;
    if (rectsOverlap(player.x, player.y, player.w, player.h, p.x, p.y, p.w, p.h)) {
      if (player.vx > 0) {
        player.x = p.x - player.w;
      } else if (player.vx < 0) {
        player.x = p.x + p.w;
      }
      player.vx = 0;
    }
  }

  // Move Y & collide
  const prevOnGround = player.onGround;
  player.onGround = false;
  player.y += player.vy * dt;

  for (const p of platforms) {
    if (p.broken) continue;
    if (rectsOverlap(player.x, player.y, player.w, player.h, p.x, p.y, p.w, p.h)) {
      if (player.vy > 0) {
        player.y = p.y - player.h;
        if (!prevOnGround && player.vy > 220) {
          spawnParticles(player.x + player.w / 2, player.y + player.h, "#d8f3ff", 6, 60);
        }
        player.vy = 0;
        player.onGround = true;
        if (p.type === "crumble" && p.timer === 0) {
          p.timer = 0.01;
        }
      } else if (player.vy < 0) {
        player.y = p.y + p.h;
        player.vy = 0;
      }
    }
  }

  // Update checkpoints
  if (player.onGround) {
    if (player.x > 1360 && player.checkpointX < 1380) {
      player.checkpointX = 1400;
      player.checkpointY = 300;
    } else if (player.x > 2150 && player.checkpointX < 2170) {
      player.checkpointX = 2170;
      player.checkpointY = 240;
    }
  }

  // Fall into chasm
  if (player.y > H + 60) {
    damagePlayer();
  }

  // Spike collisions
  for (const s of spikes) {
    if (rectsOverlap(player.x + 4, player.y + 4, player.w - 8, player.h - 4, s.x, s.y, s.w, s.h)) {
      damagePlayer();
    }
  }

  // Collect crystals
  for (const c of crystals) {
    if (!c.collected && rectsOverlap(player.x, player.y, player.w, player.h, c.x - 12, c.y - 12, 24, 24)) {
      c.collected = true;
      spawnParticles(c.x, c.y, "#67e8f9", 12, 110);
      updateHUD();
    }
  }

  // Reach summit beacon
  if (rectsOverlap(player.x, player.y, player.w, player.h, beacon.x, beacon.y, beacon.w, beacon.h)) {
    gameState = "won";
    const collected = crystals.filter((c) => c.collected).length;
    overlayTitle.textContent = "EXPEDITION COMPLETE!";
    overlayDesc.textContent = `You braved the dark ice caves and reached the Summit Beacon with ${collected} of ${crystals.length} crystals!`;
    startBtn.textContent = "Play Again";
    overlay.classList.remove("hidden");
  }

  player.animTime += dt * (Math.abs(player.vx) > 15 ? 8 : 2);

  // Smooth camera follow
  const targetCamX = Math.max(0, Math.min(WORLD_WIDTH - W, player.x - W * 0.38));
  cameraX += (targetCamX - cameraX) * Math.min(1, dt * 7);

  // Update bolometer aim angle toward mouse
  const sensorX = player.x + player.w / 2;
  const sensorY = player.y + 18;
  const worldMouseX = mouse.x + cameraX;
  const worldMouseY = mouse.y;
  mouse.angle = Math.atan2(worldMouseY - sensorY, worldMouseX - sensorX);

  // Check if bolometer beam reaches any hidden heat sources
  const beam = castBolometerBeam(sensorX, sensorY, mouse.angle, 720);
  for (const h of heatSources) {
    if (!h.discovered && segmentCircleIntersect(sensorX, sensorY, beam.endX, beam.endY, h.x, h.y, h.r + 8)) {
      h.discovered = true;
      h.indicatorTimer = 2.6;
      spawnParticles(h.x, h.y, "#fb923c", 18, 130);
    }
    if (h.discovered) {
      h.revealAlpha = Math.min(1, h.revealAlpha + dt * 2.5);
      if (h.indicatorTimer > 0) h.indicatorTimer -= dt;
      if (Math.random() < dt * 6) {
        spawnParticles(h.x + (Math.random() - 0.5) * 14, h.y - 4, "#f97316", 1, 35);
      }
    }
  }

  updateHUD();
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function drawBackground() {
  // Cave factor: 0 outside, 1 inside dark caves (x: 1340..3020)
  const caveFactor = getCaveFactor(player.x);

  // Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
  skyGrad.addColorStop(0, lerpColor("#0b1d33", "#04070d", caveFactor));
  skyGrad.addColorStop(0.55, lerpColor("#163859", "#08101a", caveFactor));
  skyGrad.addColorStop(1, lerpColor("#285c82", "#0b1522", caveFactor));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, H);

  // Aurora Borealis (visible outside caves)
  if (caveFactor < 0.95) {
    ctx.save();
    ctx.globalAlpha = (1 - caveFactor) * 0.32;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 110 + i * 28);
      for (let x = 0; x <= W; x += 40) {
        const y = 95 + i * 25 + Math.sin(x * 0.008 + globalTime * 0.7 + i) * 24;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      const aurGrad = ctx.createLinearGradient(0, 40, 0, 190);
      aurGrad.addColorStop(0, "rgba(56, 239, 125, 0)");
      aurGrad.addColorStop(0.5, i % 2 === 0 ? "#38ef7d" : "#56ccf2");
      aurGrad.addColorStop(1, "rgba(56, 239, 125, 0)");
      ctx.fillStyle = aurGrad;
      ctx.fill();
    }
    ctx.restore();
  }

  // Distant frozen mountains (parallax)
  drawMountains(0.18, "#14304d", 240, 120, caveFactor);
  drawMountains(0.35, "#1d456b", 300, 95, caveFactor);

  // Dark cave ceiling & stalactites in world space
  ctx.save();
  ctx.translate(-cameraX, 0);
  const caveStart = 1320;
  const caveEnd = 3040;
  ctx.fillStyle = "#060c14";
  ctx.fillRect(caveStart, 0, caveEnd - caveStart, 65);

  for (let x = caveStart + 20; x < caveEnd - 20; x += 68) {
    const stalH = 35 + ((x * 17) % 45);
    ctx.beginPath();
    ctx.moveTo(x, 60);
    ctx.lineTo(x + 16, 60 + stalH);
    ctx.lineTo(x + 32, 60);
    ctx.closePath();
    ctx.fillStyle = "#0d1b2a";
    ctx.fill();
  }
  ctx.restore();
}

function drawMountains(parallax, color, baseY, amp, caveFactor) {
  ctx.save();
  ctx.fillStyle = lerpColor(color, "#08111c", caveFactor);
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W + 60; x += 60) {
    const worldX = x + cameraX * parallax;
    const peak = Math.abs(Math.sin(worldX * 0.0045)) * amp + Math.cos(worldX * 0.011) * (amp * 0.3);
    ctx.lineTo(x, baseY - peak);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function getCaveFactor(x) {
  if (x < 1200) return 0;
  if (x < 1450) return (x - 1200) / 250;
  if (x < 2900) return 1;
  if (x < 3150) return 1 - (x - 2900) / 250;
  return 0;
}

function lerpColor(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
  const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
  const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function drawPlatforms() {
  for (const p of platforms) {
    if (p.broken) continue;

    let shakeX = 0;
    if (p.type === "crumble" && p.timer > 0) {
      shakeX = Math.sin(globalTime * 55) * 3;
    }

    const px = p.x + shakeX;
    const py = p.y;

    if (p.type === "cave") {
      ctx.fillStyle = "#162638";
      ctx.fillRect(px, py, p.w, p.h);
      ctx.fillStyle = "#2b4c6e";
      ctx.fillRect(px, py, p.w, 8);
    } else {
      // Ice platform
      const grad = ctx.createLinearGradient(px, py, px, py + p.h);
      grad.addColorStop(0, p.type === "crumble" ? "#bae6fd" : "#e0f7ff");
      grad.addColorStop(0.25, "#7dd3fc");
      grad.addColorStop(1, "#0369a1");
      ctx.fillStyle = grad;
      ctx.fillRect(px, py, p.w, p.h);

      // Glossy top highlight
      ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
      ctx.fillRect(px + 2, py + 2, p.w - 4, 4);

      if (p.type === "crumble") {
        ctx.strokeStyle = "#0c4a6e";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px + p.w * 0.3, py);
        ctx.lineTo(px + p.w * 0.4, py + 14);
        ctx.lineTo(px + p.w * 0.35, py + p.h);
        ctx.stroke();
      }
    }
  }
}

function drawSpikes() {
  for (const s of spikes) {
    const count = Math.floor(s.w / 12);
    for (let i = 0; i < count; i++) {
      const sx = s.x + i * 12;
      ctx.beginPath();
      ctx.moveTo(sx, s.y + s.h);
      ctx.lineTo(sx + 6, s.y);
      ctx.lineTo(sx + 12, s.y + s.h);
      ctx.closePath();
      ctx.fillStyle = "#bae6fd";
      ctx.fill();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function segmentCircleIntersect(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(cx - x1, cy - y1) <= r;
  let t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const nearX = x1 + t * dx;
  const nearY = y1 + t * dy;
  return Math.hypot(cx - nearX, cy - nearY) <= r;
}

function drawHeatSources() {
  for (const h of heatSources) {
    if (!h.discovered) continue;

    const pulse = 1 + Math.sin(globalTime * 6) * 0.14;
    ctx.save();
    ctx.globalAlpha = h.revealAlpha;

    // Outer orange thermal aura
    const aura = ctx.createRadialGradient(h.x, h.y, 4, h.x, h.y, 46 * pulse);
    aura.addColorStop(0, "rgba(255, 165, 0, 0.9)");
    aura.addColorStop(0.45, "rgba(249, 115, 22, 0.45)");
    aura.addColorStop(1, "rgba(249, 115, 22, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 46 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Glowing orange core
    ctx.shadowColor = "#f97316";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#fb923c";
    ctx.beginPath();
    ctx.arc(h.x, h.y, 10 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(h.x, h.y, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Discovery indicator ring & label
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#fdba74";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(h.x, h.y, 24, globalTime * 1.5, globalTime * 1.5 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffedd5";
    ctx.fillText(h.indicatorTimer > 0 ? "HEAT SOURCE DISCOVERED!" : h.label, h.x, h.y - 30);

    ctx.restore();
  }
}

function drawCrystals() {
  for (const c of crystals) {
    if (c.collected) continue;
    const bob = Math.sin(globalTime * 3.5 + c.x) * 4;
    const cx = c.x;
    const cy = c.y + bob;

    ctx.save();
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 12);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fillStyle = "#67e8f9";
    ctx.fill();
    ctx.fillStyle = "#ecfeff";
    ctx.fillRect(cx - 2, cy - 4, 4, 4);
    ctx.restore();
  }
}

function drawBeacon() {
  const bx = beacon.x;
  const by = beacon.y;

  // Pole & base
  ctx.fillStyle = "#334155";
  ctx.fillRect(bx + 18, by + 16, 8, beacon.h - 16);
  ctx.fillStyle = "#64748b";
  ctx.fillRect(bx + 6, by + beacon.h - 10, 32, 10);

  // Glowing lantern top
  ctx.save();
  ctx.shadowColor = "#fbbf24";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(bx + 22, by + 14, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function castBolometerBeam(originX, originY, angle, maxDist = 700) {
  const step = 8;
  const dx = Math.cos(angle) * step;
  const dy = Math.sin(angle) * step;
  let x = originX;
  let y = originY;

  for (let d = 0; d < maxDist; d += step) {
    x += dx;
    y += dy;
    if (x < 0 || x > WORLD_WIDTH || y < 0 || y > H) {
      return { endX: x, endY: y, hit: true };
    }
    for (const p of platforms) {
      if (p.broken) continue;
      if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) {
        return { endX: x, endY: y, hit: true };
      }
    }
  }
  return { endX: x, endY: y, hit: false };
}

function drawBolometer() {
  const originX = player.x + player.w / 2;
  const originY = player.y + 18;
  const beam = castBolometerBeam(originX, originY, mouse.angle, 720);

  ctx.save();

  // Outer glowing beam
  ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.lineTo(beam.endX, beam.endY);
  ctx.stroke();

  // Core radiant beam
  const beamGrad = ctx.createLinearGradient(originX, originY, beam.endX, beam.endY);
  beamGrad.addColorStop(0, "rgba(254, 240, 138, 0.95)");
  beamGrad.addColorStop(0.5, "rgba(103, 232, 249, 0.8)");
  beamGrad.addColorStop(1, "rgba(56, 189, 248, 0.15)");
  ctx.strokeStyle = beamGrad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(originX, originY);
  ctx.lineTo(beam.endX, beam.endY);
  ctx.stroke();

  // Impact glow
  if (beam.hit) {
    ctx.shadowColor = "#67e8f9";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.arc(beam.endX, beam.endY, 5 + Math.sin(globalTime * 14) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rotating bolometer sensor housing
  ctx.translate(originX, originY);
  ctx.rotate(mouse.angle);
  ctx.fillStyle = "#334155";
  ctx.fillRect(-4, -5, 16, 10);
  ctx.fillStyle = "#fbbf24";
  ctx.fillRect(10, -3, 5, 6);

  ctx.restore();
}

function drawPlayer() {
  if (player.invulnTimer > 0 && Math.floor(globalTime * 16) % 2 === 0) return;

  const px = player.x;
  const py = player.y;
  const legSwing = player.onGround && Math.abs(player.vx) > 15 ? Math.sin(player.animTime * 2) * 5 : 0;

  ctx.save();
  // Scarf
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(px + player.w / 2, py + 16);
  ctx.lineTo(px + player.w / 2 - player.facing * 14, py + 19 + Math.sin(globalTime * 8) * 2);
  ctx.stroke();

  // Legs
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(px + 6 + legSwing, py + 30, 6, 12);
  ctx.fillRect(px + 16 - legSwing, py + 30, 6, 12);

  // Parka body
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(px + 4, py + 14, 20, 18);

  // Hood & face
  ctx.fillStyle = "#dc2626";
  ctx.beginPath();
  ctx.arc(px + 14, py + 10, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fde68a";
  ctx.fillRect(px + (player.facing === 1 ? 14 : 6), py + 6, 8, 7);

  // Headlamp
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(px + (player.facing === 1 ? 20 : 4), py + 3, 4, 4);
  ctx.restore();
}

function drawCaveLighting() {
  const caveFactor = getCaveFactor(player.x);
  if (caveFactor <= 0.02) return;

  const screenX = player.x - cameraX + player.w / 2;
  const screenY = player.y + 12;

  ctx.save();
  const rad = ctx.createRadialGradient(screenX, screenY, 35, screenX, screenY, 240);
  rad.addColorStop(0, "rgba(0, 0, 0, 0)");
  rad.addColorStop(0.55, `rgba(3, 8, 16, ${0.45 * caveFactor})`);
  rad.addColorStop(1, `rgba(2, 6, 12, ${0.84 * caveFactor})`);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawSnow() {
  const caveFactor = getCaveFactor(player.x);
  if (caveFactor > 0.85) return;

  ctx.save();
  for (const s of snowflakes) {
    ctx.globalAlpha = s.alpha * (1 - caveFactor);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
    ctx.restore();
  }
}

function render() {
  drawBackground();

  ctx.save();
  ctx.translate(-cameraX, 0);
  drawPlatforms();
  drawSpikes();
  drawHeatSources();
  drawCrystals();
  drawBeacon();
  drawPlayer();
  drawBolometer();
  drawParticles();
  ctx.restore();

  drawCaveLighting();
  drawSnow();
}

function loop(timestamp) {
  const dt = Math.min(0.033, (timestamp - lastTime) / 1000 || 0.016);
  lastTime = timestamp;

  update(dt);
  render();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
