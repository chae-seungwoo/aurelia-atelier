/* Aurelia Atelier — The Bead Studio.
   A single silk cord simulated with Verlet integration (points + distance
   constraints, the approach used by open-source rope demos such as
   code4fukui/physics-rope). Beads ride the cord in one dimension: gravity
   pulls them along its tangent, they collide with their neighbours and can be
   dragged in, re-ordered, plucked, thrown off and finally tied into a ring.
   No dependencies; everything renders to two canvases. */
(function () {
  "use strict";

  const app = document.querySelector("[data-studio]");
  if (!app) return;

  const beads = window.AURELIA_BEADS || [];
  const recipes = window.AURELIA_RECIPES || [];
  const store = window.AureliaStore;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const findBead = (id) => beads.find((b) => b.id === id);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const TAU = Math.PI * 2;

  const KEYS = {
    pricing: "aurelia.diy.pricing.v1",
    designs: "aurelia.designs.v1",
    handoff: "aurelia.diy.handoff",
    draft: "aurelia.studio.draft.v1",
    sound: "aurelia.studio.sound",
    coach: "aurelia.studio.coachSeen"
  };

  const DEFAULT_MM = 8;      // visual stand-in until the studio confirms a size
  const CORD_MM = 210;       // visual length of the cord
  const END_PAD = 16;        // px kept clear at each end of the cord
  const SEGMENTS = 46;
  const ITERATIONS = 22;
  const GRAVITY = 0.42;
  const MAX_UNDO = 40;

  const CORDS = [
    { id: "champagne", name: "Champagne silk", base: "#cdb48a", dark: "#8f7347", light: "#f6e8cb" },
    { id: "olive", name: "Olive silk", base: "#646a4c", dark: "#363a28", light: "#a4aa86" },
    { id: "rose", name: "Rose silk", base: "#c99189", dark: "#8d5a53", light: "#f3d0c8" },
    { id: "ink", name: "Ink silk", base: "#3a3b32", dark: "#15160f", light: "#85867a" }
  ];

  /* ----------------------------------------------------------------------
     Small helpers
     ---------------------------------------------------------------------- */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const now = () => performance.now();

  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch (_) { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; }
  }
  function escape(value) {
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  }
  function num(value) {
    if (value === "" || value == null) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    let a = seed || 1;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hexRgb(hex) {
    const h = hex.replace("#", "");
    const v = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  function mix(hex, other, t, alpha = 1) {
    const a = hexRgb(hex), b = hexRgb(other);
    const c = a.map((v, i) => Math.round(lerp(v, b[i], t)));
    return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
  }

  /* ----------------------------------------------------------------------
     Persistent settings (same keys as the previous worktable)
     ---------------------------------------------------------------------- */
  let costs = readJson(KEYS.pricing, {});
  if (!costs || typeof costs !== "object") costs = {};
  let saved = readJson(KEYS.designs, []);
  if (!Array.isArray(saved)) saved = [];
  let soundOn = readJson(KEYS.sound, false) === true;

  const configFor = (bead) => (bead && costs.beads?.[bead.id]) || {};
  const configuredPrice = (bead) => num(configFor(bead).price);
  const configuredSize = (bead) => num(configFor(bead).size);
  const labelPrice = (value) => (value == null ? "TODO: 待补充" : store.formatMoney(value));
  const saveCosts = () => writeJson(KEYS.pricing, costs);
  const saveSaved = () => {
    saved = saved.slice(0, 12);
    if (!writeJson(KEYS.designs, saved)) {
      // storage full: drop thumbnails from older designs and retry
      saved = saved.map((d, i) => (i > 2 ? { ...d, image: "assets/img/mirror-trio.jpg" } : d));
      writeJson(KEYS.designs, saved);
    }
  };

  /* ----------------------------------------------------------------------
     DOM references
     ---------------------------------------------------------------------- */
  const stage = $("[data-stage]");
  const scene = $("[data-scene]");
  const fx = $("[data-fx]");
  const sctx = scene.getContext("2d");
  const fctx = fx.getContext("2d");
  const tip = $("[data-tip]");
  const nameInput = $("[data-design-name]");
  const statusEl = $("[data-status]");
  const finale = $("[data-finale]");
  const coach = $("[data-coach]");

  /* ----------------------------------------------------------------------
     State
     ---------------------------------------------------------------------- */
  let strand = [];      // ordered beads on the cord: { uid, id, s, ds, v, r, born, held, phantom }
  let falling = [];     // beads leaving the cord
  let flights = [];     // beads flying from the tray to the needle (or back)
  let sparks = [];
  let ripples = [];
  let uidCounter = 0;
  let undoStack = [];
  let redoStack = [];
  let threadTimers = [];
  let drag = null;
  let hoverUid = null;
  let selectedUid = null;
  let phase = "edit";   // edit | tying | tied | untying
  let morph = null;
  let tied = null;
  let wrist = 16;
  let cordId = "champagne";
  let catFilter = "all";
  let filter = "all";
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let lastClack = 0;
  let pointerTrail = [];

  const rope = {
    pts: [], cum: [], seg: 10, len: 600, total: 600,
    left: { x: 0, y: 0 }, right: { x: 0, y: 0 },
    pxPerMm: 3, r8: 12, grab: null, magnet: null
  };
  let stageRect = stage.getBoundingClientRect();

  const cord = () => CORDS.find((c) => c.id === cordId) || CORDS[0];
  const makeUid = () => `b${++uidCounter}`;
  const ids = () => strand.filter((b) => !b.phantom).map((b) => b.id);
  const realBeads = () => strand.filter((b) => !b.phantom);
  const mmFor = (id) => {
    const b = findBead(id);
    const custom = configuredSize(b);
    if (custom != null) return custom;
    if (b?.kind === "spacer") return 4.6;
    if (b?.kind === "filigree") return 6.2;
    if (b?.kind === "cube") return 6.4;
    if (b?.kind === "pearl") return 9;
    return DEFAULT_MM;
  };
  const radiusFor = (id) => Math.max(6, (mmFor(id) * rope.pxPerMm) / 2);

  /* ----------------------------------------------------------------------
     Sound (tiny WebAudio synth, off by default) + haptics
     ---------------------------------------------------------------------- */
  let actx = null;
  function audio() {
    if (!soundOn) return null;
    if (!actx) {
      try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return null; }
    }
    if (actx.state === "suspended") actx.resume();
    return actx;
  }
  function tone(freq, vol, dur, type = "triangle", drop = 0.6, delay = 0) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * drop), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  const sfx = {
    clack(r, speed) {
      const t = now();
      if (t - lastClack < 45) return;
      lastClack = t;
      tone(3400 - r * 45 + Math.random() * 400, Math.min(0.09, 0.02 + speed * 0.018), 0.045);
    },
    snap() { tone(1700, 0.1, 0.06); tone(2700, 0.07, 0.05, "triangle", 0.6, 0.045); },
    thread() { tone(1200, 0.05, 0.12, "sine", 1.6); },
    pluck(amount) { tone(180 + amount * 1.4, Math.min(0.14, 0.04 + amount / 900), 0.55, "sine", 0.98); },
    chime() { tone(880, 0.08, 1.1, "sine", 1); tone(1320, 0.05, 1.3, "sine", 1, 0.08); tone(1760, 0.03, 1.4, "sine", 1, 0.16); },
    whoosh() { tone(300, 0.05, 0.7, "sine", 2.6); }
  };
  const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch (_) {} };

  /* ----------------------------------------------------------------------
     Bead sprites: body (rotates with the cord) + lighting (always top-left)
     ---------------------------------------------------------------------- */
  const spriteCache = new Map();
  function bodySprite(id, r) {
    const d = Math.max(6, Math.round(r * 2));
    const key = `b|${id}|${d}|${dpr}`;
    let c = spriteCache.get(key);
    if (c) return c;
    if (spriteCache.size > 400) spriteCache.clear();
    const bead = findBead(id);
    const sw = bead ? bead.swatch : "#cccccc";
    const kind = bead?.kind || "plain";
    const pad = 2;
    const size = d + pad * 2;
    c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    const R = d / 2, cx = size / 2, cy = size / 2;
    const rand = rng(hash(id));

    g.beginPath();
    if (kind === "cube") {
      g.roundRect(cx - R * 0.88, cy - R * 0.88, R * 1.76, R * 1.76, R * 0.28);
    } else if (kind === "spacer") {
      g.ellipse(cx, cy, R * 0.86, R * 1.0, 0, 0, TAU);
    } else if (kind === "pearl") {
      g.ellipse(cx, cy, R * 0.94, R * 0.84, 0.2, 0, TAU);
    } else {
      g.arc(cx, cy, R, 0, TAU);
    }
    const base = g.createRadialGradient(cx - R * 0.22, cy - R * 0.24, R * 0.08, cx, cy, R);
    base.addColorStop(0, mix(sw, "#ffffff", kind === "spacer" || kind === "filigree" ? 0.52 : 0.18));
    base.addColorStop(0.68, sw);
    base.addColorStop(1, mix(sw, "#000000", kind === "spacer" || kind === "cube" ? 0.36 : 0.2));
    g.fillStyle = base;
    g.fill();

    g.save();
    g.clip();
    if (kind === "tigereye") {
      for (let i = -3; i <= 3; i++) {
        g.beginPath();
        g.ellipse(cx, cy + i * R * 0.32, R * 1.4, R * 0.16, -0.25, 0, TAU);
        g.fillStyle = i % 2 === 0 ? "rgba(218, 165, 86, 0.62)" : "rgba(28, 14, 6, 0.58)";
        g.fill();
      }
    } else if (kind === "millefiori") {
      const petals = ["#f2a6b2", "#f9e386", "#ffffff", "#63b7a0", "#7ba6d8"];
      for (let i = 0; i < 6; i++) {
        const fx = cx + (rand() - 0.5) * R * 1.25;
        const fy = cy + (rand() - 0.5) * R * 1.25;
        const fr = R * (0.18 + rand() * 0.12);
        g.fillStyle = petals[i % petals.length];
        g.beginPath(); g.arc(fx, fy, fr, 0, TAU); g.fill();
        g.fillStyle = "#fff8dc";
        g.beginPath(); g.arc(fx, fy, fr * 0.38, 0, TAU); g.fill();
      }
    } else if (kind === "opal") {
      const tints = ["rgba(246,198,192,0.55)", "rgba(182,226,214,0.52)", "rgba(214,196,238,0.48)", "rgba(255,244,196,0.5)"];
      for (let i = 0; i < 12; i++) {
        g.fillStyle = tints[i % tints.length];
        g.beginPath();
        g.ellipse(cx + (rand() - 0.5) * R * 1.5, cy + (rand() - 0.5) * R * 1.5, R * 0.24, R * 0.14, rand() * TAU, 0, TAU);
        g.fill();
      }
    } else if (kind === "amber") {
      for (let i = 0; i < 14; i++) {
        g.fillStyle = i % 2 ? "rgba(255, 224, 132, 0.7)" : "rgba(148, 72, 16, 0.45)";
        g.beginPath();
        g.arc(cx + (rand() - 0.5) * R * 1.4, cy + (rand() - 0.5) * R * 1.4, R * (0.06 + rand() * 0.1), 0, TAU);
        g.fill();
      }
    } else if (kind === "cloisonne") {
      g.strokeStyle = "rgba(232, 198, 126, 0.85)";
      g.lineWidth = Math.max(0.8, R * 0.08);
      g.beginPath(); g.arc(cx, cy, R * 0.68, 0, TAU); g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        g.fillStyle = i % 2 ? "#f8e2b2" : "#e398a1";
        g.beginPath(); g.arc(cx + Math.cos(a) * R * 0.42, cy + Math.sin(a) * R * 0.42, R * 0.13, 0, TAU); g.fill();
      }
    } else if (kind === "jade" || kind === "quartz") {
      for (let i = 0; i < 4; i++) {
        const a = rand() * TAU;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * R * 1.3, cy + Math.sin(a) * R * 1.3);
        g.bezierCurveTo(cx + (rand() - 0.5) * R * 2, cy + (rand() - 0.5) * R * 2, cx + (rand() - 0.5) * R * 2, cy + (rand() - 0.5) * R * 2, cx - Math.cos(a) * R * 1.3, cy - Math.sin(a) * R * 1.3);
        g.strokeStyle = i % 2 ? mix(sw, "#ffffff", 0.65, 0.36) : mix(sw, "#203020", 0.35, 0.24);
        g.lineWidth = R * (0.08 + rand() * 0.16);
        g.stroke();
      }
    } else if (kind === "spacer" || kind === "filigree") {
      g.strokeStyle = "rgba(80, 52, 16, 0.35)";
      g.lineWidth = Math.max(0.8, R * 0.12);
      for (let k = -2; k <= 2; k++) {
        g.beginPath(); g.moveTo(cx + k * R * 0.28, cy - R); g.lineTo(cx + k * R * 0.28, cy + R); g.stroke();
      }
    } else if (kind === "charm") {
      g.strokeStyle = "rgba(255, 240, 195, 0.78)";
      g.lineWidth = Math.max(1, R * 0.14);
      g.beginPath(); g.ellipse(cx, cy, R * 0.85, R * 0.32, 0, 0, TAU); g.stroke();
    } else if (kind === "plain") {
      // subtle mineral sheen only so plain colours stay clean and crisp
      g.beginPath();
      g.arc(cx + R * 0.22, cy + R * 0.26, R * 0.35, 0, TAU);
      g.fillStyle = mix(sw, "#ffffff", 0.32, 0.18);
      g.fill();
    }

    // thread holes where the cord enters and leaves (x axis = cord tangent)
    [-1, 1].forEach((side) => {
      g.beginPath();
      g.ellipse(cx + side * R * 0.94, cy, R * 0.1, R * 0.24, 0, 0, TAU);
      g.fillStyle = "rgba(30,20,10,0.28)";
      g.fill();
    });
    g.restore();
    spriteCache.set(key, c);
    return c;
  }

  function lightSprite(r) {
    const d = Math.max(6, Math.round(r * 2));
    const key = `l|${d}|${dpr}`;
    let c = spriteCache.get(key);
    if (c) return c;
    const pad = 2;
    const size = d + pad * 2;
    c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    const R = d / 2, cx = size / 2, cy = size / 2;
    g.beginPath();
    g.arc(cx, cy, R, 0, TAU);
    const shade = g.createRadialGradient(cx - R * 0.38, cy - R * 0.42, 0, cx, cy, R * 1.05);
    shade.addColorStop(0, "rgba(255,255,255,0.5)");
    shade.addColorStop(0.28, "rgba(255,255,255,0.1)");
    shade.addColorStop(0.62, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(20,10,0,0.36)");
    g.fillStyle = shade;
    g.fill();
    const spec = g.createRadialGradient(cx - R * 0.36, cy - R * 0.44, 0, cx - R * 0.36, cy - R * 0.44, R * 0.26);
    spec.addColorStop(0, "rgba(255,255,255,0.95)");
    spec.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = spec;
    g.beginPath();
    g.arc(cx - R * 0.36, cy - R * 0.44, R * 0.26, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(cx, cy, R * 0.86, 0.15 * Math.PI, 0.45 * Math.PI);
    g.strokeStyle = "rgba(255,255,255,0.22)";
    g.lineWidth = Math.max(1, R * 0.08);
    g.lineCap = "round";
    g.stroke();
    spriteCache.set(key, c);
    return c;
  }

  function shadowSprite(r) {
    const d = Math.max(6, Math.round(r * 2));
    const key = `s|${d}|${dpr}`;
    let c = spriteCache.get(key);
    if (c) return c;
    const size = d * 2;
    c = document.createElement("canvas");
    c.width = c.height = Math.ceil(size * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(60,40,18,0.32)");
    grad.addColorStop(0.5, "rgba(60,40,18,0.12)");
    grad.addColorStop(1, "rgba(60,40,18,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    spriteCache.set(key, c);
    return c;
  }

  function drawBead(ctx, id, x, y, r, angle, scale = 1, alpha = 1, dim = 0) {
    const body = bodySprite(id, r);
    const light = lightSprite(r);
    const size = body.width / dpr;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.save();
    ctx.rotate(angle);
    ctx.drawImage(body, -size / 2, -size / 2, size, size);
    ctx.restore();
    ctx.drawImage(light, -size / 2, -size / 2, size, size);
    if (dim > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = `rgba(40,30,15,${dim})`;
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShadow(ctx, x, y, r, lift = 0, alpha = 1) {
    const s = shadowSprite(r);
    const size = (s.width / dpr) * (1 + lift / 60);
    ctx.save();
    ctx.globalAlpha = alpha * clamp(1 - lift / 120, 0.35, 1);
    ctx.drawImage(s, x - size / 2 + r * 0.18 + lift * 0.25, y - size / 2 + r * 0.5 + lift * 0.7, size, size);
    ctx.restore();
  }

  /* ----------------------------------------------------------------------
     Layout & the cord (Verlet rope)
     ---------------------------------------------------------------------- */
  function sizeCanvases() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    [scene, fx].forEach((c) => {
      c.width = Math.round(viewW * dpr);
      c.height = Math.round(viewH * dpr);
      c.style.width = `${viewW}px`;
      c.style.height = `${viewH}px`;
    });
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function layout() {
    sizeCanvases();
    stageRect = stage.getBoundingClientRect();
    const r = stageRect;
    const narrow = r.width < 640;
    const margin = narrow ? 34 : Math.max(70, r.width * 0.1);
    const pinY = r.top + Math.max(narrow ? 34 : 50, r.height * (narrow ? 0.12 : 0.16));
    const left = { x: r.left + margin, y: pinY };
    const right = { x: r.right - margin, y: pinY };
    const span = Math.max(120, right.x - left.x);
    const maxSag = Math.max(50, r.top + r.height * 0.84 - pinY - 24);
    const sag = Math.min(maxSag, span * (narrow ? 0.85 : 0.34)) * 0.8;
    const len = span * (1 + (8 / 3) * Math.pow(sag / span, 2));
    const oldTotal = rope.total;

    rope.left = left;
    rope.right = right;
    rope.len = len;
    rope.seg = len / SEGMENTS;
    rope.pxPerMm = (len - END_PAD * 2) / CORD_MM;
    rope.r8 = (DEFAULT_MM * rope.pxPerMm) / 2;
    rope.pts = [];
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      const x = lerp(left.x, right.x, t);
      const y = pinY + 4 * sag * t * (1 - t);
      rope.pts.push({ x, y, px: x, py: y, pin: i === 0 || i === SEGMENTS });
    }
    for (let k = 0; k < 90; k++) stepRope();
    computeCum();
    strand.forEach((b) => {
      b.r = radiusFor(b.id);
      if (oldTotal) { b.s = (b.s * rope.total) / oldTotal; b.ds = b.s; }
    });
    for (let k = 0; k < 40; k++) { stepRope(); computeCum(); stepBeads(); }
    strand.forEach((b) => { b.ds = b.s; });
  }

  function stepRope() {
    const pts = rope.pts;
    const n = pts.length;
    const load = new Float32Array(n);
    if (phase === "edit") {
      for (const b of strand) {
        const f = b.s / rope.seg;
        const i = clamp(Math.floor(f), 0, n - 2);
        const t = clamp(f - i, 0, 1);
        const w = 0.5 * Math.pow(b.r / rope.r8, 2);
        load[i] += w * (1 - t);
        load[i + 1] += w * t;
      }
    }
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (p.pin || p.grabbed) continue;
      const vx = (p.x - p.px) * 0.986;
      const vy = (p.y - p.py) * 0.986;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + GRAVITY * (1 + load[i]);
    }
    // pluck: one point follows the pointer, its old position keeps the velocity
    if (rope.grab) {
      const p = pts[rope.grab.i];
      p.x = lerp(p.x, rope.grab.x, 0.45);
      p.y = lerp(p.y, rope.grab.y, 0.45);
    }
    // magnet: a bead being dragged near the cord lifts it a little
    if (rope.magnet) {
      const { s, x, y } = rope.magnet;
      const center = s / rope.seg;
      for (let i = 1; i < n - 1; i++) {
        const dist = Math.abs(i - center);
        if (dist > 5) continue;
        const w = (1 - dist / 5) * 0.16;
        const p = pts[i];
        p.x += clamp(x - p.x, -40, 40) * w;
        p.y += clamp(y - p.y, -40, 40) * w;
      }
    }
    pts[0].x = rope.left.x; pts[0].y = rope.left.y;
    pts[n - 1].x = rope.right.x; pts[n - 1].y = rope.right.y;
    for (let k = 0; k < ITERATIONS; k++) {
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - rope.seg) / d;
        const aFixed = a.pin || a.grabbed;
        const bFixed = b.pin || b.grabbed;
        if (aFixed && bFixed) continue;
        if (aFixed) { b.x -= dx * diff; b.y -= dy * diff; }
        else if (bFixed) { a.x += dx * diff; a.y += dy * diff; }
        else {
          a.x += dx * diff * 0.5; a.y += dy * diff * 0.5;
          b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5;
        }
      }
    }
  }

  function computeCum() {
    const pts = rope.pts;
    rope.cum = [0];
    for (let i = 1; i < pts.length; i++) {
      rope.cum[i] = rope.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    rope.total = rope.cum[pts.length - 1];
  }

  function pointAt(s) {
    const pts = rope.pts, cum = rope.cum;
    const n = pts.length;
    s = clamp(s, 0, rope.total);
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
    const segLen = cum[hi] - cum[lo] || 1;
    const t = (s - cum[lo]) / segLen;
    const a = pts[lo], b = pts[hi];
    return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  function project(x, y) {
    const pts = rope.pts;
    let best = { d: Infinity, s: 0, x: 0, y: 0 };
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const l2 = dx * dx + dy * dy || 1;
      const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / l2, 0, 1);
      const px = a.x + dx * t, py = a.y + dy * t;
      const d = Math.hypot(x - px, y - py);
      if (d < best.d) best = { d, s: rope.cum[i] + Math.sqrt(l2) * t, x: px, y: py, i: t < 0.5 ? i : i + 1 };
    }
    return best;
  }

  /* ----------------------------------------------------------------------
     Beads riding the cord (1D)
     ---------------------------------------------------------------------- */
  const isFixed = (b) => b.held || b.phantom;

  function stepBeads() {
    for (const b of strand) {
      if (isFixed(b)) continue;
      const p = pointAt(b.s);
      b.v += Math.sin(p.angle) * 0.55;
      b.v *= 0.88;
      b.v = clamp(b.v, -16, 16);
      b.s += b.v;
    }
    solveBeads();
    for (const b of strand) b.ds = isFixed(b) ? b.s : b.ds + (b.s - b.ds) * 0.3;
  }

  function solveBeads() {
    const n = strand.length;
    if (!n) return;
    const lo = END_PAD;
    const hi = rope.total - END_PAD;
    for (let it = 0; it < 5; it++) {
      for (let i = 1; i < n; i++) {
        const a = strand[i - 1], b = strand[i];
        const min = a.r + b.r + 0.8;
        const gap = b.s - a.s;
        if (gap >= min) continue;
        const o = min - gap;
        const fa = isFixed(a), fb = isFixed(b);
        if (fa && fb) continue;
        if (fa) b.s += o;
        else if (fb) a.s -= o;
        else { a.s -= o / 2; b.s += o / 2; }
        if (it === 0) {
          const rel = a.v - b.v;
          if (rel > 1.4) sfx.clack(Math.min(a.r, b.r), rel);
          const m = (a.v + b.v) / 2;
          a.v = m; b.v = m;
        }
      }
      const first = strand[0];
      if (!isFixed(first) && first.s - first.r < lo) { first.s = lo + first.r; if (first.v < 0) first.v *= -0.25; }
      const last = strand[n - 1];
      if (!isFixed(last) && last.s + last.r > hi) { last.s = hi - last.r; if (last.v > 0) last.v *= -0.25; }
    }
  }

  function usedLength(except) {
    return strand.reduce((sum, b) => (b === except ? sum : sum + b.r * 2 + 0.8), 0);
  }
  const canFit = (r, except) => usedLength(except) + r * 2 <= rope.total - END_PAD * 2 - 2;

  function lowestS() {
    let best = 0, by = -Infinity;
    rope.pts.forEach((p, i) => { if (p.y > by) { by = p.y; best = rope.cum[i]; } });
    return best;
  }

  function placeSorted(b) {
    const i = strand.indexOf(b);
    if (i >= 0) strand.splice(i, 1);
    let j = 0;
    while (j < strand.length && strand[j].s < b.s) j++;
    strand.splice(j, 0, b);
    return { from: i, to: j };
  }

  function newBead(id, s, v = 0) {
    const r = radiusFor(id);
    return { uid: makeUid(), id, s, ds: s, v, r, born: now(), held: false, phantom: false };
  }

  /* ----------------------------------------------------------------------
     History
     ---------------------------------------------------------------------- */
  const sameIds = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  function commit(prevIds) {
    if (sameIds(prevIds, ids())) { refresh(); return; }
    undoStack.push(prevIds);
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack = [];
    refresh();
  }

  function restore(list) {
    const pool = strand.filter((b) => !b.phantom);
    const next = [];
    let cursor = null;
    list.forEach((id) => {
      if (!findBead(id)) return;
      const idx = pool.findIndex((b) => b.id === id);
      let b;
      if (idx >= 0) { b = pool.splice(idx, 1)[0]; }
      else {
        const s = cursor ? cursor.s + cursor.r + radiusFor(id) : lowestS();
        b = newBead(id, s);
      }
      b.held = false;
      next.push(b);
      cursor = b;
    });
    pool.forEach((b) => dropBead(b, 0, -2));
    strand = next;
    selectedUid = null;
  }

  function undo() {
    if (phase !== "edit" || !undoStack.length) return;
    clearThreadQueue();
    redoStack.push(ids());
    restore(undoStack.pop());
    refresh();
    say("Undone.");
  }
  function redo() {
    if (phase !== "edit" || !redoStack.length) return;
    clearThreadQueue();
    undoStack.push(ids());
    restore(redoStack.pop());
    refresh();
    say("Redone.");
  }

  /* ----------------------------------------------------------------------
     Bead actions
     ---------------------------------------------------------------------- */
  function clearThreadQueue() {
    threadTimers.forEach((t) => window.clearTimeout(t));
    threadTimers = [];
    flights = flights.filter((f) => f.back);
  }

  function threadFromNeedle(id, fromRect, recordUndo = true) {
    if (phase !== "edit") return false;
    const r = radiusFor(id);
    if (!canFit(r)) { say("The cord is full. Slide a bead off to make room."); return false; }
    const prev = ids();
    const spawn = () => {
      const s = rope.total - END_PAD - r - 1;
      const b = newBead(id, s, -3.5);
      strand.push(b);
      sfx.thread();
      if (recordUndo) commit(prev); else refresh();
    };
    if (fromRect && !reduced.matches) {
      const start = { x: fromRect.left + fromRect.width / 2, y: fromRect.top + fromRect.height / 2 };
      const end = pointAt(rope.total - END_PAD - r - 1);
      flights.push({ id, r, x0: start.x, y0: start.y, x1: end.x, y1: end.y, t0: now(), dur: 520, onDone: spawn });
    } else {
      spawn();
    }
    hideCoach();
    return true;
  }

  function dropBead(b, vx, vy) {
    const p = pointAt(b.ds);
    falling.push({ id: b.id, r: b.r, x: p.x, y: p.y, vx, vy, rot: p.angle, vr: (Math.random() - 0.5) * 0.3, alpha: 1 });
  }

  function removeBead(b, vx = (Math.random() - 0.5) * 3, vy = -4) {
    const i = strand.indexOf(b);
    if (i < 0) return;
    dropBead(b, vx, vy);
    strand.splice(i, 1);
    if (selectedUid === b.uid) selectedUid = null;
    if (hoverUid === b.uid) { hoverUid = null; hideTip(); }
  }

  function slideAllOff() {
    if (phase !== "edit" || !realBeads().length) return;
    clearThreadQueue();
    const prev = ids();
    [...strand].forEach((b, i) => {
      const p = pointAt(b.ds);
      const dir = Math.cos(p.angle) * (b.v || 0);
      window.setTimeout(() => sfx.clack(b.r, 3), i * 25);
      removeBead(b, dir + (Math.random() - 0.5) * 5, -2 - Math.random() * 5);
    });
    commit(prev);
    say("Every bead slid off. The cord is ready again.");
  }

  function loadSequence(list, message, { animate = true, record = true } = {}) {
    if (phase !== "edit") untie(true);
    clearThreadQueue();
    const prev = ids();
    const valid = list.filter((id) => findBead(id));
    [...strand].forEach((b) => removeBead(b, (Math.random() - 0.5) * 4, -3 - Math.random() * 3));
    if (!valid.length) { if (record) commit(prev); return; }
    if (!animate || reduced.matches) {
      let s = lowestS() - valid.reduce((sum, id) => sum + radiusFor(id), 0);
      valid.forEach((id) => {
        const r = radiusFor(id);
        s += r;
        strand.push(newBead(id, s));
        s += r + 0.8;
      });
      if (record) commit(prev); else refresh();
      if (message) say(message);
      return;
    }
    if (message) say(message);
    const step = clamp(Math.round(1500 / valid.length), 70, 140);
    valid.forEach((id, i) => {
      threadTimers.push(window.setTimeout(() => {
        const r = radiusFor(id);
        if (!canFit(r)) return;
        strand.push(newBead(id, rope.total - END_PAD - r - 1, -5));
        sfx.thread();
        if (i === valid.length - 1) { if (record) commit(prev); else refresh(); }
        else refresh();
      }, 200 + i * step));
    });
    hideCoach();
  }

  /* ----------------------------------------------------------------------
     Pointer input
     ---------------------------------------------------------------------- */
  function hitBead(x, y) {
    let best = null, bestD = Infinity;
    for (const b of strand) {
      if (b.phantom) continue;
      const p = pointAt(b.ds);
      const d = Math.hypot(p.x - x, p.y - y);
      const reach = Math.max(b.r + 4, 16);
      if (d < reach && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }

  function trackPointer(e) {
    const t = now();
    pointerTrail.push({ x: e.clientX, y: e.clientY, t });
    while (pointerTrail.length && t - pointerTrail[0].t > 90) pointerTrail.shift();
  }
  function pointerVelocity() {
    if (pointerTrail.length < 2) return { vx: 0, vy: 0 };
    const a = pointerTrail[0], b = pointerTrail[pointerTrail.length - 1];
    const dt = Math.max(16, b.t - a.t) / 16.67;
    return { vx: clamp((b.x - a.x) / dt, -30, 30), vy: clamp((b.y - a.y) / dt, -30, 30) };
  }

  function startGhost(id, x, y, from, extra = {}) {
    const r = radiusFor(id);
    drag = {
      mode: "ghost", id, r, from, x, y,
      gx: x, gy: y, lift: 1, snapped: false, phantom: null,
      prevIds: extra.prevIds || ids(), sourceEl: extra.sourceEl || null,
      pointerId: extra.pointerId
    };
    stage.classList.add("is-grabbing");
  }

  function onWellDown(e) {
    const well = e.target.closest("[data-well]");
    if (!well || phase !== "edit" || drag) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // On touch, allow native horizontal scroll inside the bead tray until user drags upward
    if (e.pointerType !== "touch") {
      e.preventDefault();
      try { well.setPointerCapture(e.pointerId); } catch (_) {}
    }
    trackPointer(e);
    drag = {
      mode: "pending", id: well.dataset.well, sourceEl: well,
      x0: e.clientX, y0: e.clientY, pointerId: e.pointerId,
      isTouch: e.pointerType === "touch"
    };
  }

  function onStageDown(e) {
    if (drag) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    stage.focus({ preventScroll: true });
    trackPointer(e);
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    const x = e.clientX, y = e.clientY;
    if (phase === "tied") {
      drag = { mode: "spin", x, y, lastX: x, lastY: y };
      tied.dragging = true;
      stage.classList.add("is-grabbing");
      return;
    }
    if (phase !== "edit") return;
    const hit = hitBead(x, y);
    if (hit) {
      clearThreadQueue();
      drag = { mode: "bead", bead: hit, x, y, x0: x, y0: y, moved: false, prevIds: ids(), pointerId: e.pointerId };
      hit.held = true;
      hit.v = 0;
      hideTip();
      stage.classList.add("is-grabbing");
      return;
    }
    const proj = project(x, y);
    if (proj.d < 26) {
      const i = clamp(proj.i, 1, rope.pts.length - 2);
      rope.pts[i].grabbed = true;
      rope.grab = { i, x, y, ox: rope.pts[i].x, oy: rope.pts[i].y };
      drag = { mode: "pluck", x, y };
      stage.classList.add("is-grabbing");
      hideCoach();
      return;
    }
    if (selectedUid) { selectedUid = null; hideTip(); refreshOrder(); }
  }

  function onMove(e) {
    if (!drag) { if (e.target === stage || stage.contains(e.target)) updateHover(e); return; }
    trackPointer(e);
    const x = e.clientX, y = e.clientY;
    drag.x = x;
    drag.y = y;

    if (drag.mode === "pending") {
      const dx = x - drag.x0;
      const dy = y - drag.y0;
      if (drag.isTouch) {
        // Horizontal flick scrolls the tray; dragging upward lifts the bead onto the cord
        if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 9) {
          drag = null;
          return;
        }
        if (dy < -9 && Math.abs(dy) >= Math.abs(dx) * 0.75) {
          const source = drag.sourceEl;
          source.classList.add("is-lifted");
          startGhost(drag.id, x, y, "tray", { sourceEl: source, pointerId: drag.pointerId });
          hideCoach();
        }
        return;
      }
      if (Math.hypot(dx, dy) > 6) {
        const source = drag.sourceEl;
        source.classList.add("is-lifted");
        startGhost(drag.id, x, y, "tray", { sourceEl: source, pointerId: drag.pointerId });
        hideCoach();
      }
      return;
    }

    if (drag.mode === "ghost") {
      const proj = project(x, y);
      const enter = Math.max(38, drag.r * 2.4);
      const leave = enter + 26;
      const wantSnap = phase === "edit" && (drag.snapped ? proj.d < leave : proj.d < enter);
      if (wantSnap && (drag.phantom || canFit(drag.r))) {
        if (!drag.phantom) {
          drag.phantom = newBead(drag.id, proj.s);
          drag.phantom.phantom = true;
          sfx.thread();
          buzz(6);
        }
        drag.phantom.s = clamp(proj.s, END_PAD + drag.r, rope.total - END_PAD - drag.r);
        placeSorted(drag.phantom);
        drag.snapped = true;
        rope.magnet = { s: drag.phantom.s, x, y };
      } else {
        if (drag.phantom) {
          strand.splice(strand.indexOf(drag.phantom), 1);
          drag.phantom = null;
        }
        drag.snapped = false;
        rope.magnet = null;
      }
      return;
    }

    if (drag.mode === "bead") {
      const b = drag.bead;
      if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) > 4) drag.moved = true;
      if (!drag.moved) return;
      const proj = project(x, y);
      if (proj.d > Math.max(64, b.r * 3.2)) {
        // pulled off the cord: it becomes a free bead in your hand
        const p = pointAt(b.ds);
        const i = strand.indexOf(b);
        if (i >= 0) strand.splice(i, 1);
        b.held = false;
        if (selectedUid === b.uid) selectedUid = null;
        rope.magnet = null;
        sfx.pluck(40);
        const prevIds = drag.prevIds;
        startGhost(b.id, x, y, "cord", { prevIds, pointerId: drag.pointerId });
        drag.gx = p.x;
        drag.gy = p.y;
        refresh(true);
        return;
      }
      b.s = clamp(proj.s, END_PAD + b.r, rope.total - END_PAD - b.r);
      const moved = placeSorted(b);
      if (moved.from !== moved.to) { sfx.clack(b.r, 2); refreshOrder(); }
      rope.magnet = { s: b.s, x, y };
      return;
    }

    if (drag.mode === "pluck" && rope.grab) {
      const g = rope.grab;
      const dist = Math.hypot(x - g.ox, y - g.oy);
      if (dist > 150) { releasePluck(true); return; }
      g.x = x;
      g.y = y;
      return;
    }

    if (drag.mode === "spin" && tied) {
      const dx = x - drag.lastX;
      const dy = y - drag.lastY;
      tied.spin += dx * 0.012;
      tied.vel = dx * 0.012;
      tied.tiltTarget = clamp(tied.tiltTarget + dy * 0.006, 0.15, 1.25);
      drag.lastX = x;
      drag.lastY = y;
    }
  }

  function releasePluck(snapped) {
    if (!rope.grab) return;
    const p = rope.pts[rope.grab.i];
    const amount = Math.hypot(p.x - rope.grab.ox, p.y - rope.grab.oy);
    p.grabbed = false;
    rope.grab = null;
    if (amount > 8) { sfx.pluck(amount); buzz(snapped ? 14 : 6); }
    if (drag && drag.mode === "pluck") { drag = null; stage.classList.remove("is-grabbing"); }
  }

  function onUp(e) {
    if (!drag) return;
    const d = drag;
    stage.classList.remove("is-grabbing");

    if (d.mode === "pending") {
      drag = null;
      const well = d.sourceEl;
      threadFromNeedle(d.id, well.querySelector(".bs-well-bead").getBoundingClientRect());
      return;
    }

    if (d.mode === "ghost") {
      drag = null;
      rope.magnet = null;
      if (d.sourceEl) d.sourceEl.classList.remove("is-lifted");
      if (d.snapped && d.phantom) {
        const b = d.phantom;
        b.phantom = false;
        b.born = now();
        b.v = 0;
        const p = pointAt(b.s);
        ripples.push({ x: p.x, y: p.y, r: b.r, t0: now() });
        burst(p.x, p.y, 8, b.r);
        sfx.snap();
        buzz(12);
        commit(d.prevIds);
        const bead = findBead(b.id);
        say(`${bead ? bead.name : "Bead"} threaded at position ${strand.indexOf(b) + 1}.`);
        return;
      }
      if (d.from === "tray" && d.sourceEl) {
        const rect = d.sourceEl.querySelector(".bs-well-bead").getBoundingClientRect();
        flights.push({ id: d.id, r: d.r, x0: d.gx, y0: d.gy, x1: rect.left + rect.width / 2, y1: rect.top + rect.height / 2, t0: now(), dur: 380, back: true });
        return;
      }
      // thrown away from the cord
      const v = pointerVelocity();
      falling.push({ id: d.id, r: d.r, x: d.gx, y: d.gy, vx: v.vx * 0.8, vy: v.vy * 0.8 - 2, rot: 0, vr: v.vx * 0.02, alpha: 1 });
      commit(d.prevIds);
      const bead = findBead(d.id);
      say(`${bead ? bead.name : "Bead"} slid off the cord.`);
      return;
    }

    if (d.mode === "bead") {
      drag = null;
      rope.magnet = null;
      const b = d.bead;
      b.held = false;
      b.v = 0;
      if (!d.moved) {
        selectedUid = selectedUid === b.uid ? null : b.uid;
        if (selectedUid) showTip(b); else hideTip();
        refreshOrder();
        return;
      }
      commit(d.prevIds);
      return;
    }

    if (d.mode === "pluck") { releasePluck(false); return; }

    if (d.mode === "spin") {
      drag = null;
      if (tied) tied.dragging = false;
    }
  }

  function updateHover(e) {
    if (phase !== "edit" || e.pointerType !== "mouse") return;
    const hit = hitBead(e.clientX, e.clientY);
    const near = !hit && project(e.clientX, e.clientY).d < 26;
    stage.classList.toggle("is-grab", Boolean(hit) || near);
    const uid = hit ? hit.uid : null;
    if (uid !== hoverUid) {
      hoverUid = uid;
      if (hit) showTip(hit);
      else if (selectedUid) { const sel = strand.find((b) => b.uid === selectedUid); if (sel) showTip(sel); else hideTip(); }
      else hideTip();
    }
  }


  /* ----------------------------------------------------------------------
     Particles & visual FX (fx canvas)
     ---------------------------------------------------------------------- */
  function burst(x, y, count = 10, spread = 16) {
    if (reduced.matches) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + Math.random() * 0.6;
      const spd = 1.1 + Math.random() * 2.6;
      sparks.push({
        x: x + Math.cos(a) * spread * 0.35,
        y: y + Math.sin(a) * spread * 0.35,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 0.8,
        r: 1.4 + Math.random() * 2.2,
        life: 1,
        decay: 0.025 + Math.random() * 0.02,
        color: i % 3 === 0 ? "#fffaf0" : "#c9a46a"
      });
    }
  }

  function stepFx() {
    const t = now();

    // Flights (parabolic arc between tray and needle)
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      const p = clamp((t - f.t0) / f.dur, 0, 1);
      if (p >= 1) {
        flights.splice(i, 1);
        f.onDone?.();
      }
    }

    // Gold snap ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      if (t - ripples[i].t0 > 540) ripples.splice(i, 1);
    }

    // Sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.06;
      s.vx *= 0.96;
      s.life -= s.decay;
      if (s.life <= 0) sparks.splice(i, 1);
    }

    // Falling beads
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.vy += 0.55;
      f.vx *= 0.99;
      f.x += f.vx;
      f.y += f.vy;
      f.rot += f.vr;
      if (f.y > viewH - 60) f.alpha -= 0.06;
      if (f.alpha <= 0 || f.y > viewH + 80) falling.splice(i, 1);
    }
  }

  function drawFx() {
    fctx.clearRect(0, 0, viewW, viewH);
    const t = now();

    // Flights
    for (const f of flights) {
      const u = clamp((t - f.t0) / f.dur, 0, 1);
      const e = easeInOut(u);
      const mx = (f.x0 + f.x1) * 0.5;
      const my = Math.min(f.y0, f.y1) - 85;
      const x = (1 - e) * (1 - e) * f.x0 + 2 * (1 - e) * e * mx + e * e * f.x1;
      const y = (1 - e) * (1 - e) * f.y0 + 2 * (1 - e) * e * my + e * e * f.y1;
      const arcLift = Math.sin(u * Math.PI) * 34;
      drawShadow(fctx, x, y, f.r, arcLift, 0.85);
      drawBead(fctx, f.id, x, y, f.r, e * Math.PI * 0.8, 0.92 + Math.sin(u * Math.PI) * 0.22);
    }

    // Snap ripples
    for (const rp of ripples) {
      const u = clamp((t - rp.t0) / 540, 0, 1);
      fctx.save();
      fctx.beginPath();
      fctx.arc(rp.x, rp.y, rp.r * (1 + u * 1.45), 0, TAU);
      fctx.strokeStyle = `rgba(169, 133, 82, ${(1 - u) * 0.72})`;
      fctx.lineWidth = 1.6 * (1 - u) + 0.5;
      fctx.stroke();
      fctx.restore();
    }

    // Sparks
    for (const s of sparks) {
      fctx.save();
      fctx.globalAlpha = clamp(s.life, 0, 1);
      fctx.fillStyle = s.color;
      fctx.beginPath();
      fctx.arc(s.x, s.y, s.r, 0, TAU);
      fctx.fill();
      fctx.restore();
    }

    // Active dragged ghost bead
    if (drag && drag.mode === "ghost") {
      let tx = drag.x, ty = drag.y;
      if (drag.snapped && drag.phantom) {
        const pt = pointAt(drag.phantom.s);
        tx = pt.x;
        ty = pt.y;
      }
      drag.gx = lerp(drag.gx, tx, 0.42);
      drag.gy = lerp(drag.gy, ty, 0.42);

      if (!drag.snapped) {
        const proj = project(drag.x, drag.y);
        if (proj.d < 130 && phase === "edit") {
          fctx.save();
          fctx.setLineDash([4, 5]);
          fctx.strokeStyle = `rgba(169, 133, 82, ${clamp(1 - proj.d / 130, 0.15, 0.55)})`;
          fctx.lineWidth = 1.25;
          fctx.beginPath();
          fctx.moveTo(drag.gx, drag.gy);
          fctx.lineTo(proj.x, proj.y);
          fctx.stroke();
          fctx.beginPath();
          fctx.arc(proj.x, proj.y, 4, 0, TAU);
          fctx.fillStyle = "rgba(169, 133, 82, 0.7)";
          fctx.fill();
          fctx.restore();
        }
      }

      const lift = drag.snapped ? 6 : 26;
      const scale = drag.snapped ? 1.06 : 1.15;
      const angle = drag.snapped && drag.phantom ? pointAt(drag.phantom.s).angle : 0;
      drawShadow(fctx, drag.gx, drag.gy, drag.r, lift, 0.95);
      drawBead(fctx, drag.id, drag.gx, drag.gy, drag.r, angle, scale);
    }
  }

  /* ----------------------------------------------------------------------
     Scene rendering (cord, pins/needle, beads, tied 3D bracelet)
     ---------------------------------------------------------------------- */
  function strokeCurve(ctx, pts, offsetY = 0) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + offsetY);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5 + offsetY;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y + offsetY, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y + offsetY);
  }

  function drawCord() {
    const c = cord();
    const pts = rope.pts;
    if (pts.length < 2) return;

    // Felt table cord shadow
    sctx.save();
    strokeCurve(sctx, pts, 14);
    sctx.strokeStyle = "rgba(65, 48, 25, 0.14)";
    sctx.lineWidth = 7;
    sctx.lineCap = "round";
    sctx.stroke();

    // Outer cord depth
    strokeCurve(sctx, pts, 0);
    sctx.strokeStyle = c.dark;
    sctx.lineWidth = 4.6;
    sctx.lineCap = "round";
    sctx.stroke();

    // Main silk body
    strokeCurve(sctx, pts, 0);
    sctx.strokeStyle = c.base;
    sctx.lineWidth = 3;
    sctx.stroke();

    // Twisted silk highlight
    strokeCurve(sctx, pts, -0.4);
    sctx.setLineDash([5, 5]);
    sctx.strokeStyle = c.light;
    sctx.globalAlpha = 0.58;
    sctx.lineWidth = 1.25;
    sctx.stroke();
    sctx.restore();
  }

  function drawEndpoints() {
    const pts = rope.pts;
    if (pts.length < 2) return;
    const c = cord();
    const L = pts[0], L1 = pts[1];
    const R = pts[pts.length - 1], R1 = pts[pts.length - 2];

    // Left brass stopper pin + silk knot
    sctx.save();
    sctx.fillStyle = "rgba(60, 40, 18, 0.22)";
    sctx.beginPath();
    sctx.arc(L.x + 2, L.y + 5, 7, 0, TAU);
    sctx.fill();

    const pinGrad = sctx.createRadialGradient(L.x - 2, L.y - 2, 1, L.x, L.y, 7.5);
    pinGrad.addColorStop(0, "#f5e3bf");
    pinGrad.addColorStop(0.55, "#b38c52");
    pinGrad.addColorStop(1, "#6b5029");
    sctx.fillStyle = pinGrad;
    sctx.beginPath();
    sctx.arc(L.x, L.y, 6.8, 0, TAU);
    sctx.fill();
    sctx.strokeStyle = "rgba(255,250,240,0.8)";
    sctx.lineWidth = 1;
    sctx.stroke();

    // Stopper knot just past the left pin
    const la = Math.atan2(L1.y - L.y, L1.x - L.x);
    const kx = L.x + Math.cos(la) * 12;
    const ky = L.y + Math.sin(la) * 12;
    sctx.fillStyle = c.dark;
    sctx.beginPath();
    sctx.arc(kx, ky, 3.6, 0, TAU);
    sctx.fill();
    sctx.restore();

    // Right threading needle + brass pin
    sctx.save();
    const ra = Math.atan2(R.y - R1.y, R.x - R1.x);
    sctx.translate(R.x, R.y);
    sctx.rotate(ra);

    // Subtle needle tip extending outward
    const needleGrad = sctx.createLinearGradient(0, 0, 26, 0);
    needleGrad.addColorStop(0, "#b38c52");
    needleGrad.addColorStop(0.6, "#ead4a8");
    needleGrad.addColorStop(1, "#7c5e34");
    sctx.strokeStyle = needleGrad;
    sctx.lineWidth = 2.2;
    sctx.lineCap = "round";
    sctx.beginPath();
    sctx.moveTo(-6, 0);
    sctx.lineTo(24, 0);
    sctx.stroke();

    // Eye of the needle
    sctx.fillStyle = "#f6f0e5";
    sctx.beginPath();
    sctx.ellipse(-2, 0, 3.2, 1.3, 0, 0, TAU);
    sctx.fill();

    // Right pin cap
    const rPin = sctx.createRadialGradient(-1, -1, 1, 0, 0, 6);
    rPin.addColorStop(0, "#f5e3bf");
    rPin.addColorStop(0.6, "#a98552");
    rPin.addColorStop(1, "#6b5029");
    sctx.fillStyle = rPin;
    sctx.beginPath();
    sctx.arc(0, 0, 5.4, 0, TAU);
    sctx.fill();
    sctx.restore();
  }

  function braceletLayout() {
    const r = stageRect;
    const narrow = viewW <= 820;
    const count = Math.max(8, realBeads().length);
    const cx = narrow ? viewW * 0.5 : clamp((viewW - 390) * 0.5, 160, viewW * 0.42);
    const cy = narrow ? r.top + r.height * 0.38 : r.top + r.height * 0.5;
    const maxR = narrow ? Math.min(viewW * 0.34, r.height * 0.28) : Math.min((viewW - 430) * 0.38, r.height * 0.35);
    const R = clamp(Math.max(86, count * 6.4), 86, Math.max(96, maxR));
    return { cx, cy, R };
  }

  function captureThumbnail() {
    const list = realBeads();
    if (!list.length) return "assets/img/mirror-trio.jpg";
    const size = 240;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d");

    const bg = g.createRadialGradient(size * 0.45, size * 0.4, 12, size * 0.5, size * 0.5, size * 0.72);
    bg.addColorStop(0, "#fbf7ef");
    bg.addColorStop(1, "#e9decb");
    g.fillStyle = bg;
    g.fillRect(0, 0, size, size);

    const cx = size / 2, cy = size / 2, R = 74;
    const c = cord();
    g.beginPath();
    g.arc(cx, cy, R, 0, TAU);
    g.strokeStyle = c.base;
    g.lineWidth = 2.6;
    g.stroke();

    // Clasp at top
    g.save();
    g.translate(cx, cy - R);
    g.fillStyle = "#b38c52";
    g.beginPath();
    g.roundRect(-7, -3.5, 14, 7, 3.5);
    g.fill();
    g.restore();

    const n = list.length;
    const beadR = clamp((TAU * R) / Math.max(n * 2.2, 16), 8, 16);
    list.forEach((b, i) => {
      const a = -Math.PI / 2 + ((i + 0.5) / n) * TAU;
      const bx = cx + Math.cos(a) * R;
      const by = cy + Math.sin(a) * R;
      const bead = findBead(b.id);
      const sw = bead ? bead.swatch : "#cccccc";
      g.save();
      g.fillStyle = "rgba(60, 40, 18, 0.2)";
      g.beginPath();
      g.arc(bx + 2, by + 4, beadR, 0, TAU);
      g.fill();

      const grad = g.createRadialGradient(bx - beadR * 0.34, by - beadR * 0.38, beadR * 0.08, bx, by, beadR);
      grad.addColorStop(0, mix(sw, "#ffffff", 0.55));
      grad.addColorStop(0.55, sw);
      grad.addColorStop(1, mix(sw, "#000000", 0.34));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(bx, by, beadR, 0, TAU);
      g.fill();
      g.restore();
    });

    try { return canvas.toDataURL("image/jpeg", 0.82); } catch (_) { return "assets/img/mirror-trio.jpg"; }
  }

  function drawBracelet(morphProgress = 1, reverseFrom = null) {
    const list = realBeads();
    if (!list.length || !tied) return;
    const { cx, cy, R } = braceletLayout();
    const c = cord();

    if (phase === "tied" && !tied.dragging) {
      tied.spin += tied.vel;
      tied.vel = lerp(tied.vel, 0.0028, 0.035);
      tied.tilt = lerp(tied.tilt, tied.tiltTarget, 0.08);
    } else {
      tied.tilt = lerp(tied.tilt, tied.tiltTarget, 0.12);
    }

    const tiltCos = Math.cos(tied.tilt);
    const tiltSin = Math.sin(tied.tilt);

    // Table shadow ellipse
    sctx.save();
    sctx.globalAlpha = morphProgress * 0.26;
    const shGrad = sctx.createRadialGradient(cx, cy + R * tiltCos * 0.4 + 26, 10, cx, cy + R * tiltCos * 0.4 + 26, R * 1.15);
    shGrad.addColorStop(0, "rgba(65, 48, 25, 0.45)");
    shGrad.addColorStop(1, "rgba(65, 48, 25, 0)");
    sctx.fillStyle = shGrad;
    sctx.beginPath();
    sctx.ellipse(cx, cy + R * tiltCos * 0.32 + 26, R * 1.12, R * Math.max(0.28, tiltCos * 0.78), 0, 0, TAU);
    sctx.fill();
    sctx.restore();

    // Silk ring
    sctx.save();
    sctx.globalAlpha = morphProgress;
    sctx.beginPath();
    sctx.ellipse(cx, cy, R, Math.max(12, R * tiltCos), 0, 0, TAU);
    sctx.strokeStyle = c.dark;
    sctx.lineWidth = 4.2;
    sctx.stroke();
    sctx.strokeStyle = c.base;
    sctx.lineWidth = 2.6;
    sctx.stroke();
    sctx.restore();

    // Depth-sorted beads + clasp
    const drawables = [];
    const n = list.length;
    const gapAngle = 0.24;
    const span = TAU - gapAngle;

    list.forEach((b, i) => {
      const a = tied.spin - Math.PI / 2 + gapAngle / 2 + ((i + 0.5) / n) * span;
      const bx3 = cx + Math.cos(a) * R;
      const by3 = cy + Math.sin(a) * R * tiltCos;
      const z = Math.sin(a) * tiltSin; // -1 (back) to +1 (front)
      const persp = 1 + z * 0.14;
      const targetR = clamp((span * R) / (n * 2.18), 9, Math.min(20, b.r * 1.18)) * persp;

      let x = bx3, y = by3, r = targetR, rot = a + Math.PI / 2;
      if (morphProgress < 1 && reverseFrom && reverseFrom[i]) {
        const src = reverseFrom[i];
        x = lerp(src.x, bx3, morphProgress);
        y = lerp(src.y, by3, morphProgress);
        r = lerp(src.r, targetR, morphProgress);
        rot = lerp(src.angle, rot, morphProgress);
      }
      drawables.push({ kind: "bead", id: b.id, x, y, r, rot, z, dim: clamp((-z) * 0.22, 0, 0.22) });
    });

    // Gold clasp at the seam
    const ca = tied.spin - Math.PI / 2;
    const cz = Math.sin(ca) * tiltSin;
    drawables.push({
      kind: "clasp",
      x: cx + Math.cos(ca) * R,
      y: cy + Math.sin(ca) * R * tiltCos,
      rot: Math.atan2(Math.cos(ca) * tiltCos, -Math.sin(ca)),
      z: cz,
      alpha: morphProgress
    });

    drawables.sort((a, b) => a.z - b.z);

    for (const item of drawables) {
      if (item.kind === "clasp") {
        sctx.save();
        sctx.globalAlpha = item.alpha;
        sctx.translate(item.x, item.y);
        sctx.rotate(item.rot);
        const cg = sctx.createLinearGradient(-9, -5, 9, 5);
        cg.addColorStop(0, "#f3deb4");
        cg.addColorStop(0.5, "#b38c52");
        cg.addColorStop(1, "#705328");
        sctx.fillStyle = cg;
        sctx.beginPath();
        sctx.roundRect(-9, -4.5, 18, 9, 4.5);
        sctx.fill();
        sctx.strokeStyle = "rgba(255,250,240,0.85)";
        sctx.lineWidth = 1;
        sctx.stroke();
        sctx.restore();
      } else {
        drawShadow(sctx, item.x, item.y, item.r, 4, 0.85 * morphProgress);
        drawBead(sctx, item.id, item.x, item.y, item.r, item.rot, 1, 1, item.dim * morphProgress);
      }
    }
  }

  function drawScene() {
    sctx.clearRect(0, 0, viewW, viewH);
    const t = now();

    if (phase === "tying" && morph) {
      const u = clamp((t - morph.t0) / morph.dur, 0, 1);
      const e = easeInOut(u);
      sctx.save();
      sctx.globalAlpha = 1 - e;
      drawCord();
      drawEndpoints();
      sctx.restore();
      drawBracelet(e, morph.from);
      if (u >= 1) {
        phase = "tied";
        morph = null;
        sfx.chime();
        const { cx, cy, R } = braceletLayout();
        burst(cx, cy - R * Math.cos(tied.tilt), 18, 28);
        openFinale();
      }
      return;
    }

    if (phase === "untying" && morph) {
      const u = clamp((t - morph.t0) / morph.dur, 0, 1);
      const e = easeInOut(u);
      sctx.save();
      sctx.globalAlpha = e;
      drawCord();
      drawEndpoints();
      sctx.restore();
      drawBracelet(1 - e, morph.to);
      if (u >= 1) {
        phase = "edit";
        morph = null;
        tied = null;
      }
      return;
    }

    if (phase === "tied") {
      drawBracelet(1);
      return;
    }

    // Edit phase
    drawCord();
    drawEndpoints();

    // Phantom insertion glow slot
    if (drag && drag.phantom) {
      const pt = pointAt(drag.phantom.s);
      sctx.save();
      sctx.beginPath();
      sctx.arc(pt.x, pt.y, drag.phantom.r + 5, 0, TAU);
      sctx.strokeStyle = "rgba(169, 133, 82, 0.72)";
      sctx.lineWidth = 1.6;
      sctx.setLineDash([3, 3]);
      sctx.stroke();
      sctx.restore();
    }

    // Bead shadows first
    for (const b of strand) {
      if (b.phantom) continue;
      const p = pointAt(b.ds);
      const lift = b.held ? 18 : 2;
      drawShadow(sctx, p.x, p.y, b.r, lift, 0.9);
    }

    // Bead bodies + highlights + selection ring
    for (const b of strand) {
      if (b.phantom) continue;
      const p = pointAt(b.ds);
      const age = clamp((t - b.born) / 340, 0, 1);
      const pop = age < 1 && !reduced.matches ? easeOutBack(age) : 1;
      const scale = b.held ? 1.12 : pop;
      drawBead(sctx, b.id, p.x, p.y, b.r, p.angle, scale);

      if (b.uid === selectedUid || b.uid === hoverUid) {
        sctx.save();
        sctx.beginPath();
        sctx.arc(p.x, p.y, b.r * scale + 4.5, 0, TAU);
        sctx.strokeStyle = b.uid === selectedUid ? "#a98552" : "rgba(169, 133, 82, 0.55)";
        sctx.lineWidth = b.uid === selectedUid ? 1.8 : 1.2;
        sctx.stroke();
        sctx.restore();
      }
    }

    // Falling beads
    for (const f of falling) {
      drawBead(sctx, f.id, f.x, f.y, f.r, f.rot, 1, clamp(f.alpha, 0, 1));
    }
  }

  /* ----------------------------------------------------------------------
     Tying & Finale
     ---------------------------------------------------------------------- */
  function openFinale() {
    const list = realBeads();
    const len = estimateLength();
    const total = unitTotal();
    $("[data-finale-name]").textContent = nameInput.value.trim() || "Your new strand";
    $("[data-finale-meta]").textContent = `${list.length} ${list.length === 1 ? "bead" : "beads"} · ${cord().name}`;
    $("[data-finale-length]").textContent = len == null ? "TODO: 待补充" : `${len.toFixed(0)} mm`;
    $("[data-finale-wrist]").textContent = `${wrist} cm`;
    $("[data-finale-total]").textContent = labelPrice(total);
    $("[data-finale-status]").textContent = "";
    finale.hidden = false;
    window.requestAnimationFrame(() => finale.classList.add("is-in"));
  }

  function tie() {
    const list = realBeads();
    if (phase !== "edit" || !list.length) return;
    clearThreadQueue();
    selectedUid = null;
    hoverUid = null;
    hideTip();
    hideCoach();

    const from = list.map((b) => {
      const p = pointAt(b.ds);
      return { x: p.x, y: p.y, r: b.r, angle: p.angle };
    });

    tied = { spin: 0, vel: 0.004, tilt: 0.52, tiltTarget: 0.52, dragging: false };
    app.classList.add("is-tied");
    sfx.whoosh();

    if (reduced.matches) {
      phase = "tied";
      openFinale();
      return;
    }

    phase = "tying";
    morph = { t0: now(), dur: 880, from };
  }

  function untie(instant = false) {
    if (phase === "edit") return;
    finale.classList.remove("is-in");
    window.setTimeout(() => { if (phase === "edit") finale.hidden = true; }, 320);
    app.classList.remove("is-tied");

    if (instant || reduced.matches) {
      finale.hidden = true;
      phase = "edit";
      morph = null;
      tied = null;
      return;
    }

    const to = realBeads().map((b) => {
      const p = pointAt(b.ds);
      return { x: p.x, y: p.y, r: b.r, angle: p.angle };
    });
    phase = "untying";
    morph = { t0: now(), dur: 620, to };
    window.setTimeout(() => { finale.hidden = true; }, 350);
  }

  /* ----------------------------------------------------------------------
     Tooltips, Coach Mark, Status & Pricing/Length Helpers
     ---------------------------------------------------------------------- */
  function say(message) {
    if (statusEl) statusEl.textContent = message;
    const fs = $("[data-finale-status]");
    if (fs && phase === "tied") fs.textContent = message;
  }

  function hideCoach() {
    if (!coach || coach.classList.contains("is-gone")) return;
    coach.classList.add("is-gone");
    writeJson(KEYS.coach, "1");
  }

  function showTip(b) {
    if (!b || !tip) return;
    const bead = findBead(b.id);
    if (!bead) return;
    const p = pointAt(b.ds);
    const size = configuredSize(bead);
    const price = configuredPrice(bead);
    tip.innerHTML = `<strong>${escape(bead.name)}</strong><span>${escape(bead.color)} · ${escape(bead.meaning)}</span><span>${size == null ? "Size TODO" : `${size} mm`} · ${labelPrice(price)}</span>`;
    tip.hidden = false;
    const left = clamp(p.x - stageRect.left, 118, Math.max(120, stageRect.width - 118));
    const top = clamp(p.y - stageRect.top - b.r - 6, 54, Math.max(60, stageRect.height - 20));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  function hideTip() {
    if (tip) tip.hidden = true;
  }

  function estimateLength() {
    const list = realBeads();
    if (!list.length) return null;
    let sum = 0;
    for (const b of list) {
      const size = configuredSize(findBead(b.id));
      if (size == null) return null;
      sum += size;
    }
    return sum;
  }

  function visualMm() {
    return realBeads().reduce((sum, b) => sum + mmFor(b.id), 0);
  }

  function unitTotal() {
    const list = realBeads();
    if (!list.length) return null;
    const fee = num(costs.assemblyFee);
    if (fee == null) return null;
    let sum = fee;
    for (const b of list) {
      const price = configuredPrice(findBead(b.id));
      if (price == null) return null;
      sum += price;
    }
    return sum;
  }

  function beadCounts() {
    const map = new Map();
    realBeads().forEach((b) => map.set(b.id, (map.get(b.id) || 0) + 1));
    return map;
  }

  function makeDesign() {
    const counts = beadCounts();
    const lineItems = Array.from(counts.entries()).map(([id, quantity]) => ({
      id,
      name: findBead(id)?.name || id,
      quantity
    }));
    return {
      name: nameInput.value.trim() || "An unnamed little arrangement",
      sequence: realBeads().map((b) => {
        const bead = findBead(b.id);
        return {
          id: b.id,
          name: bead.name,
          material: bead.material,
          color: bead.color,
          meaning: bead.meaning,
          diameterMm: configuredSize(bead),
          unitPrice: configuredPrice(bead),
          swatch: bead.swatch
        };
      }),
      lineItems,
      wristSizeCm: wrist,
      estimatedLengthMm: estimateLength(),
      assemblyFee: num(costs.assemblyFee),
      priceTotal: unitTotal(),
      cordId,
      madeToOrder: true,
      productionTime: "TODO: 待补充",
      shippingTime: "TODO: 待补充",
      image: captureThumbnail(),
      savedAt: new Date().toISOString()
    };
  }

  /* ----------------------------------------------------------------------
     DOM Builders & Refresh
     ---------------------------------------------------------------------- */
  function renderFilters() {
    const catMount = $("[data-cat-filters]");
    if (catMount) {
      const cats = [
        { id: "all", label: "All beads" },
        { id: "plain", label: "Plain (16)" },
        { id: "artisan", label: "Artisan" },
        { id: "accent", label: "Metal & pearl" }
      ];
      catMount.innerHTML = cats.map((c) => `
        <button class="bs-chip bs-chip--cat" type="button" data-cat-filter="${c.id}" aria-pressed="${catFilter === c.id}">${c.label}</button>
      `).join("");
    }
    const mount = $("[data-filters]");
    if (!mount) return;
    const pool = catFilter === "all" ? beads : beads.filter((b) => b.category === catFilter);
    const colors = ["all", ...new Set(pool.map((b) => b.color))];
    if (!colors.includes(filter)) filter = "all";
    mount.innerHTML = colors.map((c) => `
      <button class="bs-chip" type="button" data-filter="${escape(c)}" aria-pressed="${filter === c}">${c === "all" ? "All shades" : escape(c)}</button>
    `).join("");
  }

  function renderRecipes() {
    const mount = $("[data-recipes]");
    if (!mount) return;
    mount.innerHTML = recipes.map((r) => `
      <button class="bs-chip bs-chip--recipe" type="button" data-recipe="${escape(r.id)}" title="${escape(r.note)}">${escape(r.name)}</button>
    `).join("");
  }

  function renderCords() {
    const mount = $("[data-cords]");
    if (!mount) return;
    mount.innerHTML = CORDS.map((c) => `
      <button class="bs-cord" type="button" role="radio" data-cord="${c.id}" aria-checked="${cordId === c.id}" aria-label="${c.name}" title="${c.name}" style="--c:${c.base}"></button>
    `).join("");
  }

  function renderWells() {
    const mount = $("[data-wells]");
    if (!mount) return;
    const list = beads.filter((b) =>
      (catFilter === "all" || b.category === catFilter) &&
      (filter === "all" || b.color === filter)
    );
    const counts = beadCounts();
    mount.innerHTML = list.map((b, i) => {
      const count = counts.get(b.id) || 0;
      const price = configuredPrice(b);
      const kindCls = b.kind ? ` bs-well-bead--${b.kind}` : "";
      return `
        <button class="bs-well" type="button" role="listitem" data-well="${b.id}" style="--c:${b.swatch};--i:${Math.min(i, 12)}" aria-label="Drag or tap to thread ${escape(b.name)} (${escape(b.meaning)})">
          <span class="bs-well-bead${kindCls}"></span>
          <span class="bs-well-name">${escape(b.name)}</span>
          <span class="bs-well-price">${price == null ? (b.category === "plain" ? b.color : b.category) : store.formatMoney(price)}</span>
          ${count ? `<span class="bs-well-count" data-well-count="${b.id}">${count}</span>` : ""}
        </button>`;
    }).join("");
  }

  function refreshOrder() {
    const mount = $("[data-order]");
    if (!mount) return;
    const list = realBeads();
    if (!list.length) {
      mount.innerHTML = `<li class="bs-order-empty">Empty cord</li>`;
      return;
    }
    mount.innerHTML = list.map((b, i) => {
      const bead = findBead(b.id);
      return `<li><button type="button" data-order-uid="${b.uid}" style="--c:${bead ? bead.swatch : "#ccc"}" class="${b.uid === selectedUid ? "is-selected" : ""}" title="${escape(bead?.name || "")} (#${i + 1})" aria-label="Select ${escape(bead?.name || "bead")} at position ${i + 1}"></button></li>`;
    }).join("");
  }

  function refresh(skipDraft = false) {
    const list = realBeads();
    const empty = $("[data-empty]");
    if (empty) empty.classList.toggle("is-hidden", list.length > 0);

    $("[data-bead-count]").textContent = String(list.length);
    const exactMm = estimateLength();
    const approxMm = visualMm();
    const targetMm = wrist * 10;

    $("[data-length-label]").textContent = exactMm == null
      ? (list.length ? `~${approxMm} mm (est.)` : "0 mm")
      : `${exactMm.toFixed(0)} mm`;

    const shownMm = exactMm == null ? approxMm : exactMm;
    const fill = $("[data-meter-fill]");
    const target = $("[data-meter-target]");
    if (fill) {
      fill.style.width = `${clamp((shownMm / CORD_MM) * 100, 0, 100).toFixed(1)}%`;
      fill.classList.toggle("is-over", shownMm > targetMm + 8);
    }
    if (target) {
      target.style.left = `${clamp((targetMm / CORD_MM) * 100, 10, 92).toFixed(1)}%`;
    }

    const fit = $("[data-fit-message]");
    if (fit) {
      if (!list.length) fit.textContent = "Your first bead can go anywhere on the cord.";
      else if (exactMm == null) fit.textContent = "Visual scale shown (~8 mm). Confirm bead sizes in Sizes & prices for exact fit.";
      else {
        const diff = targetMm - exactMm;
        if (diff > 6) fit.textContent = `About ${diff.toFixed(0)} mm shorter than a ${targetMm} mm wrist. Room for more beads.`;
        else if (diff < -6) fit.textContent = `About ${Math.abs(diff).toFixed(0)} mm longer than a ${targetMm} mm wrist.`;
        else fit.textContent = `Close to your ${targetMm} mm wrist measurement. Ready to tie.`;
      }
    }

    $("[data-diy-total]").textContent = labelPrice(unitTotal());
    $("[data-undo]").disabled = undoStack.length === 0;
    $("[data-redo]").disabled = redoStack.length === 0;
    $("[data-clear]").disabled = list.length === 0;
    $("[data-save-design]").disabled = list.length === 0;

    const tieBtn = $("[data-tie]");
    if (tieBtn) {
      tieBtn.disabled = list.length === 0;
      tieBtn.classList.toggle("is-ready", list.length > 0 && Math.abs(shownMm - targetMm) <= 15);
    }

    const counts = beadCounts();
    $$("[data-well]").forEach((well) => {
      const id = well.dataset.well;
      const c = counts.get(id) || 0;
      let badge = well.querySelector("[data-well-count]");
      if (c > 0) {
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "bs-well-count";
          badge.dataset.wellCount = id;
          well.appendChild(badge);
        }
        badge.textContent = String(c);
      } else if (badge) {
        badge.remove();
      }
    });

    refreshOrder();
    if (!skipDraft) {
      writeJson(KEYS.draft, { name: nameInput.value.trim(), wrist, cordId, ids: ids() });
    }
  }

  function buildPricingForm() {
    const fee = $("[data-assembly-fee]");
    const mount = $("[data-price-config]");
    if (!fee || !mount) return;
    fee.value = costs.assemblyFee ?? "";
    mount.innerHTML = `<div class="bs-config-head"><span></span><span>Bead</span><span>Price</span><span>Size (mm)</span></div>` +
      beads.map((b) => {
        const item = configFor(b);
        return `
          <div class="bs-config-row">
            <span class="bs-dot" style="--c:${b.swatch}"></span>
            <span>${escape(b.name)}</span>
            <input type="number" min="0" step="0.01" inputmode="decimal" data-bead-price="${b.id}" value="${item.price ?? ""}" placeholder="TODO" aria-label="${escape(b.name)} price">
            <input type="number" min="2" max="24" step="0.5" inputmode="decimal" data-bead-size="${b.id}" value="${item.size ?? ""}" placeholder="8" aria-label="${escape(b.name)} diameter mm">
          </div>`;
      }).join("");

    const onInput = (e) => {
      const target = e.target;
      if (target.matches("[data-assembly-fee]")) {
        costs.assemblyFee = target.value === "" ? null : num(target.value);
      }
      if (target.matches("[data-bead-price]")) {
        const id = target.dataset.beadPrice;
        const item = configFor(findBead(id));
        costs.beads ||= {};
        costs.beads[id] = { ...item, price: target.value === "" ? null : num(target.value) };
        renderWells();
      }
      if (target.matches("[data-bead-size]")) {
        const id = target.dataset.beadSize;
        const item = configFor(findBead(id));
        costs.beads ||= {};
        costs.beads[id] = { ...item, size: target.value === "" ? null : num(target.value) };
        strand.forEach((b) => { if (b.id === id) b.r = radiusFor(id); });
      }
      saveCosts();
      refresh();
    };
    fee.addEventListener("input", onInput);
    mount.addEventListener("input", onInput);
  }

  function renderSaved() {
    const mount = $("[data-saved-list]");
    const count = $("[data-saved-count]");
    if (count) count.textContent = String(saved.length);
    if (!mount) return;
    mount.innerHTML = saved.length ? saved.map((d) => `
      <div class="bs-saved-row">
        <img src="${d.image || "assets/img/mirror-trio.jpg"}" alt="" width="56" height="56">
        <div><strong>${escape(d.name)}</strong><small>${(d.sequence || []).length} beads · ${labelPrice(d.priceTotal)}</small></div>
        <button type="button" data-load-saved="${d.id}">Load</button>
        <button type="button" data-delete-saved="${d.id}" aria-label="Delete ${escape(d.name)}">×</button>
      </div>`).join("") : `<p class="bs-sheet-note">No saved strands on this device yet.</p>`;
  }

  /* ----------------------------------------------------------------------
     Drawer & Controls
     ---------------------------------------------------------------------- */
  const sheet = $("[data-sheet]");
  const sheetScrim = $(".bs-sheet-scrim");
  function openSheet(tab = "saved") {
    if (!sheet) return;
    sheet.classList.add("is-open");
    sheet.setAttribute("aria-hidden", "false");
    if (sheetScrim) sheetScrim.hidden = false;
    switchSheetTab(tab);
  }
  function closeSheet() {
    if (!sheet) return;
    sheet.classList.remove("is-open");
    sheet.setAttribute("aria-hidden", "true");
    if (sheetScrim) sheetScrim.hidden = true;
  }
  function switchSheetTab(tab) {
    $$("[data-sheet-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.sheetTab === tab)));
    $$("[data-sheet-panel]").forEach((p) => { p.hidden = p.dataset.sheetPanel !== tab; });
  }

  function syncWristUI() {
    $$("[data-wrist]").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.wrist) === wrist)));
  }
  function syncSoundUI() {
    const btn = $("[data-sound-toggle]");
    if (!btn) return;
    btn.setAttribute("aria-pressed", String(soundOn));
    btn.setAttribute("aria-label", soundOn ? "Turn bead sounds off" : "Turn bead sounds on");
  }

  function saveCurrent() {
    const list = realBeads();
    if (!list.length) { say("Thread a few beads onto the cord before saving."); return; }
    const design = makeDesign();
    saved.unshift({ id: `saved-${Date.now()}`, ...design });
    saveSaved();
    renderSaved();
    say(`“${design.name}” saved on this device.`);
  }

  /* ----------------------------------------------------------------------
     Events & Keyboard
     ---------------------------------------------------------------------- */
  const wellsEl = $("[data-wells]");
  wellsEl.addEventListener("pointerdown", onWellDown);
  wellsEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const well = e.target.closest("[data-well]");
    if (!well) return;
    e.preventDefault();
    threadFromNeedle(well.dataset.well, well.querySelector(".bs-well-bead").getBoundingClientRect());
  });

  stage.addEventListener("pointerdown", onStageDown);
  stage.addEventListener("dblclick", (e) => {
    if (phase !== "edit") return;
    const hit = hitBead(e.clientX, e.clientY);
    if (!hit) return;
    const prev = ids();
    removeBead(hit, (Math.random() - 0.5) * 4, -5);
    sfx.pluck(30);
    commit(prev);
    say("Bead slid off the cord.");
  });

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  document.addEventListener("click", (e) => {
    const catBtn = e.target.closest("[data-cat-filter]");
    if (catBtn) {
      catFilter = catBtn.dataset.catFilter;
      renderFilters();
      renderWells();
      return;
    }

    const filterBtn = e.target.closest("[data-filter]");
    if (filterBtn) {
      filter = filterBtn.dataset.filter;
      renderFilters();
      renderWells();
      return;
    }

    const recipeBtn = e.target.closest("[data-recipe]");
    if (recipeBtn) {
      const r = recipes.find((item) => item.id === recipeBtn.dataset.recipe);
      if (!r) return;
      nameInput.value = r.name;
      loadSequence(r.sequence, `${r.name} is threading onto the cord.`);
      return;
    }

    const cordBtn = e.target.closest("[data-cord]");
    if (cordBtn) {
      cordId = cordBtn.dataset.cord;
      renderCords();
      refresh();
      return;
    }

    const wristBtn = e.target.closest("[data-wrist]");
    if (wristBtn) {
      wrist = Number(wristBtn.dataset.wrist);
      syncWristUI();
      refresh();
      return;
    }

    const orderBtn = e.target.closest("[data-order-uid]");
    if (orderBtn) {
      const b = strand.find((item) => item.uid === orderBtn.dataset.orderUid);
      if (b) {
        selectedUid = selectedUid === b.uid ? null : b.uid;
        if (selectedUid) showTip(b); else hideTip();
        refreshOrder();
      }
      return;
    }

    if (e.target.closest("[data-sound-toggle]")) {
      soundOn = !soundOn;
      writeJson(KEYS.sound, soundOn);
      syncSoundUI();
      if (soundOn) sfx.snap();
      return;
    }

    if (e.target.closest("[data-undo]")) { undo(); return; }
    if (e.target.closest("[data-redo]")) { redo(); return; }
    if (e.target.closest("[data-clear]")) { slideAllOff(); return; }
    if (e.target.closest("[data-save-design]") || e.target.closest("[data-finale-save]")) { saveCurrent(); return; }
    if (e.target.closest("[data-tie]")) { tie(); return; }
    if (e.target.closest("[data-untie]")) { untie(false); return; }

    if (e.target.closest("[data-add-design]")) {
      if (!realBeads().length) { say("Thread a few beads before adding to your bag."); return; }
      const result = store.addDIY(makeDesign());
      say(result.message);
      if (result.ok) {
        window.dispatchEvent(new CustomEvent("ui:toast", { detail: result.message }));
        const badge = $(".bs-cart-count");
        if (badge) {
          badge.classList.remove("is-bump");
          void badge.offsetWidth;
          badge.classList.add("is-bump");
        }
      }
      return;
    }

    const openBtn = e.target.closest("[data-open-sheet]");
    if (openBtn) { openSheet(openBtn.dataset.openSheet); return; }
    const tabBtn = e.target.closest("[data-sheet-tab]");
    if (tabBtn) { switchSheetTab(tabBtn.dataset.sheetTab); return; }
    if (e.target.closest("[data-sheet-close]")) { closeSheet(); return; }

    const loadBtn = e.target.closest("[data-load-saved]");
    if (loadBtn) {
      const d = saved.find((item) => item.id === loadBtn.dataset.loadSaved);
      if (!d) return;
      closeSheet();
      nameInput.value = d.name || "";
      if (d.wristSizeCm) { wrist = Number(d.wristSizeCm); syncWristUI(); }
      if (d.cordId) { cordId = d.cordId; renderCords(); }
      const seq = (d.sequence || []).map((item) => (typeof item === "string" ? item : item.id));
      loadSequence(seq, `Loaded “${d.name}”.`);
      return;
    }

    const delBtn = e.target.closest("[data-delete-saved]");
    if (delBtn) {
      saved = saved.filter((item) => item.id !== delBtn.dataset.deleteSaved);
      saveSaved();
      renderSaved();
    }
  });

  nameInput.addEventListener("input", () => {
    writeJson(KEYS.draft, { name: nameInput.value.trim(), wrist, cordId, ids: ids() });
  });

  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") {
      if (document.activeElement?.tagName === "INPUT") return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      if (document.activeElement?.tagName === "INPUT") return;
      e.preventDefault();
      redo();
      return;
    }
    if (e.key === "Escape") {
      if (sheet?.classList.contains("is-open")) closeSheet();
      else if (phase === "tied") untie(false);
      else if (selectedUid) { selectedUid = null; hideTip(); refreshOrder(); }
      return;
    }
    if (document.activeElement === stage && phase === "edit" && strand.length) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const dir = e.key === "ArrowLeft" ? -1 : 1;
        let idx = strand.findIndex((b) => b.uid === selectedUid);
        if (idx < 0) {
          idx = dir > 0 ? 0 : strand.length - 1;
          selectedUid = strand[idx].uid;
        } else if (e.shiftKey) {
          const next = clamp(idx + dir, 0, strand.length - 1);
          if (next !== idx) {
            const prev = ids();
            const a = strand[idx], b = strand[next];
            const tmpS = a.s;
            a.s = b.s; b.s = tmpS;
            [strand[idx], strand[next]] = [strand[next], strand[idx]];
            sfx.clack(a.r, 2);
            commit(prev);
          }
        } else {
          idx = clamp(idx + dir, 0, strand.length - 1);
          selectedUid = strand[idx].uid;
        }
        showTip(strand.find((b) => b.uid === selectedUid));
        refreshOrder();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedUid) {
        e.preventDefault();
        const b = strand.find((item) => item.uid === selectedUid);
        if (b) {
          const prev = ids();
          removeBead(b, 0, -4);
          commit(prev);
          say("Bead removed.");
        }
      }
    }
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(layout, 80);
  });

  /* ----------------------------------------------------------------------
     Main Loop & Boot
     ---------------------------------------------------------------------- */
  function tick() {
    if (phase === "edit") {
      stepRope();
      computeCum();
      stepBeads();
    }
    stepFx();
    drawScene();
    drawFx();
    window.requestAnimationFrame(tick);
  }

  renderFilters();
  renderRecipes();
  renderCords();
  renderWells();
  buildPricingForm();
  renderSaved();
  syncWristUI();
  syncSoundUI();
  layout();

  if (readJson(KEYS.coach, null) === "1") hideCoach();

  let handoff = null;
  try {
    const raw = sessionStorage.getItem(KEYS.handoff);
    if (raw) {
      sessionStorage.removeItem(KEYS.handoff);
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) handoff = parsed;
    }
  } catch (_) {}

  const recipeParam = new URLSearchParams(location.search).get("recipe");
  const initialRecipe = recipes.find((r) => r.id === recipeParam);
  const draft = readJson(KEYS.draft, null);

  if (handoff) {
    nameInput.value = "My Studio Strand";
    loadSequence(handoff, "Your homepage strand is threading onto the silk cord.", { animate: true, record: false });
  } else if (initialRecipe) {
    nameInput.value = initialRecipe.name;
    loadSequence(initialRecipe.sequence, `${initialRecipe.name} is threading onto the cord.`, { animate: true, record: false });
  } else if (draft && Array.isArray(draft.ids) && draft.ids.length) {
    if (draft.name) nameInput.value = draft.name;
    if (draft.wrist) { wrist = Number(draft.wrist); syncWristUI(); }
    if (draft.cordId) { cordId = draft.cordId; renderCords(); }
    loadSequence(draft.ids, "Restored your studio arrangement.", { animate: false, record: false });
    hideCoach();
  } else {
    refresh(true);
  }

  window.requestAnimationFrame(tick);
})();
