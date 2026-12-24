// The page is a marble run. The marble is an AI agent; each stretch of track is one thing that
// goes wrong with agents. Everything on screen is a pure function of scroll progress, so
// scrolling back rewinds it.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const INK = "#17122B", PAPER = "#FFF6DC", RED = "#E5311A", YELLOW = "#FFC21F", BLUE = "#1557C0",
  PINK = "#FF9EC4", GREEN = "#0B7A55", SKY = "#8CCBFF", VIOLET = "#5B3FD1", WHITE = "#FFFFFF",
  SUN = "#FFDF85"; // the page's own yellow, softer than the yellow things in it
const LEN = 16, R = .72;

export const CHAPTERS = [
  { bg: SUN, a: BLUE, b: PINK },      // start
  { bg: "#CFE5FF", a: YELLOW, b: BLUE },       // it crashes
  { bg: "#CDEEDD", a: YELLOW, b: GREEN },    // it spends money
  { bg: "#DFD8FF", a: PINK, b: YELLOW },  // it runs wild code
  { bg: "#D6E4FF", a: BLUE, b: YELLOW },     // it has your database
  { bg: "#FFD9E6", a: VIOLET, b: BLUE },      // it forgets
  { bg: "#FFDCC4", a: BLUE, b: YELLOW }, // it skips steps
  { bg: INK, a: YELLOW, b: PINK },     // it burns cash
  { bg: SUN, a: BLUE, b: GREEN },     // inbox
];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (u, a, b) => clamp((u - a) / (b - a));
const ease = (k) => k * k * (3 - 2 * k);
const move = (u, a, b, from, to) => from + (to - from) * ease(seg(u, a, b));
const heightAt = (pts, s) => {
  for (let i = 1; i < pts.length; i++) if (s <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + (y1 - y0) * clamp((s - x0) / (x1 - x0));
  }
  return pts[pts.length - 1][1];
};
const random = (seed) => () => (seed = seed * 16807 % 2147483647) / 2147483647;

// Everything low in the scene, or behind the text, sinks into the background colour.
// uText: where the fade starts and ends in pixels, 1 if it runs up the screen, how strong it is.
const shared = { uBg: { value: new THREE.Color(SUN) }, uTop: { value: 0 }, uText: { value: new THREE.Vector4() } };
function material(color, options = {}) {
  const m = new (options.roughness ? THREE.MeshStandardMaterial : THREE.MeshLambertMaterial)({ color, ...options });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = "varying float vHeight;\n" + shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\nvHeight = (modelMatrix * vec4(transformed, 1.)).y;");
    shader.fragmentShader = "varying float vHeight; uniform vec3 uBg; uniform float uTop; uniform vec4 uText;\n" +
      shader.fragmentShader.replace("#include <opaque_fragment>",
        "#include <opaque_fragment>\nfloat behind = (1. - smoothstep(uText.x, uText.y, uText.z > .5 ? gl_FragCoord.y : gl_FragCoord.x)) * uText.w;\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uBg, max(behind, smoothstep(1.5, 11., uTop - vHeight)));");
  };
  return m;
}
const cache = new Map();
const paint = (color) => cache.get(color) ?? cache.set(color, material(color)).get(color);

function mesh(geometry, color, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, typeof color === "string" ? paint(color) : color);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d, color, parent, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), color, parent, x, y, z);
const tube = (r, h, color, parent, x, y, z, sides = 40) =>
  mesh(new THREE.CylinderGeometry(r, r, h, sides), color, parent, x, y, z);

// Parts that move are marked live. The rest of a chapter is merged into one mesh per colour,
// which cuts hundreds of draw calls to a few dozen.
const live = (object) => { object.userData.live = true; return object; };
function bake(group) {
  const byMaterial = new Map(), gone = [], inverse = group.matrixWorld.clone().invert();
  (function walk(o) {
    if (o.userData.live) return;
    if (o.isMesh) {
      const shape = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld).applyMatrix4(inverse);
      shape.deleteAttribute("uv");
      if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
      byMaterial.get(o.material).push(shape);
      gone.push(o);
    }
    o.children.forEach(walk);
  })(group);
  gone.forEach((o) => o.removeFromParent());
  byMaterial.forEach((shapes, m) => mesh(mergeGeometries(shapes), m, group));
}

function slab(parent, x0, y0, x1, y1, rail) {
  const g = new THREE.Group(), length = Math.hypot(x1 - x0, y1 - y0);
  g.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
  g.rotation.z = Math.atan2(y1 - y0, x1 - x0);
  parent.add(g);
  box(length, .4, 2.3, PAPER, g, 0, -.2, 0);
  for (const z of [-1.05, 1.05]) box(length, .42, .22, rail, g, 0, .1, z);
  return g;
}
const pillar = (parent, x, y, z = 0, w = 1.1) => box(w, 40, w, PAPER, parent, x, y - 20.4, z);

/* Chapters. pts = height of the track along s. build() adds props and returns update(u, time),
   which gives the marble's place: s along the track, t across it, y above it, cam = where to look. */
const back = (i) => i % 2 ? 1 : -1; // the side of the track facing away from the camera

const RUN = [
  { // Start: a long ramp
    pts: [[0, 0], [1.7, 0], [14.3, -3], [16, -3]],
    build(g, c) {
      for (const [x, h] of [[-1.35, 5], [1.35, 5]]) tube(.13, h, INK, g, x, h / 2, -1.35);
      const flag = new THREE.Group();
      flag.position.set(0, 4.3, -1.35);
      g.add(flag);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++)
        box(.45, .45, .08, (i + j) % 2 ? INK : WHITE, flag, -1.125 + i * .45, .45 - j * .45, 0);
      slabs(g, this.pts, c);
      return (u, time) => ({ s: LEN * ease(seg(u, .12, 1)), y: u < .12 ? Math.abs(Math.sin(time * 2.6)) * .5 * (1 - u / .12) : 0, cam: LEN * ease(seg(u, .1, 1)) });
    },
  },
  { // It crashes: a gap, a fall, a new marble from the checkpoint, a bridge
    pts: [[0, 0], [10, 0], [14.3, -1.6], [16, -1.6]],
    build(g, c) {
      slab(g, 1.7, 0, 6.6, 0, c.a);
      slab(g, 10, 0, 14.3, -1.6, c.a);
      pillar(g, 5.4, 0); pillar(g, 11, -.4);
      const bridge = live(slab(g, 6.6, 0, 10, 0, RED));
      const shards = burst(g);
      return (u) => {
        const q = seg(u, .5, .58);
        bridge.position.y = -9 * (1 - ease(q));
        bridge.visible = q > 0;
        const fall = seg(u, .26, .36);
        shards(8.3, -4, 0, seg(u, .345, .5));
        if (u < .26) return { s: 6.6 * seg(u, .02, .26), y: 0, cam: 5 * ease(seg(u, 0, .26)) };
        if (u < .36) return { s: 6.6 + 1.7 * fall, y: -5 * fall * fall, cam: 5 };
        const drop = seg(u, .4, .5);
        const y = drop < .6 ? 11 * (1 - (drop / .6) ** 2) : 1.3 * Math.sin((drop - .6) / .4 * Math.PI);
        return { s: move(u, .56, 1, 0, LEN), y, hidden: u < .4, cam: move(u, .56, 1, 5, LEN) - move(u, .36, .46, 0, 1.5) * (1 - seg(u, .56, 1)) };
      };
    },
  },
  { // It spends money: a barrier that waits for a person
    pts: [[0, 0], [10, 0], [14.3, -1.6], [16, -1.6]],
    build(g, c) {
      slabs(g, this.pts, c);
      box(.9, 3.6, .9, INK, g, 8, 1.6, -1.8);
      const lamp = mesh(new THREE.SphereGeometry(.5, 24, 16), material(RED, { emissive: RED, emissiveIntensity: .5 }), g, 8, 3.8, -1.8);
      const arm = live(new THREE.Group());
      arm.position.set(8, 1.5, -1.8);
      g.add(arm);
      for (let i = 0; i < 6; i++) box(.34, .42, .8, i % 2 ? WHITE : RED, arm, .1, 0, .4 + i * .8);
      // The approval stamp comes down beside the gate
      const stamp = live(new THREE.Group());
      g.add(stamp);
      tube(1.15, .5, YELLOW, stamp); tube(.42, 1.8, INK, stamp, 0, 1.1, 0);
      mesh(new THREE.SphereGeometry(.75, 28, 18), INK, stamp, 0, 2.3, 0);
      box(3.2, .5, 3.2, PAPER, g, 5, -.25, 3.2); pillar(g, 5, -.1, 3.2, 1.6);
      const mark = live(tube(1.1, .04, GREEN, g, 5, .03, 3.2));
      return (u) => {
        const hit = seg(u, .34, .42), lift = seg(u, .44, .54);
        stamp.position.set(5, .3 + 5 * (1 - ease(hit)) + 3.4 * ease(seg(u, .43, .55)), 3.2);
        mark.visible = hit > .98;
        arm.rotation.x = -1.35 * ease(lift);
        const colour = hit > .98 ? "#3BE08F" : RED;
        lamp.material.color.set(colour); lamp.material.emissive.set(colour);
        return { s: u < .5 ? 6.6 * ease(seg(u, 0, .24)) : move(u, .52, 1, 6.6, LEN), y: 0, cam: u < .5 ? move(u, 0, .24, 0, 6) : move(u, .52, 1, 6, LEN) };
      };
    },
  },
  { // It runs wild code: a glass box it cannot leave until it is finished
    pts: [[0, 0], [12, 0], [14.3, -1], [16, -1]],
    build(g, c) {
      slabs(g, this.pts, c);
      box(6.4, .4, 6.4, INK, g, 8, -.26, 0);
      const size = 6, glass = new THREE.BoxGeometry(size, size, size);
      const pane = live(new THREE.Mesh(glass, material(WHITE, { transparent: true, opacity: .2, depthWrite: false })));
      pane.position.set(8, size / 2, 0);
      g.add(pane);
      const h = size / 2;
      for (const a of [-h, h]) for (const b of [-h, h]) {
        box(size + .2, .2, .2, WHITE, g, 8, h + a, b); box(.2, size + .2, .2, WHITE, g, 8 + a, h, b); box(.2, .2, size + .2, WHITE, g, 8 + a, h + b, 0);
      }
      return (u) => {
        const k = seg(u, .2, .58), wild = Math.sin(k * Math.PI) ** .5;
        const s = u < .2 ? 8 * ease(seg(u, 0, .2)) : u < .58 ? 8 + 2.1 * Math.sin(k * Math.PI * 6) * wild : move(u, .58, 1, 8, LEN);
        return {
          s, t: k > 0 && k < 1 ? 2.1 * Math.sin(k * Math.PI * 8) * wild : 0,
          y: k > 0 && k < 1 ? 4.2 * Math.abs(Math.sin(k * Math.PI * 5)) * wild : 0,
          cam: u < .58 ? move(u, 0, .2, 0, 8) : move(u, .58, 1, 8, LEN),
        };
      };
    },
  },
  { // It has your database: it bounces off, and has to go round
    pts: [[0, 0], [12, 0], [14.3, -1], [16, -1]],
    build(g, c) {
      slab(g, 1.7, 0, 4.2, 0, c.a); slab(g, 11.8, 0, 14.3, -1, c.a);
      const ring = new THREE.Shape().absarc(0, 0, 4.6, 0, Math.PI * 2);
      ring.holes.push(new THREE.Path().absarc(0, 0, 2.3, 0, Math.PI * 2, true));
      const track = mesh(new THREE.ExtrudeGeometry(ring, { depth: .4, bevelEnabled: false, curveSegments: 60 }), PAPER, g, 8, 0, 0);
      track.rotation.x = Math.PI / 2;
      tube(2.05, 40, PAPER, g, 8, -20.2, 0);
      const skin = material(YELLOW, { emissive: RED, emissiveIntensity: 0 });
      for (let i = 0; i < 3; i++) { tube(2, 1.15, skin, g, 8, .6 + i * 1.4, 0, 60); tube(1.8, .3, INK, g, 8, 1.3 + i * 1.4, 0, 60); }
      return (u) => {
        const bump = seg(u, .16, .36), k = ease(seg(u, .38, .74)), angle = Math.PI - 3 * Math.PI * k;
        const knock = Math.abs(Math.sin(bump * Math.PI * 3));
        skin.emissiveIntensity = bump > 0 && bump < 1 ? knock ** 6 * .9 : 0;
        const cam = move(u, 0, .2, 0, 7.5) + move(u, .72, 1, 0, LEN - 7.5);
        if (u < .38) return { s: 4.55 * ease(seg(u, 0, .16)) + .75 * knock, y: 0, cam };
        if (u < .74) return { s: 8 + 3.45 * Math.cos(angle), t: 3.45 * Math.sin(angle), y: 0, cam };
        return { s: move(u, .74, 1, 11.45, LEN), y: 0, cam };
      };
    },
  },
  { // It forgets: every arch leaves a memory that stays with the marble from here on
    pts: [[0, 0], [12, 0], [14.3, -1], [16, -1]],
    build(g, c) {
      slabs(g, this.pts, c);
      const arch = new THREE.TorusGeometry(1.75, .24, 16, 40, Math.PI);
      MEMORIES.forEach(([s, colour]) => {
        const m = mesh(arch, colour, g, s, 0, 0);
        m.rotation.y = Math.PI / 2;
        for (const z of [-1.75, 1.75]) tube(.24, .8, colour, g, s, -.4, z);
      });
      return (u) => ({ s: LEN * seg(u, .02, 1), y: 0, cam: LEN * seg(u, .02, 1) });
    },
  },
  { // It skips steps: no it doesn't
    pts: [[0, 0], [1.7, 0], [1.71, -.9], [13.6, -6.3], [16, -6.3]],
    build(g, c) {
      const steps = [];
      for (let i = 0; i < 7; i++) {
        const top = material(WHITE);
        box(1.7, 40, 3, i % 2 ? c.a : PAPER, g, 2.6 + i * 1.7, -20.15 - .9 * (i + 1), 0);
        steps.push(box(1.7, .15, 3, top, g, 2.6 + i * 1.7, -.075 - .9 * (i + 1), 0));
      }
      const off = new THREE.Color(PAPER), on = new THREE.Color("#3BE08F");
      return (u) => {
        const k = seg(u, .06, .84) * 8, n = Math.min(Math.floor(k), 7), f = k - n;
        const stop = (i) => i <= 0 ? [0, 0] : i >= 8 ? [LEN - .5, -6.3] : [2.6 + (i - 1) * 1.7, -.9 * i];
        const [s0, y0] = stop(n), [s1, y1] = stop(n + 1), hop = seg(f, .2, 1);
        steps.forEach((m, i) => m.material.color.copy(k >= i + 1 ? on : off));
        const s = u < .84 ? s0 + (s1 - s0) * hop : move(u, .84, 1, LEN - .5, LEN);
        const y = u < .84 ? y0 + (y1 - y0) * hop + 4 * hop * (1 - hop) * 1.5 : -6.3;
        return { s, abs: y, cam: LEN * seg(u, .04, .95) };
      };
    },
  },
  { // It burns cash: each stack gives back one coin. It really is about that much.
    pts: [[0, 0], [12, 0], [14.3, -1], [16, -1]],
    build(g, c, i) {
      slabs(g, this.pts, c);
      const flying = [];
      const coin = new THREE.CylinderGeometry(.82, .82, .26, 36), rim = new THREE.CylinderGeometry(.55, .55, .28, 36);
      const add = (x, y, z) => { const m = mesh(coin, YELLOW, g, x, y, z); mesh(rim, "#E59A00", m); return m; };
      [3, 5.2, 7.4, 9.6, 11.8].forEach((s, n) => [-1, 1].forEach((side) => {
        const z = side * 2.4, count = side === back(i) ? 9 + (n * 5) % 7 : 2 + n % 2;
        pillar(g, s, .4, z, 1.7);
        for (let j = 0; j < count; j++) add(s + Math.sin(j * 7 + n) * .07, .16 + j * .28, z);
        flying.push({ m: live(add(s, 0, z)), s, base: .16 + count * .28 });
      }));
      return (u, time) => {
        const s = LEN * seg(u, .02, 1);
        for (const f of flying) {
          const k = clamp((s - f.s + 1) / 2);
          f.m.position.y = f.base + 2.6 * ease(k) + (k === 1 ? Math.sin(time * 2 + f.s) * .15 : 0);
          f.m.rotation.set(k * Math.PI / 2, 0, k * (time * 1.5 + f.s));
        }
        return { s, y: 0, cam: s };
      };
    },
  },
  { // The marble lands in the inbox
    pts: [[0, 0], [16, 0]],
    build(g, c) {
      slab(g, 1.7, 0, 4, 0, c.a);
      box(6, .5, 6, PAPER, g, 7, -.25, 0); pillar(g, 7, 0, 0, 3.4);
      for (const z of [-1.9, 1.9]) box(4.4, 2.6, .35, BLUE, g, 7, 1.3, z);
      for (const x of [4.95, 9.05]) box(.35, 2.6, 4.1, BLUE, g, x, 1.3, 0);
      box(4.2, .2, 3.8, INK, g, 7, .1, 0);
      [[-.9, .25, PINK], [.2, -.2, WHITE], [1.1, .12, SKY]].forEach(([x, tilt, colour]) => { box(.16, 3.1, 2.6, colour, g, 7 + x, 1.9, -.4).rotation.set(tilt * .4, tilt, tilt * .4); });
      const flag = live(new THREE.Group());
      flag.position.set(9.4, 1.4, 1.6);
      g.add(flag);
      box(.2, 3, .2, INK, flag, 0, 1.5, 0); box(.2, 1, 1.5, RED, flag, 0, 2.6, .7);
      return (u) => {
        const k = seg(u, .22, .42), land = seg(u, .42, .5);
        flag.rotation.z = -Math.PI / 2 * (1 - ease(land)) ;
        return { s: u < .22 ? 3.4 * ease(seg(u, 0, .22)) : 3.4 + 3.8 * k, t: .6 * k, y: k * .9 + 4 * k * (1 - k) * 4.2 + Math.sin(land * Math.PI) * .7, cam: 6 * ease(seg(u, 0, .35)) };
      };
    },
  },
];
const MEMORIES = [[2.6, YELLOW], [4.6, SKY], [6.6, WHITE], [8.6, "#3BE08F"], [10.6, VIOLET]];

function slabs(g, pts, c) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], a = Math.max(x0, 1.7), b = Math.min(x1, LEN - 1.7);
    if (b - a > .1) { slab(g, a, y0, b, y1, c.a); pillar(g, (a + b) / 2, (y0 + y1) / 2 - .15); }
  }
}

function burst(parent, shape, colours = [WHITE, RED, RED, RED]) {
  const rnd = random(77), pieces = [];
  for (let i = 0; i < 22; i++) {
    const m = live(mesh(shape ?? new THREE.TetrahedronGeometry(.22 + rnd() * .32), colours[i % colours.length], parent));
    pieces.push({ m, v: [(rnd() - .5) * 9, 3 + rnd() * 6, (rnd() - .5) * 9], w: rnd() * 12 });
  }
  return (x, y, z, k) => pieces.forEach(({ m, v, w }) => {
    m.visible = k > 0 && k < 1;
    m.position.set(x + v[0] * k, y + v[1] * k - 9 * k * k, z + v[2] * k);
    m.rotation.set(w * k, w * k * .7, 0);
    m.scale.setScalar(1 - k * k);
  });
}

function marbleSkin() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = RED; x.fillRect(0, 0, 512, 256);
  x.fillStyle = WHITE; x.fillRect(0, 100, 512, 56);
  x.fillStyle = INK; for (let i = 0; i < 8; i++) x.fillRect(i * 64, 116, 32, 24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Things the player throws at the marble. Each update takes k, 0 to 1 through the effect.
function weapons(scene) {
  const g = new THREE.Group();
  scene.add(g);
  const road = new THREE.Group(), cage = new THREE.Group(), arm = new THREE.Group();
  g.add(road, cage);
  for (const z of [-1.6, 1.6]) box(.5, 2.6, .5, INK, road, 1.9, 1.3, z);
  arm.position.set(1.9, 0, 0);
  road.add(arm);
  for (let i = 0; i < 7; i++) for (const y of [.75, 1.7]) box(.3, .55, .4, i % 2 ? WHITE : RED, arm, 0, y, -1.2 + i * .4);
  const lampSkin = material(RED);
  for (const z of [-1.6, 1.6]) mesh(new THREE.SphereGeometry(.4, 20, 14), lampSkin, road, 1.9, 2.9, z);
  const w = 3.6, h = w / 2;
  for (const a of [-h, h]) for (const b of [-h, h]) { box(w, .16, .16, WHITE, cage, 0, h + a, b); box(.16, w, .16, WHITE, cage, a, h, b); box(.16, .16, w, WHITE, cage, a, h + b, 0); }
  mesh(new THREE.BoxGeometry(w, w, w), material(SKY, { transparent: true, opacity: .25, depthWrite: false }), cage, 0, h, 0).castShadow = false;
  const coins = burst(scene, new THREE.CylinderGeometry(.42, .42, .14, 24), [YELLOW, "#E59A00"]);
  return (name, k, at, turn) => {
    g.position.copy(at); g.position.y -= R;
    g.rotation.y = turn;
    road.visible = name === "block"; cage.visible = name === "code";
    const drop = 12 * (1 - ease(seg(k, 0, .14)));
    road.position.y = drop; cage.position.y = drop + 14 * ease(seg(k, .86, 1));
    const ok = k > .6;
    lampSkin.color.set(ok ? "#3BE08F" : RED);
    arm.position.y = ok ? 5 * ease(seg(k, .66, .95)) : 0;
    arm.visible = k < .93;
    coins(at.x, at.y, at.z, name === "cash" ? clamp(k * 3.5) : 0);
  };
}

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // redrawn every other frame, see frame()
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 160);
  scene.add(new THREE.HemisphereLight("#ffffff", "#b9a8ff", 1.9));
  const sun = new THREE.DirectionalLight("#fff4dd", 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1280, 1280);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 90 });
  scene.add(sun, sun.target);

  // Lay the chapters end to end, turning left and right in turn
  const origin = new THREE.Vector3();
  const chapters = RUN.map((run, i) => {
    const g = new THREE.Group(), c = CHAPTERS[i], rnd = random(i * 97 + 13);
    g.position.copy(origin);
    g.rotation.y = i % 2 ? -Math.PI / 2 : 0;
    scene.add(g);
    box(3.4, .5, 3.4, PAPER, g, 0, -.25, 0);
    pillar(g, 0, -.1, 0, 2);
    const light = material(WHITE);
    const pad = tube(1.25, .08, light, g, 0, .02, 0, 48);
    pad.castShadow = false;
    const update = run.build(g, c, i);
    for (let n = 0; n < 7; n++) { // towers around the track
      const far = n < 5, w = 1.2 + rnd() * 1.6, top = far ? -4.5 + rnd() * 5.5 : -8 + rnd() * 3;
      const x = 1 + n * (far ? 3.1 : 6) % 15, z = back(i) * (far ? 5.4 + rnd() * 4 : -(5.5 + rnd() * 3));
      const colour = [c.a, c.b, PAPER][n % 3];
      box(w, 40, w, colour, g, x, top - 20, z);
      if (n % 3 === 0) mesh(new THREE.SphereGeometry(w * .42, 28, 18), c.b, g, x, top + w * .36, z);
      else if (n % 3 === 1) mesh(new THREE.ConeGeometry(w * .62, w, 4), c.a, g, x, top + w * .5, z).rotation.y = Math.PI / 4;
    }
    const end = run.pts[run.pts.length - 1][1];
    origin.add(i % 2 ? new THREE.Vector3(0, end, LEN) : new THREE.Vector3(LEN, end, 0));
    g.updateMatrixWorld(true);
    bake(g);
    return { g, run, update, light, bg: new THREE.Color(c.bg), css: c };
  });

  const marble = mesh(new THREE.SphereGeometry(R, 48, 32), material(WHITE, { map: marbleSkin(), roughness: .25 }), scene);
  const orbs = MEMORIES.map(([, colour]) => mesh(new THREE.SphereGeometry(.2, 20, 14), colour, scene));
  const shards = burst(scene), attack = weapons(scene), wreck = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const view = { w: 1, h: 1, narrow: false }, look = new THREE.Vector3(), target = new THREE.Vector3();
  const last = new THREE.Vector3(), step = new THREE.Vector3(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const bg = new THREE.Color(), lit = new THREE.Color("#3BE08F"), unlit = new THREE.Color("#D9CFB4");
  let killed = -1, forGood = false, placed = false, sharp = 1, slow = 0, seen = 0, odd = false;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    view.w = w; view.h = h; view.narrow = w < 820; view.short = view.narrow && h < 720;
    renderer.setPixelRatio(Math.min(devicePixelRatio, view.narrow ? 2 : 1.75) * sharp);
    renderer.setSize(w, h, false);
  }

  // Slow graphics get fewer pixels instead of fewer frames
  function pace(ms) {
    slow += ms > 20 ? 1 : 0;
    if (++seen < 45) return;
    if (slow > 15 && sharp > .55) { sharp *= .8; resize(); }
    seen = slow = 0;
  }

  // play: the game's current effect as { name, k }, or {} between effects. Left out while scrolling.
  // far: 0 to 1, the pulled-back view behind the contact details.
  function frame(progress, time, play, far = 0) {
    const i = clamp(Math.floor(progress), 0, RUN.length - 1), u = clamp(progress - i), here = chapters[i];
    // Neighbours need one update too, so their props rest in the right state
    chapters.forEach((c, n) => { if (Math.abs(n - i) === 1) c.update(n < i ? 1 : 0, time); c.g.visible = Math.abs(n - i) <= (far ? 3 : 2); c.light.color.copy(progress >= n - .02 ? lit : unlit); });
    const at = here.update(u, time);
    marble.position.set(at.s, (at.abs ?? heightAt(here.run.pts, at.s) + at.y) + R, at.t ?? 0);
    here.g.localToWorld(marble.position);

    let shown = !at.hidden, lift = 0, scale = 1, spread = 1.35;
    const base = axis.copy(marble.position).clone();
    if (play) {
      const { name, k = 0 } = play, hold = Math.sin(clamp(k) * Math.PI);
      attack(name, k, base, here.g.rotation.y);
      if (name === "code") {
        const wild = Math.sqrt(hold);
        marble.position.x += Math.sin(k * 41) * .95 * wild; marble.position.z += Math.sin(k * 53) * .95 * wild; marble.position.y += Math.abs(Math.sin(k * 30)) * 1.9 * wild;
      }
      if (name === "wipe") { spread += 9 * Math.sin(ease(k) * Math.PI); marble.rotateY(.35 * hold); }
      if (name === "cash") scale = 1 - .5 * ease(seg(k, 0, .08)) * (1 - ease(seg(k, .92, 1)));
    } else attack("", 0, base, 0);
    marble.scale.setScalar(scale);
    marble.position.y -= R * (1 - scale);
    if (killed >= 0) {
      const k = (time - killed) / 1.5;
      if (k >= 1 && !forGood) killed = -1;
      shards(wreck.x, wreck.y, wreck.z, clamp(k / .75));
      shown &&= k > .5 && !forGood;
      const d = clamp((k - .5) / .5);
      lift = d < .65 ? 10 * (1 - (d / .65) ** 2) : 1.1 * Math.sin((d - .65) / .35 * Math.PI);
    } else shards(0, 0, 0, 0);

    step.copy(marble.position).sub(last);
    if (placed && step.length() < 3) marble.rotateOnWorldAxis(axis.crossVectors(up, step).normalize(), Math.hypot(step.x, step.z) / R);
    last.copy(marble.position);
    marble.position.y += lift;
    marble.visible = shown;

    orbs.forEach((orb, n) => {
      const got = play || i > 5 || i === 5 && at.s > MEMORIES[n][0], angle = time * 1.7 + n * Math.PI * .4;
      orb.visible = got && shown;
      orb.position.set(marble.position.x + Math.cos(angle) * spread, marble.position.y + .35 + Math.sin(angle * 2) * .2, marble.position.z + Math.sin(angle) * spread);
    });

    target.set(at.cam, heightAt(here.run.pts, at.cam), 0);
    here.g.localToWorld(target);
    if (!placed) look.copy(target); else look.lerp(target, .14);
    placed = true;

    const size = (view.short ? 21 : view.narrow ? 19 : 15.5) * (1 + .6 * far), half = size / 2, wide = half * view.w / view.h;
    const px = play || view.narrow ? .5 : .7, py = play ? .48 : view.short ? .32 - .07 * Math.min(progress, 1) : view.narrow ? .34 : .54;
    const sx = (px - .5) * 2 * wide, sy = (.5 - py) * 2 * half;
    Object.assign(camera, { left: -wide - sx, right: wide - sx, top: half - sy, bottom: -half - sy });
    camera.position.copy(look).add(axis.set(40, 34, 40));
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    sun.position.copy(look).add(axis.set(8, 34, 22));
    sun.target.position.copy(look);

    const next = chapters[Math.min(i + 1, RUN.length - 1)];
    bg.copy(here.bg).lerp(next.bg, ease(seg(u, .72, .84)));
    if (far) bg.set(SUN);
    shared.uBg.value.copy(bg);
    shared.uTop.value = look.y;
    const px1 = renderer.getPixelRatio();
    if (view.narrow) shared.uText.value.set(view.h * (view.short ? .56 : .44) * px1, view.h * (view.short ? .66 : .56) * px1, 1, 1);
    else shared.uText.value.set(Math.min(view.w * .42, 620) * px1, Math.min(view.w * .56, 860) * px1, 0, i ? 1 : ease(seg(u, .3, .8)));
    if (play) shared.uText.value.w = 0;
    renderer.setClearColor(bg);
    renderer.shadowMap.needsUpdate = odd = !odd;
    renderer.render(scene, camera);
    // Both visible panels take the text colour that suits the background right now
    return { bg: `#${bg.getHexString()}`, text: bg.r * .2126 + bg.g * .7152 + bg.b * .0722 > .2 ? INK : WHITE };
  }

  // Draw everything once now, so nothing has to be prepared mid-scroll
  chapters.forEach((c) => { c.g.visible = true; });
  renderer.compile(scene, camera);

  return {
    resize, frame, pace,
    kill: (time, end = false) => { if (killed < 0 || end) { killed = time; forGood = end; wreck.copy(marble.position); } },
    settle: () => { placed = forGood = false; killed = -1; },
    hits(x, y) {
      ray.setFromCamera({ x: x / view.w * 2 - 1, y: 1 - y / view.h * 2 }, camera);
      return marble.visible && ray.ray.distanceToPoint(marble.position) < R * 2;
    },
  };
}
