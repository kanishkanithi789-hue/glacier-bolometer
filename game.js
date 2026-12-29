const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayDesc = document.getElementById("overlayDesc");
const startBtn = document.getElementById("startBtn");
const nextLevelBtn = document.getElementById("nextLevelBtn");
const levelTitleEl = document.getElementById("levelTitle");
const scoreCountEl = document.getElementById("scoreCount");
const timerCountEl = document.getElementById("timerCount");
const crystalCountEl = document.getElementById("crystalCount");
const heatCountEl = document.getElementById("heatCount");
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
  if (e.code === "KeyE" && gameState === "playing") {
    rotateNearestMirror();
  }
});

canvas.addEventListener("mousedown", (e) => {
  if (gameState !== "playing") return;
  const rect = canvas.getBoundingClientRect();
  const clickX = ((e.clientX - rect.left) / rect.width) * W + cameraX;
  const clickY = ((e.clientY - rect.top) / rect.height) * H;
  for (const m of mirrors) {
    if (Math.hypot(clickX - m.cx, clickY - m.cy) <= 44) {
      m.angle += Math.PI / 12;
      spawnParticles(m.cx, m.cy, "#7dd3fc", 8, 70);
      break;
    }
  }
});
window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

let gameState = "menu"; // menu | playing | won | gameover
let lastTime = 0;
let cameraX = 0;
let globalTime = 0;
let levelTime = 0;
let timeLimit = 120;
let score = 0;
let currentLevel = 1;

// Snowflakes, fog banks & particles
const snowflakes = Array.from({ length: 110 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  r: 1 + Math.random() * 2.5,
  speedY: 25 + Math.random() * 55,
  speedX: -15 - Math.random() * 25,
  alpha: 0.35 + Math.random() * 0.55,
}));

const fogBanks = Array.from({ length: 14 }, (_, i) => ({
  x: i * 280,
  y: 190 + (i % 3) * 75,
  rx: 150 + (i % 4) * 35,
  ry: 55 + (i % 3) * 18,
  speed: 22 + (i % 3) * 10,
  alpha: 0.16 + (i % 3) * 0.05,
}));

let particles = [];

// Level 1 & Level 2 definitions
const level1Data = {
  platforms: [
    { x: 0, y: 440, w: 340, h: 120, type: "ice" },
    { x: 400, y: 390, w: 170, h: 28, type: "ice" },
    { x: 630, y: 340, w: 160, h: 28, type: "crumble", timer: 0, broken: false },
    { x: 850, y: 370, w: 220, h: 190, type: "ice" },
    { x: 1130, y: 310, w: 160, h: 26, type: "ice" },
    { x: 1360, y: 360, w: 260, h: 200, type: "cave" },
    { x: 1680, y: 410, w: 140, h: 26, type: "crumble", timer: 0, broken: false },
    { x: 1880, y: 350, w: 150, h: 26, type: "moving", baseX: 1880, range: 90, speed: 1.5, dir: 1 },
    { x: 2150, y: 300, w: 210, h: 240, type: "cave" },
    { x: 2420, y: 370, w: 150, h: 26, type: "ice" },
    { x: 2630, y: 310, w: 150, h: 26, type: "crumble", timer: 0, broken: false },
    { x: 2840, y: 360, w: 190, h: 200, type: "cave" },
    { x: 3090, y: 310, w: 140, h: 26, type: "ice" },
    { x: 3280, y: 270, w: 320, h: 290, type: "ice" },
  ],
  spikes: [
    { x: 920, y: 352, w: 48, h: 18 },
    { x: 1470, y: 342, w: 60, h: 18 },
    { x: 2230, y: 282, w: 54, h: 18 },
    { x: 2900, y: 342, w: 54, h: 18 },
  ],
  crystals: [
    { x: 240, y: 395 }, { x: 485, y: 345 }, { x: 710, y: 295 }, { x: 1010, y: 325 },
    { x: 1210, y: 265 }, { x: 1430, y: 315 }, { x: 1750, y: 365 }, { x: 1960, y: 300 },
    { x: 2300, y: 255 }, { x: 2495, y: 325 }, { x: 2705, y: 265 }, { x: 3160, y: 265 },
  ],
  heatSources: [
    { x: 1540, y: 318, r: 18, label: "Geothermal Vent" },
    { x: 2510, y: 328, r: 18, label: "Thermal Core" },
  ],
  mirrors: [
    { cx: 1470, cy: 195, length: 76, angle: 0.68 },
    { cx: 2472, cy: 190, length: 76, angle: 0.68 },
  ],
  iceWalls: [
    { x: 1600, y: 240, w: 24, h: 120, melted: false, progress: 0 },
    { x: 2590, y: 230, w: 24, h: 140, melted: false, progress: 0 },
  ],
  solidBarriers: [
    { x: 1495, y: 250, w: 22, h: 110 }, // Blocks direct low shot to Geothermal Vent; aim over or bounce!
  ],
  snowObstacles: [
    { x: 900, y: 356, r: 14, minX: 860, maxX: 1050, vx: 95 },
    { x: 2200, y: 286, r: 14, minX: 2165, maxX: 2345, vx: 110 },
  ],
};

const level2Data = {
  platforms: [
    { x: 0, y: 450, w: 240, h: 120, type: "ice" },
    { x: 330, y: 400, w: 95, h: 24, type: "ice" },
    { x: 515, y: 345, w: 90, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 700, y: 380, w: 105, h: 24, type: "ice" },
    { x: 900, y: 320, w: 95, h: 24, type: "moving", baseX: 900, range: 75, speed: 2.1, dir: 1 },
    { x: 1120, y: 360, w: 180, h: 200, type: "cave" },
    { x: 1410, y: 410, w: 95, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 1610, y: 350, w: 110, h: 24, type: "ice" },
    { x: 1820, y: 295, w: 95, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 2020, y: 355, w: 190, h: 210, type: "cave" },
    { x: 2320, y: 395, w: 100, h: 24, type: "moving", baseX: 2320, range: 85, speed: 2.3, dir: 1 },
    { x: 2540, y: 330, w: 100, h: 24, type: "ice" },
    { x: 2745, y: 275, w: 95, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 2950, y: 340, w: 160, h: 220, type: "cave" },
    { x: 3240, y: 280, w: 360, h: 280, type: "ice" },
  ],
  spikes: [
    { x: 1185, y: 342, w: 48, h: 18 },
    { x: 2090, y: 337, w: 54, h: 18 },
    { x: 3010, y: 322, w: 48, h: 18 },
  ],
  crystals: [
    { x: 375, y: 355 }, { x: 560, y: 300 }, { x: 750, y: 335 }, { x: 945, y: 270 },
    { x: 1260, y: 315 }, { x: 1455, y: 365 }, { x: 1665, y: 305 }, { x: 1865, y: 250 },
    { x: 2160, y: 310 }, { x: 2590, y: 285 }, { x: 2790, y: 230 }, { x: 3330, y: 235 },
  ],
  heatSources: [
    { x: 1275, y: 310, r: 18, label: "Subglacial Vent" },
    { x: 2180, y: 305, r: 18, label: "Magma Pocket" },
    { x: 3085, y: 295, r: 18, label: "Abyssal Core" },
  ],
  mirrors: [
    { cx: 1192, cy: 185, length: 76, angle: 0.68 },
    { cx: 2092, cy: 180, length: 76, angle: 0.68 },
    { cx: 3012, cy: 175, length: 76, angle: 0.68 },
  ],
  iceWalls: [
    { x: 1320, y: 235, w: 24, h: 125, melted: false, progress: 0 },
    { x: 2200, y: 230, w: 24, h: 125, melted: false, progress: 0 },
    { x: 3100, y: 215, w: 24, h: 125, melted: false, progress: 0 },
  ],
  solidBarriers: [
    { x: 1230, y: 250, w: 22, h: 110 }, // Blocks direct shot to Subglacial Vent across crevasse
    { x: 2135, y: 245, w: 22, h: 110 }, // Blocks direct shot to Magma Pocket
    { x: 3040, y: 235, w: 22, h: 105 }, // Blocks direct shot to Abyssal Core
  ],
  snowObstacles: [
    { x: 1150, y: 346, r: 14, minX: 1135, maxX: 1285, vx: 115 },
    { x: 2050, y: 341, r: 14, minX: 2035, maxX: 2195, vx: 125 },
    { x: 3270, y: 266, r: 15, minX: 3255, maxX: 3410, vx: 135 },
  ],
};

const level3Data = {
  platforms: [
    { x: 0, y: 450, w: 230, h: 120, type: "cave" },
    { x: 320, y: 395, w: 95, h: 24, type: "ice" },
    { x: 500, y: 340, w: 90, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 685, y: 370, w: 170, h: 190, type: "cave" },
    { x: 945, y: 315, w: 95, h: 24, type: "moving", baseX: 945, range: 70, speed: 2.2, dir: 1 },
    { x: 1150, y: 355, w: 185, h: 205, type: "cave" },
    { x: 1430, y: 400, w: 90, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 1620, y: 340, w: 170, h: 220, type: "cave" },
    { x: 1885, y: 290, w: 95, h: 24, type: "ice" },
    { x: 2075, y: 350, w: 195, h: 210, type: "cave" },
    { x: 2370, y: 390, w: 100, h: 24, type: "moving", baseX: 2370, range: 80, speed: 2.4, dir: 1 },
    { x: 2580, y: 330, w: 175, h: 230, type: "cave" },
    { x: 2855, y: 280, w: 95, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 3050, y: 335, w: 165, h: 225, type: "cave" },
    { x: 3310, y: 280, w: 290, h: 280, type: "cave" },
  ],
  spikes: [
    { x: 745, y: 352, w: 48, h: 18 },
    { x: 1215, y: 337, w: 54, h: 18 },
    { x: 1685, y: 322, w: 48, h: 18 },
    { x: 2645, y: 312, w: 54, h: 18 },
  ],
  crystals: [
    { x: 365, y: 350 }, { x: 545, y: 295 }, { x: 805, y: 325 }, { x: 990, y: 265 },
    { x: 1280, y: 310 }, { x: 1475, y: 355 }, { x: 1740, y: 295 }, { x: 1930, y: 245 },
    { x: 2210, y: 305 }, { x: 2420, y: 340 }, { x: 2900, y: 235 }, { x: 3360, y: 235 },
  ],
  heatSources: [
    { x: 810, y: 320, r: 18, label: "Frostbite Vent" },
    { x: 1290, y: 305, r: 18, label: "Cryo-Thermal Node" },
    { x: 2225, y: 300, r: 18, label: "Deep Fissure" },
    { x: 3165, y: 285, r: 18, label: "Heart of the Glacier" },
  ],
  mirrors: [
    { cx: 720, cy: 175, length: 76, angle: 0.68 },
    { cx: 1190, cy: 165, length: 76, angle: 0.68 },
    { cx: 2115, cy: 160, length: 76, angle: 0.68 },
    { cx: 3085, cy: 155, length: 76, angle: 0.68 },
  ],
  iceWalls: [
    { x: 1320, y: 230, w: 24, h: 125, melted: false, progress: 0 },
    { x: 2255, y: 225, w: 24, h: 125, melted: false, progress: 0 },
    { x: 3195, y: 210, w: 24, h: 125, melted: false, progress: 0 },
  ],
  solidBarriers: [
    { x: 765, y: 260, w: 22, h: 110 },
    { x: 1245, y: 245, w: 22, h: 110 },
    { x: 2175, y: 240, w: 22, h: 110 },
    { x: 3120, y: 225, w: 22, h: 110 },
  ],
  snowObstacles: [
    { x: 1170, y: 341, r: 14, minX: 1155, maxX: 1310, vx: 120 },
    { x: 2095, y: 336, r: 14, minX: 2080, maxX: 2245, vx: 135 },
    { x: 3340, y: 266, r: 15, minX: 3320, maxX: 3425, vx: 140 },
  ],
  iceFormations: [
    { x: 180, y: 450, h: 95 },
    { x: 700, y: 370, h: 85 },
    { x: 1640, y: 340, h: 105 },
    { x: 2600, y: 330, h: 95 },
    { x: 3070, y: 335, h: 90 },
  ],
};

const level4Data = {
  platforms: [
    { x: 0, y: 440, w: 210, h: 120, type: "ice" },
    { x: 300, y: 390, w: 90, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 480, y: 340, w: 95, h: 24, type: "moving", baseX: 480, range: 65, speed: 2.2, dir: 1 },
    { x: 700, y: 370, w: 160, h: 190, type: "ice" },
    { x: 960, y: 315, w: 90, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 1150, y: 355, w: 175, h: 205, type: "ice" },
    { x: 1425, y: 395, w: 95, h: 24, type: "moving", baseX: 1425, range: 75, speed: 2.4, dir: 1 },
    { x: 1640, y: 335, w: 165, h: 225, type: "ice" },
    { x: 1900, y: 285, w: 90, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 2090, y: 345, w: 185, h: 215, type: "ice" },
    { x: 2380, y: 385, w: 100, h: 24, type: "moving", baseX: 2380, range: 85, speed: 2.5, dir: 1 },
    { x: 2600, y: 325, w: 170, h: 235, type: "ice" },
    { x: 2870, y: 275, w: 90, h: 24, type: "crumble", timer: 0, broken: false },
    { x: 3060, y: 330, w: 160, h: 230, type: "ice" },
    { x: 3320, y: 275, w: 280, h: 285, type: "ice" },
  ],
  spikes: [
    { x: 755, y: 352, w: 48, h: 18 },
    { x: 1210, y: 337, w: 54, h: 18 },
    { x: 1700, y: 317, w: 48, h: 18 },
    { x: 2660, y: 307, w: 54, h: 18 },
  ],
  crystals: [
    { x: 345, y: 345 }, { x: 525, y: 290 }, { x: 810, y: 325 }, { x: 1005, y: 270 },
    { x: 1270, y: 310 }, { x: 1470, y: 345 }, { x: 1755, y: 290 }, { x: 1945, y: 240 },
    { x: 2215, y: 300 }, { x: 2430, y: 335 }, { x: 2915, y: 230 }, { x: 3370, y: 230 },
  ],
  heatSources: [
    { x: 815, y: 320, r: 18, label: "Alpine Thermal" },
    { x: 1285, y: 305, r: 18, label: "Crevasse Vent" },
    { x: 2230, y: 295, r: 18, label: "Glacier Ridge Core" },
    { x: 3175, y: 280, r: 18, label: "Summit Geothermal" },
  ],
  mirrors: [
    { cx: 730, cy: 170, length: 76, angle: 0.68 },
    { cx: 1190, cy: 160, length: 76, angle: 0.68 },
    { cx: 2130, cy: 155, length: 76, angle: 0.68 },
    { cx: 3095, cy: 150, length: 76, angle: 0.68 },
  ],
  iceWalls: [
    { x: 1315, y: 230, w: 24, h: 125, melted: false, progress: 0 },
    { x: 2260, y: 220, w: 24, h: 125, melted: false, progress: 0 },
    { x: 3205, y: 205, w: 24, h: 125, melted: false, progress: 0 },
  ],
  solidBarriers: [
    { x: 775, y: 260, w: 22, h: 110 },
    { x: 1245, y: 245, w: 22, h: 110 },
    { x: 2185, y: 235, w: 22, h: 110 },
    { x: 3130, y: 220, w: 22, h: 110 },
  ],
  snowObstacles: [
    { x: 1170, y: 341, r: 14, minX: 1155, maxX: 1305, vx: 130 },
    { x: 2110, y: 331, r: 14, minX: 2095, maxX: 2250, vx: 145 },
    { x: 3350, y: 261, r: 15, minX: 3330, maxX: 3430, vx: 150 },
  ],
};

let platforms = [];
let spikes = [];
let crystals = [];
let heatSources = [];
let mirrors = [];
let iceWalls = [];
let solidBarriers = [];
let snowObstacles = [];
let iceFormations = [];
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

function loadLevel(lvl) {
  currentLevel = lvl;
  levelTitleEl.textContent = `GLACIER EXPLORER — LVL ${lvl}`;
  nextLevelBtn.style.display = "none";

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
  levelTime = 0;
  timeLimit = lvl === 4 ? 200 : lvl === 3 ? 180 : lvl === 2 ? 150 : 120;
  if (lvl === 1) score = 0;

  const data = lvl === 4 ? level4Data : lvl === 3 ? level3Data : lvl === 2 ? level2Data : level1Data;
  platforms = data.platforms.map((p) => ({ ...p }));
  spikes = data.spikes.map((s) => ({ ...s }));
  crystals = data.crystals.map((c) => ({ ...c, collected: false }));
  heatSources = data.heatSources.map((h) => ({
    ...h,
    discovered: false,
    revealAlpha: 0,
    indicatorTimer: 0,
    discoveryWave: 0,
    beamFocused: false,
  }));
  mirrors = data.mirrors.map((m) => ({ ...m }));
  iceWalls = data.iceWalls.map((w) => ({ ...w }));
  solidBarriers = (data.solidBarriers || []).map((b) => ({ ...b }));
  snowObstacles = (data.snowObstacles || []).map((o) => ({ ...o, rot: 0 }));
  iceFormations = (data.iceFormations || []).map((f) => ({ ...f }));
  beacon.y = lvl >= 2 ? 205 : 195;
  particles = [];
  cameraX = 0;
  gameState = "playing";
  overlay.classList.add("hidden");
  updateHUD();
}

function resetGame() {
  loadLevel(currentLevel);
}

startBtn.addEventListener("click", () => {
  loadLevel(1);
});

nextLevelBtn.addEventListener("click", () => {
  loadLevel(currentLevel < 4 ? currentLevel + 1 : 1);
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
  scoreCountEl.textContent = `Score: ${score}`;
  const remaining = Math.max(0, timeLimit - levelTime);
  const mins = String(Math.floor(remaining / 60)).padStart(2, "0");
  const secs = String(Math.floor(remaining % 60)).padStart(2, "0");
  timerCountEl.textContent = `Time: ${mins}:${secs}`;
  timerCountEl.style.color = remaining <= 20 ? "#f87171" : "#cdeaff";

  const collected = crystals.filter((c) => c.collected).length;
  crystalCountEl.textContent = `Crystals: ${collected} / ${crystals.length}`;

  const discoveredHeat = heatSources.filter((h) => h.discovered).length;
  heatCountEl.textContent = `Heat Sources: ${discoveredHeat} / ${heatSources.length}`;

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

  // Update drifting fog banks
  for (const f of fogBanks) {
    f.x += f.speed * dt;
    if (f.x - f.rx > WORLD_WIDTH) {
      f.x = -f.rx;
    }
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

  levelTime += dt;
  if (levelTime >= timeLimit) {
    gameState = "gameover";
    updateHUD();
    overlayTitle.textContent = "TIME EXPIRED!";
    overlayDesc.textContent = `You ran out of time before discovering all ${heatSources.length} heat sources and reaching the Summit Beacon.`;
    startBtn.textContent = "Retry Level";
    nextLevelBtn.style.display = "none";
    overlay.classList.remove("hidden");
    return;
  }
  if (player.invulnTimer > 0) player.invulnTimer -= dt;

  // Update moving & crumbling platforms
  for (const p of platforms) {
    if (p.type === "moving") {
      p.prevX = p.x;
      p.x = p.baseX + Math.sin(globalTime * p.speed) * p.range;
      p.dx = p.x - p.prevX;
    } else if (p.type === "crumble" && !p.broken && p.timer > 0) {
      p.timer += dt;
      if (p.timer > 0.55) {
        p.broken = true;
        spawnParticles(p.x + p.w / 2, p.y + 10, "#9be7ff", 12, 110);
      }
    }
  }

  // Update dangerous snow obstacles
  for (const o of snowObstacles) {
    o.x += o.vx * dt;
    o.rot += (o.vx * dt) / o.r;
    if (o.x - o.r < o.minX) {
      o.x = o.minX + o.r;
      o.vx = Math.abs(o.vx);
    } else if (o.x + o.r > o.maxX) {
      o.x = o.maxX - o.r;
      o.vx = -Math.abs(o.vx);
    }
    if (circleRectOverlap(o.x, o.y, o.r - 2, player.x + 3, player.y + 3, player.w - 6, player.h - 4)) {
      damagePlayer();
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
  for (const w of iceWalls) {
    if (w.melted) continue;
    if (rectsOverlap(player.x, player.y, player.w, player.h, w.x, w.y, w.w, w.h)) {
      if (player.vx > 0) player.x = w.x - player.w;
      else if (player.vx < 0) player.x = w.x + w.w;
      player.vx = 0;
    }
  }
  for (const b of solidBarriers) {
    if (rectsOverlap(player.x, player.y, player.w, player.h, b.x, b.y, b.w, b.h)) {
      if (player.vx > 0) player.x = b.x - player.w;
      else if (player.vx < 0) player.x = b.x + b.w;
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
        if (p.type === "moving" && p.dx) {
          player.x += p.dx;
        }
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
      score += 100;
      spawnParticles(c.x, c.y, "#67e8f9", 12, 110);
      updateHUD();
    }
  }

  // Reach summit beacon
  const allHeatFound = heatSources.every((h) => h.discovered);
  if (allHeatFound && rectsOverlap(player.x, player.y, player.w, player.h, beacon.x, beacon.y, beacon.w, beacon.h)) {
    gameState = "won";
    const timeBonus = Math.max(0, Math.round((timeLimit - levelTime) * 5));
    score += timeBonus;
    updateHUD();
    const collected = crystals.filter((c) => c.collected).length;
    const mins = String(Math.floor(levelTime / 60)).padStart(2, "0");
    const secs = String(Math.floor(levelTime % 60)).padStart(2, "0");
    overlayTitle.textContent = `LEVEL ${currentLevel} COMPLETE!`;
    overlayDesc.textContent = `Clear Time: ${mins}:${secs} | Score: ${score} (+${timeBonus} time bonus) | Crystals: ${collected}/${crystals.length} | Heat Sources: ${heatSources.length}/${heatSources.length}`;
    startBtn.textContent = "Replay";
    nextLevelBtn.style.display = currentLevel < 4 ? "inline-block" : "none";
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

  // Check if bolometer beam reaches any hidden heat sources or ice walls
  const segments = castBolometerBeam(sensorX, sensorY, mouse.angle, 720, 3);
  for (const h of heatSources) h.beamFocused = false;
  for (const seg of segments) {
    for (const h of heatSources) {
      if (segmentCircleIntersect(seg.x1, seg.y1, seg.x2, seg.y2, h.x, h.y, h.r + 12)) {
        h.beamFocused = true;
        if (!h.discovered) {
          h.discovered = true;
          h.indicatorTimer = 2.6;
          h.discoveryWave = 1;
          score += 250;
          spawnParticles(h.x, h.y, "#fb923c", 22, 145);
        }
      }
    }
    for (const w of iceWalls) {
      if (!w.melted && seg.hit && seg.x2 >= w.x - 4 && seg.x2 <= w.x + w.w + 4 && seg.y2 >= w.y - 4 && seg.y2 <= w.y + w.h + 4) {
        w.progress += dt;
        if (Math.random() < dt * 12) spawnParticles(seg.x2, seg.y2, "#bae6fd", 2, 60);
        if (w.progress >= 0.45) {
          w.melted = true;
          score += 150;
          spawnParticles(w.x + w.w / 2, w.y + w.h / 2, "#7dd3fc", 20, 140);
        }
      }
    }
  }

  for (const h of heatSources) {
    if (h.discovered) {
      h.revealAlpha = Math.min(1, h.revealAlpha + dt * 2.5);
      if (h.indicatorTimer > 0) h.indicatorTimer -= dt;
      if (h.discoveryWave > 0) h.discoveryWave = Math.max(0, h.discoveryWave - dt * 1.4);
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

function circleRectOverlap(cx, cy, cr, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= cr * cr;
}

function drawBackground() {
  // Cave factor: 0 outside, 1 inside dark caves (x: 1340..3020)
  const caveFactor = getCaveFactor(player.x);

  // Sky gradient (deeper indigo/violet abyss in Level 2)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
  const topSky = currentLevel === 2 ? "#110d2e" : "#0b1d33";
  const midSky = currentLevel === 2 ? "#1d1b4b" : "#163859";
  const botSky = currentLevel === 2 ? "#2e3168" : "#285c82";
  skyGrad.addColorStop(0, lerpColor(topSky, "#04070d", caveFactor));
  skyGrad.addColorStop(0.55, lerpColor(midSky, "#08101a", caveFactor));
  skyGrad.addColorStop(1, lerpColor(botSky, "#0b1522", caveFactor));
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
  if (currentLevel === 3) return 1;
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

    // Expanding discovery shockwave animation
    if (h.discoveryWave > 0) {
      const waveR = 14 + (1 - h.discoveryWave) * 58;
      ctx.save();
      ctx.globalAlpha = h.discoveryWave * 0.85;
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(h.x, h.y, waveR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Discovery indicator ring & label (sensor beam cuts through drifting fog!)
    const fogObscure = h.beamFocused ? 0 : getFogDensityAt(h.x, h.y - 20);
    ctx.globalAlpha = h.revealAlpha * Math.max(0.15, 1 - fogObscure);
    ctx.shadowBlur = h.beamFocused ? 12 : 0;
    ctx.shadowColor = "#fb923c";
    ctx.strokeStyle = h.beamFocused ? "#fef08a" : "#fdba74";
    ctx.lineWidth = h.beamFocused ? 2.2 : 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(h.x, h.y, 24, globalTime * 1.5, globalTime * 1.5 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing target reticle brackets when sensor beam locks on through fog
    if (h.beamFocused) {
      const r = 30 + Math.sin(globalTime * 10) * 2;
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(h.x + sx * r, h.y + sy * (r - 8));
        ctx.lineTo(h.x + sx * r, h.y + sy * r);
        ctx.lineTo(h.x + sx * (r - 8), h.y + sy * r);
        ctx.stroke();
      }
    }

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

function getMirrorEndpoints(m) {
  const half = m.length / 2;
  return {
    x1: m.cx - Math.cos(m.angle) * half,
    y1: m.cy - Math.sin(m.angle) * half,
    x2: m.cx + Math.cos(m.angle) * half,
    y2: m.cy + Math.sin(m.angle) * half,
  };
}

function rotateNearestMirror() {
  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;
  let best = null;
  let bestDist = 140;
  for (const m of mirrors) {
    const d = Math.hypot(px - m.cx, py - m.cy);
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  if (best) {
    best.angle += Math.PI / 12;
    spawnParticles(best.cx, best.cy, "#7dd3fc", 8, 70);
  }
}

function castBolometerBeam(originX, originY, angle, maxDist = 720, maxBounces = 3) {
  const segments = [];
  let cx = originX;
  let cy = originY;
  let dx = Math.cos(angle);
  let dy = Math.sin(angle);
  let remaining = maxDist;
  const step = 6;

  for (let b = 0; b <= maxBounces && remaining > 0; b++) {
    let x = cx;
    let y = cy;
    let hit = false;

    for (let d = 0; d < remaining; d += step) {
      const nx = x + dx * step;
      const ny = y + dy * step;

      // Check reflective ice mirrors
      let bounced = false;
      for (const m of mirrors) {
        const ep = getMirrorEndpoints(m);
        const hitPt = lineIntersect(x, y, nx, ny, ep.x1, ep.y1, ep.x2, ep.y2);
        if (hitPt) {
          segments.push({ x1: cx, y1: cy, x2: hitPt.x, y2: hitPt.y, hit: true });
          const mx = ep.x2 - ep.x1;
          const my = ep.y2 - ep.y1;
          const len = Math.hypot(mx, my) || 1;
          let normX = -my / len;
          let normY = mx / len;
          if (dx * normX + dy * normY > 0) {
            normX = -normX;
            normY = -normY;
          }
          const dot = dx * normX + dy * normY;
          dx = dx - 2 * dot * normX;
          dy = dy - 2 * dot * normY;
          cx = hitPt.x + dx * 4;
          cy = hitPt.y + dy * 4;
          remaining -= d;
          bounced = true;
          break;
        }
      }
      if (bounced) {
        hit = true;
        break;
      }

      x = nx;
      y = ny;

      if (x < 0 || x > WORLD_WIDTH || y < 0 || y > H) {
        segments.push({ x1: cx, y1: cy, x2: x, y2: y, hit: true });
        return segments;
      }
      for (const p of platforms) {
        if (!p.broken && x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) {
          segments.push({ x1: cx, y1: cy, x2: x, y2: y, hit: true });
          return segments;
        }
      }
      for (const w of iceWalls) {
        if (!w.melted && x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h) {
          segments.push({ x1: cx, y1: cy, x2: x, y2: y, hit: true });
          return segments;
        }
      }
      for (const b of solidBarriers) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          segments.push({ x1: cx, y1: cy, x2: x, y2: y, hit: true });
          return segments;
        }
      }
    }

    if (!hit) {
      segments.push({ x1: cx, y1: cy, x2: x, y2: y, hit: false });
      break;
    }
  }
  return segments;
}

function lineIntersect(x1, y1, x2, y2, x3, y3, x4, y4) {
  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-6) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
  }
  return null;
}

function drawBolometer() {
  const originX = player.x + player.w / 2;
  const originY = player.y + 18;
  const segments = castBolometerBeam(originX, originY, mouse.angle, 720, 3);

  ctx.save();

  for (const seg of segments) {
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();

    const beamGrad = ctx.createLinearGradient(seg.x1, seg.y1, seg.x2, seg.y2);
    beamGrad.addColorStop(0, "rgba(254, 240, 138, 0.95)");
    beamGrad.addColorStop(0.5, "rgba(103, 232, 249, 0.85)");
    beamGrad.addColorStop(1, "rgba(56, 189, 248, 0.25)");
    ctx.strokeStyle = beamGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();

    if (seg.hit) {
      ctx.shadowColor = "#67e8f9";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#e0f2fe";
      ctx.beginPath();
      ctx.arc(seg.x2, seg.y2, 4.5 + Math.sin(globalTime * 14) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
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
  const lightRadius = currentLevel === 3 ? 185 : 240;

  ctx.save();
  const rad = ctx.createRadialGradient(screenX, screenY, 30, screenX, screenY, lightRadius);
  rad.addColorStop(0, "rgba(0, 0, 0, 0)");
  rad.addColorStop(0.55, `rgba(3, 8, 16, ${(currentLevel === 3 ? 0.65 : 0.45) * caveFactor})`);
  rad.addColorStop(1, `rgba(2, 6, 12, ${(currentLevel === 3 ? 0.94 : 0.84) * caveFactor})`);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function getFogDensityAt(x, y) {
  let density = 0;
  for (const f of fogBanks) {
    const dx = (x - f.x) / f.rx;
    const dy = (y - f.y) / f.ry;
    const distSq = dx * dx + dy * dy;
    if (distSq < 1) {
      density += (1 - distSq) * 0.85;
    }
  }
  return Math.min(0.85, density);
}

function drawFog() {
  ctx.save();
  for (const f of fogBanks) {
    const grad = ctx.createRadialGradient(f.x, f.y, 10, f.x, f.y, f.rx);
    grad.addColorStop(0, `rgba(186, 230, 253, ${f.alpha})`);
    grad.addColorStop(0.6, `rgba(148, 163, 184, ${f.alpha * 0.5})`);
    grad.addColorStop(1, "rgba(148, 163, 184, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y, f.rx, f.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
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

function drawPuzzlesAndTutorials() {
  // Mysterious glowing ice formations (Level 3)
  for (const f of iceFormations) {
    ctx.save();
    const glow = 0.45 + Math.sin(globalTime * 2.5 + f.x) * 0.2;
    ctx.fillStyle = `rgba(103, 232, 249, ${glow * 0.35})`;
    ctx.strokeStyle = `rgba(167, 139, 250, ${glow})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.x - 16, f.y);
    ctx.lineTo(f.x - 4, f.y - f.h);
    ctx.lineTo(f.x + 12, f.y - f.h * 0.65);
    ctx.lineTo(f.x + 20, f.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Reflective Ice Mirrors (rotatable panels)
  for (const m of mirrors) {
    const ep = getMirrorEndpoints(m);
    ctx.save();
    ctx.shadowColor = "#7dd3fc";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "#e0f7ff";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ep.x1, ep.y1);
    ctx.lineTo(ep.x2, ep.y2);
    ctx.stroke();

    // Pivot hub
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(m.cx, m.cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Meltable Ice Walls
  for (const w of iceWalls) {
    if (w.melted) continue;
    ctx.save();
    ctx.fillStyle = "rgba(125, 211, 252, 0.55)";
    ctx.strokeStyle = "#bae6fd";
    ctx.lineWidth = 2;
    ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.strokeRect(w.x, w.y, w.w, w.h);
    ctx.restore();
  }

  // Solid Ice Barriers (block beams & movement)
  for (const b of solidBarriers) {
    ctx.save();
    ctx.fillStyle = "#0f2942";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.restore();
  }

  // Dangerous rolling snow obstacles
  for (const o of snowObstacles) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot);
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.arc(0, 0, o.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(-3, -o.r + 3, 6, 4);
    ctx.fillRect(-3, o.r - 7, 6, 4);
    ctx.restore();
  }

  // Simple in-world tutorial hints
  ctx.save();
  ctx.font = "13px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(224, 247, 255, 0.85)";
  ctx.fillText("Move: A/D or Arrows  |  Jump: Space  |  Aim Beam: Mouse", 220, 290);
  ctx.fillText("Bounce beam off Ice Mirror to melt the Ice Wall!", 1500, 145);
  ctx.restore();
}

function render() {
  drawBackground();

  ctx.save();
  ctx.translate(-cameraX, 0);
  drawPlatforms();
  drawPuzzlesAndTutorials();
  drawSpikes();
  drawHeatSources();
  drawCrystals();
  drawBeacon();
  drawPlayer();
  drawBolometer();
  drawParticles();
  drawFog();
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
