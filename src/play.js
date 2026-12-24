// The playable part: buttons, keys, sound, score card. The rules are in game.js.
import { createGame, WEAPONS, FINISH, DEADLINE } from "./game.js";

const $ = (id) => document.getElementById(id);
const SITE = "https://aman99dex.github.io/?play";
const names = Object.keys(WEAPONS);
const store = { // private windows can refuse storage
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* the score just isn't kept */ } },
};

let audio, loud = false;
function sound(kind) {
  if (!loud) return;
  audio ??= new AudioContext();
  audio.resume();
  const now = audio.currentTime;
  const note = (hz, at, length, type = "triangle", to = hz, volume = .16) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(hz, now + at); o.frequency.exponentialRampToValueAtTime(to, now + at + length);
    g.gain.setValueAtTime(volume, now + at); g.gain.exponentialRampToValueAtTime(.001, now + at + length);
    o.connect(g).connect(audio.destination); o.start(now + at); o.stop(now + at + length);
  };
  ({
    smash: () => { note(190, 0, .3, "sawtooth", 40, .2); for (let i = 0; i < 6; i++) note(900 + i * 230, i * .03, .09, "square", 300, .05); note(520, .95, .12); },
    block: () => { note(150, .3, .16, "square", 110); note(660, 1.7, .1); note(880, 1.8, .18); },
    code: () => { for (let i = 0; i < 9; i++) note(200 + (i * 7 % 5) * 170, .3 + i * .22, .1, "square", 260, .07); },
    wipe: () => { note(900, 0, 1, "sine", 120); note(120, 1.1, 1, "sine", 900); },
    cash: () => { for (let i = 0; i < 7; i++) note(1300 + (i % 3) * 260, i * .07, .16, "sine", 1250, .1); },
    checkpoint: () => note(784, 0, .16, "sine", 1046, .08),
    finished: () => [523, 659, 784, 1046].forEach((f, i) => note(f, i * .12, .35)),
    killed: () => [392, 330, 262, 131].forEach((f, i) => note(f, i * .2, .4, "sawtooth", f * .97, .1)),
  })[kind]();
}

export function setupGame(world, canvas, clock, lenis) {
  const dialog = $("game"), left = $("left"), course = $("course"), news = $("news");
  let game = null, open = false, ended = 0, chapter = 0, snap = null;

  const buttons = names.map((name, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<kbd>${i + 1}</kbd><span>${WEAPONS[name].label}</span><i></i>`;
    b.addEventListener("click", () => use(name));
    $("weapons").append(b);
    return b;
  });

  function use(name) {
    if (!game?.use(name)) return;
    if (name === "smash") world.kill(clock());
    news.textContent = WEAPONS[name].hit;
    sound(name);
  }

  function enter() {
    if (open) return;
    open = true;
    lenis?.stop();
    scrollTo(0, 0);
    document.documentElement.classList.add("playing");
    game = null;
    show("intro");
    const best = Number(store.get("best"));
    $("best").textContent = store.get("won") ? "You have killed it before. Again?" : best ? `Your best: you held it up for ${best} seconds.` : "";
    dialog.showModal();
    $("begin").focus();
  }

  function show(card) {
    $("intro").hidden = card !== "intro";
    $("result").hidden = card !== "result";
    dialog.classList.toggle("live", !card);
  }

  function begin() {
    game = createGame();
    ended = chapter = 0;
    snap = null;
    world.settle();
    news.textContent = "Off it goes. Stop it.";
    show();
    buttons[0].focus({ preventScroll: true });
  }

  function finish() {
    const won = game.over === "killed", { hits, late } = game;
    sound(game.over);
    if (won) store.set("won", "1");
    if (late > Number(store.get("best"))) store.set("best", late);
    $("verdict").textContent = won ? "You killed it." : "It still finished.";
    const hit = hits === 1 ? "once" : `${hits} times`;
    $("summary").textContent = won ? `${DEADLINE} seconds, ${hits} hits, and it never reached the inbox. Tell me how you did it.`
      : hits ? `You hit it ${hit} and it still got there${late ? `, only ${late} seconds late` : ""}.` : "You didn't touch it. Go on, be mean.";
    const used = names.filter((n) => game.used[n]);
    $("saved-title").textContent = won ? "What nearly saved it" : "What kept it alive";
    $("saved-title").hidden = !used.length;
    $("saved").replaceChildren(...used.map((n) => {
      const li = document.createElement("li"), a = document.createElement("a");
      a.href = WEAPONS[n].url; a.target = "_blank"; a.rel = "noopener"; a.textContent = WEAPONS[n].project;
      li.append(a, ` took ${game.used[n]} ${game.used[n] === 1 ? "hit" : "hits"}. The code is on GitHub.`);
      return li;
    }));
    show("result");
    $("verdict").focus();
  }

  const boast = () => game.over === "killed" ? `I killed Aman's AI agent with ${game.hits} hits. Can you?`
    : `I hit Aman's AI agent ${game.hits} ${game.hits === 1 ? "time" : "times"} and it still finished, ${game.late} seconds late. Can you kill it?`;

  function flash(button, text) {
    const was = button.dataset.label ??= button.textContent;
    button.textContent = text;
    setTimeout(() => { button.textContent = was; }, 2500);
  }

  async function share() {
    const text = boast();
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ text, url: SITE }); } catch { /* they closed the share sheet */ }
      return;
    }
    try { await navigator.clipboard.writeText(`${text} ${SITE}`); flash($("share"), "Copied. Paste it anywhere"); }
    catch { flash($("share"), "Couldn't copy it"); }
  }

  async function picture() {
    const c = document.createElement("canvas"), x = c.getContext("2d"), won = game.over === "killed";
    c.width = 1200; c.height = 630;
    x.fillStyle = "#FFC21F"; x.fillRect(0, 0, 1200, 630);
    if (snap) { const k = Math.max(620 / snap.width, 630 / snap.height); x.drawImage(snap, 890 - snap.width * k / 2, 315 - snap.height * k / 2, snap.width * k, snap.height * k); }
    x.fillStyle = "#17122B"; x.fillRect(0, 0, 640, 630);
    x.fillStyle = "#FFC21F";
    x.font = '900 128px "Sofia Sans Extra Condensed Variable"';
    (won ? ["I killed", "Aman's agent"] : ["Aman's agent", "still finished"]).forEach((line, i) => x.fillText(line, 48, 160 + i * 112));
    x.fillStyle = "#fff"; x.font = '700 40px "Sofia Sans Variable"';
    x.fillText(won ? `${game.hits} hits in ${DEADLINE} seconds` : `${game.hits} ${game.hits === 1 ? "hit" : "hits"}, ${game.late} seconds late`, 50, 372);
    x.fillText("Can you kill it?", 50, 500);
    x.fillStyle = "#FFC21F"; x.fillText("aman99dex.github.io", 50, 554);
    c.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "aman-agent-score.png"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
  }

  $("play").addEventListener("click", enter);
  $("begin").addEventListener("click", begin);
  $("again").addEventListener("click", begin);
  $("share").addEventListener("click", share);
  $("picture").addEventListener("click", picture);
  $("leave").addEventListener("click", () => dialog.close());
  $("tell").addEventListener("click", () => { dialog.close(); });
  $("sound").addEventListener("click", (e) => {
    loud = !loud;
    e.currentTarget.textContent = loud ? "Sound on" : "Sound off";
    e.currentTarget.setAttribute("aria-pressed", loud);
    sound("checkpoint");
  });
  dialog.addEventListener("close", () => { open = false; lenis?.start(); game = null; world.settle(); document.documentElement.classList.remove("playing"); $("play").focus({ preventScroll: true }); });
  dialog.addEventListener("pointerdown", (e) => { if (e.target === dialog && world.hits(e.clientX, e.clientY)) use("smash"); });
  dialog.addEventListener("keydown", (e) => { const n = names[e.key - 1]; if (n && !e.repeat) use(n); });
  if (new URLSearchParams(location.search).has("play")) enter();

  return {
    on: () => open,
    effect: () => game?.effect && !game.dead ? { name: game.effect.name, k: game.effect.t / game.effect.length } : {},
    step(dt) {
      if (!game) return 0;
      if (game.over) { if ((ended += dt) > 1.4 && $("result").hidden) finish(); return game.p; }
      game.update(dt);
      const at = Math.floor(game.p);
      if (at > chapter) sound("checkpoint");
      chapter = at;
      if (game.over === "killed") { world.kill(clock(), true); news.textContent = "Out of time."; }
      if (game.over === "finished") news.textContent = "It made it to the inbox.";
      left.textContent = Math.ceil(DEADLINE - game.time);
      course.value = game.p / FINISH;
      buttons.forEach((b, i) => {
        const n = names[i];
        b.setAttribute("aria-disabled", !game.can(n));
        b.style.setProperty("--ready", 1 - game.ready[n] / (game.wait[n] || 1));
      });
      return game.p;
    },
    // The canvas can only be read right after it is drawn
    drawn() {
      if (snap || !game?.over || ended < .6) return;
      snap = document.createElement("canvas");
      snap.width = canvas.width; snap.height = canvas.height;
      snap.getContext("2d").drawImage(canvas, 0, 0);
    },
  };
}
