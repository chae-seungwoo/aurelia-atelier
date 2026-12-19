/* Aurelia Atelier — Minimal Single-Cord Bead Studio
   60fps Retina jewel sprites, parabolic fly-in threading, live bead-parting drag,
   smooth Silk Cord <-> 3D-perspective Bracelet Ring morph, zero DOM thrashing. */
(function () {
  "use strict";

  const root = document.querySelector("[data-studio]");
  if (!root) return;

  const BEADS = window.AURELIA_BEADS || [];
  const RECIPES = window.AURELIA_RECIPES || [];
  const store = window.AureliaStore;
  const $ = (s, ctx = document) => ctx.querySelector(s);
  const $$ = (s, ctx = document) => Array.from(ctx.querySelectorAll(s));
  const findBead = (id) => BEADS.find((b) => b.id === id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const TAU = Math.PI * 2;
  const now = () => performance.now();

  const KEYS = {
    handoff: "aurelia.diy.handoff",
    draft: "aurelia.studio.minimal.v1"
  };

  const CORDS = [
    { id: "champagne", name: "Champagne silk", base: "#cbb082", dark: "#8b6f42", light: "#f6ead1" },
    { id: "olive", name: "Olive silk", base: "#626a4b", dark: "#353b27", light: "#a8b18c" },
    { id: "rose", name: "Rose silk", base: "#ca8e86", dark: "#8c5750", light: "#f4d1ca" },
    { id: "ink", name: "Obsidian silk", base: "#393a32", dark: "#171812", light: "#87897d" }
  ];

  const MAX_BEADS = 30;
  const MAX_UNDO = 30;

  /* ── State ─────────────────────────────────────────────────────────────── */
  let uidSeq = 0;
  let strand = [];    // [{ uid, id, mm, x, y, tx, ty, scale, born }]
  let flights = [];   // [{ id, mm, x0, y0, x1, y1, t0, dur, onDone, back }]
  let falling = [];   // [{ id, mm, x, y, vx, vy, rot, vr, alpha }]
  let ripples = [];   // [{ x, y, r, t0 }]
  let sparks = [];    // [{ x, y, vx, vy, r, life, col }]
  let undoStack = [];
  let viewMode = "cord";     // "cord" | "ring"
  let ringBlend = 0;         // 0 = single silk cord, 1 = tilted bracelet ring
  let ringSpin = 0;
  let ringVel = 0.003;
  let cordId = "champagne";
  let wristCm = 16;
  let mirrorOn = false;
  let catFilter = "all";
  let recipeCursor = 0;
  let selectedUid = null;
  let drag = null;
  let toastTimer = null;

  const stageEl = $("[data-stage]");
  const canvas = $("[data-canvas]");
  const fxCanvas = $("[data-fx]");
  const ctx = canvas.getContext("2d");
  const fctx = fxCanvas.getContext("2d");
  const railEl = $("[data-rail]");
  const popEl = $("[data-pop]");

  let dpr = Math.min(2, window.devicePixelRatio || 1);
  let stageW = 800, stageH = 420;
  let stageRect = { left: 0, top: 0, width: 800, height: 420 };
  let winW = window.innerWidth, winH = window.innerHeight;

  const cordObj = () => CORDS.find((c) => c.id === cordId) || CORDS[0];
  const makeNode = (id, mm, x, y) => {
    const def = findBead(id);
    return {
      uid: `b${++uidSeq}`,
      id,
      mm: mm || def?.diameterMm || 8,
      x: x ?? stageW * 0.5,
      y: y ?? stageH * 0.5,
      tx: x ?? stageW * 0.5,
      ty: y ?? stageH * 0.5,
      scale: 0.4,
      born: now()
    };
  };

  function readJson(k, fb) { try { return JSON.parse(localStorage.getItem(k) || "null") ?? fb; } catch (_) { return fb; } }
  function writeJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  function hexRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixHex(a, b, t, alpha = 1) {
    const ra = hexRgb(a), rb = hexRgb(b);
    return `rgba(${Math.round(lerp(ra[0], rb[0], t))},${Math.round(lerp(ra[1], rb[1], t))},${Math.round(lerp(ra[2], rb[2], t))},${alpha})`;
  }
  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function makeRng(seed) {
    let a = seed || 1;
    return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function roundedRectPath(g, x, y, w, h, r) {
    if (typeof g.roundRect === "function") {
      g.roundRect(x, y, w, h, r);
      return;
    }
    const rr = Math.min(r, w / 2, h / 2);
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  /* ── Photorealistic Retina Jewel Bead Sprite Cache (rendered ONCE per bead!) */
  const spriteCache = new Map();
  function getBeadSprite(id) {
    const key = `${id}@${dpr}`;
    if (spriteCache.has(key)) return spriteCache.get(key);
    const bead = findBead(id) || { id, swatch: "#d4b073", kind: "plain" };
    const sw = bead.swatch || "#cccccc";
    const kind = bead.kind || "plain";
    const rand = makeRng(hash(id));

    const S = 112; // high-res logical size for razor-sharp scaling
    const c = document.createElement("canvas");
    c.width = c.height = Math.round(S * dpr);
    const g = c.getContext("2d");
    g.scale(dpr, dpr);
    const cx = S / 2, cy = S / 2, R = 44;

    // 1. Base jewel silhouette
    g.save();
    g.beginPath();
    if (kind === "spacer") {
      roundedRectPath(g, cx - R * 0.56, cy - R * 0.96, R * 1.12, R * 1.92, R * 0.42);
    } else if (kind === "cube") {
      roundedRectPath(g, cx - R * 0.86, cy - R * 0.86, R * 1.72, R * 1.72, R * 0.28);
    } else if (kind === "pearl") {
      g.ellipse(cx, cy, R * 0.98, R * 0.86, -0.14, 0, TAU);
    } else if (kind === "charm") {
      g.ellipse(cx, cy + R * 0.08, R * 0.78, R * 0.92, 0, 0, TAU);
    } else {
      g.arc(cx, cy, R, 0, TAU);
    }

    // 2. Material fill: gleaming 18k brushed gold vs luminous translucent glass/stone
    if (kind === "spacer" || kind === "filigree" || kind === "cube" || kind === "charm") {
      const mg = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      mg.addColorStop(0, "#fff4d2");
      mg.addColorStop(0.24, "#e6c37a");
      mg.addColorStop(0.5, "#b68840");
      mg.addColorStop(0.76, "#78531f");
      mg.addColorStop(1, "#e1bc72");
      g.fillStyle = mg;
      g.fill();
    } else if (kind === "pearl") {
      const pg = g.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.06, cx, cy, R * 1.05);
      pg.addColorStop(0, "#ffffff");
      pg.addColorStop(0.32, "#fcf8f0");
      pg.addColorStop(0.68, "#e6dcd0");
      pg.addColorStop(0.9, "#c9bcae");
      pg.addColorStop(1, "#f2e7db");
      g.fillStyle = pg;
      g.fill();
    } else {
      // Real glass/stone: soft top-left core -> rich midtone -> deep edge -> warm bottom-right caustic!
      const bg = g.createRadialGradient(cx - R * 0.26, cy - R * 0.28, R * 0.08, cx, cy, R);
      bg.addColorStop(0, mixHex(sw, "#ffffff", 0.42));
      bg.addColorStop(0.42, sw);
      bg.addColorStop(0.84, mixHex(sw, "#1a120a", 0.36));
      bg.addColorStop(1, mixHex(sw, "#120c06", 0.52));
      g.fillStyle = bg;
      g.fill();
    }

    g.clip();

    // 3. Subsurface warm caustic glow on bottom-right (makes glass look translucent & expensive!)
    if (kind !== "spacer" && kind !== "cube") {
      const caust = g.createRadialGradient(cx + R * 0.28, cy + R * 0.34, 2, cx + R * 0.24, cy + R * 0.28, R * 0.72);
      caust.addColorStop(0, mixHex(sw, "#fff8e8", kind === "amber" || kind === "quartz" ? 0.82 : 0.58, 0.72));
      caust.addColorStop(0.55, mixHex(sw, "#fff2d6", 0.4, 0.22));
      caust.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = caust;
      g.fillRect(0, 0, S, S);
    }

    // 4. Artisan surface craft details
    if (kind === "tigereye") {
      for (let i = -4; i <= 4; i++) {
        g.save();
        g.translate(cx, cy);
        g.rotate(-0.32);
        g.fillStyle = i % 2 === 0 ? "rgba(232,175,84,0.68)" : "rgba(24,11,4,0.74)";
        g.fillRect(-R * 1.4, i * 11, R * 2.8, i % 2 === 0 ? 5.5 : 6.5);
        g.restore();
      }
      // Silky chatoyant tiger-eye sheen streak
      const sheen = g.createLinearGradient(cx - R, cy - R * 0.4, cx + R, cy + R * 0.4);
      sheen.addColorStop(0, "rgba(255,230,170,0)");
      sheen.addColorStop(0.5, "rgba(255,228,158,0.52)");
      sheen.addColorStop(1, "rgba(255,230,170,0)");
      g.fillStyle = sheen;
      g.fillRect(0, 0, S, S);
    } else if (kind === "millefiori") {
      const fCols = ["#f29eab", "#fce488", "#ffffff", "#7eb2df", "#df7a8e"];
      for (let i = 0; i < 9; i++) {
        const fx = cx + (rand() - 0.5) * R * 1.35;
        const fy = cy + (rand() - 0.5) * R * 1.35;
        const fr = 6 + rand() * 5.5;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * TAU;
          g.fillStyle = fCols[i % fCols.length];
          g.beginPath(); g.arc(fx + Math.cos(a) * fr * 0.52, fy + Math.sin(a) * fr * 0.52, fr * 0.46, 0, TAU); g.fill();
        }
        g.fillStyle = "#fff4bd";
        g.beginPath(); g.arc(fx, fy, fr * 0.36, 0, TAU); g.fill();
      }
    } else if (kind === "opal") {
      const fire = ["rgba(248,188,184,0.68)", "rgba(166,230,214,0.68)", "rgba(214,192,244,0.58)", "rgba(255,244,186,0.64)"];
      for (let i = 0; i < 20; i++) {
        g.fillStyle = fire[i % fire.length];
        g.beginPath();
        g.ellipse(cx + (rand() - 0.5) * R * 1.5, cy + (rand() - 0.5) * R * 1.5, 6 + rand() * 9, 4 + rand() * 5, rand() * TAU, 0, TAU);
        g.fill();
      }
    } else if (kind === "amber") {
      for (let i = 0; i < 18; i++) {
        g.fillStyle = i % 2 ? "rgba(255,232,144,0.82)" : "rgba(142,60,12,0.52)";
        g.beginPath();
        g.ellipse(cx + (rand() - 0.5) * R * 1.3, cy + (rand() - 0.5) * R * 1.3, 2 + rand() * 5, 1.5 + rand() * 3, rand() * TAU, 0, TAU);
        g.fill();
      }
    } else if (kind === "cloisonne") {
      g.strokeStyle = "#f2d289";
      g.lineWidth = 2.2;
      g.beginPath(); g.arc(cx, cy, R * 0.64, 0, TAU); g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        g.fillStyle = i % 2 ? "#f9e3b8" : "#eca1aa";
        g.beginPath(); g.arc(cx + Math.cos(a) * R * 0.42, cy + Math.sin(a) * R * 0.42, 6, 0, TAU); g.fill();
        g.strokeStyle = "#e6be6c"; g.lineWidth = 1.2; g.stroke();
      }
    } else if (kind === "jade" || kind === "quartz") {
      for (let i = 0; i < 5; i++) {
        const a = rand() * TAU;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * R * 1.3, cy + Math.sin(a) * R * 1.3);
        g.bezierCurveTo(cx + (rand() - 0.5) * R * 1.8, cy + (rand() - 0.5) * R * 1.8, cx + (rand() - 0.5) * R * 1.8, cy + (rand() - 0.5) * R * 1.8, cx - Math.cos(a) * R * 1.3, cy - Math.sin(a) * R * 1.3);
        g.strokeStyle = i % 2 ? "rgba(255,255,255,0.42)" : "rgba(24,44,28,0.24)";
        g.lineWidth = 3 + rand() * 5;
        g.stroke();
      }
    } else if (kind === "spacer" || kind === "filigree") {
      g.strokeStyle = "rgba(92,58,14,0.45)";
      g.lineWidth = 2.4;
      for (let k = -2; k <= 2; k++) {
        g.beginPath(); g.moveTo(cx + k * 9, cy - R); g.lineTo(cx + k * 9, cy + R); g.stroke();
      }
      if (kind === "filigree") {
        g.strokeStyle = "rgba(255,244,208,0.72)";
        g.lineWidth = 2;
        g.setLineDash([4, 4]);
        g.beginPath(); g.arc(cx, cy, R * 0.68, 0, TAU); g.stroke();
        g.setLineDash([]);
      }
    }

    // 5. Delicate micro-gold caps on left/right holes for artisan beads
    if (bead.category === "artisan") {
      [-1, 1].forEach((side) => {
        const capG = g.createLinearGradient(cx + side * R * 0.72, cy - 12, cx + side * R, cy + 12);
        capG.addColorStop(0, "#f5dfa4");
        capG.addColorStop(0.5, "#b3843c");
        capG.addColorStop(1, "#6b4a1a");
        g.fillStyle = capG;
        g.beginPath();
        g.ellipse(cx + side * R * 0.92, cy, 7.5, 16, 0, 0, TAU);
        g.fill();
      });
    } else {
      // Subtle silk thread entry shadow
      [-1, 1].forEach((side) => {
        g.fillStyle = "rgba(28,18,8,0.32)";
        g.beginPath();
        g.ellipse(cx + side * R * 0.95, cy, 3.8, 9, 0, 0, TAU);
        g.fill();
      });
    }

    // 6. Crisp curved studio-window glass specular reflection (gives real luxury polish!)
    g.save();
    g.beginPath();
    g.ellipse(cx - R * 0.34, cy - R * 0.38, R * 0.3, R * 0.16, -0.68, 0, TAU);
    const spec = g.createRadialGradient(cx - R * 0.36, cy - R * 0.4, 1, cx - R * 0.34, cy - R * 0.38, R * 0.32);
    spec.addColorStop(0, "rgba(255,255,255,0.96)");
    spec.addColorStop(0.55, "rgba(255,255,255,0.45)");
    spec.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = spec;
    g.fill();

    // Sharp pinpoint catchlight
    g.fillStyle = "rgba(255,255,255,0.95)";
    g.beginPath();
    g.arc(cx - R * 0.42, cy - R * 0.44, R * 0.07, 0, TAU);
    g.fill();

    // Soft warm rim bounce along bottom edge
    g.beginPath();
    g.arc(cx, cy, R * 0.88, 0.2 * Math.PI, 0.48 * Math.PI);
    g.strokeStyle = "rgba(255,248,232,0.42)";
    g.lineWidth = 2.6;
    g.lineCap = "round";
    g.stroke();
    g.restore();

    g.restore(); // unclip
    spriteCache.set(key, c);
    return c;
  }

  /* ── Geometry Helpers (Single Silk Cord & Tilted Bracelet Ring) ────────── */
  function cordMetrics() {
    const padX = clamp(stageW * 0.085, 28, 86);
    const x0 = padX, x1 = stageW - padX;
    const baseY = stageH * 0.47;
    const sag = clamp(stageH * 0.09, 18, 42);
    return { x0, x1, span: Math.max(120, x1 - x0), baseY, sag };
  }

  function pointOnCord(u) {
    const m = cordMetrics();
    const t = clamp(u, 0, 1);
    const x = lerp(m.x0, m.x1, t);
    const y = m.baseY + 4 * m.sag * t * (1 - t);
    const dydx = (4 * m.sag * (1 - 2 * t)) / m.span;
    return { x, y, angle: Math.atan(dydx) };
  }

  function beadRadiusPx(mm) {
    const baseScale = stageW < 520 ? 1.85 : 2.35;
    const countFactor = strand.length > 18 ? clamp(18 / strand.length, 0.68, 1) : 1;
    return clamp(mm * baseScale * countFactor, 9, 24);
  }

  function computeTargets(gapIndex = null, gapPx = 0) {
    const m = cordMetrics();
    const list = strand;
    const n = list.length;
    if (!n) return;

    // 1. Open Silk Cord positions (beads cluster naturally centered along the graceful catenary)
    const radii = list.map((b) => beadRadiusPx(b.mm));
    const totalW = radii.reduce((s, r) => s + r * 2 + 1.5, 0) + (gapIndex != null ? gapPx : 0);
    const fitScale = totalW > m.span - 24 ? (m.span - 24) / totalW : 1;
    let cursor = m.x0 + (m.span - totalW * fitScale) * 0.5;

    // 2. Tilted 3D Bracelet Ring positions
    const rcx = stageW * 0.5;
    const rcy = stageH * 0.47;
    const ringR = clamp(Math.min(stageW * 0.34, stageH * 0.34), 76, 152);
    const tiltCos = 0.72;
    const arcSpan = TAU - 0.28;

    list.forEach((b, i) => {
      if (gapIndex === i) cursor += gapPx * fitScale;
      const r = radii[i] * fitScale;
      const cx = cursor + r;
      cursor += (r * 2 + 1.5) * fitScale;
      const u = clamp((cx - m.x0) / m.span, 0.02, 0.98);
      const cp = pointOnCord(u);

      const ra = ringSpin - Math.PI / 2 + 0.14 + ((i + 0.5) / n) * arcSpan;
      const rx = rcx + Math.cos(ra) * ringR;
      const ry = rcy + Math.sin(ra) * ringR * tiltCos;
      const rz = Math.sin(ra); // -1 back to +1 front

      b.tx = lerp(cp.x, rx, ringBlend);
      b.ty = lerp(cp.y, ry, ringBlend);
      b.tAngle = lerp(cp.angle, ra + Math.PI / 2, ringBlend);
      b.rPx = r * lerp(1, 0.88 + (rz + 1) * 0.12, ringBlend);
      b.z = ringBlend > 0.05 ? rz : i * 0.001;
    });
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    winW = window.innerWidth;
    winH = window.innerHeight;
    stageRect = stageEl.getBoundingClientRect();
    stageW = Math.max(200, Math.round(stageRect.width));
    stageH = Math.max(200, Math.round(stageRect.height));

    canvas.width = Math.round(stageW * dpr);
    canvas.height = Math.round(stageH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fxCanvas.width = Math.round(winW * dpr);
    fxCanvas.height = Math.round(winH * dpr);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* ── Drawing ───────────────────────────────────────────────────────────── */
  function burst(x, y, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + Math.random() * 0.5;
      const spd = 1.2 + Math.random() * 2.6;
      sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 0.7, r: 1.5 + Math.random() * 2, life: 1, col: i % 2 ? "#d4b073" : "#fffaf0" });
    }
  }

  function celebrate(cx, cy) {
    const palette = ["#c9a46a", "#e3b4aa", "#6d8064", "#faf6ee", "#dda076"];
    for (let i = 0; i < 42; i++) {
      const a = -Math.PI * (0.15 + Math.random() * 0.7);
      const spd = 3 + Math.random() * 6.5;
      sparks.push({
        x: cx + (Math.random() - 0.5) * 40,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 2.5,
        r: 2 + Math.random() * 2.8,
        life: 1.35 + Math.random() * 0.4,
        col: palette[i % palette.length]
      });
    }
  }

  function drawBeadOn(g, id, x, y, r, angle = 0, scale = 1, alpha = 1, lift = 2) {
    const sp = getBeadSprite(id);
    const drawR = r * scale;
    const spriteSize = drawR * (112 / 44);
    g.save();
    g.globalAlpha = alpha;
    // Soft grounded shadow on warm linen
    g.fillStyle = `rgba(52, 36, 16, ${clamp(0.22 - lift * 0.004, 0.08, 0.24)})`;
    g.beginPath();
    g.ellipse(x + lift * 0.35, y + drawR * 0.72 + lift * 0.75, drawR * (0.94 + lift * 0.008), drawR * 0.44, 0, 0, TAU);
    g.fill();

    g.translate(x, y);
    g.rotate(angle);
    g.drawImage(sp, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
    g.restore();
  }

  function drawStage() {
    ctx.clearRect(0, 0, stageW, stageH);

    // Subtle soft oval felt table shadow in center
    const felt = ctx.createRadialGradient(stageW * 0.5, stageH * 0.52, 20, stageW * 0.5, stageH * 0.52, Math.min(stageW * 0.46, stageH * 0.65));
    felt.addColorStop(0, "rgba(210, 190, 158, 0.28)");
    felt.addColorStop(0.65, "rgba(210, 190, 158, 0.08)");
    felt.addColorStop(1, "rgba(210, 190, 158, 0)");
    ctx.fillStyle = felt;
    ctx.fillRect(0, 0, stageW, stageH);

    const c = cordObj();
    const m = cordMetrics();

    // Draw Open Silk Cord (fades cleanly as ringBlend -> 1)
    if (ringBlend < 0.98) {
      ctx.save();
      ctx.globalAlpha = 1 - ringBlend;
      // Cord shadow
      ctx.beginPath();
      ctx.moveTo(m.x0, m.baseY + 13);
      ctx.quadraticCurveTo(stageW * 0.5, m.baseY + m.sag * 2 + 13, m.x1, m.baseY + 13);
      ctx.strokeStyle = "rgba(65, 48, 25, 0.14)";
      ctx.lineWidth = 6.5;
      ctx.lineCap = "round";
      ctx.stroke();

      // Braided silk body
      ctx.beginPath();
      ctx.moveTo(m.x0, m.baseY);
      ctx.quadraticCurveTo(stageW * 0.5, m.baseY + m.sag * 2, m.x1, m.baseY);
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 4.6;
      ctx.stroke();
      ctx.strokeStyle = c.base;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = c.light;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);

      // Left gold stopper pin + Right gold threading needle
      const drawGoldCap = (gx, gy, r) => {
        const pg = ctx.createRadialGradient(gx - 2, gy - 2, 1, gx, gy, r);
        pg.addColorStop(0, "#fff2cc"); pg.addColorStop(0.55, "#c5984b"); pg.addColorStop(1, "#6c4c1c");
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(gx, gy, r, 0, TAU); ctx.fill();
      };
      drawGoldCap(m.x0, m.baseY, 6.2);
      // Fine brass needle on right end
      ctx.strokeStyle = "#b88a42";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(m.x1, m.baseY); ctx.lineTo(m.x1 + 20, m.baseY - 4); ctx.stroke();
      drawGoldCap(m.x1, m.baseY, 5.2);
      ctx.restore();
    }

    // Draw Tilted Bracelet Ring + Gold Clasp (fades in as ringBlend -> 1)
    if (ringBlend > 0.02) {
      const rcx = stageW * 0.5, rcy = stageH * 0.47;
      const ringR = clamp(Math.min(stageW * 0.34, stageH * 0.34), 76, 152);
      const tiltCos = 0.72;
      ctx.save();
      ctx.globalAlpha = ringBlend;
      // Ring shadow
      ctx.beginPath();
      ctx.ellipse(rcx, rcy + 22, ringR * 1.03, ringR * tiltCos * 0.96, 0, 0, TAU);
      ctx.strokeStyle = "rgba(55, 38, 18, 0.12)";
      ctx.lineWidth = 12;
      ctx.stroke();
      // Silk ring
      ctx.beginPath();
      ctx.ellipse(rcx, rcy, ringR, ringR * tiltCos, 0, 0, TAU);
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = c.base;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Gold T-bar clasp
      const ca = ringSpin - Math.PI / 2;
      const cx = rcx + Math.cos(ca) * ringR;
      const cy = rcy + Math.sin(ca) * ringR * tiltCos;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(Math.cos(ca) * tiltCos, -Math.sin(ca)));
      const cg = ctx.createLinearGradient(-10, -5, 10, 5);
      cg.addColorStop(0, "#fff2cc"); cg.addColorStop(0.5, "#c5984b"); cg.addColorStop(1, "#6c4c1c");
      ctx.fillStyle = cg;
      ctx.beginPath(); roundedRectPath(ctx, -10, -4.5, 20, 9, 4.5); ctx.fill();
      ctx.strokeStyle = "#faf6ee"; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
      ctx.restore();
    }

    // Insertion halo when dragging a bead close to the cord
    if (drag && drag.mode === "tray" && drag.snapIndex != null && viewMode === "cord") {
      const m2 = cordMetrics();
      const sx = clamp(drag.x - stageRect.left, m2.x0, m2.x1);
      const sp = pointOnCord((sx - m2.x0) / m2.span);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 20, 0, TAU);
      ctx.strokeStyle = "rgba(169, 133, 82, 0.78)";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Draw beads depth-sorted (back-to-front in ring mode)
    const drawOrder = strand.slice().sort((a, b) => (a.z || 0) - (b.z || 0));
    const t = now();
    for (const b of drawOrder) {
      if (drag && drag.mode === "cord" && drag.node === b && drag.pulledOff) continue;
      const age = clamp((t - b.born) / 360, 0, 1);
      const pop = age < 1 ? easeOutBack(age) : 1;
      const isHeld = drag && drag.mode === "cord" && drag.node === b;
      const sc = isHeld ? 1.15 : pop;
      drawBeadOn(ctx, b.id, b.x, b.y, b.rPx || 16, b.tAngle || 0, sc, 1, isHeld ? 16 : 2);

      if (b.uid === selectedUid) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(b.x, b.y, (b.rPx || 16) * sc + 5, 0, TAU);
        ctx.strokeStyle = "#a98552";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Falling beads
    for (const f of falling) {
      drawBeadOn(ctx, f.id, f.x, f.y, f.r, f.rot, 1, clamp(f.alpha, 0, 1), 8);
    }
  }

  function drawFx() {
    fctx.clearRect(0, 0, winW, winH);
    const t = now();

    // Parabolic flying beads (tray -> cord needle or snap-back to tray)
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      const u = clamp((t - f.t0) / f.dur, 0, 1);
      const e = easeOutCubic(u);
      const mx = (f.x0 + f.x1) * 0.5;
      const my = Math.min(f.y0, f.y1) - 82;
      const x = (1 - e) * (1 - e) * f.x0 + 2 * (1 - e) * e * mx + e * e * f.x1;
      const y = (1 - e) * (1 - e) * f.y0 + 2 * (1 - e) * e * my + e * e * f.y1;
      const lift = Math.sin(u * Math.PI) * 28;
      drawBeadOn(fctx, f.id, x, y, beadRadiusPx(f.mm), e * 0.8, 0.92 + Math.sin(u * Math.PI) * 0.22, 1, lift);
      if (u >= 1) {
        flights.splice(i, 1);
        f.onDone?.();
      }
    }

    // Golden snap ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      const u = clamp((t - rp.t0) / 500, 0, 1);
      fctx.save();
      fctx.beginPath();
      fctx.arc(rp.x, rp.y, rp.r * (1 + u * 1.6), 0, TAU);
      fctx.strokeStyle = `rgba(169, 133, 82, ${(1 - u) * 0.8})`;
      fctx.lineWidth = 2 * (1 - u) + 0.5;
      fctx.stroke();
      fctx.restore();
      if (u >= 1) ripples.splice(i, 1);
    }

    // Golden sparkles
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx; s.y += s.vy; s.vy += 0.08; s.life -= 0.032;
      fctx.save();
      fctx.globalAlpha = clamp(s.life, 0, 1);
      fctx.fillStyle = s.col;
      fctx.beginPath(); fctx.arc(s.x, s.y, s.r, 0, TAU); fctx.fill();
      fctx.restore();
      if (s.life <= 0) sparks.splice(i, 1);
    }

    // Active dragged bead floating cleanly above the whole UI
    if (drag && (drag.mode === "tray" || (drag.mode === "cord" && drag.pulledOff))) {
      drag.gx = lerp(drag.gx, drag.x, 0.45);
      drag.gy = lerp(drag.gy, drag.y, 0.45);
      const r = beadRadiusPx(drag.mm);
      drawBeadOn(fctx, drag.id, drag.gx, drag.gy, r, 0, drag.snapIndex != null ? 1.08 : 1.18, 1, 22);
    }
  }

  function tick() {
    const targetBlend = viewMode === "ring" ? 1 : 0;
    ringBlend = lerp(ringBlend, targetBlend, 0.12);
    if (Math.abs(ringBlend - targetBlend) < 0.002) ringBlend = targetBlend;

    if (viewMode === "ring" && (!drag || drag.mode !== "spin")) {
      ringSpin += ringVel;
      ringVel = lerp(ringVel, 0.0028, 0.04);
    }

    const gapIdx = drag && drag.mode === "tray" && drag.snapIndex != null ? drag.snapIndex : null;
    computeTargets(gapIdx, gapIdx != null ? beadRadiusPx(drag.mm) * 2.2 : 0);

    for (const b of strand) {
      if (drag && drag.mode === "cord" && drag.node === b && !drag.pulledOff) {
        b.x = lerp(b.x, drag.localX, 0.5);
        b.y = lerp(b.y, drag.localY, 0.5);
      } else {
        b.x = lerp(b.x, b.tx, 0.22);
        b.y = lerp(b.y, b.ty, 0.22);
      }
    }

    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i];
      f.vy += 0.6; f.x += f.vx; f.y += f.vy; f.rot += f.vr; f.alpha -= 0.032;
      if (f.alpha <= 0 || f.y > stageH + 80) falling.splice(i, 1);
    }

    drawStage();
    drawFx();
    window.requestAnimationFrame(tick);
  }

  /* ── Strand Actions & Zero-Lag UI Sync ─────────────────────────────────── */
  function pushUndo() {
    undoStack.push(strand.map((b) => ({ id: b.id, mm: b.mm })));
    if (undoStack.length > MAX_UNDO) undoStack.shift();
  }

  function say(msg) {
    const el = $("[data-status]");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove("is-show"), 2000);
  }

  function totalMm() { return strand.reduce((s, b) => s + (b.mm || 8), 0); }

  function syncUI(skipDraft = false) {
    const n = strand.length;
    const mm = totalMm();
    $("[data-empty]").classList.toggle("is-hidden", n > 0);
    $("[data-bead-count]").textContent = String(n);
    $("[data-length-cm]").textContent = `≈ ${(mm / 10).toFixed(1)} cm`;
    $("[data-undo]").disabled = undoStack.length === 0;
    $("[data-clear]").disabled = n === 0;
    $("[data-add-design]").disabled = n === 0;

    // Update qty badges in-place WITHOUT rebuilding tray DOM (0ms lag!)
    const counts = new Map();
    strand.forEach((b) => counts.set(b.id, (counts.get(b.id) || 0) + 1));
    $$("[data-bead-btn]", railEl).forEach((btn) => {
      const q = counts.get(btn.dataset.beadBtn) || 0;
      const badge = btn.querySelector("[data-qty]");
      if (badge) {
        badge.textContent = String(q);
        badge.hidden = q === 0;
      }
    });

    if (!skipDraft) {
      writeJson(KEYS.draft, {
        name: $("[data-design-name]").value.trim(),
        wristCm,
        cordId,
        nodes: strand.map((b) => ({ id: b.id, mm: b.mm }))
      });
    }
  }

  function insertBead(id, index = strand.length, mm = null, landX = null, landY = null) {
    if (strand.length >= MAX_BEADS) { say("Your silk cord is full."); return; }
    pushUndo();
    const def = findBead(id);
    const node = makeNode(id, mm || def?.diameterMm || 8, landX, landY);
    const at = clamp(index, 0, strand.length);
    strand.splice(at, 0, node);

    if (mirrorOn && strand.length < MAX_BEADS) {
      const twin = makeNode(id, node.mm, stageW - (landX ?? stageW * 0.5), landY);
      strand.splice(clamp(strand.length - at, 0, strand.length), 0, twin);
    }

    computeTargets();
    const fxX = stageRect.left + node.tx;
    const fxY = stageRect.top + node.ty;
    ripples.push({ x: fxX, y: fxY, r: beadRadiusPx(node.mm), t0: now() });
    burst(fxX, fxY, 8);
    syncUI();
  }

  function flyAddFromButton(id, btnEl) {
    if (strand.length >= MAX_BEADS) { say("Your silk cord is full."); return; }
    if (viewMode === "ring") setMode("cord");
    const def = findBead(id);
    const mm = def?.diameterMm || 8;
    const rect = btnEl.getBoundingClientRect();
    const m = cordMetrics();
    const endP = pointOnCord(0.92);
    flights.push({
      id, mm,
      x0: rect.left + rect.width / 2,
      y0: rect.top + rect.height / 2,
      x1: stageRect.left + endP.x,
      y1: stageRect.top + endP.y,
      t0: now(),
      dur: 340,
      onDone: () => insertBead(id, strand.length, mm, endP.x, endP.y)
    });
  }

  function setMode(mode) {
    viewMode = mode;
    $$("[data-mode]").forEach((b) => b.classList.toggle("is-active", b.dataset.mode === mode));
    closePop();
  }

  function openPop(node) {
    selectedUid = node.uid;
    const b = findBead(node.id);
    $("[data-pop-name]").textContent = b?.name || "Bead";
    $$("[data-pop-size]").forEach((btn) => btn.classList.toggle("is-active", Number(btn.dataset.popSize) === node.mm));
    popEl.hidden = false;
    const popW = popEl.offsetWidth || 236;
    const popH = popEl.offsetHeight || 38;
    const r = node.rPx || 16;
    const pad = 10;
    const topMin = 54;
    const bottomMax = Math.max(topMin + 4, stageH - popH - 60);
    const left = clamp(Math.round(node.x - popW / 2), pad, Math.max(pad, stageW - popW - pad));
    let top = Math.round(node.y - r - popH - 14);
    if (top < topMin) top = Math.round(node.y + r + 14);
    top = clamp(top, topMin, bottomMax);
    popEl.style.left = `${left}px`;
    popEl.style.top = `${top}px`;
  }
  function closePop() {
    selectedUid = null;
    popEl.hidden = true;
  }

  /* ── Build Tray & Cord Swatches (once per filter change, NEVER on add!) ── */
  function renderTray() {
    const list = catFilter === "all" ? BEADS : BEADS.filter((b) => b.category === catFilter);
    railEl.innerHTML = "";
    const frag = document.createDocumentFragment();
    list.forEach((b) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "st-bead-btn";
      btn.setAttribute("role", "listitem");
      btn.dataset.beadBtn = b.id;
      btn.title = `${b.name} · ${b.material}`;

      const thumb = document.createElement("canvas");
      thumb.width = thumb.height = Math.round(44 * dpr);
      const tg = thumb.getContext("2d");
      tg.scale(dpr, dpr);
      tg.drawImage(getBeadSprite(b.id), 0, 0, 44, 44);

      const label = document.createElement("span");
      label.className = "st-bead-label";
      label.textContent = b.name;

      const qty = document.createElement("span");
      qty.className = "st-bead-qty";
      qty.dataset.qty = "";
      qty.hidden = true;

      btn.append(thumb, label, qty);
      frag.appendChild(btn);
    });
    railEl.appendChild(frag);
    syncUI(true);
  }

  function renderCords() {
    $("[data-cords]").innerHTML = CORDS.map((c) => `
      <button class="st-cord-dot" type="button" role="radio" data-cord="${c.id}" aria-checked="${cordId === c.id}" title="${c.name}" aria-label="${c.name}" style="--c:${c.base}"></button>
    `).join("");
  }

  /* ── Smooth Pointer Interactions (Mouse + Touch Ergonomics) ────────────── */
  function hitBeadAt(lx, ly) {
    let best = null, bestD = Infinity;
    for (const b of strand) {
      const d = Math.hypot(b.x - lx, b.y - ly);
      const reach = Math.max((b.rPx || 16) + 8, 22);
      if (d < reach && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }

  function cordDropIndex(clientX, clientY) {
    const lx = clientX - stageRect.left;
    const ly = clientY - stageRect.top;
    if (lx < -10 || lx > stageW + 10 || ly < -10 || ly > stageH + 10) return null;
    const m = cordMetrics();
    const u = clamp((lx - m.x0) / m.span, 0, 1);
    const cp = pointOnCord(u);
    if (Math.abs(ly - cp.y) > Math.max(92, stageH * 0.24)) return null;
    let idx = 0;
    while (idx < strand.length && strand[idx].tx < lx) idx++;
    return idx;
  }

  railEl.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest("[data-bead-btn]");
    if (!btn || drag) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    stageRect = stageEl.getBoundingClientRect();
    const id = btn.dataset.beadBtn;
    const def = findBead(id);
    if (e.pointerType !== "touch") e.preventDefault();
    drag = {
      mode: "pending-tray",
      id,
      mm: def?.diameterMm || 8,
      btn,
      isTouch: e.pointerType === "touch",
      x0: e.clientX, y0: e.clientY,
      x: e.clientX, y: e.clientY,
      gx: e.clientX, gy: e.clientY,
      snapIndex: null
    };
  });

  railEl.addEventListener("click", (e) => {
    if (e.detail !== 0) return; // keyboard Enter/Space activation only (pointer handled above)
    const btn = e.target.closest("[data-bead-btn]");
    if (btn) flyAddFromButton(btn.dataset.beadBtn, btn);
  });

  stageEl.addEventListener("pointerdown", (e) => {
    if (drag || e.target.closest("button, select, .st-pop, .st-stage-bar, .st-stage-top")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    stageRect = stageEl.getBoundingClientRect();
    const lx = e.clientX - stageRect.left;
    const ly = e.clientY - stageRect.top;

    if (viewMode === "ring") {
      drag = { mode: "spin", lastX: e.clientX };
      stageEl.classList.add("is-grabbing");
      return;
    }

    const hit = hitBeadAt(lx, ly);
    if (hit) {
      closePop();
      drag = {
        mode: "cord",
        node: hit,
        id: hit.id,
        mm: hit.mm,
        x0: e.clientX, y0: e.clientY,
        x: e.clientX, y: e.clientY,
        gx: e.clientX, gy: e.clientY,
        localX: lx, localY: ly,
        moved: false,
        pulledOff: false
      };
      stageEl.classList.add("is-grabbing");
    } else {
      closePop();
    }
  });

  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    drag.x = e.clientX;
    drag.y = e.clientY;

    if (drag.mode === "pending-tray") {
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (drag.isTouch) {
        // Horizontal swipe scrolls tray effortlessly; upward drag lifts bead onto cord
        if (Math.abs(dx) > Math.abs(dy) * 1.15 && Math.abs(dx) > 8) { drag = null; return; }
        if (dy < -9 && Math.abs(dy) >= Math.abs(dx) * 0.7) {
          drag.mode = "tray";
          drag.btn.classList.add("is-lifted");
          if (viewMode === "ring") setMode("cord");
          stageEl.classList.add("is-grabbing");
        }
      } else if (Math.hypot(dx, dy) > 6) {
        drag.mode = "tray";
        drag.btn.classList.add("is-lifted");
        if (viewMode === "ring") setMode("cord");
        stageEl.classList.add("is-grabbing");
      }
      return;
    }

    if (drag.mode === "tray") {
      drag.snapIndex = cordDropIndex(e.clientX, e.clientY);
      return;
    }

    if (drag.mode === "cord") {
      const lx = e.clientX - stageRect.left;
      const ly = e.clientY - stageRect.top;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) {
        drag.moved = true;
        pushUndo();
      }
      if (!drag.moved) return;

      const m = cordMetrics();
      const cp = pointOnCord(clamp((lx - m.x0) / m.span, 0, 1));
      drag.pulledOff = Math.abs(ly - cp.y) > 64;
      drag.localX = clamp(lx, m.x0, m.x1);
      drag.localY = cp.y;

      if (!drag.pulledOff) {
        const curIdx = strand.indexOf(drag.node);
        let nextIdx = 0;
        for (let i = 0; i < strand.length; i++) {
          if (strand[i] === drag.node) continue;
          if (strand[i].tx < drag.localX) nextIdx++;
        }
        if (curIdx >= 0 && curIdx !== nextIdx) {
          strand.splice(curIdx, 1);
          strand.splice(nextIdx, 0, drag.node);
          syncUI();
        }
      }
      return;
    }

    if (drag.mode === "spin") {
      const dx = e.clientX - drag.lastX;
      ringSpin += dx * 0.012;
      ringVel = dx * 0.008;
      drag.lastX = e.clientX;
    }
  });

  function onPointerUp() {
    if (!drag) return;
    const d = drag;
    drag = null;
    stageEl.classList.remove("is-grabbing");

    if (d.mode === "pending-tray") {
      flyAddFromButton(d.id, d.btn);
      return;
    }

    if (d.mode === "tray") {
      d.btn.classList.remove("is-lifted");
      if (d.snapIndex != null) {
        insertBead(d.id, d.snapIndex, d.mm, d.x - stageRect.left, d.y - stageRect.top);
      } else {
        const r = d.btn.getBoundingClientRect();
        flights.push({ id: d.id, mm: d.mm, x0: d.gx, y0: d.gy, x1: r.left + r.width / 2, y1: r.top + r.height / 2, t0: now(), dur: 260, back: true });
      }
      return;
    }

    if (d.mode === "cord") {
      if (!d.moved) {
        openPop(d.node);
        return;
      }
      if (d.pulledOff) {
        const idx = strand.indexOf(d.node);
        if (idx >= 0) strand.splice(idx, 1);
        falling.push({ id: d.id, mm: d.mm, x: d.x - stageRect.left, y: d.y - stageRect.top, r: beadRadiusPx(d.mm), vx: (Math.random() - 0.5) * 3, vy: -2, rot: 0, vr: 0.08, alpha: 1 });
        syncUI();
        say("Bead removed.");
      } else {
        syncUI();
      }
    }
  }

  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);

  /* ── Click Controls ────────────────────────────────────────────────────── */
  document.addEventListener("click", (e) => {
    const modeBtn = e.target.closest("[data-mode]");
    if (modeBtn) { setMode(modeBtn.dataset.mode); return; }

    const tabBtn = e.target.closest("[data-cat]");
    if (tabBtn) {
      catFilter = tabBtn.dataset.cat;
      $$("[data-cat]").forEach((b) => {
        const active = b.dataset.cat === catFilter;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-selected", String(active));
      });
      railEl.scrollLeft = 0;
      renderTray();
      return;
    }

    const cordBtn = e.target.closest("[data-cord]");
    if (cordBtn) {
      cordId = cordBtn.dataset.cord;
      renderCords();
      syncUI();
      return;
    }

    const mirrorBtn = e.target.closest("[data-mirror]");
    if (mirrorBtn) {
      mirrorOn = !mirrorOn;
      mirrorBtn.setAttribute("aria-pressed", String(mirrorOn));
      say(mirrorOn ? "Mirror mode on — beads pair symmetrically." : "Mirror mode off.");
      return;
    }

    if (e.target.closest("[data-inspire]")) {
      const r = RECIPES[recipeCursor % RECIPES.length];
      recipeCursor++;
      if (!r) return;
      pushUndo();
      closePop();
      $("[data-design-name]").value = r.name;
      strand = r.sequence.filter((id) => findBead(id)).slice(0, MAX_BEADS).map((id) => {
        const def = findBead(id);
        return makeNode(id, def?.diameterMm || 8, stageW * 0.85, stageH * 0.45);
      });
      syncUI();
      say(`Inspired by ${r.name}.`);
      return;
    }

    if (e.target.closest("[data-undo]") && undoStack.length) {
      closePop();
      strand = undoStack.pop().map((n) => makeNode(n.id, n.mm));
      syncUI();
      say("Undone.");
      return;
    }

    if (e.target.closest("[data-clear]") && strand.length) {
      pushUndo();
      closePop();
      strand.forEach((b) => falling.push({ id: b.id, mm: b.mm, x: b.x, y: b.y, r: b.rPx || 15, vx: (Math.random() - 0.5) * 4, vy: -2 - Math.random() * 4, rot: 0, vr: 0.1, alpha: 1 }));
      strand = [];
      syncUI();
      say("Silk cord cleared.");
      return;
    }

    const popSize = e.target.closest("[data-pop-size]");
    if (popSize && selectedUid) {
      const node = strand.find((b) => b.uid === selectedUid);
      if (node) {
        pushUndo();
        node.mm = Number(popSize.dataset.popSize);
        openPop(node);
        syncUI();
      }
      return;
    }

    if (e.target.closest("[data-pop-rm]") && selectedUid) {
      const idx = strand.findIndex((b) => b.uid === selectedUid);
      if (idx >= 0) {
        pushUndo();
        const b = strand.splice(idx, 1)[0];
        falling.push({ id: b.id, mm: b.mm, x: b.x, y: b.y, r: b.rPx || 15, vx: 0, vy: -3, rot: 0, vr: 0.08, alpha: 1 });
        closePop();
        syncUI();
        say("Bead removed.");
      }
      return;
    }

    if (e.target.closest("[data-add-design]") && strand.length) {
      const counts = new Map();
      strand.forEach((b) => counts.set(b.id, (counts.get(b.id) || 0) + 1));
      const design = {
        name: $("[data-design-name]").value.trim() || "Bespoke Studio Strand",
        sequence: strand.map((n) => {
          const b = findBead(n.id);
          return { id: n.id, name: b?.name || n.id, material: b?.material || "Studio bead", diameterMm: n.mm, swatch: b?.swatch || "#ccc" };
        }),
        lineItems: Array.from(counts.entries()).map(([id, quantity]) => ({ id, name: findBead(id)?.name || id, quantity })),
        wristSizeCm: wristCm,
        estimatedLengthMm: Math.round(totalMm()),
        priceTotal: null,
        cordId,
        madeToOrder: true,
        image: captureThumb(),
        savedAt: new Date().toISOString()
      };
      const res = store.addDIY(design);
      say(res.message);
      if (res.ok) {
        window.dispatchEvent(new CustomEvent("ui:toast", { detail: res.message }));
        celebrate(stageRect.left + stageW * 0.5, stageRect.top + stageH * 0.55);
      }
    }
  });

  $("[data-wrist]").addEventListener("change", (e) => { wristCm = Number(e.target.value); syncUI(); });
  $("[data-design-name]").addEventListener("input", () => syncUI());

  function captureThumb() {
    const S = 240;
    const c = document.createElement("canvas");
    c.width = c.height = S;
    const g = c.getContext("2d");
    const bg = g.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S * 0.7);
    bg.addColorStop(0, "#fcf8f0"); bg.addColorStop(1, "#e8dcc8");
    g.fillStyle = bg; g.fillRect(0, 0, S, S);
    const R = 76;
    g.beginPath(); g.arc(S / 2, S / 2, R, 0, TAU);
    g.strokeStyle = cordObj().base; g.lineWidth = 3; g.stroke();
    const n = strand.length || 1;
    strand.forEach((b, i) => {
      const a = -Math.PI / 2 + ((i + 0.5) / n) * TAU;
      const r = clamp((TAU * R) / Math.max(n * 2.2, 16), 7, 15);
      const sp = getBeadSprite(b.id);
      const sz = r * (112 / 44);
      g.drawImage(sp, S / 2 + Math.cos(a) * R - sz / 2, S / 2 + Math.sin(a) * R - sz / 2, sz, sz);
    });
    try { return c.toDataURL("image/jpeg", 0.85); } catch (_) { return "assets/img/mirror-trio.jpg"; }
  }

  /* ── Boot ──────────────────────────────────────────────────────────────── */
  resize();
  window.addEventListener("resize", () => {
    resize();
    if (selectedUid) {
      const node = strand.find((b) => b.uid === selectedUid);
      if (node) openPop(node);
      else closePop();
    }
  });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => resize()).observe(stageEl);
  }
  closePop();
  renderCords();
  renderTray();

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
  const initialRecipe = RECIPES.find((r) => r.id === recipeParam);
  const draft = readJson(KEYS.draft, null);

  if (handoff) {
    $("[data-design-name]").value = "My Studio Strand";
    strand = handoff.filter((id) => findBead(id)).map((id) => makeNode(id));
  } else if (initialRecipe) {
    $("[data-design-name]").value = initialRecipe.name;
    strand = initialRecipe.sequence.filter((id) => findBead(id)).map((id) => makeNode(id));
  } else if (draft && Array.isArray(draft.nodes) && draft.nodes.length) {
    if (draft.name) $("[data-design-name]").value = draft.name;
    if (draft.wristCm) { wristCm = Number(draft.wristCm); $("[data-wrist]").value = String(wristCm); }
    if (draft.cordId) { cordId = draft.cordId; renderCords(); }
    strand = draft.nodes.filter((n) => findBead(n.id)).map((n) => makeNode(n.id, n.mm));
  } else if (RECIPES[0]) {
    // Start with a tasteful half-finished strand so the cord looks jewel-like immediately yet invites play
    $("[data-design-name]").value = RECIPES[0].name;
    strand = RECIPES[0].sequence.slice(0, 9).filter((id) => findBead(id)).map((id) => makeNode(id));
  }

  computeTargets();
  strand.forEach((b) => { b.x = b.tx; b.y = b.ty; b.born = 0; });
  syncUI(true);
  window.requestAnimationFrame(tick);
})();
