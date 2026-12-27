// Everything below the marble run: small working versions of the projects, and things that move as you scroll.
import { lenis } from "./smooth.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const clamp = (x) => Math.min(1, Math.max(0, x));
const calm = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 819px), (max-height: 599px)");
const seen = (el, run, rootMargin = "0px") => new IntersectionObserver(([e]) => run(e.isIntersecting), { rootMargin }).observe(el);
const wait = (ms) => new Promise((r) => setTimeout(r, calm.matches ? 0 : ms));

// Orbis and Night Post: real screenshots
const about = {
  orbis: { name: "Orbis", write: "a note with a table, tasks and a diagram", draw: "a drawing", board: "notes on a board, in columns by status", present: "a note shown as slides" },
  night: { name: "Night Post", graphics: "Python code beside a lit post office in a dark valley", trading: "letters flying over the valley while code follows an exchange", embedded: "a yard of machines that the code keeps running" },
};
for (const scene in about) {
  const pic = $(`.${scene} .screen img`), all = $$(`.${scene} [data-pic]`);
  for (const b of all) b.addEventListener("click", () => {
    pic.src = `/${scene}/${b.dataset.pic}.webp`;
    pic.alt = `${about[scene].name}: ${about[scene][b.dataset.pic]}`;
    for (const o of all) o.setAttribute("aria-pressed", o === b);
  });
}

// Obligo: the answers come from its README
const obligo = $(".obligo");
obligo.addEventListener("change", () => {
  const old = obligo.querySelector("[value='7.2']").checked, sell = obligo.querySelector("[value=sell]").checked, no = sell && !old;
  obligo.classList.toggle("no", no);
  obligo.parentElement.dataset.bg = no ? "#FFDDD5" : "#DDF4E8";
  dispatchEvent(new Event("scroll")); // repaint
  const ball = obligo.querySelector(".road .marble");
  ball.style.animation = "none"; void ball.offsetWidth; ball.style.animation = ""; // send the marble again
  $("#ruling b").textContent = no ? "Stop." : "Fine.";
  $("#ruling span").textContent = no ? "Redis 7.4 can't be sold as a hosted service. Buy a licence, switch to Valkey, or stay on 7.2."
    : sell ? "7.2 still has the old open licence, so you may sell it." : "Nothing critical. Ship it.";
});

// p2p: AES-GCM on what you type
{
  const plain = $("#plain"), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(" ");
  const key = crypto.subtle?.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  let turn = 0;
  const send = async () => {
    const mine = ++turn, iv = crypto.getRandomValues(new Uint8Array(12)), k = await key;
    if (!k) return;
    const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(plain.value));
    const opened = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, k, sealed));
    if (mine === turn) { $("#noise").textContent = hex(sealed); $("#read").textContent = opened; }
  };
  plain.addEventListener("input", send);
  send();
}

// RelayMesh: phones in range are joined; the envelope goes as far as it can and waits there
{
  const svg = $("#mesh"), RANGE = 265, INK = "#17122B", W = narrow.matches ? 620 : 1000, H = narrow.matches ? 640 : 760;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const make = (tag, attrs, parent = svg) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return parent.appendChild(e); };
  const lines = make("path", { stroke: INK, "stroke-width": 5, "stroke-dasharray": "2 15", "stroke-linecap": "round", fill: "none" });
  const route = make("path", { stroke: "#1557C0", "stroke-width": 10, "stroke-linecap": "round", "stroke-linejoin": "round", fill: "none" });
  const spots = narrow.matches ? [[80, 540], [175, 370], [350, 455], [335, 235], [505, 330], [180, 130], [540, 90]] : [[90, 610], [250, 420], [440, 560], [400, 230], [610, 380], [690, 620], [780, 230], [190, 160], [910, 110]];
  const phones = spots.map(([x, y], i) => {
    const end = !i ? "You" : i === spots.length - 1 ? "Friend" : "", g = make("g", { class: "phone" });
    make("rect", { x: -34, y: -58, width: 68, height: 116, rx: 14, fill: INK }, g);
    make("rect", { x: -26, y: -48, width: 52, height: 88, rx: 5, fill: end ? "#FFC21F" : "#fff" }, g);
    if (end) make("text", { y: 90, "text-anchor": "middle", fill: INK, "font-size": 30, "font-weight": 800 }, g).textContent = end;
    const p = { g, x, y, tx: x, ty: y };
    g.addEventListener("pointerdown", (e) => { e.preventDefault(); held = p; g.setPointerCapture(e.pointerId); });
    g.addEventListener("pointermove", (e) => {
      if (held !== p) return;
      const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      p.x = p.tx = Math.min(W - 40, Math.max(40, at.x)); p.y = p.ty = Math.min(H - 100, Math.max(64, at.y));
    });
    for (const t of ["pointerup", "pointercancel"]) g.addEventListener(t, () => { held = null; touched(); });
    return p;
  });
  const mail = make("g", { "pointer-events": "none" });
  make("rect", { x: -30, y: -21, width: 60, height: 42, rx: 6, fill: "#C32408" }, mail);
  make("path", { d: "M-27-17 0 6 27-17", stroke: "#fff", "stroke-width": 5, fill: "none" }, mail);
  let held = null, on = false, last = 0, at = 0, to = null, k = 0, pause = 0, hops = 0, said = "";
  const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < RANGE, end = phones.length - 1;
  // Spoken only for a while after someone moves a phone; otherwise it would never stop talking
  let quiet = 0;
  const touched = () => { $("#hops").setAttribute("aria-live", "polite"); clearTimeout(quiet); quiet = setTimeout(() => $("#hops").setAttribute("aria-live", "off"), 5000); };
  const say = (t) => { if (t !== said) $("#hops").textContent = said = t; };
  svg.addEventListener("touchstart", (e) => { if (e.target.closest(".phone")) e.preventDefault(); }, { passive: false }); // drag the phone, not the page
  function path(from) { // breadth first: the fewest hops
    const back = new Map([[from, null]]), queue = [from];
    for (const i of queue) for (let j = 0; j <= end; j++) if (!back.has(j) && near(phones[i], phones[j])) { back.set(j, i); queue.push(j); }
    if (!back.has(end)) return null;
    const way = [];
    for (let i = end; i !== null; i = back.get(i)) way.unshift(i);
    return way;
  }
  function draw(now) {
    if (!on) return;
    const dt = Math.min(50, Math.max(0, now - last)) / 1000; last = now;
    phones.forEach((p, i) => {
      if (p !== held) { p.x += (p.tx - p.x) * Math.min(1, dt * 3); p.y += (p.ty - p.y) * Math.min(1, dt * 3); }
      p.g.setAttribute("transform", `translate(${p.x} ${p.y}) scale(${W < 1000 ? 1 : 1.25})`);
    });
    let d = "";
    for (let i = 0; i <= end; i++) for (let j = i + 1; j <= end; j++) if (near(phones[i], phones[j])) d += `M${phones[i].x} ${phones[i].y}L${phones[j].x} ${phones[j].y}`;
    lines.setAttribute("d", d);
    const way = path(calm.matches ? 0 : to ?? at);
    route.setAttribute("d", way && way.length > 1 ? "M" + way.map((i) => `${phones[i].x} ${phones[i].y}`).join("L") : "");
    if (calm.matches) { // no flying: just show where it ends up
      at = way ? end : 0; to = null; k = 0;
      say(way ? `Delivered in ${path(0).length - 1} hops. Nobody on the way could read it.` : "Out of range. A phone is holding it until someone walks past.");
    } else if (to !== null) {
      k += dt / .65;
      if (k >= 1) { at = to; to = null; k = 0; hops++; pause = at === end ? 1.8 : .15; if (at === end) say(`Delivered in ${hops} hops. Nobody on the way could read it.`); }
    } else if ((pause -= dt) <= 0) {
      if (at === end) { at = hops = 0; pause = .5; }
      else if (way) { to = way[1]; if (hops || said.startsWith("Out")) say("On its way, sealed."); }
      else say("Out of range. A phone is holding it until someone walks past.");
    }
    const a = phones[at], b = to === null ? a : phones[to], e = k * k * (3 - 2 * k);
    mail.setAttribute("transform", `translate(${a.x + (b.x - a.x) * e} ${a.y + (b.y - a.y) * e - Math.sin(k * Math.PI) * 46 - 4})`);
    requestAnimationFrame(draw);
  }
  $("#mix").addEventListener("click", () => {
    touched();
    // one phone per square of a grid, so they never pile up
    const slots = [];
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) if ((c || r < 2) && (c < 3 || r)) slots.push([c, r]);
    for (const p of phones.slice(1, -1)) {
      const [c, r] = slots.splice(Math.floor(Math.random() * slots.length), 1)[0];
      p.tx = (c + .35 + Math.random() * .3) * W / 4; p.ty = 20 + (r + .35 + Math.random() * .3) * (H - 60) / 3;
    }
  });
  seen(svg, (v) => { if (v && !on) { on = true; last = performance.now(); requestAnimationFrame(draw); } on = v; });
}

// Freelance: three small windows
{
  const items = $$(".ticks li"), gate = $(".gate"), line = gate.querySelector("p"), asks = line.textContent;
  let round = 0;
  async function work() {
    const mine = ++round;
    items.forEach((i) => i.classList.add("wait")); gate.style.visibility = "hidden";
    for (const i of items) { await wait(550); if (mine !== round) return; i.classList.remove("wait"); }
    await wait(450);
    if (mine === round) { line.textContent = asks; gate.querySelector(".actions").hidden = false; gate.style.visibility = ""; }
  }
  let played = false;
  seen($("#win-build"), (v) => { if (v && !played) { played = true; work(); } }, "0px 0px -25% 0px");
  gate.addEventListener("click", async (e) => {
    if (!e.target.dataset.say) return;
    line.textContent = e.target.dataset.say; line.focus(); gate.querySelector(".actions").hidden = true;
    const mine = round; await new Promise((r) => setTimeout(r, 4500));
    if (mine === round) work();
  });

  const [before, after] = $$(".lane ol"), crash = $("#crash");
  const drop = (list, text, kind = "") => { const li = document.createElement("li"); li.textContent = text; li.className = kind; list.append(li); };
  for (const n of [1, 2, 3, 4, 5, 6]) for (const l of [before, after]) drop(l, n, "due");
  crash.addEventListener("click", async () => {
    if (crash.ariaDisabled === "true") return;
    crash.ariaDisabled = "true"; before.replaceChildren(); after.replaceChildren(); $("#tally").textContent = "Sending…";
    for (const n of [1, 2, 3]) { drop(before, n); drop(after, n); await wait(280); }
    drop(before, "!", "bang"); drop(after, "!", "bang"); $("#tally").textContent = "Crashed. Starting again…"; await wait(900);
    for (let n = 1; n <= 6; n++) { drop(before, n, n < 4 ? "twice" : ""); if (n < 4) drop(after, n + 3); await wait(280); }
    $("#tally").textContent = "Before: three customers billed twice. After: nobody."; crash.ariaDisabled = "false";
  });

  const win = $("#win-door"), door = $(".door"), code = door.querySelector("code");
  win.addEventListener("click", (e) => {
    const { sql, ok, say } = e.target.dataset;
    if (!sql) return;
    code.className = ""; void code.offsetWidth; // start the animation over
    code.textContent = sql; code.className = ok ? "go" : "halt";
    door.className = `door ${ok ? "open" : "shut"}`;
    win.querySelector("[role=status]").textContent = say;
  });
}

// Things tied to the scroll position
{
  const screens = $$(".orbis, .night").map((e) => e.parentElement), track = $(".offers"), offers = $$(".offer"), how = $(".how"), steps = $$(".stairs li"), ball = $("#roller"), paper = $("#paper"), tones = $$("[data-bg]");
  const panels = $$(".panel, .pin > .scene"), lastPanel = $("#contact .panel");
  const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const blend = (a, b, k) => mix(mix(a, b, k), [255, 255, 255], 2.4 * k * (1 - k)); // through light, or yellow into blue turns khaki
  let due = false;
  function place() {
    due = false;
    const vh = innerHeight, still = calm.matches;
    for (const s of screens) s.style.setProperty("--in", still ? 1 : clamp(1 - s.getBoundingClientRect().top / vh));
    if (!narrow.matches) {
      const r = track.getBoundingClientRect(), n = Math.min(2, Math.floor(clamp(-r.top / (r.height - vh)) * 3));
      offers.forEach((o, i) => o.classList.toggle("on", i === n));
    }
    const h = how.getBoundingClientRect(), d = ball.offsetWidth;
    const land = steps.map((s) => { const b = s.getBoundingClientRect(); return [b.right - h.left - d * (narrow.matches ? .52 : 1), b.top - h.top - d / 2 - 10]; });
    const first = land[0][1] + h.top, finish = land[3][1] + h.top;
    const t = still ? 3 : clamp((vh * .8 - first) / (vh * .55 + finish - first)) * 3, i = Math.min(2, Math.floor(t)), u = t - i;
    const [x0, y0] = land[i], [x1, y1] = land[i + 1], rise = narrow.matches ? 40 : 90;
    const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u * u - rise * 4 * u * (1 - u) * (1 - u * .3);
    ball.style.transform = `translate(${x - d / 2}px, ${y - d / 2}px) rotate(${t * 200}deg)`;
    // One background for everything on the paper: it melts from each section's colour into the next
    let tone = parse(tones[0].dataset.bg);
    for (const el of tones.slice(1)) tone = blend(tone, parse(el.dataset.bg), smooth((vh * .85 - el.getBoundingClientRect().top) / (vh * .6)));
    tone = blend(tone, parse("#FFDF85"), smooth((vh * 1.45 - paper.getBoundingClientRect().bottom) / (vh * .4))); // meets the last 3D view
    paper.style.setProperty("--tone", `rgb(${tone.map(Math.round)})`);
    // Pinned panels hand over to each other instead of sliding past
    for (const p of panels) {
      const r = p.parentElement.getBoundingClientRect(), pinned = p.classList.contains("panel") || !narrow.matches;
      if (r.bottom < -vh || r.top > vh * 2) continue;
      const enter = p === panels[0] ? 1 : smooth(1 - r.top / (vh * .32)), leave = p === lastPanel ? 1 : smooth((r.bottom - vh * .7) / (vh * .3));
      p.style.opacity = pinned ? Math.min(enter, leave) : "";
      p.style.translate = pinned && !still ? `0 ${r.top > 0 ? -r.top * .7 : r.bottom < vh ? (vh - r.bottom) * .6 : 0}px` : "";
      p.style.visibility = pinned && Math.min(enter, leave) === 0 ? "hidden" : "";
    }
  }
  const soon = () => { if (!due) { due = true; requestAnimationFrame(place); } };
  addEventListener("scroll", soon, { passive: true });
  addEventListener("resize", soon);
  document.fonts?.ready.then(soon);
  offers.forEach((o, i) => {
    const button = o.querySelector("h3 button");
    const open = () => {
      if (narrow.matches) return;
      const r = track.getBoundingClientRect(), top = scrollY + r.top + (r.height - innerHeight) * (i + .5) / 3;
      if (lenis) lenis.scrollTo(top); else scrollTo(0, top);
    };
    button.addEventListener("click", open);
    button.addEventListener("focus", () => { if (button.matches(":focus-visible")) open(); }); // so Tab reaches the window next
  });
  place();
}
