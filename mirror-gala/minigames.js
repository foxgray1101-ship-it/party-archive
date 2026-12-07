/* MINIGAMES — 12 pointer-driven games on one small interface:
     create(w, h, rand) -> { update(dt), draw(ctx), down(x, y), done, score, hud }
   Pointer only, so it plays the same with a mouse, a trackpad or a thumb. */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function text(ctx, str, x, y, size, color, align = "center") {
  ctx.fillStyle = color || "#f4f2ee";
  ctx.font = `600 ${size}px ui-monospace, monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
  ctx.textAlign = "left";
}

/* 1 — MASH: fill the bar before the clock runs out. */
const mash = {
  name: "Spore Rush",
  howto: "Tap as fast as you can.",
  duration: 8,
  create(w, h) {
    const g = { taps: 0, done: false, score: 0, hud: "0 taps" };
    g.update = () => { g.hud = `${g.taps} taps`; g.score = g.taps * 9; };
    g.down = () => { g.taps++; };
    g.draw = (ctx) => {
      const pct = clamp(g.taps / 60, 0, 1);
      ctx.fillStyle = "#243029";
      ctx.fillRect(w * 0.15, h * 0.55, w * 0.7, 26);
      ctx.fillStyle = "#4ec9a0";
      ctx.fillRect(w * 0.15, h * 0.55, w * 0.7 * pct, 26);
      text(ctx, `${g.taps}`, w / 2, h * 0.4, 62);
      text(ctx, "TAP", w / 2, h * 0.72, 18, "#8aa39a");
    };
    return g;
  },
};

/* 2 — TIMING: stop the needle in the green. */
const timing = {
  name: "Docking Bar",
  howto: "Stop the needle inside the green band.",
  duration: 6,
  create(w, h) {
    let x = 0;
    let dir = 1;
    const g = { done: false, score: 0, hud: "stop it in the green" };
    g.update = (dt) => {
      x += dir * dt * 0.85;
      if (x > 1) { x = 1; dir = -1; }
      if (x < 0) { x = 0; dir = 1; }
    };
    g.down = () => {
      if (g.done) return;
      g.done = true;
      const d = Math.abs(x - 0.5);
      g.score = Math.max(0, Math.round((1 - d * 2) * 100));
      g.hud = `off by ${(d * 100).toFixed(0)}`;
    };
    g.draw = (ctx) => {
      const bw = w * 0.72;
      const bx = (w - bw) / 2;
      const by = h * 0.52;
      ctx.fillStyle = "#1c2622";
      ctx.fillRect(bx, by, bw, 22);
      ctx.fillStyle = "#2f6f56";
      ctx.fillRect(bx + bw * 0.42, by, bw * 0.16, 22);
      ctx.fillStyle = "#f2a53d";
      ctx.fillRect(bx + bw * x - 2, by - 12, 4, 46);
      text(ctx, "DOCK", w / 2, h * 0.3, 30);
    };
    return g;
  },
};

/* 3 — REACTION: tap when it turns green, not before. */
const reaction = {
  name: "Sharp Reflex",
  howto: "Tap the instant the panel turns green.",
  duration: 7,
  create(w, h, rand) {
    const delay = 1.2 + rand() * 2.4;
    let t = 0;
    let lit = false;
    let at = null;
    const g = { done: false, score: 0, hud: "" };
    g.update = (dt) => {
      t += dt;
      if (!lit && t >= delay) { lit = true; at = t; }
      if (g.done) return;
      g.hud = lit ? "NOW" : "wait…";
    };
    g.down = () => {
      if (g.done) return;
      if (!lit) { g.done = true; g.score = 0; g.hud = "too early"; return; }
      g.done = true;
      const ms = Math.round((t - at) * 1000);
      g.score = Math.max(0, 900 - ms);
      g.hud = `${ms} ms`;
    };
    g.draw = (ctx) => {
      ctx.fillStyle = lit ? "#2e8f63" : "#3a2f22";
      ctx.fillRect(w * 0.2, h * 0.3, w * 0.6, h * 0.4);
      text(ctx, lit ? "TAP" : "WAIT", w / 2, h * 0.5, 40);
    };
    return g;
  },
};

/* 4 — SIMON: repeat a five-step light sequence. */
const simon = {
  name: "Chorus Echo",
  howto: "Watch five lights, then tap them back in order.",
  duration: 12,
  create(w, h, rand) {
    const seq = Array.from({ length: 5 }, () => Math.floor(rand() * 4));
    let showing = 0;
    let shownFor = 0;
    let inputAt = 0;
    let correct = 0;
    const g = { done: false, score: 0, hud: "watch", flash: -1 };
    const quad = (i) => ({ x: i % 2, y: Math.floor(i / 2) });
    g.update = (dt) => {
      if (showing < seq.length) {
        shownFor += dt;
        g.flash = seq[showing];
        if (shownFor > 0.45) { shownFor = 0; showing++; g.flash = -1; }
        if (showing >= seq.length) g.hud = "your turn";
      }
    };
    g.down = (x, y) => {
      if (showing < seq.length || g.done) return;
      const hit = seq[inputAt] === (y > h / 2 ? 2 : 0) + (x > w / 2 ? 1 : 0);
      if (hit) correct++;
      inputAt++;
      g.score = correct * 20;
      g.hud = `${correct}/${seq.length}`;
      if (inputAt >= seq.length) g.done = true;
    };
    g.draw = (ctx) => {
      for (let i = 0; i < 4; i++) {
        const q = quad(i);
        const on = g.flash === i;
        ctx.fillStyle = on ? ["#e8a33d", "#4ec9a0", "#5a8fd6", "#c96a8a"][i] : "#22302a";
        ctx.fillRect(w * 0.25 + q.x * w * 0.26, h * 0.3 + q.y * h * 0.22, w * 0.22, h * 0.18);
      }
      text(ctx, showing < seq.length ? "watch" : "repeat", w / 2, h * 0.18, 18, "#8aa39a");
    };
    return g;
  },
};

/* 5 — DODGE: stay alive, blocks keep falling. */
const dodge = {
  name: "Spore Shower",
  howto: "Move under the safe lane and avoid the falling blocks.",
  duration: 10,
  create(w, h, rand) {
    let px = w / 2;
    let t = 0;
    let alive = 0;
    const blocks = [];
    const g = { done: false, score: 0, hud: "" };
    g.update = (dt) => {
      if (g.done) return;
      t += dt;
      alive += dt;
      if (rand() < dt * 4.2) blocks.push({ x: rand() * w, y: -30, vy: 150 + rand() * 190, r: 10 + rand() * 14 });
      for (const b of blocks) b.y += b.vy * dt;
      for (const b of blocks) {
        if (b.y > h * 0.75 && b.y < h * 0.9 && Math.abs(b.x - px) < 30 + b.r) { g.done = true; }
      }
      while (blocks.length && blocks[0].y > h + 40) blocks.shift();
      g.score = Math.round(alive * 90);
      g.hud = `${alive.toFixed(1)}s`;
    };
    g.down = (x) => { px = x; };
    g.draw = (ctx) => {
      ctx.fillStyle = "#3a2f22";
      for (const b of blocks) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = "#4ec9a0";
      ctx.fillRect(px - 26, h * 0.8, 52, 14);
    };
    return g;
  },
};

/* 6 — AIM: hit the drifting targets. */
const aim = {
  name: "Signal Sweep",
  howto: "Click the drifting targets. Six of them.",
  duration: 9,
  create(w, h, rand) {
    const targets = Array.from({ length: 6 }, () => ({
      x: w * 0.15 + rand() * w * 0.7,
      y: h * 0.2 + rand() * h * 0.55,
      r: 22 + rand() * 10,
      vx: (rand() - 0.5) * 160,
      vy: (rand() - 0.5) * 120,
      hit: false,
    }));
    let hits = 0;
    const g = { done: false, score: 0, hud: "0 / 6" };
    g.update = (dt) => {
      for (const t of targets) {
        if (t.hit) continue;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        if (t.x < t.r || t.x > w - t.r) t.vx *= -1;
        if (t.y < t.r || t.y > h - t.r) t.vy *= -1;
      }
      g.score = hits * 18;
      g.hud = `${hits} / 6`;
      if (hits >= 6) g.done = true;
    };
    g.down = (x, y) => {
      for (const t of targets) {
        if (t.hit) continue;
        if (Math.hypot(t.x - x, t.y - y) < t.r) { t.hit = true; hits++; break; }
      }
    };
    g.draw = (ctx) => {
      for (const t of targets) {
        if (t.hit) continue;
        ctx.strokeStyle = "#f2a53d";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.r, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = "#7a5a2a";
        ctx.beginPath();
        ctx.arc(t.x, t.y, 3, 0, TAU);
        ctx.fill();
      }
    };
    return g;
  },
};

/* 7 — MATH: four quick sums. */
const maths = {
  name: "Quick Ledger",
  howto: "Answer four sums. Tap the right value.",
  duration: 12,
  create(w, h, rand) {
    let q = 0;
    let right = 0;
    let a = 0;
    let b = 0;
    let opts = [];
    const regen = () => {
      a = 2 + Math.floor(rand() * 18);
      b = 2 + Math.floor(rand() * 14);
      const ans = a + b;
      const set = new Set([ans]);
      while (set.size < 4) set.add(ans + Math.floor(rand() * 11) - 5);
      opts = [...set].sort(() => rand() - 0.5);
    };
    regen();
    const g = { done: false, score: 0, hud: "0 / 4" };
    g.update = () => { g.score = right * 25; g.hud = `${right} / 4`; };
    g.down = (x, y) => {
      if (g.done) return;
      const bw = w * 0.19;
      const gap = w * 0.012;
      const startX = w / 2 - (4 * bw + 3 * gap) / 2;
      const by = h * 0.62;
      for (let i = 0; i < 4; i++) {
        const bx = startX + i * (bw + gap);
        if (x >= bx && x <= bx + bw && y >= by && y <= by + h * 0.13) {
          if (opts[i] === a + b) right++;
          q++;
          if (q >= 4) { g.done = true; }
          else regen();
          return;
        }
      }
    };
    g.draw = (ctx) => {
      text(ctx, `${a} + ${b}`, w / 2, h * 0.34, 54);
      const bw = w * 0.19;
      const gap = w * 0.012;
      const startX = w / 2 - (4 * bw + 3 * gap) / 2;
      opts.forEach((v, i) => {
        const bx = startX + i * (bw + gap);
        ctx.fillStyle = "#22302a";
        ctx.fillRect(bx, h * 0.62, bw, h * 0.13);
        text(ctx, String(v), bx + bw / 2, h * 0.685, 24);
      });
    };
    return g;
  },
};

/* 8 — RHYTHM: tap the beat. */
const rhythm = {
  name: "Pulse Line",
  howto: "Tap as each pulse crosses the marker.",
  duration: 10,
  create(w, h) {
    const period = 0.62;
    let t = 0;
    let lastTap = -9;
    let score = 0;
    let hits = 0;
    const g = { done: false, hud: "" , score: 0};
    g.update = (dt) => {
      t += dt;
      g.score = Math.round(score);
      g.hud = `${hits} hits`;
    };
    g.down = () => {
      const phase = (t % period) / period;
      const off = Math.min(phase, 1 - phase) * period;
      if (off < 0.16) { hits++; score += Math.round((1 - off / 0.16) * 18); }
      lastTap = t;
    };
    g.draw = (ctx) => {
      const phase = (t % period) / period;
      for (let i = 0; i < 3; i++) {
        const p = (phase + i) % 1;
        const x = w * 0.1 + p * w * 0.8;
        ctx.fillStyle = "#2e8f63";
        ctx.beginPath();
        ctx.arc(x, h * 0.5, 16, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = "#f2a53d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.5, h * 0.32);
      ctx.lineTo(w * 0.5, h * 0.68);
      ctx.stroke();
    };
    return g;
  },
};

/* 9 — BALANCE: keep the needle in the green. */
const balance = {
  name: "Trim Check",
  howto: "Hold the left or right half to keep the needle centred.",
  duration: 10,
  create(w, h, rand) {
    let v = 0;
    let x = 0;
    let green = 0;
    let push = 0;
    const g = { done: false, score: 0, hud: "" };
    g.update = (dt) => {
      v += (rand() - 0.5) * 3.2 * dt + push * 2.6 * dt;
      v *= 0.985;
      x = clamp(x + v * dt, -1, 1);
      if (Math.abs(x) < 0.18) green += dt;
      g.score = Math.round(green * 40);
      g.hud = `${green.toFixed(1)}s steady`;
    };
    g.down = (px) => { push = px < w / 2 ? -1 : 1; };
    g.up = () => { push = 0; };
    g.draw = (ctx) => {
      const bw = w * 0.7;
      const bx = (w - bw) / 2;
      ctx.fillStyle = "#1c2622";
      ctx.fillRect(bx, h * 0.5, bw, 14);
      ctx.fillStyle = "#2f6f56";
      ctx.fillRect(bx + bw * 0.41, h * 0.5, bw * 0.18, 14);
      ctx.fillStyle = "#f2a53d";
      ctx.fillRect(bx + bw * ((x + 1) / 2) - 3, h * 0.44, 6, 40);
    };
    return g;
  },
};

/* 10 — WHACK: hit the pods, not the bombs. */
const whack = {
  name: "Pod Patrol",
  howto: "Tap pods. Never tap a hazard.",
  duration: 10,
  create(w, h, rand) {
    const cells = Array.from({ length: 9 }, () => ({ kind: "empty", until: 0 }));
    let t = 0;
    let score = 0;
    const g = { done: false, hud: "", score: 0 };
    g.update = (dt) => {
      t += dt;
      if (cells.every((c) => c.until < t) && rand() < dt * 3) {
        const i = Math.floor(rand() * 9);
        cells[i] = { kind: rand() < 0.72 ? "pod" : "hazard", until: t + 0.9 };
      }
      g.score = score;
      g.hud = `${score}`;
    };
    g.down = (x, y) => {
      const cw = w / 3;
      const ch = (h * 0.7) / 3;
      const i = Math.floor(x / cw) + Math.floor((y - h * 0.15) / ch) * 3;
      const c = cells[i];
      if (!c || c.until < t) return;
      score += c.kind === "pod" ? 12 : -10;
      c.until = 0;
      c.kind = "empty";
    };
    g.draw = (ctx) => {
      const cw = w / 3;
      const ch = (h * 0.7) / 3;
      for (let i = 0; i < 9; i++) {
        const x = (i % 3) * cw;
        const y = h * 0.15 + Math.floor(i / 3) * ch;
        ctx.fillStyle = "#1c2622";
        ctx.fillRect(x + 4, y + 4, cw - 8, ch - 8);
        const c = cells[i];
        if (c.until > t) {
          ctx.fillStyle = c.kind === "pod" ? "#4ec9a0" : "#b4563e";
          ctx.beginPath();
          ctx.arc(x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.26, 0, TAU);
          ctx.fill();
        }
      }
    };
    return g;
  },
};

/* 11 — CATCH: basket only for the good ones. */
const catcher = {
  name: "Harvest Line",
  howto: "Catch the green, dodge the red.",
  duration: 10,
  create(w, h, rand) {
    let px = w / 2;
    let score = 0;
    const drops = [];
    const g = { done: false, hud: "0", score: 0 };
    g.update = (dt) => {
      if (rand() < dt * 3.4) drops.push({ x: rand() * w, y: -20, vy: 140 + rand() * 120, good: rand() < 0.7 });
      for (const d of drops) d.y += d.vy * dt;
      for (const d of drops) {
        if (d.y > h * 0.82 && Math.abs(d.x - px) < 46) {
          score += d.good ? 10 : -8;
          d.y = h + 99;
        }
      }
      while (drops.length && drops[0].y > h + 40) drops.shift();
      g.score = Math.max(0, score);
      g.hud = `${Math.max(0, score)}`;
    };
    g.down = (x) => { px = x; };
    g.draw = (ctx) => {
      for (const d of drops) {
        ctx.fillStyle = d.good ? "#4ec9a0" : "#b4563e";
        ctx.beginPath();
        ctx.arc(d.x, d.y, 9, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = "#f2a53d";
      ctx.fillRect(px - 44, h * 0.86, 88, 12);
    };
    return g;
  },
};

/* 12 — PRECISION: click the shrinking centre. */
const precision = {
  name: "Fine Focus",
  howto: "Click while the ring is inside the target.",
  duration: 8,
  create(w, h, rand) {
    let r = 0.42;
    let hits = 0;
    let tries = 0;
    let last = 0;
    const g = { done: false, hud: "0", score: 0 };
    g.update = (dt) => {
      r -= dt * 0.075;
      if (r <= 0.05) {
        r = 0.42;
        tries++;
        if (tries >= 4) g.done = true;
      }
      g.score = Math.round(hits * 25);
      g.hud = `${hits} / 4`;
    };
    g.down = (x, y) => {
      if (g.done) return;
      const cx = w / 2;
      const cy = h / 2;
      const d = Math.hypot(x - cx, y - cy) / (Math.min(w, h) * 0.5);
      if (Math.abs(d - r) < 0.07) { hits++; last = 1; } else { last = -1; }
      r = 0.42;
      tries++;
      if (tries >= 4) g.done = true;
    };
    g.draw = (ctx) => {
      const cx = w / 2;
      const cy = h / 2;
      const base = Math.min(w, h) * 0.5;
      ctx.strokeStyle = "#2f6f56";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, base * 0.42, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = last > 0 ? "#4ec9a0" : "#f2a53d";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, base * r, 0, TAU);
      ctx.stroke();
    };
    return g;
  },
};

export const MINIGAMES = { mash, timing, reaction, simon, dodge, aim, maths, rhythm, balance, whack, catcher, precision };
export const MINIGAME_IDS = Object.keys(MINIGAMES);

export function createMinigame(id, w, h, rand) {
  const def = MINIGAMES[id] || MINIGAMES.mash;
  const g = def.create(w, h, rand);
  g.id = id;
  g.name = def.name;
  g.howto = def.howto;
  g.duration = def.duration;
  return g;
}
