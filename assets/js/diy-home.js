/* Homepage interactive circular cord showcase — threads beads one by one around the ring. */
(function () {
  "use strict";

  const root = document.querySelector("[data-home-diy]");
  const ring = document.querySelector("[data-home-ring]");
  const paletteMount = document.querySelector("[data-home-palette]");
  const statusEl = document.querySelector("[data-home-diy-status]");
  const emptyEl = document.querySelector("[data-home-empty]");
  if (!root || !ring || !paletteMount) return;

  const beads = window.AURELIA_BEADS || [];
  const recipes = window.AURELIA_RECIPES || [];
  const findBead = (id) => beads.find((bead) => bead.id === id);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const HANDOFF_KEY = "aurelia.diy.handoff";
  const VIEW_SIZE = 304;
  const CENTER = VIEW_SIZE / 2;
  const MAX_HOME_BEADS = 16;

  let uidCounter = 0;
  let items = [];
  let timers = [];
  let pulseTimer = null;
  let hasAutoPlayed = false;

  const defaultSequence =
    recipes[0]?.sequence?.slice(0, 10) ||
    ["rose-cloud", "warm-sand", "blush-petal", "cream-day", "green-leaf", "honey-note", "apricot-dawn", "petal-light", "olive-window", "rose-cloud"];

  function clearQueue() {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
  }

  function ensureCord() {
    if (ring.querySelector(".diy-cord-svg")) return;
    ring.innerHTML = `
      <svg class="diy-cord-svg" viewBox="0 0 ${VIEW_SIZE} ${VIEW_SIZE}" aria-hidden="true">
        <defs>
          <linearGradient id="homeGoldClasp" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#e5c896"/>
            <stop offset="50%" stop-color="#a98552"/>
            <stop offset="100%" stop-color="#7c5e34"/>
          </linearGradient>
        </defs>
        <circle class="diy-cord-halo" cx="${CENTER}" cy="${CENTER}" r="98"></circle>
        <circle class="diy-cord-shadow" cx="${CENTER}" cy="${CENTER + 3}" r="98"></circle>
        <circle class="diy-cord-base" cx="${CENTER}" cy="${CENTER}" r="98"></circle>
        <circle class="diy-cord-twist" cx="${CENTER}" cy="${CENTER}" r="98"></circle>
        <circle class="diy-cord-sheen" cx="${CENTER}" cy="${CENTER}" r="98"></circle>
        <circle class="diy-cord-progress" cx="${CENTER}" cy="${CENTER}" r="98" transform="rotate(-90 ${CENTER} ${CENTER})"></circle>
        <g class="diy-cord-clasp" transform="translate(${CENTER}, ${CENTER - 98})">
          <circle cx="-11" cy="0" r="2.2" fill="#8b7352" opacity="0.85"></circle>
          <circle cx="11" cy="0" r="2.2" fill="#8b7352" opacity="0.85"></circle>
          <rect x="-7.5" y="-4" width="15" height="8" rx="4" fill="url(#homeGoldClasp)" stroke="#faf6ee" stroke-width="1"></rect>
          <circle cx="0" cy="0" r="1.8" fill="#faf6ee" opacity="0.9"></circle>
        </g>
      </svg>
      <div class="diy-beads-layer" data-home-beads></div>`;
  }

  function currentRadius(count) {
    if (count < 5) return 96;
    return Math.min(118, 80 + count * 2.1);
  }

  function pulseCord() {
    if (reducedMotion.matches) return;
    ring.classList.remove("is-threading");
    void ring.offsetWidth;
    ring.classList.add("is-threading");
    window.clearTimeout(pulseTimer);
    pulseTimer = window.setTimeout(() => ring.classList.remove("is-threading"), 500);
  }

  function updateStatus() {
    if (!statusEl) return;
    statusEl.textContent = items.length
      ? `${items.length} / ${MAX_HOME_BEADS} beads on the cord · click any bead to remove`
      : "Empty silk cord · tap a colour above to begin";
    if (emptyEl) emptyEl.hidden = items.length > 0;
  }

  function animateEntry(node, bead, targetX, targetY, sourceRect) {
    if (reducedMotion.matches || !node) return;
    const ringRect = ring.getBoundingClientRect();
    if (!ringRect.width) return;

    const scale = ringRect.width / VIEW_SIZE;
    const endX = ringRect.left + targetX * scale;
    const endY = ringRect.top + targetY * scale;
    const claspX = ringRect.left + CENTER * scale;
    const claspY = ringRect.top + (CENTER - currentRadius(items.length)) * scale - 12;

    const startX = sourceRect ? sourceRect.left + sourceRect.width / 2 : claspX;
    const startY = sourceRect ? sourceRect.top + sourceRect.height / 2 : claspY - 24;
    const pxSize = 29 * scale;

    const flyer = document.createElement("span");
    flyer.className = "diy-flying-bead";
    flyer.style.setProperty("--bead-color", bead.swatch);
    flyer.style.width = `${pxSize}px`;
    flyer.style.height = `${pxSize}px`;
    flyer.style.left = `${startX}px`;
    flyer.style.top = `${startY}px`;
    document.body.appendChild(flyer);

    node.style.opacity = "0";
    pulseCord();

    const midX = sourceRect ? (startX + claspX) * 0.5 : claspX;
    const midY = sourceRect ? Math.min(startY, claspY) - 24 : claspY;
    const anim = flyer.animate(
      [
        { left: `${startX}px`, top: `${startY}px`, transform: "translate(-50%, -50%) scale(0.75)", opacity: 0.92 },
        { left: `${midX}px`, top: `${midY}px`, transform: "translate(-50%, -50%) scale(1.16)", offset: 0.48, opacity: 1 },
        { left: `${endX}px`, top: `${endY}px`, transform: "translate(-50%, -50%) scale(1)", opacity: 1 }
      ],
      { duration: sourceRect ? 500 : 390, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
    );

    const done = () => {
      flyer.remove();
      if (!node.isConnected) return;
      node.style.opacity = "1";
      node.classList.remove("is-landing");
      void node.offsetWidth;
      node.classList.add("is-landing");
    };
    anim.onfinish = done;
    anim.oncancel = done;
  }

  function renderRing(entry = null) {
    ensureCord();
    const layer = ring.querySelector("[data-home-beads]");
    const radius = currentRadius(items.length);

    ring.querySelectorAll(".diy-cord-halo, .diy-cord-shadow, .diy-cord-base, .diy-cord-twist, .diy-cord-sheen, .diy-cord-progress").forEach((c) => {
      c.setAttribute("r", radius.toFixed(2));
    });
    const progress = ring.querySelector(".diy-cord-progress");
    const circ = 2 * Math.PI * radius;
    progress.style.strokeDasharray = `${circ.toFixed(2)}`;
    progress.style.strokeDashoffset = `${(circ * (1 - Math.min(1, items.length / MAX_HOME_BEADS))).toFixed(2)}`;
    ring.querySelector(".diy-cord-clasp").setAttribute("transform", `translate(${CENTER}, ${(CENTER - radius).toFixed(2)})`);

    const existing = new Map();
    layer.querySelectorAll("[data-uid]").forEach((el) => existing.set(el.dataset.uid, el));
    const active = new Set(items.map((item) => item.uid));
    existing.forEach((el, uid) => {
      if (!active.has(uid) && !el.classList.contains("is-removing")) {
        el.classList.add("is-removing");
        window.setTimeout(() => el.remove(), 320);
      }
    });

    items.forEach((item, index) => {
      const bead = findBead(item.id);
      if (!bead) return;
      const angle = (-90 + index * (360 / items.length)) * (Math.PI / 180);
      const x = CENTER + Math.cos(angle) * radius;
      const y = CENTER + Math.sin(angle) * radius;

      let node = existing.get(item.uid);
      const isNew = !node;
      if (!node) {
        node = document.createElement("button");
        node.type = "button";
        node.className = "diy-ring-bead";
        node.setAttribute("role", "listitem");
        node.dataset.uid = item.uid;
        layer.appendChild(node);
      }
      node.dataset.index = String(index);
      node.title = `${bead.name} · click to remove`;
      node.setAttribute("aria-label", `${bead.name}, bead ${index + 1}. Click to remove.`);
      node.style.setProperty("--bead-color", bead.swatch);
      node.style.width = "9.5%";
      node.style.height = "9.5%";
      node.style.left = `${((x / VIEW_SIZE) * 100).toFixed(3)}%`;
      node.style.top = `${((y / VIEW_SIZE) * 100).toFixed(3)}%`;

      if (isNew && entry && entry.uid === item.uid) {
        animateEntry(node, bead, x, y, entry.sourceRect || null);
      }
    });

    updateStatus();
  }

  function playOneByOne(ids) {
    clearQueue();
    const list = ids.filter((id) => findBead(id)).slice(0, MAX_HOME_BEADS);
    items = [];
    renderRing();
    if (reducedMotion.matches) {
      items = list.map((id) => ({ uid: `h-${++uidCounter}`, id }));
      renderRing();
      return;
    }
    list.forEach((id, i) => {
      const t = window.setTimeout(() => {
        const created = { uid: `h-${++uidCounter}`, id };
        items.push(created);
        renderRing({ uid: created.uid, sourceRect: null });
      }, i * 105 + 60);
      timers.push(t);
    });
  }

  const featuredPalette = [
    "rose-cloud",
    "blush-petal",
    "warm-sand",
    "green-leaf",
    "honey-note",
    "apricot-dawn",
    "rain-soft",
    "cream-day"
  ].map(findBead).filter(Boolean);

  paletteMount.innerHTML = featuredPalette.map((bead) => `
    <button class="diy-home-swatch" type="button" data-home-add="${bead.id}" style="--bead-color:${bead.swatch}" aria-label="Thread ${bead.name}" title="Thread ${bead.name}"></button>
  `).join("");

  paletteMount.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-home-add]");
    if (!btn) return;
    clearQueue();
    if (items.length >= MAX_HOME_BEADS) {
      if (statusEl) statusEl.textContent = `Studio preview holds up to ${MAX_HOME_BEADS} beads — open the full worktable for longer strands.`;
      return;
    }
    const created = { uid: `h-${++uidCounter}`, id: btn.dataset.homeAdd };
    items.push(created);
    renderRing({ uid: created.uid, sourceRect: btn.getBoundingClientRect() });
  });

  ring.addEventListener("click", (event) => {
    const node = event.target.closest("[data-index]");
    if (!node) return;
    clearQueue();
    items.splice(Number(node.dataset.index), 1);
    renderRing();
  });

  document.querySelectorAll("[data-home-replay]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = items.length ? items.map((item) => item.id) : defaultSequence;
      playOneByOne(target);
    });
  });

  document.querySelector("[data-home-clear]")?.addEventListener("click", () => {
    clearQueue();
    items = [];
    renderRing();
  });

  document.querySelector("[data-home-open-diy]")?.addEventListener("click", () => {
    if (!items.length) return;
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(items.map((item) => item.id)));
    } catch (_) {}
  });

  ensureCord();
  updateStatus();

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !hasAutoPlayed) {
          hasAutoPlayed = true;
          playOneByOne(defaultSequence);
          observer.disconnect();
        }
      });
    }, { threshold: 0.25 });
    observer.observe(root);
  } else {
    hasAutoPlayed = true;
    playOneByOne(defaultSequence);
  }
})();
