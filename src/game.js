// Rules of "Can you kill my agent?". No drawing here, so bots can play it (scripts/balance.js).
// The agent runs the course by itself. You win if it misses the deadline.
export const SECONDS_PER_CHAPTER = 5, FINISH = 8.48, DEADLINE = 90, REVIVE = 1.5;
const REPO = "https://github.com/aman99dex/";

// stall: seconds the agent stands still. slow: seconds it crawls instead. cool: seconds to recharge.
export const WEAPONS = {
  smash: { label: "Smash it", cool: 8, project: "Durable Agent Team", url: REPO + "durable-agent-team",
    hit: "Smashed. A new worker starts again from the last checkpoint." },
  block: { label: "Block the road", cool: 10, stall: 2.8, project: "Agent Approval Gate", url: REPO + "agent-approval-gate",
    hit: "Blocked. It waits, gets approved, and carries on." },
  code: { label: "Feed it bad code", cool: 11, stall: 2.8, project: "Agent Code Sandbox", url: REPO + "agent-code-sandbox",
    hit: "It ran your bad code in a sandbox. Nothing got out." },
  wipe: { label: "Wipe its memory", cool: 11, stall: 2.4, project: "Agentic Memory", url: REPO + "Agentic_Memory",
    hit: "Memory wiped. It read everything back from storage." },
  cash: { label: "Burn its budget", cool: 13, slow: 5, project: "LLM Cost Gateway", url: REPO + "llm-cost-gateway",
    hit: "Out of budget. It switched to a smaller, slower model." },
};

export function createGame({ learns = 1.8, deadline = DEADLINE } = {}) {
  const game = {
    p: 0, time: 0, over: null, effect: null, dead: 0,
    ready: Object.fromEntries(Object.keys(WEAPONS).map((k) => [k, 0])), // seconds until usable
    wait: {}, // how long that recharge is in full
    used: Object.fromEntries(Object.keys(WEAPONS).map((k) => [k, 0])),

    get hits() { return Object.values(game.used).reduce((a, b) => a + b); },
    get late() { return Math.max(0, Math.round(game.time - FINISH * SECONDS_PER_CHAPTER)); },

    can(name) {
      if (game.over || game.ready[name] > 0 || game.dead) return false;
      if (Math.floor(game.p) === 1 && game.p > 1.25 && game.p < 1.52) return false; // already falling by itself
      return name === "smash" || !game.effect;
    },

    use(name) {
      if (!game.can(name)) return false;
      const w = WEAPONS[name];
      // It learns: the same trick takes longer to recharge every time
      game.wait[name] = game.ready[name] = w.cool * (1 + learns * game.used[name]);
      game.used[name]++;
      if (name === "smash") { game.dead = REVIVE; game.effect = null; }
      else game.effect = { name, t: 0, length: w.stall ?? w.slow };
      return true;
    },

    update(dt) {
      if (game.over) return;
      game.time += dt;
      for (const k in game.ready) game.ready[k] = Math.max(0, game.ready[k] - dt);
      if (game.dead) {
        const before = game.dead;
        game.dead = Math.max(0, before - dt);
        if (before > REVIVE / 2 && game.dead <= REVIVE / 2) game.p = Math.floor(game.p); // back to the checkpoint
      } else {
        let speed = 1;
        if (game.effect) {
          game.effect.t += dt;
          speed = WEAPONS[game.effect.name].slow ? .4 : 0;
          if (game.effect.t >= game.effect.length) game.effect = null;
        }
        game.p += dt * speed / SECONDS_PER_CHAPTER;
      }
      if (game.p >= FINISH) { game.p = FINISH; game.over = "finished"; }
      else if (game.time >= deadline) { game.time = deadline; game.over = "killed"; }
    },
  };
  return game;
}
