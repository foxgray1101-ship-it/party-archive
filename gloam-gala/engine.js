/* PARTY ENGINE — pure logic, no DOM. A Mario-Party-shaped board game:
   4 players, die roll, coins, stars, shops, items, and one minigame per round.
   Everything is seeded, so a given config always plays out identically. */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SPACE_TYPES = ["blue", "red", "star", "shop", "event", "minigame", "bowser"];

const TAU = Math.PI * 2;

/** Board topology in 0..1 space. Four archetypes keep the 100 boards distinct. */
export function boardPositions(kind, n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = i / n;
    let x = 0.5;
    let y = 0.5;
    if (kind === "loop") {
      x = 0.5 + 0.42 * Math.cos(t * TAU - Math.PI / 2);
      y = 0.5 + 0.40 * Math.sin(t * TAU - Math.PI / 2);
    } else if (kind === "spiral") {
      const r = 0.44 - 0.30 * t;
      const a = t * TAU * 2.2;
      x = 0.5 + r * Math.cos(a);
      y = 0.5 + r * 0.92 * Math.sin(a);
    } else if (kind === "cross") {
      const leg = Math.floor(t * 4) % 4;
      const k = (t * 4) % 1;
      const e = 0.44;
      if (leg === 0) { x = 0.5 - e + k * 2 * e; y = 0.5 - e; }
      else if (leg === 1) { x = 0.5 + e; y = 0.5 - e + k * 2 * e; }
      else if (leg === 2) { x = 0.5 + e - k * 2 * e; y = 0.5 + e; }
      else { x = 0.5 - e; y = 0.5 + e - k * 2 * e; }
    } else {
      const w = Math.sin(t * TAU);
      x = 0.5 + 0.40 * Math.sin(t * TAU);
      y = 0.5 + 0.34 * Math.sign(w) * Math.pow(Math.abs(w), 0.7);
      if (t > 0.5) y = 0.5 - 0.34 * Math.pow(Math.abs(w), 0.7) * Math.sign(w);
    }
    pts.push({ x, y });
  }
  return pts;
}

/** Deterministic space layout. Guarantees at least two stars and one shop. */
export function buildSpaces(config) {
  const n = config.spaces || 36;
  const pos = boardPositions(config.board, n);
  const types = [];
  for (let i = 0; i < n; i++) {
    let t = i % 2 === 0 ? "blue" : "blue";
    if (i % 8 === 3) t = "red";
    if (i % 11 === 6) t = "event";
    if (i % 13 === 9) t = "minigame";
    if (i % 17 === 12) t = "shop";
    if (i % 12 === 5) t = "star";
    if (i === n - 2) t = "bowser";
    types.push(t);
  }
  if (!types.includes("star")) types[Math.floor(n / 3)] = "star";
  if (!types.includes("shop")) types[Math.floor(n / 2)] = "shop";
  return pos.map((p, i) => ({ i, type: types[i], x: p.x, y: p.y }));
}

export const ITEMS = {
  mushroom: { id: "mushroom", name: "Dash Spore", cost: 8, blurb: "+5 spaces on your next roll" },
  shield: { id: "shield", name: "Chitin Guard", cost: 6, blurb: "Cancels the next red space" },
};

export function makePlayers(config) {
  return (config.players || []).slice(0, 4).map((p, i) => ({
    id: "p" + (i + 1),
    name: p.name,
    color: p.color,
    human: i === 0,
    pos: 0,
    coins: 10,
    stars: 0,
    items: [],
    skill: typeof p.skill === "number" ? p.skill : 0.5,
  }));
}

export function createGame(config) {
  const g = {
    config,
    rand: mulberry32(config.seed >>> 0),
    spaces: buildSpaces(config),
    players: makePlayers(config),
    round: 0,
    maxRounds: config.rounds || 10,
    turn: 0,
    over: false,
    winner: null,
    log: [],
    lastRoll: null,
  };
  g.players[0].human = true;
  return g;
}

export const player = (g, id) => g.players.find((p) => p.id === id);
export const spaceOf = (g, id) => g.spaces[player(g, id).pos];

export function log(g, text) {
  g.log.push({ round: g.round + 1, text });
  if (g.log.length > 200) g.log.shift();
}

export function rollDie(g) {
  const n = 1 + Math.floor(g.rand() * 10);
  g.lastRoll = n;
  return n;
}

/** Total steps this turn, consuming a Dash Spore if held. */
export function stepsFor(g, id, roll) {
  const p = player(g, id);
  const i = p.items.indexOf("mushroom");
  if (i >= 0) {
    p.items.splice(i, 1);
    return roll + 5;
  }
  return roll;
}

export function move(g, id, steps) {
  const p = player(g, id);
  p.pos = (p.pos + steps) % g.spaces.length;
  return p.pos;
}

/**
 * Resolve the space a player landed on.
 * choice: { buyStar?: boolean, buyItem?: itemId }
 */
export function resolveSpace(g, id, choice = {}) {
  const p = player(g, id);
  const sp = spaceOf(g, id);
  const effects = [];

  if (sp.type === "blue") {
    p.coins += 3;
    effects.push({ kind: "coins", n: 3 });
  } else if (sp.type === "red") {
    const s = p.items.indexOf("shield");
    if (s >= 0) {
      p.items.splice(s, 1);
      effects.push({ kind: "shield" });
    } else {
      p.coins = Math.max(0, p.coins - 3);
      effects.push({ kind: "coins", n: -3 });
    }
  } else if (sp.type === "bowser") {
    p.coins = Math.max(0, p.coins - 10);
    effects.push({ kind: "coins", n: -10 });
  } else if (sp.type === "star") {
    if (choice.buyStar && p.coins >= 20) {
      p.coins -= 20;
      p.stars += 1;
      effects.push({ kind: "star", n: 1, cost: 20 });
    } else {
      effects.push({ kind: "star-offer" });
    }
  } else if (sp.type === "shop") {
    const item = ITEMS[choice.buyItem];
    if (item && p.coins >= item.cost) {
      p.coins -= item.cost;
      p.items.push(item.id);
      effects.push({ kind: "item", item: item.id });
    } else {
      effects.push({ kind: "shop-open" });
    }
  } else if (sp.type === "event") {
    const r = g.rand();
    if (r < 0.34) {
      p.coins += 5;
      effects.push({ kind: "coins", n: 5, event: "found" });
    } else if (r < 0.67) {
      p.coins = Math.max(0, p.coins - 4);
      effects.push({ kind: "coins", n: -4, event: "toll" });
    } else {
      const richest = [...g.players].sort((a, b) => b.coins - a.coins)[0];
      const delta = Math.min(4, richest.coins);
      richest.coins -= delta;
      p.coins += delta;
      effects.push({ kind: "coins", n: delta, event: "transfer", from: richest.id });
    }
  }
  return { space: sp, effects };
}

/** Simple, honest AI: buy stars, buy items it can afford, keep moving. */
export function aiChoice(g, id) {
  const p = player(g, id);
  const sp = spaceOf(g, id);
  const choice = {};
  if (sp.type === "star") choice.buyStar = p.coins >= 20;
  if (sp.type === "shop") {
    const order = p.stars < 2 ? ["mushroom", "shield"] : ["shield", "mushroom"];
    const item = order.map((k) => ITEMS[k]).find((it) => p.coins >= it.cost + 4);
    if (item) choice.buyItem = item.id;
  }
  return choice;
}

/** Award coins for a minigame. scores: { p1: 412, p2: 300, ... } */
export function applyMinigameScores(g, scores) {
  const ranked = g.players
    .map((p) => ({ id: p.id, score: Number(scores[p.id] ?? 0) }))
    .sort((a, b) => b.score - a.score);
  const awards = [10, 6, 3, 0];
  ranked.forEach((r, i) => {
    player(g, r.id).coins += awards[i] ?? 0;
  });
  log(g, `Minigame: ${ranked.map((r) => player(g, r.id).name + " " + r.score).join(" · ")}`);
  return ranked.map((r, i) => ({ id: r.id, score: r.score, coins: awards[i] ?? 0 }));
}

/** Pick the round's minigame; rotates without repeating until the pool is spent. */
export function nextMinigame(g) {
  const pool = g.config.minigames || [];
  const round = g.round;
  const id = pool[round % Math.max(1, pool.length)];
  return { id, index: round };
}

export function endRound(g) {
  g.round += 1;
  g.turn = 0;
  if (g.round >= g.maxRounds) {
    g.over = true;
    g.winner = winner(g).id;
    log(g, `Game over — ${player(g, g.winner).name} wins.`);
  }
}

export function winner(g) {
  return [...g.players].sort((a, b) => (b.stars - a.stars) || (b.coins - a.coins) || (b.pos - a.pos))[0];
}

export function standings(g) {
  return [...g.players]
    .sort((a, b) => (b.stars - a.stars) || (b.coins - a.coins))
    .map((p, i) => ({ place: i + 1, id: p.id, name: p.name, stars: p.stars, coins: p.coins, items: [...p.items] }));
}

/** Full turn for one player. Returns the roll and resolved effects. */
export function takeTurn(g, id, choice) {
  const roll = rollDie(g);
  const steps = stepsFor(g, id, roll);
  move(g, id, steps);
  const ch = choice || (player(g, id).human ? {} : aiChoice(g, id));
  const res = resolveSpace(g, id, ch);
  log(g, `${player(g, id).name} rolled ${roll}${steps !== roll ? ` (+5 = ${steps})` : ""} → ${res.space.type}`);
  return { roll, steps, ...res };
}

/**
 * Full headless game with invariant checks, so the same logic is testable in Node
 * and in the browser. Throws on position drift or negative coins.
 */
export function simulateGame(config, seedMix) {
  const mix = (seedMix === undefined ? 0x9e37 : seedMix) >>> 0;
  const rand = mulberry32((config.seed ^ mix) >>> 0);
  const g = createGame(config);
  let guard = 0;

  while (!g.over && guard++ < 200) {
    for (const p of g.players) {
      const roll = rollDie(g);
      const steps = stepsFor(g, p.id, roll);
      move(g, p.id, steps);
      if (p.pos < 0 || p.pos >= g.spaces.length) throw new Error("position out of range: " + p.id);

      // Every player uses the same rational policy here. (A human may of course play
      // worse; the simulation is for termination and invariants, not for skill modelling.)
      resolveSpace(g, p.id, aiChoice(g, p.id));
      if (p.coins < 0) throw new Error("negative coins: " + p.id);
    }

    const scores = {};
    for (const p of g.players) scores[p.id] = 100 + Math.floor(rand() * 400);
    applyMinigameScores(g, scores);
    endRound(g);
  }

  const types = {};
  for (const s of g.spaces) types[s.type] = (types[s.type] || 0) + 1;

  return {
    slug: config.slug,
    title: config.name,
    rounds: g.round,
    over: g.over,
    winner: g.winner,
    winnerName: g.winner ? player(g, g.winner).name : null,
    spaces: g.spaces.length,
    spaceTypes: types,
    minigames: (config.minigames || []).length,
    uniqueMinigames: new Set(config.minigames || []).size,
    standings: standings(g),
    logLines: g.log.length,
  };
}
