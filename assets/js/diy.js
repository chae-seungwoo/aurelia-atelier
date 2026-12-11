/* Local-first bead editor with circular braided cord & one-by-one threading motion. */
(function () {
  "use strict";
  const beads = window.AURELIA_BEADS || [];
  const recipes = window.AURELIA_RECIPES || [];
  const store = window.AureliaStore;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const findBead = (id) => beads.find((bead) => bead.id === id);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const CONFIG_KEY = "aurelia.diy.pricing.v1";
  const DESIGNS_KEY = "aurelia.designs.v1";
  const HANDOFF_KEY = "aurelia.diy.handoff";
  const VIEW_SIZE = 304;
  const CENTER = VIEW_SIZE / 2;

  let uidCounter = 0;
  let items = []; // [{ uid, id }]
  let undoStack = []; // snapshots of id arrays
  let selectedIndex = null;
  let dragIndex = null;
  let saved = readSaved();
  let costs = readCosts();
  let threadTimers = [];
  let cordPulseTimer = null;

  const sequenceIds = () => items.map((item) => item.id);
  const makeItem = (id) => ({ uid: `b-${++uidCounter}`, id });

  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || "null") || fallback; } catch (_) { return fallback; }
  }
  function readSaved() { const value = readJson(DESIGNS_KEY, []); return Array.isArray(value) ? value : []; }
  function readCosts() { const value = readJson(CONFIG_KEY, {}); return value && typeof value === "object" ? value : {}; }
  function saveCosts() { try { localStorage.setItem(CONFIG_KEY, JSON.stringify(costs)); } catch (_) {} }
  function saveSaved() { try { localStorage.setItem(DESIGNS_KEY, JSON.stringify(saved.slice(0, 12))); } catch (_) {} }
  function escape(value) { return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"); }
  function num(value) { if (value === "" || value == null) return null; const parsed = Number(value); return Number.isFinite(parsed) && parsed >= 0 ? parsed : null; }
  function labelPrice(value) { return value == null ? "TODO: 待补充" : store.formatMoney(value); }
  function configFor(bead) { return costs.beads?.[bead.id] || {}; }
  function configuredPrice(bead) { return num(configFor(bead).price); }
  function configuredSize(bead) { return num(configFor(bead).size); }
  function recipeById(id) { return recipes.find((recipe) => recipe.id === id); }

  function clearThreadQueue() {
    threadTimers.forEach((timer) => window.clearTimeout(timer));
    threadTimers = [];
  }

  function pushUndoSnapshot(prevIds) {
    undoStack.push(prevIds);
    if (undoStack.length > 30) undoStack.shift();
  }

  function unitTotal() {
    if (!items.length) return null;
    const fee = num(costs.assemblyFee);
    if (fee == null) return null;
    let sum = fee;
    for (const item of items) {
      const price = configuredPrice(findBead(item.id));
      if (price == null) return null;
      sum += price;
    }
    return sum;
  }

  function beadCounts() {
    const counts = new Map();
    items.forEach((item) => counts.set(item.id, (counts.get(item.id) || 0) + 1));
    return counts;
  }

  function currentRadius(count) {
    if (count < 5) return 96;
    return Math.min(121, 78 + count * 2.15);
  }

  function slotCoordinates(index, total, radius) {
    const angle = (-90 + index * (360 / total)) * (Math.PI / 180);
    return {
      x: CENTER + Math.cos(angle) * radius,
      y: CENTER + Math.sin(angle) * radius
    };
  }

  /* ---------------------------------------------------------------------
     Circular braided silk cord + antique gold clasp SVG layer
     --------------------------------------------------------------------- */
  let cordRefs = null;
  function ensureRingStructure() {
    const ring = $("[data-ring-preview]");
    if (!ring) return null;
    if (cordRefs && ring.contains(cordRefs.svg) && ring.contains(cordRefs.beadsLayer)) {
      return cordRefs;
    }
    ring.innerHTML = `
      <svg class="diy-cord-svg" viewBox="0 0 ${VIEW_SIZE} ${VIEW_SIZE}" aria-hidden="true">
        <defs>
          <linearGradient id="diyGoldClasp" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#e5c896"/>
            <stop offset="50%" stop-color="#a98552"/>
            <stop offset="100%" stop-color="#7c5e34"/>
          </linearGradient>
        </defs>
        <circle class="diy-cord-halo" cx="${CENTER}" cy="${CENTER}" r="96"></circle>
        <circle class="diy-cord-shadow" cx="${CENTER}" cy="${CENTER + 3}" r="96"></circle>
        <circle class="diy-cord-base" cx="${CENTER}" cy="${CENTER}" r="96"></circle>
        <circle class="diy-cord-twist" cx="${CENTER}" cy="${CENTER}" r="96"></circle>
        <circle class="diy-cord-sheen" cx="${CENTER}" cy="${CENTER}" r="96"></circle>
        <circle class="diy-cord-progress" cx="${CENTER}" cy="${CENTER}" r="96" transform="rotate(-90 ${CENTER} ${CENTER})"></circle>
        <g class="diy-cord-clasp" transform="translate(${CENTER}, ${CENTER - 96})">
          <circle cx="-11" cy="0" r="2.2" fill="#8b7352" opacity="0.85"></circle>
          <circle cx="11" cy="0" r="2.2" fill="#8b7352" opacity="0.85"></circle>
          <rect x="-7.5" y="-4" width="15" height="8" rx="4" fill="url(#diyGoldClasp)" stroke="#faf6ee" stroke-width="1"></rect>
          <circle cx="0" cy="0" r="1.8" fill="#faf6ee" opacity="0.9"></circle>
        </g>
      </svg>
      <div class="diy-beads-layer" data-beads-layer></div>`;
    cordRefs = {
      ring,
      svg: $(".diy-cord-svg", ring),
      halo: $(".diy-cord-halo", ring),
      shadow: $(".diy-cord-shadow", ring),
      base: $(".diy-cord-base", ring),
      twist: $(".diy-cord-twist", ring),
      sheen: $(".diy-cord-sheen", ring),
      progress: $(".diy-cord-progress", ring),
      clasp: $(".diy-cord-clasp", ring),
      beadsLayer: $("[data-beads-layer]", ring)
    };
    return cordRefs;
  }

  function updateCordGeometry(radius, count) {
    const refs = ensureRingStructure();
    if (!refs) return;
    [refs.halo, refs.shadow, refs.base, refs.twist, refs.sheen, refs.progress].forEach((circle) => {
      circle.setAttribute("r", radius.toFixed(2));
    });
    const circumference = 2 * Math.PI * radius;
    const fillRatio = count === 0 ? 0 : Math.min(1, count / 18);
    refs.progress.style.strokeDasharray = `${circumference.toFixed(2)}`;
    refs.progress.style.strokeDashoffset = `${(circumference * (1 - fillRatio)).toFixed(2)}`;
    refs.clasp.setAttribute("transform", `translate(${CENTER}, ${(CENTER - radius).toFixed(2)})`);
  }

  function pulseCord() {
    const ring = $("[data-ring-preview]");
    if (!ring || reducedMotion.matches) return;
    ring.classList.remove("is-threading");
    void ring.offsetWidth;
    ring.classList.add("is-threading");
    window.clearTimeout(cordPulseTimer);
    cordPulseTimer = window.setTimeout(() => ring.classList.remove("is-threading"), 520);
  }

  /* ---------------------------------------------------------------------
     Single-bead fly-in & clasp drop choreography
     --------------------------------------------------------------------- */
  function animateBeadEntry(node, bead, visualSize, targetX, targetY, sourceRect) {
    if (reducedMotion.matches || !node) return;
    const refs = ensureRingStructure();
    if (!refs) return;

    const ringRect = refs.ring.getBoundingClientRect();
    if (!ringRect.width) return;

    const scale = ringRect.width / VIEW_SIZE;
    const endScreenX = ringRect.left + targetX * scale;
    const endScreenY = ringRect.top + targetY * scale;
    const claspScreenX = ringRect.left + CENTER * scale;
    const claspScreenY = ringRect.top + (CENTER - currentRadius(items.length)) * scale - 14;

    const startX = sourceRect ? sourceRect.left + sourceRect.width / 2 : claspScreenX;
    const startY = sourceRect ? sourceRect.top + sourceRect.height / 2 : claspScreenY - 26;
    const screenSize = visualSize * scale;

    const flyer = document.createElement("span");
    flyer.className = "diy-flying-bead";
    flyer.style.setProperty("--bead-color", bead.swatch);
    flyer.style.width = `${screenSize}px`;
    flyer.style.height = `${screenSize}px`;
    flyer.style.left = `${startX}px`;
    flyer.style.top = `${startY}px`;
    document.body.appendChild(flyer);

    node.style.opacity = "0";
    pulseCord();

    const duration = sourceRect ? 540 : 410;
    const midX = sourceRect ? (startX + claspScreenX) * 0.5 : claspScreenX;
    const midY = sourceRect ? Math.min(startY, claspScreenY) - 28 : claspScreenY;

    const anim = flyer.animate(
      [
        { left: `${startX}px`, top: `${startY}px`, transform: "translate(-50%, -50%) scale(0.75)", opacity: 0.92 },
        { left: `${midX}px`, top: `${midY}px`, transform: "translate(-50%, -50%) scale(1.18)", offset: 0.48, opacity: 1 },
        { left: `${endScreenX}px`, top: `${endScreenY}px`, transform: "translate(-50%, -50%) scale(1.06)", offset: 0.88, opacity: 1 },
        { left: `${endScreenX}px`, top: `${endScreenY}px`, transform: "translate(-50%, -50%) scale(1)", opacity: 1 }
      ],
      { duration, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
    );

    const finalize = () => {
      flyer.remove();
      if (!node.isConnected) return;
      node.style.opacity = "1";
      node.classList.remove("is-landing");
      void node.offsetWidth;
      node.classList.add("is-landing");
    };
    anim.onfinish = finalize;
    anim.oncancel = finalize;
  }

  function renderMaterials() {
    const mount = $("[data-materials-grid]");
    if (!mount) return;
    const material = $("[data-filter-material]").value;
    const color = $("[data-filter-color]").value;
    const meaning = $("[data-filter-meaning]").value;
    const price = $("[data-filter-price]").value;
    const filtered = beads.filter((bead) => {
      if (material !== "all" && bead.material !== material) return false;
      if (color !== "all" && bead.color !== color) return false;
      if (meaning !== "all" && bead.meaning !== meaning) return false;
      if (price === "pending" && configuredPrice(bead) != null) return false;
      if (price === "configured" && configuredPrice(bead) == null) return false;
      return true;
    });
    mount.innerHTML = filtered.length ? filtered.map((bead) => `
      <button class="diy-bead-card" type="button" data-add-bead="${bead.id}" aria-label="Add ${escape(bead.name)} to your strand">
        <span class="diy-bead-swatch" style="--bead-color:${bead.swatch}" aria-hidden="true"></span>
        <span class="diy-bead-copy"><strong>${escape(bead.name)}</strong><small>${escape(bead.material)} · ${escape(bead.color)}</small><small>${escape(bead.meaning)}</small></span>
        <span class="diy-bead-price">${labelPrice(configuredPrice(bead))}</span>
      </button>`).join("") : `<p class="diy-filter-empty">No beads match these filters.</p>`;
  }

  function renderPreview(entryMotion = null) {
    const refs = ensureRingStructure();
    if (!refs) return;
    const empty = $("[data-ring-empty]");
    empty.hidden = items.length > 0;

    const radius = currentRadius(items.length);
    updateCordGeometry(radius, items.length);

    const existingNodes = new Map();
    $$("[data-uid]", refs.beadsLayer).forEach((node) => {
      existingNodes.set(node.dataset.uid, node);
    });

    const activeUids = new Set(items.map((item) => item.uid));
    existingNodes.forEach((node, uid) => {
      if (!activeUids.has(uid) && !node.classList.contains("is-removing")) {
        node.classList.add("is-removing");
        window.setTimeout(() => node.remove(), 340);
      }
    });

    items.forEach((item, index) => {
      const bead = findBead(item.id);
      if (!bead) return;
      const pos = slotCoordinates(index, items.length, radius);
      const diameter = configuredSize(bead);
      const visualSize = diameter == null ? 30 : Math.max(18, Math.min(46, diameter * 3.4));
      let node = existingNodes.get(item.uid);
      const isNew = !node;

      if (!node) {
        node = document.createElement("button");
        node.type = "button";
        node.draggable = true;
        node.setAttribute("role", "listitem");
        node.dataset.uid = item.uid;
        refs.beadsLayer.appendChild(node);
      }

      node.className = `diy-ring-bead${selectedIndex === index ? " is-selected" : ""}`;
      node.setAttribute("aria-label", `${bead.name}, position ${index + 1}. Select to swap with another bead; drag to reorder.`);
      node.dataset.index = String(index);
      node.title = `${bead.name} · click two beads to swap`;
      node.style.setProperty("--bead-color", bead.swatch);
      node.style.width = `${((visualSize / VIEW_SIZE) * 100).toFixed(2)}%`;
      node.style.height = `${((visualSize / VIEW_SIZE) * 100).toFixed(2)}%`;
      node.style.left = `${((pos.x / VIEW_SIZE) * 100).toFixed(3)}%`;
      node.style.top = `${((pos.y / VIEW_SIZE) * 100).toFixed(3)}%`;

      if (isNew && entryMotion && entryMotion.uid === item.uid) {
        animateBeadEntry(node, bead, visualSize, pos.x, pos.y, entryMotion.sourceRect || null);
      }
    });
  }

  function estimateLength() {
    if (!items.length) return null;
    let sum = 0;
    for (const item of items) {
      const size = configuredSize(findBead(item.id));
      if (size == null) return null;
      sum += size;
    }
    return sum;
  }

  function renderSequence() {
    const list = $("[data-sequence-list]");
    if (!list) return;
    list.innerHTML = items.map((item, index) => {
      const bead = findBead(item.id);
      if (!bead) return "";
      return `<li class="diy-sequence-item${selectedIndex === index ? " is-selected" : ""}" draggable="true" data-sequence-index="${index}">
        <span class="diy-sequence-dot" style="--bead-color:${bead.swatch}" aria-hidden="true"></span>
        <span class="diy-sequence-detail"><strong>${String(index + 1).padStart(2, "0")} · ${escape(bead.name)}</strong><small>${escape(bead.material)} · ${configuredSize(bead) == null ? "Size TODO: 待补充" : `${configuredSize(bead)} mm`}</small></span>
        <button type="button" data-swap-select="${index}" aria-pressed="${selectedIndex === index}" aria-label="Select ${bead.name} to swap position">${selectedIndex === index ? "Selected" : "Select"}</button>
        <button type="button" data-move="${index}" data-direction="-1" aria-label="Move ${bead.name} earlier" ${index === 0 ? "disabled" : ""}>↑</button>
        <button type="button" data-move="${index}" data-direction="1" aria-label="Move ${bead.name} later" ${index === items.length - 1 ? "disabled" : ""}>↓</button>
        <button type="button" data-remove-index="${index}" aria-label="Remove ${bead.name}">×</button>
      </li>`;
    }).join("");
    $("[data-bead-count]").textContent = String(items.length);
    const length = estimateLength();
    $("[data-estimated-length]").textContent = length == null ? "Length: TODO: 待补充" : `Estimated length: ${length.toFixed(0)} mm`;
    const undo = $("[data-undo]");
    if (undo) undo.disabled = undoStack.length === 0;
    const replay = $("[data-replay-thread]");
    if (replay) replay.disabled = items.length === 0;
    updateFit(length);
  }

  function updateFit(length) {
    const message = $("[data-fit-message]");
    if (!items.length) { message.textContent = "Choose beads to begin. Confirmed bead sizes are needed for a length estimate."; return; }
    if (length == null) { message.textContent = "Your strand is taking shape. Add confirmed bead sizes in the panel below to compare it with your selected wrist size."; return; }
    const target = Number($("[data-wrist-size]").value) * 10;
    const difference = target - length;
    if (difference > 5) message.textContent = `About ${difference.toFixed(0)} mm shorter than the selected ${target} mm wrist measurement. You may want to add beads.`;
    else if (difference < -5) message.textContent = `About ${Math.abs(difference).toFixed(0)} mm longer than the selected ${target} mm wrist measurement. You can remove or rearrange beads.`;
    else message.textContent = `Estimated length is close to your selected ${target} mm wrist measurement. Fit preference is not included in this estimate.`;
  }

  function renderTotals() {
    const total = unitTotal();
    $("[data-diy-total]").textContent = labelPrice(total);
  }

  function render(entryMotion = null, skipMaterials = false) {
    renderPreview(entryMotion);
    renderSequence();
    if (!skipMaterials) renderMaterials();
    renderTotals();
    $("[data-preview-name]").textContent = $("[data-design-name]").value.trim() || "Your new strand";
  }

  function playSequentialThreading(targetIds, statusMessage) {
    clearThreadQueue();
    const validIds = targetIds.filter((id) => findBead(id));
    selectedIndex = null;
    items = [];
    render(null, true);

    if (!validIds.length) return;
    if (reducedMotion.matches) {
      items = validIds.map(makeItem);
      render();
      if (statusMessage) showMessage(statusMessage);
      return;
    }

    if (statusMessage) showMessage(statusMessage);
    const stepMs = Math.max(70, Math.min(115, Math.round(1100 / validIds.length)));
    validIds.forEach((id, idx) => {
      const timer = window.setTimeout(() => {
        const created = makeItem(id);
        items.push(created);
        render({ uid: created.uid, sourceRect: null }, true);
      }, idx * stepMs + 40);
      threadTimers.push(timer);
    });
  }

  function buildFilters() {
    const facets = [
      ["[data-filter-material]", [...new Set(beads.map((b) => b.material))]],
      ["[data-filter-color]", [...new Set(beads.map((b) => b.color))]],
      ["[data-filter-meaning]", [...new Set(beads.map((b) => b.meaning))]]
    ];
    facets.forEach(([selector, values]) => {
      const select = $(selector);
      const first = select.options[0].outerHTML;
      select.innerHTML = first + values.map((value) => `<option value="${escape(value)}">${escape(value)}</option>`).join("");
      select.addEventListener("change", renderMaterials);
    });
  }

  function buildRecipes() {
    const mount = $("[data-recipe-buttons]");
    mount.innerHTML = recipes.map((recipe) => `<button type="button" data-apply-recipe="${recipe.id}" title="${escape(recipe.note)}">${escape(recipe.name)}</button>`).join("");
  }

  function buildPricingForm() {
    const fee = $("[data-assembly-fee]");
    fee.value = costs.assemblyFee ?? "";
    const mount = $("[data-price-config]");
    mount.innerHTML = beads.map((bead) => {
      const item = configFor(bead);
      return `<div class="diy-config-row"><span class="diy-sequence-dot" style="--bead-color:${bead.swatch}" aria-hidden="true"></span><strong>${escape(bead.name)}</strong><label>Each <input type="number" min="0" step="0.01" inputmode="decimal" data-bead-price="${bead.id}" value="${item.price ?? ""}" placeholder="TODO"></label><label>Diameter · mm <input type="number" min="0.1" step="0.1" inputmode="decimal" data-bead-size="${bead.id}" value="${item.size ?? ""}" placeholder="TODO"></label></div>`;
    }).join("");
    const onInput = (event) => {
      const target = event.target;
      if (target.matches("[data-assembly-fee]")) costs.assemblyFee = target.value === "" ? null : num(target.value);
      if (target.matches("[data-bead-price]")) {
        const item = configFor(findBead(target.dataset.beadPrice));
        costs.beads ||= {};
        costs.beads[target.dataset.beadPrice] = { ...item, price: target.value === "" ? null : num(target.value) };
      }
      if (target.matches("[data-bead-size]")) {
        const item = configFor(findBead(target.dataset.beadSize));
        costs.beads ||= {};
        costs.beads[target.dataset.beadSize] = { ...item, size: target.value === "" ? null : num(target.value) };
      }
      saveCosts();
      renderTotals();
      if (target.matches("[data-bead-price]")) renderMaterials();
      if (target.matches("[data-bead-size]")) { renderPreview(); renderSequence(); }
    };
    mount.addEventListener("input", onInput);
    fee.addEventListener("input", onInput);
  }

  function makeDesign() {
    const counts = beadCounts();
    const lineItems = Array.from(counts.entries()).map(([id, quantity]) => ({ id, name: findBead(id).name, quantity }));
    return {
      name: $("[data-design-name]").value.trim() || "An unnamed little arrangement",
      sequence: items.map((item) => {
        const bead = findBead(item.id);
        return { id: item.id, name: bead.name, material: bead.material, color: bead.color, meaning: bead.meaning, diameterMm: configuredSize(bead), unitPrice: configuredPrice(bead), swatch: bead.swatch };
      }),
      lineItems,
      wristSizeCm: Number($("[data-wrist-size]").value),
      estimatedLengthMm: estimateLength(),
      assemblyFee: num(costs.assemblyFee),
      priceTotal: unitTotal(),
      madeToOrder: true,
      productionTime: "TODO: 待补充",
      shippingTime: "TODO: 待补充",
      image: "assets/img/hero-collection.jpg",
      savedAt: new Date().toISOString()
    };
  }

  function showMessage(message) { $("[data-diy-status]").textContent = message; }
  function saveCurrent() {
    if (!items.length) { showMessage("Add a few beads before saving your design."); return; }
    const design = makeDesign();
    const entry = { id: `saved-${Date.now()}`, ...design };
    saved.unshift(entry);
    saved = saved.slice(0, 12);
    saveSaved();
    renderSaved();
    showMessage(`“${design.name}” is saved on this device.`);
  }

  function renderSaved() {
    const mount = $("[data-saved-list]");
    const count = $("[data-saved-count]");
    if (!mount) return;
    count.textContent = String(saved.length);
    mount.innerHTML = saved.length ? saved.map((design) => `<div class="diy-saved-row"><div><strong>${escape(design.name)}</strong><small>${design.sequence.length} beads · ${labelPrice(design.priceTotal)}</small></div><button type="button" data-load-saved="${design.id}">Load</button><button type="button" data-delete-saved="${design.id}" aria-label="Remove saved design ${escape(design.name)}">×</button></div>`).join("") : `<p>No saved designs on this device yet.</p>`;
  }

  document.addEventListener("click", (event) => {
    const add = event.target.closest("[data-add-bead]");
    if (add) {
      clearThreadQueue();
      const prev = sequenceIds();
      pushUndoSnapshot(prev);
      selectedIndex = null;
      const swatch = add.querySelector(".diy-bead-swatch") || add;
      const sourceRect = swatch.getBoundingClientRect();
      const created = makeItem(add.dataset.addBead);
      items.push(created);
      render({ uid: created.uid, sourceRect }, true);
      return;
    }

    const recipeButton = event.target.closest("[data-apply-recipe]");
    if (recipeButton) {
      const recipe = recipeById(recipeButton.dataset.applyRecipe);
      if (!recipe) return;
      pushUndoSnapshot(sequenceIds());
      $("[data-design-name]").value = recipe.name;
      playSequentialThreading(recipe.sequence, `${recipe.name} is threading onto your cord, bead by bead.`);
      return;
    }

    const remove = event.target.closest("[data-remove-index]");
    if (remove) {
      clearThreadQueue();
      pushUndoSnapshot(sequenceIds());
      selectedIndex = null;
      items.splice(Number(remove.dataset.removeIndex), 1);
      render(null, true);
      return;
    }

    const move = event.target.closest("[data-move]");
    if (move) {
      clearThreadQueue();
      const index = Number(move.dataset.move), next = index + Number(move.dataset.direction);
      if (next < 0 || next >= items.length) return;
      pushUndoSnapshot(sequenceIds());
      selectedIndex = null;
      [items[index], items[next]] = [items[next], items[index]];
      render(null, true);
      return;
    }

    const select = event.target.closest("[data-swap-select]");
    if (select) {
      clearThreadQueue();
      const index = Number(select.dataset.swapSelect);
      if (selectedIndex === null) selectedIndex = index;
      else if (selectedIndex === index) selectedIndex = null;
      else {
        pushUndoSnapshot(sequenceIds());
        [items[selectedIndex], items[index]] = [items[index], items[selectedIndex]];
        selectedIndex = null;
      }
      renderPreview(); renderSequence();
      return;
    }

    if (event.target.closest("[data-undo]")) {
      clearThreadQueue();
      const prior = undoStack.pop();
      if (prior) {
        items = prior.filter((id) => findBead(id)).map(makeItem);
        selectedIndex = null;
        render(null, true);
      }
      return;
    }

    if (event.target.closest("[data-replay-thread]")) {
      if (!items.length) return;
      playSequentialThreading(sequenceIds(), "Replaying your strand, one bead at a time.");
      return;
    }

    if (event.target.closest("[data-clear]")) {
      clearThreadQueue();
      if (items.length) {
        pushUndoSnapshot(sequenceIds());
        items = [];
        selectedIndex = null;
        render(null, true);
        showMessage("The worktable is clear. Start with any bead or a recipe.");
      }
      return;
    }

    if (event.target.closest("[data-save-design]")) { saveCurrent(); return; }
    if (event.target.closest("[data-add-design]")) {
      if (!items.length) { showMessage("Add a few beads before adding your strand to the cart."); return; }
      const result = store.addDIY(makeDesign());
      showMessage(result.message);
      return;
    }

    const load = event.target.closest("[data-load-saved]");
    if (load) {
      const design = saved.find((item) => item.id === load.dataset.loadSaved);
      if (design) {
        pushUndoSnapshot(sequenceIds());
        $("[data-design-name]").value = design.name;
        const ids = design.sequence.map((item) => typeof item === "string" ? item : item.id).filter((id) => findBead(id));
        playSequentialThreading(ids, `Loaded “${design.name}”.`);
      }
      return;
    }

    const del = event.target.closest("[data-delete-saved]");
    if (del) { saved = saved.filter((item) => item.id !== del.dataset.deleteSaved); saveSaved(); renderSaved(); }
  });

  const ring = $("[data-ring-preview]");
  ring.addEventListener("click", (event) => {
    const node = event.target.closest("[data-index]");
    if (!node) return;
    clearThreadQueue();
    const index = Number(node.dataset.index);
    if (selectedIndex === null) { selectedIndex = index; renderPreview(); renderSequence(); }
    else if (selectedIndex !== index) {
      pushUndoSnapshot(sequenceIds());
      [items[selectedIndex], items[index]] = [items[index], items[selectedIndex]];
      selectedIndex = null;
      render(null, true);
    }
    else { selectedIndex = null; renderPreview(); renderSequence(); }
  });

  ring.addEventListener("dragstart", (event) => { const node = event.target.closest("[data-index]"); if (node) { dragIndex = Number(node.dataset.index); event.dataTransfer.setData("text/plain", String(dragIndex)); } });
  ring.addEventListener("dragover", (event) => { if (event.target.closest("[data-index]")) event.preventDefault(); });
  ring.addEventListener("drop", (event) => {
    const node = event.target.closest("[data-index]");
    if (!node) return;
    event.preventDefault();
    clearThreadQueue();
    const from = dragIndex, to = Number(node.dataset.index);
    if (from == null || from === to) return;
    pushUndoSnapshot(sequenceIds());
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    dragIndex = null;
    selectedIndex = null;
    render(null, true);
  });

  $("[data-sequence-list]").addEventListener("dragstart", (event) => { const row = event.target.closest("[data-sequence-index]"); if (row) { dragIndex = Number(row.dataset.sequenceIndex); event.dataTransfer.setData("text/plain", String(dragIndex)); } });
  $("[data-sequence-list]").addEventListener("dragover", (event) => { if (event.target.closest("[data-sequence-index]")) event.preventDefault(); });
  $("[data-sequence-list]").addEventListener("drop", (event) => {
    const row = event.target.closest("[data-sequence-index]");
    if (!row) return;
    event.preventDefault();
    clearThreadQueue();
    const from = dragIndex, to = Number(row.dataset.sequenceIndex);
    if (from == null || from === to) return;
    pushUndoSnapshot(sequenceIds());
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    dragIndex = null;
    selectedIndex = null;
    render(null, true);
  });

  $("[data-wrist-size]").addEventListener("change", () => updateFit(estimateLength()));
  $("[data-design-name]").addEventListener("input", () => { $("[data-preview-name]").textContent = $("[data-design-name]").value.trim() || "Your new strand"; });

  buildFilters();
  buildRecipes();
  buildPricingForm();
  renderSaved();
  render();

  // Initial recipe or homepage handoff threads onto the circular cord bead by bead
  let handoffIds = null;
  try {
    const rawHandoff = sessionStorage.getItem(HANDOFF_KEY);
    if (rawHandoff) {
      sessionStorage.removeItem(HANDOFF_KEY);
      const parsed = JSON.parse(rawHandoff);
      if (Array.isArray(parsed) && parsed.length) handoffIds = parsed;
    }
  } catch (_) {}

  const requestedRecipe = new URLSearchParams(location.search).get("recipe");
  const initialRecipe = recipeById(requestedRecipe);
  if (handoffIds) {
    $("[data-design-name]").value = "My Studio Strand";
    playSequentialThreading(handoffIds, "Your homepage strand is threading onto the studio cord.");
  } else if (initialRecipe) {
    $("[data-design-name]").value = initialRecipe.name;
    playSequentialThreading(initialRecipe.sequence, `${initialRecipe.name} is threading onto your cord, bead by bead.`);
  }
})();
