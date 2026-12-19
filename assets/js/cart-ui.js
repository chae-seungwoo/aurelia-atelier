/* Aurelia Atelier — cart rendering.
   All cart UI is driven by AureliaStore so the header, drawer, cart page and
   checkout summary can never drift apart. */
(function () {
  "use strict";

  const store = window.AureliaStore;
  if (!store) return;

  const $ = (selector, ctx = document) => ctx.querySelector(selector);
  const $$ = (selector, ctx = document) => Array.from(ctx.querySelectorAll(selector));
  const config = window.AURELIA_CONFIG || {};
  const money = store.formatMoney;

  const escape = (value) =>
    String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");

  const productHref = (product) => product.isDIY ? "diy.html" : `product.html?id=${encodeURIComponent(product.id)}`;
  const beadQuantities = (design) => {
    if (Array.isArray(design.lineItems) && design.lineItems.length) return design.lineItems;
    const counts = new Map();
    (design.sequence || []).forEach((bead) => {
      const name = typeof bead === "string" ? bead : bead.name;
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, quantity]) => ({ name, quantity }));
  };

  const priceLabel = (product) => {
    if (product.price === null || product.price === undefined) return "Price on request";
    return money(product.price);
  };

  const itemMarkup = (line, compact) => {
    const product = line.product;
    const max =
      product.stock === null || product.stock === undefined
        ? Math.max(1, Number(config.cartPreviewMax) || 10)
        : Number(product.stock) > 0
          ? Number(product.stock)
          : 1;
    const total = line.lineTotal === null ? "Price on request" : money(line.lineTotal);
    const diy = line.diyDesign;
    const diyLen = diy && diy.estimatedLengthMm ? `≈ ${(diy.estimatedLengthMm / 10).toFixed(1)} cm` : (diy ? `≈ ${diy.wristSizeCm || 16} cm` : "");
    const diyDetails = diy ? `
      <div class="cart-line-diy">
        <strong>Beads in your strand · exact order</strong>
        <ol>${diy.sequence.map((bead) => `<li>${escape(bead.name)} · ${escape(bead.material || "Studio bead")}${bead.diameterMm ? ` · ${bead.diameterMm} mm` : ""}</li>`).join("")}</ol>
        <p><strong>Quantity by bead</strong> ${beadQuantities(diy).map((bead) => `${escape(bead.name)} × ${bead.quantity}`).join(" · ")}</p>
        <span>Wrist ${escape(diy.wristSizeCm)} cm · length ${diyLen} · handcrafted to order</span>
      </div>` : "";

    return `
      <article class="cart-line${compact ? " cart-line--compact" : ""}">
        <a class="cart-line-image" href="${productHref(product)}" aria-label="View ${escape(product.name)}">
          <img src="${product.image}" alt="${escape(product.alt || product.name)}" width="160" height="160">
        </a>
        <div class="cart-line-main">
          <a class="cart-line-name" href="${productHref(product)}">${escape(product.name)}</a>
          <p class="cart-line-meta">${escape(product.category)} · ${priceLabel(product)}</p>
          ${diyDetails}
          <div class="cart-line-controls">
            <div class="qty qty--small" aria-label="Quantity">
              <button type="button" data-cart-action="dec" data-id="${product.id}" aria-label="Decrease quantity">−</button>
              <output>${line.qty}</output>
              <button type="button" data-cart-action="inc" data-id="${product.id}" aria-label="Increase quantity" ${line.qty >= max ? "disabled" : ""}>+</button>
            </div>
            <button class="cart-remove" type="button" data-cart-action="remove" data-id="${product.id}">Remove</button>
          </div>
        </div>
        <p class="cart-line-total">${total}</p>
      </article>`;
  };

  const emptyMarkup = (compact) => `
    <div class="cart-empty${compact ? " cart-empty--compact" : ""}">
      <svg class="icon" aria-hidden="true"><use href="#i-bag"/></svg>
      <h3>Your edit is empty.</h3>
      <p>Every piece is made once. Start with the first edit.</p>
      <a class="btn btn--outline" href="shop.html">Continue shopping <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>
    </div>`;

  const pricingNote = () => {
    if (!config.pricesConfirmed) {
      return "Each piece is crafted to order. Submit your edit for private pricing and studio dispatch.";
    }
    return config.shipping?.note || "Shipping is confirmed at checkout.";
  };

  const updateCounts = (snapshot) => {
    $$("[data-cart-count]").forEach((el) => {
      el.textContent = String(snapshot.count);
    });
    $$("[data-cart-title-count]").forEach((el) => {
      el.textContent = `(${snapshot.count})`;
    });
  };

  const renderDrawer = (snapshot) => {
    const body = $("[data-cart-body]");
    if (!body) return;

    const drawer = body.closest("[data-cart-drawer]");
    const clearButton = drawer?.querySelector("[data-cart-clear]");
    if (clearButton) clearButton.hidden = !snapshot.items.length;

    const checkout = $("[data-cart-checkout]");
    const note = $("[data-cart-note]");
    const subtotal = $("[data-cart-subtotal]");

    if (!snapshot.items.length) {
      body.classList.remove("has-item");
      body.innerHTML = emptyMarkup(true);
      if (subtotal) subtotal.textContent = "Price on request";
      if (checkout) {
        checkout.classList.add("is-disabled");
        checkout.setAttribute("aria-disabled", "true");
        checkout.setAttribute("tabindex", "-1");
      }
      if (note) note.textContent = pricingNote();
      return;
    }

    body.innerHTML = snapshot.items.map((line) => itemMarkup(line, false)).join("");
    body.classList.add("has-item");

    if (subtotal) subtotal.textContent = snapshot.subtotal === null ? "Price on request" : money(snapshot.subtotal);
    if (checkout) {
      checkout.classList.remove("is-disabled");
      checkout.removeAttribute("aria-disabled");
      checkout.removeAttribute("tabindex");
    }
    if (note) note.textContent = pricingNote();
  };

  const renderCartPage = (snapshot) => {
    const mount = $("[data-cart-page]");
    if (!mount) return;

    if (!snapshot.items.length) {
      mount.innerHTML = emptyMarkup(false);
      return;
    }

    mount.innerHTML = `
      <div class="cart-page-grid">
        <div class="cart-page-lines">
          ${snapshot.items.map((line) => itemMarkup(line, true)).join("")}
        </div>
        <aside class="cart-summary">
          <p class="eyebrow">Your edit</p>
          <h2>${snapshot.count} ${snapshot.count === 1 ? "piece" : "pieces"}</h2>
          <div class="summary-row"><span>Subtotal</span><span>${snapshot.subtotal === null ? "Price on request" : money(snapshot.subtotal)}</span></div>
          <div class="summary-row"><span>Shipping</span><span>Confirmed on inquiry</span></div>
          <div class="summary-row summary-row--total"><span>Total</span><span>${snapshot.subtotal === null ? "Price on request" : money(snapshot.subtotal)}</span></div>
          <a class="btn summary-checkout" href="checkout.html">Checkout <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>
          <p class="summary-note">${pricingNote()}</p>
          <button class="cart-clear" type="button" data-cart-clear>Clear edit</button>
          <a class="summary-continue" href="shop.html">Continue shopping</a>
        </aside>
      </div>`;
  };

  const renderCheckoutSummary = (snapshot) => {
    const mount = $("[data-checkout-summary]");
    if (!mount) return;

    const form = $("[data-checkout-form]");
    if (form) form.hidden = !snapshot.items.length;

    if (!snapshot.items.length) {
      mount.innerHTML = emptyMarkup(false);
      const submit = $("[data-place-order]");
      if (submit) submit.disabled = true;
      return;
    }

    mount.innerHTML = `
      <p class="eyebrow">Order review</p>
      <h2>${snapshot.count} ${snapshot.count === 1 ? "piece" : "pieces"}</h2>
      <div class="checkout-lines">
        ${snapshot.items
          .map(
            (line) => `
          <div class="checkout-line">
            <div class="checkout-line-image">
              <img src="${line.product.image}" alt="${escape(line.product.alt || line.product.name)}" width="120" height="120">
              <span>${line.qty}</span>
            </div>
            <div>
              <p>${escape(line.product.name)}</p>
              <small>${line.lineTotal === null ? "Price on request" : money(line.lineTotal)}</small>
              ${line.diyDesign ? `<div class="cart-line-diy"><strong>Beads in order</strong><ol>${line.diyDesign.sequence.map((bead) => `<li>${escape(bead.name)} · ${escape(bead.material || "Studio bead")}</li>`).join("")}</ol><p><strong>Quantity by bead</strong> ${beadQuantities(line.diyDesign).map((bead) => `${escape(bead.name)} × ${bead.quantity}`).join(" · ")}</p><span>Wrist ${escape(line.diyDesign.wristSizeCm)} cm · length ${line.diyDesign.estimatedLengthMm ? `≈ ${(line.diyDesign.estimatedLengthMm / 10).toFixed(1)} cm` : `≈ ${line.diyDesign.wristSizeCm || 16} cm`} · handcrafted to order</span></div>` : ""}
            </div>
          </div>`
          )
          .join("")}
      </div>
      <div class="summary-row"><span>Subtotal</span><span>${snapshot.subtotal === null ? "Price on request" : money(snapshot.subtotal)}</span></div>
      <div class="summary-row"><span>Shipping</span><span>Confirmed on inquiry</span></div>
      <div class="summary-row summary-row--total"><span>Total</span><span>${snapshot.subtotal === null ? "Price on request" : money(snapshot.subtotal)}</span></div>
      <p class="summary-note">${pricingNote()}</p>`;
  };

  const apply = (snapshot = store.getSnapshot()) => {
    updateCounts(snapshot);
    renderDrawer(snapshot);
    renderCartPage(snapshot);
    renderCheckoutSummary(snapshot);
  };

  window.addEventListener("cart:updated", (event) => apply(event.detail));

  document.addEventListener("click", (event) => {
    const action = event.target.closest("[data-cart-action]");
    if (!action) return;

    const id = action.dataset.id;
    const line = store.getItems().find((item) => item.id === id);
    if (!line) return;

    if (action.dataset.cartAction === "inc") {
      const result = store.setQty(id, line.qty + 1);
      if (!result.ok) window.dispatchEvent(new CustomEvent("ui:toast", { detail: result.message }));
    }
    if (action.dataset.cartAction === "dec") {
      store.setQty(id, line.qty - 1);
    }
    if (action.dataset.cartAction === "remove") {
      const result = store.remove(id);
      window.dispatchEvent(new CustomEvent("ui:toast", { detail: result.message }));
    }
  });

  /* Prevent empty checkout links from navigating to a dead end. */
  document.addEventListener("click", (event) => {
    const clear = event.target.closest("[data-cart-clear]");
    if (!clear) return;
    if (store.count() === 0) return;
    if (!window.confirm("Remove all pieces from your edit?")) return;
    store.clear();
    window.dispatchEvent(new CustomEvent("ui:toast", { detail: "Your edit has been cleared." }));
  });

  document.addEventListener("click", (event) => {
    const link = event.target.closest("[data-cart-checkout]");
    if (link && link.classList.contains("is-disabled")) event.preventDefault();
  });

  apply();
})();

