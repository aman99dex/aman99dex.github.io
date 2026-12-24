// An agent run you can kill. Each dead worker leaves a stub; the next one branches off
// at the last saved step, the way durable-agent-team behaves on Temporal.
(() => {
  const STOPS = ["Task", "Research", "Code", "Test", "Review", "You", "Branch"];
  const DOING = ["researching the task", "writing the code", "testing the code in a sandbox",
    "reviewing the code", "asking you to approve", "publishing the branch"];
  const SECONDS = [2, 2.4, 2, 2.4, .7, 1.6];
  const GATE = 5, END = 6, MAX_KILLS = 3, RESTART_MS = 1100;
  const INK = "#17122B", RED = "#B81D0B", BLUE = "#0A4FA8", YELLOW = "#FFC21F";

  const svg = document.getElementById("track");
  const kill = document.getElementById("kill");
  const approve = document.getElementById("approve");
  const status = document.getElementById("status");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let workers, approved, restarting, last, frame, layout;

  const live = () => workers[workers.length - 1];
  const say = (text) => { if (status.textContent !== text) status.textContent = text; };
  const off = (button, value) => button.setAttribute("aria-disabled", value);

  function measure() {
    const width = svg.parentElement.clientWidth;
    const tall = width < 700;
    const height = tall ? 330 : 196;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.height = `${height}px`;
    const step = tall ? 48 : (width - 60) / END;
    layout = { tall, at: (p, lane) => tall ? [118 + lane * 44, 20 + p * step] : [18 + p * step, 52 + lane * 42] };
  }

  function drawWorker(worker, lane) {
    const colour = lane ? BLUE : INK;
    const shown = calm.matches && !worker.dead ? Math.floor(worker.at) : worker.at;
    const [x0, y0] = layout.at(worker.from, lane), [x1, y1] = layout.at(shown, lane);
    let d = `M${x0} ${y0}`;
    if (lane) {
      const [px, py] = layout.at(worker.from, lane - 1);
      d = `M${px} ${py}L${x0} ${y0}`;
    }
    let out = `<path d="${d}L${x1} ${y1}" fill="none" stroke="${colour}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
    for (let i = worker.from; i <= Math.min(shown, END); i++) {
      const [x, y] = layout.at(i, lane);
      if (i === GATE) out += `<path d="M${x} ${y - 13}l13 13-13 13-13-13z" fill="${approved ? colour : YELLOW}" stroke="${colour}" stroke-width="5" stroke-linejoin="round"/>`;
      else if (i === END) out += `<circle cx="${x}" cy="${y}" r="17" fill="${BLUE}"/><path d="M${x - 7} ${y}l5 6 10-11" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
      else out += `<circle cx="${x}" cy="${y}" r="9" fill="${colour}"/>`;
    }
    if (worker.dead) out += `<path d="M${x1 - 9} ${y1 - 9}l18 18m0-18-18 18" stroke="${RED}" stroke-width="7" stroke-linecap="round"/>`;
    return out;
  }

  function draw() {
    const [ax, ay] = layout.at(0, 0), [bx, by] = layout.at(END, 0);
    let out = `<path d="M${ax} ${ay}L${bx} ${by}" stroke="${INK}" stroke-opacity=".22" stroke-width="7" stroke-linecap="round"/>`;
    STOPS.forEach((name, i) => {
      const [x, y] = layout.at(i, 0);
      out += `<circle cx="${x}" cy="${y}" r="5" fill="${INK}" fill-opacity=".45"/>`;
      out += layout.tall ? `<text x="0" y="${y + 6}">${name}</text>`
        : `<text x="${i ? x : 0}" y="16" text-anchor="${i ? "middle" : "start"}">${name}</text>`;
    });
    svg.innerHTML = out + workers.map(drawWorker).join("");
  }

  function tick(now) {
    const dt = Math.max(0, Math.min(now - last, 60)) / 1000; // a frame can be stamped before go() ran
    last = now;
    const worker = live(), step = Math.floor(worker.at);
    if (restarting && now >= restarting) {
      restarting = 0;
      workers.push({ from: worker.resume, at: worker.resume });
    } else if (!restarting) {
      if (worker.at === GATE && !approved) return wait();
      const next = Math.min(worker.at + dt / SECONDS[step], step + 1);
      worker.at = next;
      if (next === END) return finish();
      // A restarted worker keeps the "killed" message until it saves its next step.
      if (next === step + 1 && next !== GATE) say(`Worker ${workers.length} is ${DOING[next]}.`);
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  function go() {
    cancelAnimationFrame(frame);
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function wait() {
    draw();
    off(approve, false);
    say("The agents are done and waiting for you. The real one waits up to 7 days.");
  }

  function finish() {
    draw();
    off(kill, false);
    kill.textContent = "Run it again";
    const kills = workers.length - 1;
    say(kills ? `Done. ${kills} ${kills === 1 ? "worker" : "workers"} killed, no finished step repeated.`
      : "Done, and nobody killed anything. Run it again and try.");
  }

  function start() {
    workers = [{ from: 0, at: 0 }];
    approved = false;
    restarting = 0;
    kill.textContent = "Kill the worker";
    off(kill, false);
    off(approve, true);
    say("Worker 1 is researching the task. Go on, kill it.");
    go();
  }

  kill.addEventListener("click", () => {
    if (kill.getAttribute("aria-disabled") === "true") return;
    status.setAttribute("aria-live", "polite");
    const worker = live();
    if (worker.at === END) return start();
    if (restarting) return;
    const step = Math.floor(worker.at), number = workers.length;
    worker.resume = step;
    worker.at = Math.max(worker.at, step + .3);
    worker.dead = true;
    restarting = performance.now() + RESTART_MS;
    off(approve, true);
    if (number === MAX_KILLS) off(kill, true);
    say(step === GATE && !approved
      ? `Worker ${number} was killed while it waited for you. Worker ${number + 1} waits instead.`
      : `Worker ${number} was killed while ${DOING[step]}. Worker ${number + 1} repeats only that step.`);
    go();
  });

  approve.addEventListener("click", () => {
    if (approve.getAttribute("aria-disabled") === "true") return;
    status.setAttribute("aria-live", "polite");
    approved = true;
    off(approve, true);
    say(`Approved. Worker ${workers.length} is publishing the branch.`);
    go();
  });

  new ResizeObserver(() => { measure(); draw(); }).observe(svg.parentElement);
  measure();
  start();
})();
