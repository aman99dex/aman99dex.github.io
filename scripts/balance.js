// Lets bots play the game to see how hard it is: node scripts/balance.js
import { createGame, WEAPONS } from "../src/game.js";
const names = Object.keys(WEAPONS), others = names.slice(1);
const players = {
  idle: () => {},
  "one hit a while": (g) => { if (Math.random() < .004) g.use(names[Math.floor(Math.random() * 5)]); },
  "button masher": (g) => { if (Math.random() < .05) g.use(names[Math.floor(Math.random() * 5)]); },
  "learns timing": (g) => { if (Math.random() < .08) { if (g.p % 1 > .6) g.use("smash"); g.use(others[Math.floor(Math.random() * 4)]); } },
  perfect: (g) => { if (g.p % 1 > .88) g.use("smash"); if (g.can("smash") && g.p % 1 > .7) return; for (const n of others) g.use(n); },
};
const setups = process.argv[2] === "sweep" ? [.8, 1.1, 1.4, 1.8].flatMap((learns) => [80, 90, 100].map((deadline) => ({ learns, deadline }))) : [{}];
for (const setup of setups) for (const [name, play] of Object.entries(players)) {
  let wins = 0, late = 0, hits = 0; const N = 80;
  for (let i = 0; i < N; i++) { const g = createGame(setup); while (!g.over) { play(g); g.update(1 / 30); } wins += g.over === "killed"; late += g.late; hits += g.hits; }
  console.log(JSON.stringify(setup), name.padEnd(16), `wins ${(wins / N * 100).toFixed(0)}%`, `late ${(late / N).toFixed(0)}s`, `hits ${(hits / N).toFixed(0)}`);
}
