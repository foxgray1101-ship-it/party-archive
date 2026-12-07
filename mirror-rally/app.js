/* APP — board rendering and turn flow. The rules live in engine.js. */
import CONFIG from "./game.config.js";
import {
  createGame, rollDie, stepsFor, move, resolveSpace, endRound, nextMinigame,
  applyMinigameScores, standings, winner, spaceOf, player, ITEMS, simulateGame,
} from "./engine.js";
import { MINIGAMES, createMinigame } from "./minigames.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TAU = Math.PI * 2;

document.documentElement.style.setProperty("--accent", CONFIG.accent);
document.documentElement.style.setProperty("--accent-2", CONFIG.accent2 || CONFIG.accent);
$("title").textContent = CONFIG.name;
$("tagline").textContent = CONFIG.tagline;
$("board-name").textContent = CONFIG.boardName;

let g = createGame(CONFIG);
let busy = false;
let anim = null;
let hoverSpace = -1;

const canvas = $("board");
const ctx = canvas.getContext("2d");
let W = 0;
let H = 0;

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function setDice(n) {
  const on = PIPS[n] || [];
  $("dice").innerHTML = Array.from({ length: 9 }, (_, i) => `<i class="${on.includes(i) ? "on" : ""}"></i>`).join("");
  $("dice").setAttribute("aria-label", "dice " + n);
}

function resize() {
  const box = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = box.width;
  H = box.height;
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);

const PAD = () => Math.min(W, H) * 0.11;
const pos = (sp) => ({ x: PAD() + sp.x * (W - PAD() * 2), y: PAD() + sp.y * (H - PAD() * 2) });

const SPACE_STYLE = {
  blue: { fill: "#2a3c33", ring: "#4ec9a0", label: "" },
  red: { fill: "#3a2320", ring: "#b4563e", label: "" },
  star: { fill: "#3a2f18", ring: "#f2c14e", label: "★" },
  shop: { fill: "#2a2a3c", ring: "#7f9bd4", label: "⌂" },
  event: { fill: "#302a3c", ring: "#b08ad4", label: "?" },
  minigame: { fill: "#23303a", ring: "#6fb7d4", label: "▣" },
  bowser: { fill: "#3a1f22", ring: "#d45a6a", label: "✖" },
};

function draw(now = 0) {
  if (!W) resize();
  ctx.clearRect(0, 0, W, H);

  const min = Math.min(W, H);
  const r = Math.max(10, min * 0.019);

  // Road: a dark casing with a faint lit core, so the track reads as a path.
  const road = (width, colour) => {
    ctx.beginPath();
    g.spaces.forEach((sp, i) => {
      const p = pos(sp);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.strokeStyle = colour;
    ctx.stroke();
  };
  road(min * 0.085, "rgba(0,0,0,0.55)");
  road(min * 0.060, "rgba(255,255,255,0.045)");

  // The board's identity sits on the board, not only in the header.
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255,255,255,0.045)";
  ctx.font = `700 ${Math.round(min * 0.07)}px ui-monospace, monospace`;
  ctx.fillText(CONFIG.name.split(" ")[0], W / 2, H / 2 - min * 0.022);
  ctx.fillStyle = "rgba(255,255,255,0.17)";
  ctx.font = `600 ${Math.round(min * 0.016)}px ui-monospace, monospace`;
  ctx.fillText(CONFIG.boardName.toUpperCase(), W / 2, H / 2 + min * 0.026);

  // Spaces
  g.spaces.forEach((sp, i) => {
    const p = pos(sp);
    const st = SPACE_STYLE[sp.type] || SPACE_STYLE.blue;
    const star = st.label === "★";
    const pulse = star ? 1 + 0.07 * Math.sin(now / 380) : 1;
    const hovered = i === hoverSpace;
    const rr = r * (hovered ? 1.18 : 1) * pulse;

    ctx.beginPath();
    ctx.arc(p.x, p.y + 2.5, rr, 0, TAU);
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fill();

    const grd = ctx.createRadialGradient(p.x - rr * 0.35, p.y - rr * 0.45, rr * 0.15, p.x, p.y, rr * 1.15);
    grd.addColorStop(0, st.fill);
    grd.addColorStop(1, "#0b110e");
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr, 0, TAU);
    ctx.fillStyle = grd;
    ctx.fill();
    ctx.lineWidth = hovered ? 3 : 2;
    ctx.strokeStyle = st.ring;
    ctx.stroke();

    if (st.label) {
      ctx.fillStyle = st.ring;
      ctx.font = `700 ${Math.round(rr * 1.02)}px ui-monospace, monospace`;
      ctx.fillText(st.label, p.x, p.y + 1);
    }
  });

  // Tokens: shadow, pawn body, highlight, halo for whoever is to move.
  const counts = {};
  const seen = {};
  for (const p of g.players) counts[p.pos] = (counts[p.pos] || 0) + 1;
  const activeId = g.over ? null : g.players[g.turn]?.id;

  for (const p of g.players) {
    let base = pos(g.spaces[p.pos]);
    if (anim && anim.id === p.id) {
      const span = 95 * anim.steps + 1;
      const travelled = Math.min(1, (now - anim.t0) / span) * anim.steps;
      const i0 = (anim.from + Math.floor(travelled)) % g.spaces.length;
      const i1 = (anim.from + Math.min(anim.steps, Math.floor(travelled) + 1)) % g.spaces.length;
      const frac = travelled - Math.floor(travelled);
      const a = pos(g.spaces[i0]);
      const b = pos(g.spaces[i1]);
      base = { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac };
    }

    const k = seen[p.pos] || 0;
    seen[p.pos] = k + 1;
    const n = counts[p.pos];
    const off = n > 1 ? (k - (n - 1) / 2) * r * 0.9 : 0;
    const bob = Math.sin(now / 430 + k) * r * 0.06;
    const x = base.x + off;
    const y = base.y - r * 1.15 + bob;

    ctx.beginPath();
    ctx.ellipse(x, base.y + r * 0.15, r * 0.5, r * 0.17, 0, 0, TAU);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fill();

    if (p.id === activeId) {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.95 + Math.sin(now / 500) * 2, 0, TAU);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, TAU);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(0,0,0,0.55)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x - r * 0.19, y - r * 0.21, r * 0.19, 0, TAU);
    ctx.fillStyle = "rgba(255,255,255,0.32)";
    ctx.fill();
  }

  requestAnimationFrame(draw);
}

/* ---------- HUD ---------- */
function renderHud() {
  $("round").textContent = `ROUND ${Math.min(g.round + 1, g.maxRounds)} / ${g.maxRounds}`;
  $("players").innerHTML = g.players
    .map((p) => {
      const active = p.id === g.players[g.turn]?.id && !g.over;
      return `<div class="pcard${active ? " active" : ""}" style="--pc:${p.color}">
        <div class="pname">${p.name}${p.human ? " · you" : ""}</div>
        <div class="pstats"><span class="star">★ ${p.stars}</span><span class="coin">◉ ${p.coins}</span></div>
        <div class="pitems">${p.items.map((i) => ITEMS[i]?.name || i).join(" · ") || "&nbsp;"}</div>
      </div>`;
    })
    .join("");
  $("log").innerHTML = g.log
    .slice(-7)
    .reverse()
    .map((l) => `<li><b>R${l.round}</b> ${l.text}</li>`)
    .join("");
}

function toast(msg, ms = 1500) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toast._h);
  toast._h = setTimeout(() => t.classList.remove("on"), ms);
}

/* ---------- modal helpers ---------- */
function modal(html) {
  const m = $("modal");
  m.innerHTML = `<div class="sheet">${html}</div>`;
  m.classList.add("on");
  return m;
}
const closeModal = () => { $("modal").classList.remove("on"); $("modal").innerHTML = ""; };

function choose(html, options) {
  return new Promise((resolve) => {
    const m = modal(`${html}<div class="choices">${options
      .map((o, i) => `<button data-i="${i}">${o.label}</button>`)
      .join("")}</div>`);
    m.querySelectorAll("button[data-i]").forEach((b) => {
      b.onclick = () => {
        closeModal();
        resolve(options[Number(b.dataset.i)].value);
      };
    });
  });
}

/* ---------- turn flow ---------- */
async function doRoll() {
  if (busy || g.over) return;
  const p = g.players[g.turn];
  if (!p.human) return;
  busy = true;
  $("roll").disabled = true;

  const r = rollDie(g);
  setDice(r);
  $("dice").classList.add("roll");
  await sleep(320);
  $("dice").classList.remove("roll");

  const from = p.pos;
  const steps = stepsFor(g, p.id, r);
  move(g, p.id, steps);
  anim = { id: p.id, from, steps, t0: performance.now() };
  await sleep(steps * 95 + 120);
  anim = null;

  let choice = {};
  const sp = spaceOf(g, p.id);
  if (sp.type === "star") {
    if (p.coins >= 20) {
      choice.buyStar = await choose(
        `<h3>Star space</h3><p>Buy a star for 20 coins? You have ${p.coins}.</p>`,
        [{ label: "Buy ★", value: true }, { label: "Pass", value: false }],
      );
    } else toast(`Star needs 20 — you have ${p.coins}`);
  } else if (sp.type === "shop") {
    const opts = [
      { label: `Dash Spore · ${ITEMS.mushroom.cost}`, value: "mushroom" },
      { label: `Chitin Guard · ${ITEMS.shield.cost}`, value: "shield" },
      { label: "Leave", value: null },
    ];
    choice.buyItem = await choose(`<h3>Shop</h3><p>${p.coins} coins.</p>`, opts);
  }

  const res = resolveSpace(g, p.id, choice);
  toast(describe(p, res), 1900);
  renderHud();
  await sleep(520);

  g.turn += 1;
  if (g.turn >= g.players.length) {
    await runMinigame();
    endRound(g);
    renderHud();
  }

  busy = false;
  if (g.over) showResults();
  else if (!g.players[g.turn].human) autoTurn();
  else $("roll").disabled = false;
}

async function autoTurn() {
  if (busy || g.over) return;
  busy = true;
  $("roll").disabled = true;
  const p = g.players[g.turn];
  await sleep(420);

  const from = p.pos;
  const r = rollDie(g);
  const steps = stepsFor(g, p.id, r);
  move(g, p.id, steps);
  anim = { id: p.id, from, steps, t0: performance.now() };
  await sleep(steps * 80 + 120);
  anim = null;

  const res = resolveSpace(g, p.id, {});
  // AI buys using the same policy the engine uses for headless play
  const ai = p;
  if (res.space.type === "star" && ai.coins >= 20) {
    resolveSpace(g, p.id, { buyStar: true });
    toast(`${p.name} bought a star`);
  } else if (res.space.type === "shop") {
    const pick = ["mushroom", "shield"].find((k) => ai.coins >= ITEMS[k].cost + 4);
    if (pick) resolveSpace(g, p.id, { buyItem: pick });
  } else {
    toast(describe(p, res), 1300);
  }
  renderHud();
  await sleep(420);

  g.turn += 1;
  if (g.turn >= g.players.length) {
    await runMinigame();
    endRound(g);
    renderHud();
  }

  busy = false;
  if (g.over) showResults();
  else if (!g.players[g.turn].human) autoTurn();
  else $("roll").disabled = false;
}

function describe(p, res) {
  const bits = [];
  for (const e of res.effects) {
    if (e.kind === "coins") bits.push(`${e.n > 0 ? "+" : ""}${e.n} coins`);
    else if (e.kind === "star") bits.push(`+1 star (−20)`);
    else if (e.kind === "star-offer") bits.push(`star available (20)`);
    else if (e.kind === "shop-open") bits.push(`shop — not enough coins`);
    else if (e.kind === "item") bits.push(`bought ${ITEMS[e.item]?.name}`);
    else if (e.kind === "shield") bits.push(`shield absorbed it`);
  }
  return `${p.name}: ${res.space.type} — ${bits.join(", ") || "nothing"}`;
}

/* ---------- minigame ---------- */
async function runMinigame() {
  const mg = nextMinigame(g);
  const def = MINIGAMES[mg.id] || MINIGAMES.mash;
  const m = modal(`
    <h3>${def.name}</h3>
    <p class="howto">${def.howto}</p>
    <canvas id="mg" width="640" height="380"></canvas>
    <div class="mgbar"><span id="mgtime"></span><span id="mgscore"></span></div>`);
  const cv = $("mg");
  const c = cv.getContext("2d");
  const instance = createMinigame(mg.id, cv.width, cv.height, Math.random);
  let elapsed = 0;
  let last = performance.now();
  let raf = 0;

  const down = (ev) => {
    const rect = cv.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * cv.width;
    const y = ((ev.clientY - rect.top) / rect.height) * cv.height;
    instance.down?.(x, y);
  };
  const up = () => instance.up?.();
  cv.addEventListener("pointerdown", down);
  cv.addEventListener("pointerup", up);

  const loop = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;
    instance.update(dt);
    c.clearRect(0, 0, cv.width, cv.height);
    c.fillStyle = "#101614";
    c.fillRect(0, 0, cv.width, cv.height);
    instance.draw(c);
    $("mgtime").textContent = `${Math.max(0, def.duration - elapsed).toFixed(1)}s`;
    $("mgscore").textContent = instance.hud || "";

    if (instance.done || elapsed >= def.duration) {
      cancelAnimationFrame(raf);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointerup", up);
      finish();
      return;
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  await new Promise((res) => (finish = res));

  const humanScore = Math.max(0, Math.round(instance.score));
  const scores = { [g.players[0].id]: humanScore };
  for (const p of g.players.slice(1)) {
    const base = 120 + Math.round(p.skill * 320);
    scores[p.id] = Math.max(0, base + Math.round((Math.random() - 0.4) * 160));
  }
  const ranked = applyMinigameScores(g, scores);

  modal(`<h3>${def.name} — result</h3>
    <table class="rank">${ranked
      .map((r) => `<tr><td>${player(g, r.id).name}</td><td>${r.score}</td><td>+${r.coins} ◉</td></tr>`)
      .join("")}</table>`);
  await sleep(2200);
  closeModal();
}

let finish = () => {};

/* ---------- results ---------- */
function showResults() {
  const st = standings(g);
  const w = winner(g);
  modal(`<h3>${w.name} wins ${CONFIG.name}</h3>
    <table class="rank">${st
      .map((s) => `<tr><td>${s.place}</td><td>${s.name}</td><td>★ ${s.stars}</td><td>◉ ${s.coins}</td></tr>`)
      .join("")}</table>
    <div class="choices"><button id="again">Play again</button></div>`);
  $("again").onclick = () => location.reload();
  $("roll").disabled = true;
}

/* ---------- boot ---------- */
$("roll").onclick = () => doRoll();
canvas.addEventListener("pointermove", (ev) => {
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  let best = -1;
  let bestD = 26;
  g.spaces.forEach((sp, i) => {
    const p = pos(sp);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  });
  hoverSpace = best;
  canvas.title = best >= 0 ? `${g.spaces[best].type} space` : "";
});

resize();
setDice(0);
renderHud();
requestAnimationFrame(draw);
if (!g.players[0].human) $("roll").disabled = true;

/* ---------- headless API (used by tools/test) ---------- */
window.mp = {
  ready: true,
  config: CONFIG,
  state: () => g,
  standings: () => standings(g),
  minigamePool: CONFIG.minigames,
  /** Same implementation as the Node test: engine.simulateGame. */
  simulate: (seedMix) => simulateGame(CONFIG, seedMix),
};
