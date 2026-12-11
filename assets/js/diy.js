/* Local-first bead editor. Prices and dimensions remain blank until confirmed. */
(function () {
  "use strict";
  const beads = window.AURELIA_BEADS || [];
  const recipes = window.AURELIA_RECIPES || [];
  const store = window.AureliaStore;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const findBead = (id) => beads.find((bead) => bead.id === id);
  const CONFIG_KEY = "aurelia.diy.pricing.v1";
  const DESIGNS_KEY = "aurelia.designs.v1";
  let sequence = [];
  let undoStack = [];
  let selectedIndex = null;
  let dragIndex = null;
  let saved = readSaved();
  let costs = readCosts();
  let lastAdded = null;
  let isPlacing = false;
  const RING_SIZE = 292;
  const RING_RADIUS = 124;
  const START_ANGLE = -70;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || "null") || fallback; } catch (_) { return fallback; }
  }
  function readSaved() { const value = readJson(DESIGNS_KEY, []); return Array.isArray(value) ? value : []; }
  function readCosts() { const value = readJson(CONFIG_KEY, {}); return value && typeof value === "object" ? value : {}; }
  function saveCosts() { try { localStorage.setItem(CONFIG_KEY, JSON.stringify(costs)); } catch (_) {} }
  function saveSaved() { try { localStorage.setItem(DESIGNS_KEY, JSON.stringify(saved.slice(0, 12))); } catch (_) {} }
  function escape(value) { return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"); }
  function num(value) { if (value === "" || value == null) return null; const parsed = Number(value); return Number.isFinite(parsed) && parsed >= 0 ? parsed : null; }
  function labelPrice(value) { return value == null ? "on enquiry" : store.formatMoney(value); }
  function pushUndo() {
    undoStack.push(sequence.slice());
    if (undoStack.length > 30) undoStack.shift();
  }
  function changed() { pushUndo(); selectedIndex = null; render(); }

  function addBeadWithMotion(id, sourcePoint) {
    if (isPlacing) return;
    pushUndo();
    selectedIndex = null;
    sequence.push(id);
    lastAdded = { index: sequence.length - 1, source: sourcePoint };
    render();
  }

  function playRecipe(recipe, sourcePoint) {
    if (!recipe || isPlacing) return;
    isPlacing = true;
    $(".diy-workbench")?.classList.add("is-placing");
    pushUndo();
    sequence = [];
    selectedIndex = null;
    lastAdded = null;
    render();
    $("[data-design-name]").value = recipe.name;
    $("[data-preview-name]").textContent = recipe.name;
    showMessage(`Placing ${recipe.sequence.length} beads, one at a time…`);

    let index = 0;
    const step = () => {
      if (index >= recipe.sequence.length) {
        isPlacing = false;
        $(".diy-workbench")?.classList.remove("is-placing");
        showMessage(`${recipe.name} is on the table. Change any bead, or name your strand.`);
        return;
      }
      const id = recipe.sequence[index];
      sequence.push(id);
      const jitter = index % 3;
      const point = sourcePoint
        ? { x: sourcePoint.x + (jitter - 1) * 22, y: sourcePoint.y + (index % 2) * 14 }
        : null;
      lastAdded = { index: sequence.length - 1, source: point };
      render();
      index += 1;
      window.setTimeout(step, reduceMotion.matches ? 0 : 230);
    };

    window.setTimeout(step, reduceMotion.matches ? 0 : 160);
  }
  function configFor(bead) { return costs.beads?.[bead.id] || {}; }
  function configuredPrice(bead) { const value = configFor(bead).price; return num(value); }
  function configuredSize(bead) { const value = configFor(bead).size; return num(value); }
  function recipeById(id) { return recipes.find((recipe) => recipe.id === id); }

  function drawRope() {
    const strands = $$(".diy-rope-strand");
    if (strands.length < 2) return;
    const pathFor = (phase) => {
      let path = "";
      for (let step = 0; step <= 360; step += 2) {
        const angle = (step * Math.PI) / 180;
        const radius = RING_RADIUS + Math.sin(angle * 18 + phase) * 3.2;
        const x = 146 + Math.cos(angle) * radius;
        const y = 146 + Math.sin(angle) * radius;
        path += `${step === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
      }
      return `${path}Z`;
    };

    strands[0].setAttribute("d", pathFor(0));
    strands[1].setAttribute("d", pathFor(Math.PI));

    if (reduceMotion.matches) return;
    strands.forEach((strand, index) => {
      const length = strand.getTotalLength();
      strand.style.strokeDasharray = `${length}`;
      strand.style.strokeDashoffset = `${length}`;
      const draw = strand.animate(
        [{ strokeDashoffset: length }, { strokeDashoffset: 0 }],
        { duration: 1500, delay: index * 160, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" }
      );
      draw.onfinish = () => {
        strand.style.strokeDasharray = "";
        strand.style.strokeDashoffset = "";
      };
    });
  }

  function unitTotal() {
    if (!sequence.length) return null;
    const fee = num(costs.assemblyFee);
    if (fee == null) return null;
    let sum = fee;
    for (const id of sequence) {
      const price = configuredPrice(findBead(id));
      if (price == null) return null;
      sum += price;
    }
    return sum;
  }

  function beadCounts() {
    const counts = new Map();
    sequence.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
    return counts;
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

  function pointFrom(element) {
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  function sendBeadToRing(node, sourcePoint, ring) {
    if (!node || reduceMotion.matches) {
      node?.classList.remove("is-arriving");
      return;
    }

    const target = node.getBoundingClientRect();
    if (!target.width) {
      node.classList.remove("is-arriving");
      return;
    }

    const targetX = target.left + target.width / 2;
    const targetY = target.top + target.height / 2;
    const from = sourcePoint || { x: targetX, y: targetY };
    const offsetX = from.x - targetX;
    const offsetY = from.y - targetY;
    const bead = document.createElement("span");
    bead.className = "diy-flying-bead";
    bead.setAttribute("aria-hidden", "true");
    bead.style.left = `${targetX}px`;
    bead.style.top = `${targetY}px`;
    bead.style.width = `${target.width}px`;
    bead.style.height = `${target.height}px`;
    bead.style.setProperty("--bead-color", node.style.getPropertyValue("--bead-color") || "#c98e8a");
    bead.style.transform = `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px) scale(0.5)`;
    document.body.appendChild(bead);

    const reveal = () => {
      bead.remove();
      node.classList.remove("is-arriving");
      node.classList.add("is-settled");
      window.setTimeout(() => node.classList.remove("is-settled"), 520);
      ring.classList.add("is-receiving");
      window.setTimeout(() => ring.classList.remove("is-receiving"), 700);
    };

    if (typeof bead.animate !== "function") {
      reveal();
      return;
    }

    const flight = bead.animate(
      [
        {
          transform: `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px) scale(0.5)`,
          opacity: 0.2,
          offset: 0
        },
        {
          transform: `translate(-50%, -50%) translate(${offsetX * 0.1}px, ${offsetY * 0.1 - 34}px) scale(1.03)`,
          opacity: 1,
          offset: 0.48
        },
        {
          transform: `translate(-50%, -50%) translate(${offsetX * 0.22}px, ${offsetY * 0.22}px) scale(1.08)`,
          opacity: 1,
          offset: 0.7
        },
        {
          transform: "translate(-50%, -50%) translate(0px, 0px) scale(1)",
          opacity: 1,
          offset: 1
        }
      ],
      {
        duration: 620,
        easing: "cubic-bezier(.2,.85,.25,1)",
        fill: "forwards"
      }
    );
    flight.onfinish = reveal;
    flight.oncancel = reveal;
  }

  function renderPreview() {
    const ring = $("[data-ring-preview]");
    if (!ring) return;
    const layer = $("[data-bead-layer]", ring);
    if (!layer) return;
    const empty = $("[data-ring-empty]");
    empty.hidden = sequence.length > 0;

    const previousRects = new Map();
    if (!reduceMotion.matches) {
      $$("[data-index]", layer).forEach((node) => {
        previousRects.set(node.dataset.index, node.getBoundingClientRect());
      });
    }

    layer.innerHTML = "";
    const arrival = lastAdded;
    const total = Math.max(sequence.length, 1);

    sequence.forEach((id, index) => {
      const bead = findBead(id);
      if (!bead) return;
      const angle = ((START_ANGLE + index * 360 / total) * Math.PI) / 180;
      const diameter = configuredSize(bead);
      const visualSize = diameter == null ? 30 : Math.max(18, Math.min(46, diameter * 3.4));
      const node = document.createElement("button");
      node.className = `diy-ring-bead${selectedIndex === index ? " is-selected" : ""}`;
      node.type = "button";
      node.draggable = true;
      node.setAttribute("role", "listitem");
      node.setAttribute("aria-label", `${bead.name}, position ${index + 1}. Select to swap with another bead; drag to reorder.`);
      node.dataset.index = String(index);
      node.title = `${bead.name} · click two beads to swap`;
      node.style.setProperty("--bead-color", bead.swatch);
      node.style.width = `${visualSize}px`;
      node.style.height = `${visualSize}px`;
      node.style.left = `${RING_SIZE / 2 + Math.cos(angle) * RING_RADIUS}px`;
      node.style.top = `${RING_SIZE / 2 + Math.sin(angle) * RING_RADIUS}px`;
      layer.appendChild(node);
    });

    if (!reduceMotion.matches) {
      $$("[data-index]", layer).forEach((node) => {
        const index = Number(node.dataset.index);
        if (arrival && arrival.index === index) {
          node.classList.add("is-arriving");
          return;
        }
        const previous = previousRects.get(String(index));
        if (!previous) return;
        const next = node.getBoundingClientRect();
        const dx = previous.left - next.left;
        const dy = previous.top - next.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        node.animate(
          [
            { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px)` },
            { transform: "translate(-50%, -50%) translate(0px, 0px)" }
          ],
          { duration: 520, easing: "cubic-bezier(.22,1,.36,1)" }
        );
      });

      if (arrival) {
        const arrivingNode = layer.querySelector(`[data-index="${arrival.index}"]`);
        if (arrivingNode) {
          window.requestAnimationFrame(() => {
            sendBeadToRing(arrivingNode, arrival.source, ring);
          });
          lastAdded = null;
        } else {
          lastAdded = null;
        }
      }
    } else {
      lastAdded = null;
    }
  }

  function estimateLength() {
    if (!sequence.length) return null;
    let sum = 0;
    for (const id of sequence) {
      const size = configuredSize(findBead(id));
      if (size == null) return null;
      sum += size;
    }
    return sum;
  }

  function renderSequence() {
    const list = $("[data-sequence-list]");
    if (!list) return;
    list.innerHTML = sequence.map((id, index) => {
      const bead = findBead(id);
      if (!bead) return "";
      return `<li class="diy-sequence-item${selectedIndex === index ? " is-selected" : ""}" draggable="true" data-sequence-index="${index}">
        <span class="diy-sequence-dot" style="--bead-color:${bead.swatch}" aria-hidden="true"></span>
        <span class="diy-sequence-detail"><strong>${String(index + 1).padStart(2, "0")} · ${escape(bead.name)}</strong><small>${escape(bead.material)} · ${configuredSize(bead) == null ? "Size on enquiry" : `${configuredSize(bead)} mm`}</small></span>
        <button type="button" data-swap-select="${index}" aria-pressed="${selectedIndex === index}" aria-label="Select ${bead.name} to swap position">${selectedIndex === index ? "Selected" : "Select"}</button>
        <button type="button" data-move="${index}" data-direction="-1" aria-label="Move ${bead.name} earlier" ${index === 0 ? "disabled" : ""}>↑</button>
        <button type="button" data-move="${index}" data-direction="1" aria-label="Move ${bead.name} later" ${index === sequence.length - 1 ? "disabled" : ""}>↓</button>
        <button type="button" data-remove-index="${index}" aria-label="Remove ${bead.name}">×</button>
      </li>`;
    }).join("");
    $("[data-bead-count]").textContent = String(sequence.length);
    const length = estimateLength();
    $("[data-estimated-length]").textContent = length == null ? "Length: confirmed on enquiry" : `Estimated length: ${length.toFixed(0)} mm`;
    const undo = $("[data-undo]");
    undo.disabled = undoStack.length === 0;
    updateFit(length);
  }

  function updateFit(length) {
    const message = $("[data-fit-message]");
    if (!sequence.length) { message.textContent = "Choose beads to begin. Confirmed bead sizes are needed for a length estimate."; return; }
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

  function render() {
    renderPreview();
    renderSequence();
    renderMaterials();
    renderTotals();
    $("[data-preview-name]").textContent = $("[data-design-name]").value.trim() || "Your new strand";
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
      return `<div class="diy-config-row"><span class="diy-sequence-dot" style="--bead-color:${bead.swatch}" aria-hidden="true"></span><strong>${escape(bead.name)}</strong><label>Each <input type="number" min="0" step="0.01" inputmode="decimal" data-bead-price="${bead.id}" value="${item.price ?? ""}" placeholder="—"></label><label>Diameter · mm <input type="number" min="0.1" step="0.1" inputmode="decimal" data-bead-size="${bead.id}" value="${item.size ?? ""}" placeholder="—"></label></div>`;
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
      sequence: sequence.map((id) => {
        const bead = findBead(id);
        return { id, name: bead.name, material: bead.material, color: bead.color, meaning: bead.meaning, diameterMm: configuredSize(bead), unitPrice: configuredPrice(bead), swatch: bead.swatch };
      }),
      lineItems,
      wristSizeCm: Number($("[data-wrist-size]").value),
      estimatedLengthMm: estimateLength(),
      assemblyFee: num(costs.assemblyFee),
      priceTotal: unitTotal(),
      madeToOrder: true,
      productionTime: "on enquiry",
      shippingTime: "on enquiry",
      image: "assets/img/hero-collection.jpg",
      savedAt: new Date().toISOString()
    };
  }

  function showMessage(message) { $("[data-diy-status]").textContent = message; }
  function saveCurrent() {
    if (!sequence.length) { showMessage("Add a few beads before saving your design."); return; }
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
    if (isPlacing) return;
    const add = event.target.closest("[data-add-bead]");
    if (add) {
      const source = pointFrom(add.querySelector(".diy-bead-swatch") || add);
      addBeadWithMotion(add.dataset.addBead, source);
      return;
    }
    const recipeButton = event.target.closest("[data-apply-recipe]");
    if (recipeButton) {
      const recipe = recipeById(recipeButton.dataset.applyRecipe);
      if (!recipe) return;
      playRecipe(recipe, pointFrom(recipeButton));
      return;
    }
    const remove = event.target.closest("[data-remove-index]");
    if (remove) { sequence.splice(Number(remove.dataset.removeIndex), 1); changed(); return; }
    const move = event.target.closest("[data-move]");
    if (move) {
      const index = Number(move.dataset.move), next = index + Number(move.dataset.direction);
      if (next < 0 || next >= sequence.length) return;
      [sequence[index], sequence[next]] = [sequence[next], sequence[index]];
      changed(); return;
    }
    const select = event.target.closest("[data-swap-select]");
    if (select) {
      const index = Number(select.dataset.swapSelect);
      if (selectedIndex === null) selectedIndex = index;
      else if (selectedIndex === index) selectedIndex = null;
      else { [sequence[selectedIndex], sequence[index]] = [sequence[index], sequence[selectedIndex]]; changed(); return; }
      renderPreview(); renderSequence(); return;
    }
    if (event.target.closest("[data-undo]")) {
      const prior = undoStack.pop();
      if (prior) { sequence = prior; selectedIndex = null; render(); }
      return;
    }
    if (event.target.closest("[data-clear]")) {
      if (sequence.length) { sequence = []; changed(); showMessage("The worktable is clear. Start with any bead or a recipe."); }
      return;
    }
    if (event.target.closest("[data-save-design]")) { saveCurrent(); return; }
    if (event.target.closest("[data-add-design]")) {
      if (!sequence.length) { showMessage("Add a few beads before adding your strand to the cart."); return; }
      const result = store.addDIY(makeDesign());
      showMessage(result.message);
      return;
    }
    const load = event.target.closest("[data-load-saved]");
    if (load) {
      const design = saved.find((item) => item.id === load.dataset.loadSaved);
      if (design) {
        const ids = design.sequence.map((item) => typeof item === "string" ? item : item.id).filter((id) => findBead(id));
        playRecipe({ name: design.name, sequence: ids }, pointFrom(load));
        showMessage(`Loading “${design.name}” bead by bead…`);
      }
      return;
    }
    const del = event.target.closest("[data-delete-saved]");
    if (del) { saved = saved.filter((item) => item.id !== del.dataset.deleteSaved); saveSaved(); renderSaved(); }
  });

  $("[data-ring-preview]").addEventListener("click", (event) => {
    const node = event.target.closest("[data-index]");
    if (!node) return;
    const index = Number(node.dataset.index);
    if (selectedIndex === null) { selectedIndex = index; renderPreview(); renderSequence(); }
    else if (selectedIndex !== index) { [sequence[selectedIndex], sequence[index]] = [sequence[index], sequence[selectedIndex]]; changed(); }
    else { selectedIndex = null; renderPreview(); renderSequence(); }
  });
  const ring = $("[data-ring-preview]");
  ring.addEventListener("dragstart", (event) => { const node = event.target.closest("[data-index]"); if (node) { dragIndex = Number(node.dataset.index); event.dataTransfer.setData("text/plain", String(dragIndex)); } });
  ring.addEventListener("dragover", (event) => { if (event.target.closest("[data-index]")) event.preventDefault(); });
  ring.addEventListener("drop", (event) => {
    const node = event.target.closest("[data-index]");
    if (!node) return;
    event.preventDefault();
    const from = dragIndex, to = Number(node.dataset.index);
    if (from == null || from === to) return;
    const [item] = sequence.splice(from, 1); sequence.splice(to, 0, item); dragIndex = null; changed();
  });
  $("[data-sequence-list]").addEventListener("dragstart", (event) => { const row = event.target.closest("[data-sequence-index]"); if (row) { dragIndex = Number(row.dataset.sequenceIndex); event.dataTransfer.setData("text/plain", String(dragIndex)); } });
  $("[data-sequence-list]").addEventListener("dragover", (event) => { if (event.target.closest("[data-sequence-index]")) event.preventDefault(); });
  $("[data-sequence-list]").addEventListener("drop", (event) => {
    const row = event.target.closest("[data-sequence-index]");
    if (!row) return;
    event.preventDefault();
    const from = dragIndex, to = Number(row.dataset.sequenceIndex);
    if (from == null || from === to) return;
    const [item] = sequence.splice(from, 1); sequence.splice(to, 0, item); dragIndex = null; changed();
  });
  $("[data-wrist-size]").addEventListener("change", () => updateFit(estimateLength()));
  $("[data-design-name]").addEventListener("input", () => { $("[data-preview-name]").textContent = $("[data-design-name]").value.trim() || "Your new strand"; });

  buildFilters();
  buildRecipes();
  buildPricingForm();
  drawRope();
  const requestedRecipe = new URLSearchParams(location.search).get("recipe");
  const initialRecipe = recipeById(requestedRecipe);
  renderSaved();
  render();
  if (initialRecipe) {
    window.setTimeout(() => {
      const stage = $(".diy-preview-wrap");
      const rect = stage?.getBoundingClientRect();
      const source = rect ? { x: rect.left + rect.width / 2, y: rect.bottom - 28 } : null;
      playRecipe(initialRecipe, source);
    }, 380);
  }
})();
