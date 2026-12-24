import "@fontsource-variable/sofia-sans";
import "@fontsource-variable/sofia-sans-extra-condensed";
import "./style.css";
import { createWorld } from "./world.js";
import { setupGame } from "./play.js";
import "./scenes.js";
import { lenis } from "./smooth.js";

const root = document.documentElement;
const run = document.getElementById("run");
const canvas = document.getElementById("world");
const footer = document.getElementById("contact");
const sections = [...run.querySelectorAll(".chapter")];
const calm = matchMedia("(prefers-reduced-motion: reduce)");

function start() {
  let world;
  try { world = createWorld(canvas); } catch { root.classList.add("flat"); return; } // no WebGL: plain colours

  let progress = null, before = 0, deaths = 0, running = false, clock = 0;
  const say = document.getElementById("deaths");

  const game = setupGame(world, canvas, () => clock, lenis);

  function wanted() {
    const y = scrollY;
    for (let i = sections.length - 1; i >= 0; i--) {
      const top = sections[i].offsetTop + run.offsetTop;
      if (y >= top || !i) {
        const u = Math.max(0, Math.min(.999, (y - top) / sections[i].offsetHeight));
        return calm.matches ? i + (i ? .62 : 0) : i + u; // calm: one still picture per chapter
      }
    }
  }

  let lap = 0;
  function tick(now) {
    if (!running) return;
    const dt = Math.max(0, Math.min(now - before, 60)) / 1000;
    if (now - before < 200) world.pace(now - before);
    before = now;
    if (!calm.matches || deaths || game.on()) clock += dt;
    const ending = run.getBoundingClientRect().bottom < 0 && !game.on();
    if (ending && !calm.matches) lap = (lap + dt / 5) % 8.95; // the whole course, over and over
    const to = ending ? calm.matches ? 8.6 : lap : wanted();
    if (progress === null || calm.matches || ending || Math.abs(to - progress) > 2.5) progress = to;
    else progress += (to - progress) * (1 - Math.exp(-dt * 7));
    if (game.on()) progress = game.step(dt);
    const { bg, text } = world.frame(progress, clock, game.on() ? game.effect() : undefined, ending ? 1 : 0);
    game.drawn();
    document.body.style.backgroundColor = bg;
    run.style.color = text;
    requestAnimationFrame(tick);
  }

  const onScreen = new Set();
  const watch = new IntersectionObserver((entries) => {
    const was = running;
    for (const e of entries) onScreen[e.isIntersecting ? "add" : "delete"](e.target);
    running = onScreen.size > 0;
    canvas.style.visibility = running ? "" : "hidden";
    if (running && !was) { before = performance.now(); requestAnimationFrame(tick); }
  });
  watch.observe(run); watch.observe(footer);
  new ResizeObserver(world.resize).observe(canvas);
  world.resize();

  function kill() {
    deaths++;
    world.kill(clock);
    say.textContent = deaths === 1 ? "Killed once. It came back where it left off." : `Killed ${deaths} times. Still going.`;
  }
  run.addEventListener("click", (e) => { if (!e.target.closest("a, button") && world.hits(e.clientX, e.clientY)) kill(); });
  run.addEventListener("pointermove", (e) => { run.style.cursor = world.hits(e.clientX, e.clientY) ? "pointer" : ""; });
}
start();

const copy = document.getElementById("copy");
copy.addEventListener("click", async () => {
  const address = document.querySelector("#contact a").textContent;
  try { await navigator.clipboard.writeText(address); copy.textContent = "Email copied"; }
  catch { copy.textContent = "Couldn't copy. Select it above."; }
  setTimeout(() => { copy.textContent = "Copy email"; }, 2500);
});
