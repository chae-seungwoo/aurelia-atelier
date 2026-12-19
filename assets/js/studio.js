/* Aurelia Atelier — 3D Bespoke Bead Studio
   Powered by GitHub open-source libraries:
   - Three.js (mrdoob/three.js) for physically-lit 3D bracelet & open cord
   - SortableJS (SortableJS/Sortable) for tactile drag-and-drop & touch reordering
   - GSAP (greensock/GSAP) for spring motion
   - canvas-confetti (catdad/canvas-confetti) for completion shimmer
   Includes an automatic 2D Canvas fallback if WebGL is unavailable. */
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
  const TAU = Math.PI * 2;
  const escape = (v) => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

  const KEYS = {
    designs: "aurelia.designs.v1",
    handoff: "aurelia.diy.handoff",
    draft: "aurelia.studio3d.draft.v1",
    sound: "aurelia.studio.sound"
  };

  const CORDS = [
    { id: "champagne", name: "Champagne silk", hex: "#c7ab7c", int: 0xc7ab7c },
    { id: "olive", name: "Olive silk", hex: "#5f6647", int: 0x5f6647 },
    { id: "rose", name: "Rose silk", hex: "#c88d85", int: 0xc88d85 },
    { id: "ink", name: "Obsidian silk", hex: "#35362e", int: 0x35362e }
  ];

  const MAX_BEADS = 36;
  const MAX_UNDO = 40;

  /* ── State ─────────────────────────────────────────────────────────────── */
  let uidSeq = 0;
  let strand = []; // [{ uid, id, mm }]
  let undoStack = [];
  let redoStack = [];
  let selectedUid = null;
  let viewMode = "loop";     // "loop" | "cord"
  let modeBlend = 0;         // 0 = loop, 1 = open cord
  let surface = "linen";     // "linen" | "velvet" | "obsidian"
  let cordId = "champagne";
  let wristCm = 16;
  let mirrorOn = false;
  let defaultMm = 8;
  let catFilter = "all";
  let shadeFilter = "all";
  let soundOn = readJson(KEYS.sound, false) === true;
  let saved = readJson(KEYS.designs, []);
  if (!Array.isArray(saved)) saved = [];

  /* ── Storage Helpers ───────────────────────────────────────────────────── */
  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch (_) { return fallback; }
  }
  function writeJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (_) { return false; }
  }
  const cordObj = () => CORDS.find((c) => c.id === cordId) || CORDS[0];
  const snapshotStrand = () => strand.map((b) => ({ id: b.id, mm: b.mm }));
  const makeNode = (id, mm) => {
    const def = findBead(id);
    const size = mm || (def?.category === "accent" ? def.diameterMm : defaultMm) || def?.diameterMm || 8;
    return { uid: `n${++uidSeq}`, id, mm: size };
  };

  /* ── Soft Crystal Sound (WebAudio, opt-in) ─────────────────────────────── */
  let actx = null;
  function playChime(freq = 1650, dur = 0.09, vol = 0.06, delay = 0) {
    if (!soundOn) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      const t = actx.currentTime + delay;
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * 0.72, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(actx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch (_) {}
  }

  /* ── Procedural Bead Texture Canvas (shared by Three.js & 2D fallback) ─── */
  const texCanvasCache = new Map();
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

  function beadTextureCanvas(bead) {
    if (texCanvasCache.has(bead.id)) return texCanvasCache.get(bead.id);
    const W = 256, H = 128;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    const rand = makeRng(hash(bead.id));
    const sw = bead.swatch || "#cccccc";
    const kind = bead.kind || "plain";

    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, mixHex(sw, "#ffffff", 0.22));
    grad.addColorStop(0.5, sw);
    grad.addColorStop(1, mixHex(sw, "#000000", 0.2));
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    if (kind === "tigereye") {
      for (let y = 0; y < H; y += 9) {
        g.fillStyle = (y / 9) % 2 < 1 ? "rgba(218,162,76,0.68)" : "rgba(26,12,4,0.68)";
        g.fillRect(0, y, W, 5);
      }
    } else if (kind === "millefiori") {
      const cols = ["#f4a6b4", "#fae38a", "#ffffff", "#79b8e0", "#d87a8c"];
      for (let i = 0; i < 24; i++) {
        const fx = rand() * W, fy = rand() * H, fr = 6 + rand() * 8;
        g.fillStyle = cols[i % cols.length];
        g.beginPath(); g.arc(fx, fy, fr, 0, TAU); g.fill();
        g.fillStyle = "#fff8dc";
        g.beginPath(); g.arc(fx, fy, fr * 0.38, 0, TAU); g.fill();
      }
    } else if (kind === "opal") {
      const tints = ["rgba(248,196,190,0.6)", "rgba(176,228,214,0.6)", "rgba(216,196,240,0.55)", "rgba(255,244,196,0.55)"];
      for (let i = 0; i < 36; i++) {
        g.fillStyle = tints[i % tints.length];
        g.beginPath(); g.ellipse(rand() * W, rand() * H, 14 + rand() * 12, 7 + rand() * 6, rand() * TAU, 0, TAU); g.fill();
      }
    } else if (kind === "amber") {
      for (let i = 0; i < 42; i++) {
        g.fillStyle = i % 2 ? "rgba(255,226,130,0.75)" : "rgba(136,62,12,0.5)";
        g.beginPath(); g.arc(rand() * W, rand() * H, 2 + rand() * 5, 0, TAU); g.fill();
      }
    } else if (kind === "cloisonne") {
      g.strokeStyle = "rgba(234,202,130,0.85)";
      g.lineWidth = 2;
      for (let x = 16; x < W; x += 32) {
        g.beginPath(); g.arc(x, H * 0.5, 13, 0, TAU); g.stroke();
        g.fillStyle = "#f2b8bd";
        g.beginPath(); g.arc(x, H * 0.5, 4.5, 0, TAU); g.fill();
      }
    } else if (kind === "jade" || kind === "quartz") {
      for (let i = 0; i < 14; i++) {
        g.beginPath();
        g.moveTo(rand() * W, 0);
        g.bezierCurveTo(rand() * W, H * 0.33, rand() * W, H * 0.66, rand() * W, H);
        g.strokeStyle = i % 2 ? "rgba(255,255,255,0.34)" : "rgba(25,40,25,0.2)";
        g.lineWidth = 4 + rand() * 8;
        g.stroke();
      }
    } else if (kind === "spacer" || kind === "filigree") {
      g.strokeStyle = "rgba(92,62,18,0.42)";
      g.lineWidth = 2.5;
      for (let x = 0; x < W; x += 12) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
      }
    }
    texCanvasCache.set(bead.id, c);
    return c;
  }

  /* ── Three.js 3D Stage (with automatic 2D Canvas fallback) ─────────────── */
  const host = $("[data-canvas-host]");
  let engine3D = null;
  let fallback2D = null;

  function initThreeStage() {
    if (!window.THREE || !host) return null;
    try {
      const THREE = window.THREE;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      host.innerHTML = "";
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
      camera.position.set(0, 2.8, 7.6);
      camera.lookAt(0, 0, 0);

      // Three-point jewel lighting
      const hemi = new THREE.HemisphereLight(0xfff9ee, 0x8b7b66, 1.05);
      const key = new THREE.DirectionalLight(0xfff5e4, 1.65);
      key.position.set(4.5, 7.5, 6);
      const rim = new THREE.PointLight(0xe8c78a, 1.35, 22);
      rim.position.set(-5, 3, -4);
      const fill = new THREE.DirectionalLight(0xdbe8f0, 0.55);
      fill.position.set(-5, -2, 5);
      scene.add(hemi, key, rim, fill);

      // Soft radial shadow disc underneath bracelet
      const shCanvas = document.createElement("canvas");
      shCanvas.width = shCanvas.height = 256;
      const sg = shCanvas.getContext("2d");
      const sgrad = sg.createRadialGradient(128, 128, 18, 128, 128, 120);
      sgrad.addColorStop(0, "rgba(40,28,14,0.22)");
      sgrad.addColorStop(0.55, "rgba(40,28,14,0.08)");
      sgrad.addColorStop(1, "rgba(40,28,14,0)");
      sg.fillStyle = sgrad;
      sg.fillRect(0, 0, 256, 256);
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(6.8, 6.8),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCanvas), transparent: true, depthWrite: false })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -1.2;
      scene.add(shadowPlane);

      const braceletGroup = new THREE.Group();
      scene.add(braceletGroup);

      // Reusable geometries + material cache
      const geoSphere = new THREE.SphereGeometry(1, 32, 24);
      const geoSpacer = new THREE.CylinderGeometry(0.95, 0.95, 0.7, 28);
      geoSpacer.rotateZ(Math.PI / 2);
      const geoCube = new THREE.BoxGeometry(1.5, 1.5, 1.5);
      const matCache = new Map();

      function materialFor(bead) {
        if (matCache.has(bead.id)) return matCache.get(bead.id);
        const kind = bead.kind || "plain";
        const tex = new THREE.CanvasTexture(beadTextureCanvas(bead));
        tex.colorSpace = THREE.SRGBColorSpace;
        let mat;
        if (kind === "spacer" || kind === "filigree" || kind === "cube" || kind === "charm") {
          mat = new THREE.MeshPhysicalMaterial({
            map: tex, color: 0xf0d59c, metalness: 0.84, roughness: 0.24, clearcoat: 0.75
          });
        } else if (kind === "pearl") {
          mat = new THREE.MeshPhysicalMaterial({
            map: tex, color: 0xfffaf2, metalness: 0.08, roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.08
          });
        } else if (kind === "amber" || kind === "quartz") {
          mat = new THREE.MeshPhysicalMaterial({
            map: tex, metalness: 0.04, roughness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.06, reflectivity: 0.9
          });
        } else {
          mat = new THREE.MeshPhysicalMaterial({
            map: tex, metalness: 0.05, roughness: 0.22, clearcoat: 0.85, clearcoatRoughness: 0.12
          });
        }
        matCache.set(bead.id, mat);
        return mat;
      }

      // Sculpted antique gold toggle clasp
      const claspGroup = new THREE.Group();
      const claspMat = new THREE.MeshPhysicalMaterial({ color: 0xd8b16a, metalness: 0.88, roughness: 0.2, clearcoat: 0.7 });
      const claspRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.052, 14, 28), claspMat);
      const claspBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.48, 16), claspMat);
      claspBar.position.x = -0.18;
      claspGroup.add(claspRing, claspBar);
      braceletGroup.add(claspGroup);

      // Silk cord mesh
      let cordMesh = null;
      const cordMat = new THREE.MeshStandardMaterial({ color: cordObj().int, roughness: 0.72, metalness: 0.08 });

      const beadMeshes = new Map(); // uid -> mesh
      let rotY = 0.25;
      let rotX = 0.36;
      let velY = 0.003;
      let dragging = false;
      let lastX = 0, lastY = 0;

      const resize = () => {
        const w = host.clientWidth || 600;
        const h = host.clientHeight || 420;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = w < 520 ? 8.6 : 7.4;
        camera.updateProjectionMatrix();
      };
      resize();
      window.addEventListener("resize", resize);

      host.addEventListener("pointerdown", (e) => {
        dragging = true;
        lastX = e.clientX; lastY = e.clientY;
        try { host.setPointerCapture(e.pointerId); } catch (_) {}
      });
      host.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        rotY += dx * 0.011;
        rotX = clamp(rotX + dy * 0.008, -0.85, 1.25);
        velY = dx * 0.004;
        lastX = e.clientX; lastY = e.clientY;
      });
      const stopDrag = () => { dragging = false; };
      host.addEventListener("pointerup", stopDrag);
      host.addEventListener("pointercancel", stopDrag);

      function syncMeshes() {
        const active = new Set(strand.map((n) => n.uid));
        for (const [uid, mesh] of beadMeshes.entries()) {
          if (!active.has(uid)) {
            braceletGroup.remove(mesh);
            beadMeshes.delete(uid);
          }
        }
        strand.forEach((node) => {
          const bead = findBead(node.id);
          if (!bead) return;
          if (!beadMeshes.has(node.uid)) {
            const kind = bead.kind || "plain";
            const geo = kind === "spacer" ? geoSpacer : kind === "cube" ? geoCube : geoSphere;
            const mesh = new THREE.Mesh(geo, materialFor(bead));
            mesh.userData.pop = 0.01;
            braceletGroup.add(mesh);
            beadMeshes.set(node.uid, mesh);
          }
        });
        cordMat.color.setHex(cordObj().int);
      }

      function rebuildCord(radius, blend) {
        if (cordMesh) {
          braceletGroup.remove(cordMesh);
          cordMesh.geometry.dispose();
        }
        const pts = [];
        const steps = 64;
        const cordWidth = 5.4;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const a = -Math.PI / 2 + u * TAU;
          const lx = Math.cos(a) * radius;
          const lz = Math.sin(a) * radius;
          const cx = (u - 0.5) * cordWidth;
          const cy = -Math.sin(u * Math.PI) * 0.55;
          pts.push(new THREE.Vector3(lerp(lx, cx, blend), lerp(0, cy, blend), lerp(lz, 0, blend)));
        }
        const curve = new THREE.CatmullRomCurve3(pts, blend < 0.05);
        const tubeGeo = new THREE.TubeGeometry(curve, 72, 0.045, 10, blend < 0.05);
        cordMesh = new THREE.Mesh(tubeGeo, cordMat);
        braceletGroup.add(cordMesh);
      }

      let lastCordKey = "";
      function tick() {
        const targetBlend = viewMode === "cord" ? 1 : 0;
        modeBlend = lerp(modeBlend, targetBlend, 0.12);
        if (Math.abs(modeBlend - targetBlend) < 0.002) modeBlend = targetBlend;

        const n = strand.length;
        const totalMm = strand.reduce((s, b) => s + b.mm, 0);
        const radius = clamp(1.35 + (totalMm / 160) * 0.65, 1.45, 2.25);

        const cKey = `${radius.toFixed(2)}|${modeBlend.toFixed(2)}|${cordId}`;
        if (cKey !== lastCordKey) {
          rebuildCord(radius, modeBlend);
          lastCordKey = cKey;
        }

        // Position clasp
        const claspLoop = new THREE.Vector3(0, 0, -radius);
        const claspCord = new THREE.Vector3(-2.75, 0, 0);
        claspGroup.position.lerpVectors(claspLoop, claspCord, modeBlend);
        claspGroup.visible = true;

        // Position beads smoothly between 3D loop and open silk cord
        const scaleUnit = 0.031; // 8mm -> radius ~0.248
        const span = TAU - 0.34;
        const cordWidth = 4.6;
        let accMm = 0;
        const safeTotal = Math.max(1, totalMm);

        strand.forEach((node, idx) => {
          const mesh = beadMeshes.get(node.uid);
          if (!mesh) return;
          const bead = findBead(node.id);
          const halfMm = node.mm * 0.5;
          const frac = (accMm + halfMm) / safeTotal;
          accMm += node.mm;

          const angle = -Math.PI / 2 + 0.17 + frac * span;
          const lx = Math.cos(angle) * radius;
          const lz = Math.sin(angle) * radius;
          const cx = (frac - 0.5) * Math.min(cordWidth, Math.max(1.2, totalMm * 0.026));
          const cy = -Math.sin(frac * Math.PI) * 0.52;

          mesh.position.set(lerp(lx, cx, modeBlend), lerp(0, cy, modeBlend), lerp(lz, 0, modeBlend));
          mesh.rotation.y = lerp(-angle + Math.PI / 2, 0, modeBlend);

          const baseR = node.mm * scaleUnit;
          mesh.userData.pop = lerp(mesh.userData.pop ?? 1, 1, 0.18);
          const selBoost = node.uid === selectedUid ? 1.18 : 1;
          const s = baseR * mesh.userData.pop * selBoost;
          if (bead?.kind === "pearl") mesh.scale.set(s * 1.08, s * 0.92, s);
          else if (bead?.kind === "charm") mesh.scale.set(s * 0.88, s * 1.15, s * 0.88);
          else mesh.scale.set(s, s, s);
        });

        // Rotation choreography
        if (!dragging) {
          if (viewMode === "cord") {
            rotY = lerp(rotY, 0, 0.08);
            rotX = lerp(rotX, 0.12, 0.08);
          } else {
            rotY += velY;
            velY = lerp(velY, 0.0028, 0.04);
          }
        }
        braceletGroup.rotation.y = rotY;
        braceletGroup.rotation.x = rotX;

        // Lighting adaptation per surface
        hemi.intensity = surface === "linen" ? 1.1 : 0.72;
        key.intensity = surface === "linen" ? 1.55 : 1.95;

        renderer.render(scene, camera);
        window.requestAnimationFrame(tick);
      }

      window.requestAnimationFrame(tick);

      return {
        sync: syncMeshes,
        resize,
        capture: () => {
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL("image/png");
        }
      };
    } catch (_) {
      return null;
    }
  }

  /* ── Crisp 2D Canvas Fallback (if WebGL is unavailable) ────────────────── */
  function initFallback2D() {
    const canvas = document.createElement("canvas");
    host.innerHTML = "";
    host.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    let rot = 0;

    function draw() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = host.clientWidth || 600;
      const h = host.clientHeight || 380;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2, cy = h / 2;
      const R = Math.min(w, h) * 0.34;
      ctx.beginPath();
      if (viewMode === "cord") {
        ctx.moveTo(w * 0.12, cy);
        ctx.quadraticCurveTo(cx, cy + 44, w * 0.88, cy);
      } else {
        ctx.arc(cx, cy, R, 0, TAU);
      }
      ctx.strokeStyle = cordObj().hex;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      rot += 0.004;
      strand.forEach((node, i) => {
        const bead = findBead(node.id);
        const frac = (i + 0.5) / Math.max(1, strand.length);
        let x, y;
        if (viewMode === "cord") {
          x = lerp(w * 0.16, w * 0.84, frac);
          y = cy + Math.sin(frac * Math.PI) * 22;
        } else {
          const a = -Math.PI / 2 + rot + frac * TAU;
          x = cx + Math.cos(a) * R;
          y = cy + Math.sin(a) * R;
        }
        const r = clamp(node.mm * 1.85, 8, 22);
        const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.35, r * 0.1, x, y, r);
        grad.addColorStop(0, mixHex(bead?.swatch || "#ccc", "#ffffff", 0.5));
        grad.addColorStop(0.6, bead?.swatch || "#ccc");
        grad.addColorStop(1, mixHex(bead?.swatch || "#ccc", "#000000", 0.32));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
      });
      window.requestAnimationFrame(draw);
    }
    window.requestAnimationFrame(draw);
    return {
      sync: () => {},
      capture: () => canvas.toDataURL("image/png")
    };
  }

  /* ── History & Strand Mutations ────────────────────────────────────────── */
  function pushUndo(prev) {
    undoStack.push(prev);
    if (undoStack.length > MAX_UNDO) undoStack.shift();
    redoStack = [];
  }

  function addBeadAt(id, index = strand.length, mmOverride = null) {
    if (strand.length >= MAX_BEADS) {
      say("Your silk cord is full. Remove a bead to make room.");
      return;
    }
    const prev = snapshotStrand();
    const node = makeNode(id, mmOverride);
    const insertAt = clamp(index, 0, strand.length);
    strand.splice(insertAt, 0, node);

    // Mirror symmetry mode adds matching twin on the opposite end
    if (mirrorOn && strand.length < MAX_BEADS) {
      const twin = makeNode(id, node.mm);
      const mirrorIdx = strand.length - insertAt;
      strand.splice(clamp(mirrorIdx, 0, strand.length), 0, twin);
    }

    pushUndo(prev);
    playChime(1520 + Math.random() * 480, 0.08, 0.055);
    refreshAll(node.uid);
    const bead = findBead(id);
    say(mirrorOn ? `Added mirrored pair of ${bead?.name || "beads"}.` : `Added ${bead?.name || "bead"} (${node.mm} mm).`);
  }

  function removeByUid(uid) {
    const idx = strand.findIndex((b) => b.uid === uid);
    if (idx < 0) return;
    const prev = snapshotStrand();
    const removed = strand.splice(idx, 1)[0];
    if (mirrorOn && strand.length > 0) {
      const mirrorIdx = strand.length - 1 - Math.min(idx, strand.length - 1);
      if (strand[mirrorIdx]?.id === removed.id) strand.splice(mirrorIdx, 1);
    }
    if (selectedUid === uid) closeInspector();
    pushUndo(prev);
    playChime(920, 0.07, 0.045);
    refreshAll();
    say(`Removed ${findBead(removed.id)?.name || "bead"}.`);
  }

  function loadRecipeSequence(seq, title, note) {
    const prev = snapshotStrand();
    strand = seq.filter((id) => findBead(id)).slice(0, MAX_BEADS).map((id) => {
      const def = findBead(id);
      return makeNode(id, def.diameterMm || 8);
    });
    closeInspector();
    if (title) $("[data-design-name]").value = title;
    pushUndo(prev);
    playChime(1320, 0.14, 0.05);
    playChime(1760, 0.14, 0.045, 0.08);
    refreshAll();
    if (note) say(note);
  }

  function inspireArrangement() {
    const palettes = [
      { name: "Emerald Mist", base: ["green-leaf", "olive-window", "cream-day"], focal: ["art-jade-rose", "art-jade-vein"], accent: "acc-gold-spacer" },
      { name: "Freyja Morning", base: ["blush-petal", "apricot-dawn", "pearl-cream"], focal: ["art-opal-tear", "acc-baroque"], accent: "acc-filigree" },
      { name: "Nordic Amber", base: ["honey-note", "warm-sand", "apricot-hour"], focal: ["art-amber-foil", "art-tiger-eye"], accent: "acc-brass-cube" },
      { name: "Fjord Twilight", base: ["rain-soft", "slate-twilight", "lavender-dusk", "pearl-cream"], focal: ["art-cloisonne", "acc-baroque"], accent: "acc-gold-spacer" }
    ];
    const pick = palettes[Math.floor(Math.random() * palettes.length)];
    const half = [];
    for (let i = 0; i < 7; i++) {
      if (i === 2 || i === 5) half.push(pick.accent);
      else if (i === 3) half.push(pick.focal[0]);
      else half.push(pick.base[i % pick.base.length]);
    }
    const center = pick.focal[pick.focal.length - 1];
    const full = [...half, center, ...half.slice().reverse()];
    loadRecipeSequence(full, pick.name, `Inspired arrangement “${pick.name}” threaded onto your cord.`);
  }

  /* ── Length & Design Object ────────────────────────────────────────────── */
  function totalLengthMm() {
    return strand.reduce((sum, n) => sum + (Number(n.mm) || 8), 0);
  }
  function formatCm(mm) {
    return `≈ ${(mm / 10).toFixed(1)} cm`;
  }

  function captureThumbnailCard(forDownload = false) {
    const size = forDownload ? 900 : 280;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");

    const bg = g.createRadialGradient(size * 0.5, size * 0.44, size * 0.05, size * 0.5, size * 0.5, size * 0.72);
    bg.addColorStop(0, "#fcf8f0");
    bg.addColorStop(1, "#e8dcc8");
    g.fillStyle = bg;
    g.fillRect(0, 0, size, size);

    if (forDownload) {
      g.strokeStyle = "rgba(169,133,82,0.45)";
      g.lineWidth = 2;
      g.strokeRect(28, 28, size - 56, size - 56);
    }

    const cx = size / 2;
    const cy = forDownload ? size * 0.45 : size * 0.5;
    const R = size * (forDownload ? 0.27 : 0.31);

    g.beginPath();
    g.arc(cx, cy, R, 0, TAU);
    g.strokeStyle = cordObj().hex;
    g.lineWidth = forDownload ? 5 : 2.5;
    g.stroke();

    const n = strand.length || 1;
    const baseBeadR = clamp((TAU * R) / Math.max(n * 2.15, 15), forDownload ? 18 : 7, forDownload ? 42 : 16);

    strand.forEach((node, i) => {
      const bead = findBead(node.id);
      const a = -Math.PI / 2 + ((i + 0.5) / n) * TAU;
      const bx = cx + Math.cos(a) * R;
      const by = cy + Math.sin(a) * R;
      const br = baseBeadR * (node.mm / 8);
      g.save();
      g.fillStyle = "rgba(50,35,16,0.2)";
      g.beginPath(); g.arc(bx + 2, by + 5, br, 0, TAU); g.fill();
      const grad = g.createRadialGradient(bx - br * 0.34, by - br * 0.36, br * 0.08, bx, by, br);
      grad.addColorStop(0, mixHex(bead?.swatch || "#ccc", "#ffffff", 0.55));
      grad.addColorStop(0.55, bead?.swatch || "#ccc");
      grad.addColorStop(1, mixHex(bead?.swatch || "#ccc", "#000000", 0.35));
      g.fillStyle = grad;
      g.beginPath(); g.arc(bx, by, br, 0, TAU); g.fill();
      g.restore();
    });

    if (forDownload) {
      const title = $("[data-design-name]").value.trim() || "Bespoke Studio Strand";
      g.fillStyle = "#24251e";
      g.textAlign = "center";
      g.font = "italic 40px Georgia, serif";
      g.fillText(title, cx, size - 115);
      g.fillStyle = "#766f62";
      g.font = "16px 'Segoe UI', sans-serif";
      g.fillText(`${strand.length} beads  ·  ${formatCm(totalLengthMm())}  ·  Aurelia Atelier`, cx, size - 74);
    }

    try { return c.toDataURL(forDownload ? "image/png" : "image/jpeg", 0.86); } catch (_) { return "assets/img/mirror-trio.jpg"; }
  }

  function makeDesign() {
    const counts = new Map();
    strand.forEach((n) => counts.set(n.id, (counts.get(n.id) || 0) + 1));
    const lineItems = Array.from(counts.entries()).map(([id, quantity]) => ({
      id, name: findBead(id)?.name || id, quantity
    }));
    const mm = totalLengthMm();
    return {
      name: $("[data-design-name]").value.trim() || "Bespoke Studio Strand",
      sequence: strand.map((n) => {
        const b = findBead(n.id);
        return {
          id: n.id,
          name: b?.name || n.id,
          material: b?.material || "Studio bead",
          color: b?.color || "",
          diameterMm: n.mm,
          swatch: b?.swatch || "#ccc"
        };
      }),
      lineItems,
      wristSizeCm: wristCm,
      estimatedLengthMm: Math.round(mm),
      priceTotal: null,
      cordId,
      madeToOrder: true,
      image: captureThumbnailCard(false),
      savedAt: new Date().toISOString()
    };
  }

  /* ── UI Rendering ──────────────────────────────────────────────────────── */
  const slotsEl = $("[data-cord-slots]");
  const trayEl = $("[data-bead-tray]");
  const inspector = $("[data-inspector]");

  function renderCordSwatches() {
    const mount = $("[data-cords]");
    mount.innerHTML = CORDS.map((c) => `
      <button class="at-cord-sw" type="button" role="radio" data-cord="${c.id}" aria-checked="${cordId === c.id}" title="${c.name}" aria-label="${c.name}" style="--c:${c.hex}"></button>
    `).join("");
    $("[data-cord-line]").style.setProperty("--cord-color", cordObj().hex);
  }

  function renderRecipes() {
    const mount = $("[data-recipes]");
    mount.innerHTML = RECIPES.map((r) => `
      <button class="at-preset-chip" type="button" data-recipe="${escape(r.id)}" title="${escape(r.note)}">${escape(r.name)}</button>
    `).join("");
  }

  function renderFilters() {
    const cats = [
      { id: "all", label: `All (${BEADS.length})` },
      { id: "plain", label: "Plain (16)" },
      { id: "artisan", label: "Artisan (7)" },
      { id: "accent", label: "Metal & Pearl (5)" }
    ];
    $("[data-cat-filters]").innerHTML = cats.map((c) => `
      <button class="at-chip" type="button" role="tab" data-cat-filter="${c.id}" aria-pressed="${catFilter === c.id}">${c.label}</button>
    `).join("");

    const pool = catFilter === "all" ? BEADS : BEADS.filter((b) => b.category === catFilter);
    const shades = ["all", ...new Set(pool.map((b) => b.color))];
    if (!shades.includes(shadeFilter)) shadeFilter = "all";
    $("[data-shade-filters]").innerHTML = shades.map((s) => `
      <button class="at-chip" type="button" data-shade-filter="${escape(s)}" aria-pressed="${shadeFilter === s}">${s === "all" ? "All shades" : escape(s)}</button>
    `).join("");
  }

  function beadSphereHtml(bead, pxSize) {
    const kindCls = bead.kind ? ` at-sphere--${bead.kind}` : "";
    return `<span class="at-sphere${kindCls}" style="--c:${bead.swatch};--sz:${pxSize}px"></span>`;
  }

  function renderTray() {
    const counts = new Map();
    strand.forEach((n) => counts.set(n.id, (counts.get(n.id) || 0) + 1));
    const list = BEADS.filter((b) =>
      (catFilter === "all" || b.category === catFilter) &&
      (shadeFilter === "all" || b.color === shadeFilter)
    );
    trayEl.innerHTML = list.map((b) => {
      const c = counts.get(b.id) || 0;
      return `
        <button class="at-bead-card" type="button" role="listitem" data-bead-id="${b.id}" title="${escape(b.name)} · ${escape(b.material)}">
          ${beadSphereHtml(b, 32)}
          <span class="at-bead-name">${escape(b.name)}</span>
          ${c ? `<span class="at-bead-used">${c}</span>` : ""}
        </button>`;
    }).join("");
  }

  function renderCordSlots(animateUid = null) {
    slotsEl.innerHTML = strand.map((n, idx) => {
      const b = findBead(n.id);
      if (!b) return "";
      const px = clamp(Math.round(n.mm * 3.5), 22, 40);
      return `
        <button class="at-slot-bead${n.uid === selectedUid ? " is-selected" : ""}" type="button" role="listitem" data-uid="${n.uid}" data-bead-id="${n.id}" title="${escape(b.name)} (${n.mm} mm) · #${idx + 1} · click to edit">
          ${beadSphereHtml(b, px)}
        </button>`;
    }).join("");

    if (animateUid && window.gsap) {
      const el = slotsEl.querySelector(`[data-uid="${animateUid}"]`);
      if (el) window.gsap.fromTo(el, { scale: 0.35, y: -12 }, { scale: 1, y: 0, duration: 0.42, ease: "back.out(2)" });
    }
  }

  function openInspector(uid) {
    const node = strand.find((n) => n.uid === uid);
    if (!node) { closeInspector(); return; }
    const bead = findBead(node.id);
    selectedUid = uid;
    $("[data-insp-name]").textContent = bead?.name || "Bead";
    $("[data-insp-mat]").textContent = `${bead?.material || "Studio bead"} · #${strand.indexOf(node) + 1}`;
    $$("[data-insp-size]").forEach((btn) => btn.classList.toggle("is-active", Number(btn.dataset.inspSize) === node.mm));
    inspector.hidden = false;
    renderCordSlots();
  }

  function closeInspector() {
    selectedUid = null;
    if (inspector) inspector.hidden = true;
    renderCordSlots();
  }

  function renderSaved() {
    $("[data-saved-count]").textContent = String(saved.length);
    const mount = $("[data-saved-list]");
    mount.innerHTML = saved.length ? saved.map((d) => `
      <div class="at-saved-row">
        <img src="${d.image || "assets/img/mirror-trio.jpg"}" alt="" width="54" height="54">
        <div>
          <strong>${escape(d.name)}</strong>
          <small>${(d.sequence || []).length} beads · ${d.estimatedLengthMm ? formatCm(d.estimatedLengthMm) : `${d.wristSizeCm || 16} cm`} · Price on request</small>
        </div>
        <button type="button" data-load-saved="${d.id}">Load</button>
        <button type="button" data-del-saved="${d.id}" aria-label="Remove">×</button>
      </div>`).join("") : `<p class="at-fit-note">No saved strands on this device yet.</p>`;
  }

  function say(msg) {
    const el = $("[data-status]");
    if (el) el.textContent = msg;
  }

  function refreshAll(animateUid = null, skipDraft = false) {
    const count = strand.length;
    const mm = totalLengthMm();
    const targetMm = wristCm * 10;
    const maxScaleMm = 220;

    $("[data-stage-empty]").classList.toggle("is-hidden", count > 0);
    $("[data-bead-count]").textContent = String(count);
    $("[data-length-cm]").textContent = formatCm(mm);
    $("[data-length-label]").textContent = formatCm(mm);

    const fill = $("[data-meter-fill]");
    fill.style.width = `${clamp((mm / maxScaleMm) * 100, 0, 100).toFixed(1)}%`;
    fill.classList.toggle("is-over", mm > targetMm + 10);
    $("[data-meter-mark]").style.left = `${clamp((targetMm / maxScaleMm) * 100, 12, 92).toFixed(1)}%`;

    const fit = $("[data-fit-message]");
    if (!count) fit.textContent = "Drag beads onto the silk cord or tap a Norse preset.";
    else {
      const diff = targetMm - mm;
      if (diff > 10) fit.textContent = `About ${(diff / 10).toFixed(1)} cm shorter than a ${wristCm} cm wrist — room for more beads.`;
      else if (diff < -10) fit.textContent = `About ${(Math.abs(diff) / 10).toFixed(1)} cm longer than a ${wristCm} cm wrist (relaxed drape).`;
      else fit.textContent = `Fits a ${wristCm} cm wrist beautifully — ready to save or add to your edit.`;
    }

    $("[data-undo]").disabled = undoStack.length === 0;
    $("[data-redo]").disabled = redoStack.length === 0;
    $("[data-reverse]").disabled = count < 2;
    $("[data-clear]").disabled = count === 0;
    $("[data-export-png]").disabled = count === 0;
    $("[data-save-design]").disabled = count === 0;
    $("[data-add-design]").disabled = count === 0;

    renderCordSlots(animateUid);
    renderTray();
    if (engine3D) engine3D.sync();
    if (fallback2D) fallback2D.sync();

    if (!skipDraft) {
      writeJson(KEYS.draft, {
        name: $("[data-design-name]").value.trim(),
        wristCm,
        cordId,
        nodes: snapshotStrand()
      });
    }
  }

  /* ── SortableJS Drag-and-Drop Wiring ───────────────────────────────────── */
  function initSortable() {
    if (!window.Sortable) return;

    window.Sortable.create(trayEl, {
      group: { name: "aurelia-beads", pull: "clone", put: false },
      sort: false,
      animation: 180,
      delayOnTouchOnly: true,
      delay: 90,
      touchStartThreshold: 6
    });

    window.Sortable.create(slotsEl, {
      group: { name: "aurelia-beads", pull: false, put: true },
      animation: 220,
      ghostClass: "sortable-ghost",
      chosenClass: "sortable-chosen",
      delayOnTouchOnly: true,
      delay: 75,
      touchStartThreshold: 6,
      onAdd(evt) {
        const beadId = evt.item.dataset.beadId;
        const insertIdx = evt.newIndex;
        evt.item.remove(); // Replace Sortable clone with real managed bead slot
        if (beadId) addBeadAt(beadId, insertIdx);
      },
      onUpdate(evt) {
        if (evt.oldIndex === evt.newIndex) return;
        const prev = snapshotStrand();
        const [moved] = strand.splice(evt.oldIndex, 1);
        strand.splice(evt.newIndex, 0, moved);
        pushUndo(prev);
        playChime(1400, 0.06, 0.045);
        refreshAll();
      }
    });
  }

  /* ── Event Listeners ───────────────────────────────────────────────────── */
  document.addEventListener("click", (e) => {
    const trayCard = e.target.closest("[data-bead-tray] [data-bead-id]");
    if (trayCard) {
      addBeadAt(trayCard.dataset.beadId, strand.length);
      return;
    }

    const slotBead = e.target.closest("[data-cord-slots] [data-uid]");
    if (slotBead) {
      const uid = slotBead.dataset.uid;
      if (selectedUid === uid) closeInspector();
      else openInspector(uid);
      return;
    }

    const inspSize = e.target.closest("[data-insp-size]");
    if (inspSize && selectedUid) {
      const node = strand.find((n) => n.uid === selectedUid);
      if (node) {
        const prev = snapshotStrand();
        node.mm = Number(inspSize.dataset.inspSize);
        pushUndo(prev);
        playChime(1800, 0.06, 0.04);
        openInspector(selectedUid);
        refreshAll();
      }
      return;
    }

    if (e.target.closest("[data-insp-dup]") && selectedUid) {
      const idx = strand.findIndex((n) => n.uid === selectedUid);
      if (idx >= 0) addBeadAt(strand[idx].id, idx + 1, strand[idx].mm);
      return;
    }
    if (e.target.closest("[data-insp-del]") && selectedUid) { removeByUid(selectedUid); return; }
    if (e.target.closest("[data-insp-close]")) { closeInspector(); return; }

    const modeBtn = e.target.closest("[data-view-mode]");
    if (modeBtn) {
      viewMode = modeBtn.dataset.viewMode;
      $$("[data-view-mode]").forEach((b) => b.classList.toggle("is-active", b.dataset.viewMode === viewMode));
      $("[data-stage-hint]").textContent = viewMode === "cord" ? "Open silk cord · drag stage to inspect" : "Drag stage to rotate 360°";
      return;
    }

    const surfBtn = e.target.closest("[data-surface]");
    if (surfBtn) {
      surface = surfBtn.dataset.surface;
      root.dataset.backdrop = surface;
      $$("[data-surface]").forEach((b) => b.classList.toggle("is-active", b.dataset.surface === surface));
      return;
    }

    const cordBtn = e.target.closest("[data-cord]");
    if (cordBtn) {
      cordId = cordBtn.dataset.cord;
      renderCordSwatches();
      refreshAll();
      return;
    }

    const wristBtn = e.target.closest("[data-wrist]");
    if (wristBtn) {
      wristCm = Number(wristBtn.dataset.wrist);
      $$("[data-wrist]").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.wrist) === wristCm)));
      refreshAll();
      return;
    }

    const defSizeBtn = e.target.closest("[data-def-size]");
    if (defSizeBtn) {
      defaultMm = Number(defSizeBtn.dataset.defSize);
      $$("[data-def-size]").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.defSize) === defaultMm)));
      return;
    }

    const mirrorBtn = e.target.closest("[data-mirror-toggle]");
    if (mirrorBtn) {
      mirrorOn = !mirrorOn;
      mirrorBtn.setAttribute("aria-pressed", String(mirrorOn));
      say(mirrorOn ? "Mirror symmetry enabled — each bead pairs on both halves." : "Mirror symmetry off.");
      return;
    }

    if (e.target.closest("[data-inspire]")) { inspireArrangement(); return; }

    const recipeBtn = e.target.closest("[data-recipe]");
    if (recipeBtn) {
      const r = RECIPES.find((x) => x.id === recipeBtn.dataset.recipe);
      if (r) loadRecipeSequence(r.sequence, r.name, `Loaded “${r.name}”.`);
      return;
    }

    const catBtn = e.target.closest("[data-cat-filter]");
    if (catBtn) { catFilter = catBtn.dataset.catFilter; renderFilters(); renderTray(); return; }

    const shadeBtn = e.target.closest("[data-shade-filter]");
    if (shadeBtn) { shadeFilter = shadeBtn.dataset.shadeFilter; renderFilters(); renderTray(); return; }

    if (e.target.closest("[data-undo]") && undoStack.length) {
      redoStack.push(snapshotStrand());
      strand = undoStack.pop().map((b) => makeNode(b.id, b.mm));
      closeInspector();
      refreshAll();
      say("Undone.");
      return;
    }
    if (e.target.closest("[data-redo]") && redoStack.length) {
      undoStack.push(snapshotStrand());
      strand = redoStack.pop().map((b) => makeNode(b.id, b.mm));
      closeInspector();
      refreshAll();
      say("Redone.");
      return;
    }
    if (e.target.closest("[data-reverse]") && strand.length > 1) {
      pushUndo(snapshotStrand());
      strand.reverse();
      refreshAll();
      say("Strand order reversed.");
      return;
    }
    if (e.target.closest("[data-clear]") && strand.length) {
      pushUndo(snapshotStrand());
      strand = [];
      closeInspector();
      refreshAll();
      say("Silk cord cleared.");
      return;
    }

    if (e.target.closest("[data-sound-toggle]")) {
      soundOn = !soundOn;
      writeJson(KEYS.sound, soundOn);
      $("[data-sound-toggle]").setAttribute("aria-pressed", String(soundOn));
      if (soundOn) playChime(1680, 0.1, 0.06);
      return;
    }

    if (e.target.closest("[data-export-png]") && strand.length) {
      const a = document.createElement("a");
      a.download = `${($("[data-design-name]").value.trim() || "aurelia-strand").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
      a.href = captureThumbnailCard(true);
      a.click();
      say("Saved high-resolution design card.");
      return;
    }

    if (e.target.closest("[data-save-design]") && strand.length) {
      const d = { id: `saved-${Date.now()}`, ...makeDesign() };
      saved.unshift(d);
      saved = saved.slice(0, 12);
      writeJson(KEYS.designs, saved);
      renderSaved();
      say(`“${d.name}” saved to your archive.`);
      return;
    }

    if (e.target.closest("[data-add-design]") && strand.length) {
      const res = store.addDIY(makeDesign());
      say(res.message);
      if (res.ok) {
        window.dispatchEvent(new CustomEvent("ui:toast", { detail: res.message }));
        if (window.confetti) {
          window.confetti({ particleCount: 55, spread: 64, origin: { y: 0.72 }, colors: ["#c9a46a", "#e3b4aa", "#6d8064", "#faf6ee"] });
        }
      }
      return;
    }

    if (e.target.closest("[data-open-saved]")) {
      $("[data-saved-sheet]").classList.add("is-open");
      $("[data-saved-sheet]").setAttribute("aria-hidden", "false");
      $(".at-sheet-scrim").hidden = false;
      return;
    }
    if (e.target.closest("[data-close-saved]")) {
      $("[data-saved-sheet]").classList.remove("is-open");
      $("[data-saved-sheet]").setAttribute("aria-hidden", "true");
      $(".at-sheet-scrim").hidden = true;
      return;
    }

    const loadBtn = e.target.closest("[data-load-saved]");
    if (loadBtn) {
      const d = saved.find((x) => x.id === loadBtn.dataset.loadSaved);
      if (d) {
        $("[data-saved-sheet]").classList.remove("is-open");
        $(".at-sheet-scrim").hidden = true;
        if (d.wristSizeCm) {
          wristCm = Number(d.wristSizeCm);
          $$("[data-wrist]").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.wrist) === wristCm)));
        }
        if (d.cordId) { cordId = d.cordId; renderCordSwatches(); }
        const seq = (d.sequence || []).map((item) => (typeof item === "string" ? item : item.id));
        loadRecipeSequence(seq, d.name, `Loaded “${d.name}”.`);
      }
      return;
    }

    const delBtn = e.target.closest("[data-del-saved]");
    if (delBtn) {
      saved = saved.filter((x) => x.id !== delBtn.dataset.delSaved);
      writeJson(KEYS.designs, saved);
      renderSaved();
    }
  });

  $("[data-design-name]").addEventListener("input", () => refreshAll(null, false));

  document.addEventListener("keydown", (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z" && document.activeElement?.tagName !== "INPUT") {
      e.preventDefault();
      if (e.shiftKey) $("[data-redo]").click(); else $("[data-undo]").click();
    } else if (e.key === "Escape") {
      closeInspector();
      $("[data-saved-sheet]")?.classList.remove("is-open");
      const s = $(".at-sheet-scrim"); if (s) s.hidden = true;
    }
  });

  /* ── Boot ──────────────────────────────────────────────────────────────── */
  engine3D = initThreeStage();
  if (!engine3D) fallback2D = initFallback2D();

  $("[data-sound-toggle]").setAttribute("aria-pressed", String(soundOn));
  renderCordSwatches();
  renderRecipes();
  renderFilters();
  renderSaved();
  initSortable();

  // Check homepage handoff -> ?recipe= -> saved draft -> default Iðunn's Orchard starter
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
    refreshAll(null, true);
    say("Your homepage strand is ready in 3D.");
  } else if (initialRecipe) {
    $("[data-design-name]").value = initialRecipe.name;
    strand = initialRecipe.sequence.filter((id) => findBead(id)).map((id) => makeNode(id, findBead(id).diameterMm));
    refreshAll(null, true);
    say(`Starting with “${initialRecipe.name}” — drag or tap beads to make it yours.`);
  } else if (draft && Array.isArray(draft.nodes) && draft.nodes.length) {
    if (draft.name) $("[data-design-name]").value = draft.name;
    if (draft.wristCm) {
      wristCm = Number(draft.wristCm);
      $$("[data-wrist]").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.wrist) === wristCm)));
    }
    if (draft.cordId) { cordId = draft.cordId; renderCordSwatches(); }
    strand = draft.nodes.filter((n) => findBead(n.id)).map((n) => makeNode(n.id, n.mm));
    refreshAll(null, true);
  } else {
    // Start with a ready-to-play 3D sample so first impression is immediately sculptural & alive
    const starter = RECIPES[0];
    if (starter) {
      $("[data-design-name]").value = starter.name;
      strand = starter.sequence.filter((id) => findBead(id)).map((id) => makeNode(id, findBead(id).diameterMm));
    }
    refreshAll(null, true);
    say("Drag beads from the library onto the silk cord, or spin the 3D strand.");
  }
})();
