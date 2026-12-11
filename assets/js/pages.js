/* Aurelia Atelier — data-driven cards, themes and individual story pages. */
(function () {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const store = window.AureliaStore;
  const config = window.AURELIA_CONFIG || {};
  const products = () => (window.AURELIA_PRODUCTS || []).filter((item) => item.published).sort((a, b) => a.sortOrder - b.sortOrder);
  const escape = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const money = (value) => store ? store.formatMoney(value) : "On enquiry";
  const href = (product) => `product.html?id=${encodeURIComponent(product.id)}`;
  const priceLabel = (product) => product.price == null ? "Price on enquiry" : money(product.price);
  const card = (product) => `
    <article class="product signature-card">
      <a class="product-media" href="${href(product)}" aria-label="Read the story of ${escape(product.name)}">
        <img src="${product.image}" alt="${escape(product.alt || product.name)}" width="480" height="480" loading="lazy">
        <span class="badge">${escape(product.badge)}</span><span class="quick">Read its story <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></span>
      </a>
      <div class="product-info"><div><h3><a href="${href(product)}">${escape(product.name)}</a></h3><p class="product-material">${escape(product.promise)}</p></div><p class="price">${priceLabel(product)}</p></div>
      <div class="product-meta"><span>${escape(product.forMoment.split(",")[0])}</span><span>Signature story</span></div>
    </article>`;
  const essentialCard = (item) => `
    <article class="essential-card"><img src="${item.image}" alt="${escape(item.alt)}" width="440" height="440" loading="lazy"><div><p class="eyebrow">Essentials · palette study</p><h3>${escape(item.name)}</h3><p>${escape(item.line)}</p><p class="essential-tbc">Price &amp; availability: on enquiry</p><a class="link" href="diy.html">Try this palette in DIY <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></div></article>`;
  const themeCard = (theme) => `<a class="theme-card" href="shop.html?theme=${encodeURIComponent(theme.id)}"><span class="theme-index">A small ritual</span><h3>${escape(theme.name)}</h3><p>${escape(theme.note)}</p><span class="theme-link">Explore the palette →</span></a>`;
  const customCard = `
    <article class="product product--custom">
      <div class="custom-card">
        <div>
          <svg class="icon" aria-hidden="true"><use href="#i-star"/></svg>
          <p class="custom-eyebrow">Made to order</p>
          <h3>The Custom Strand</h3>
          <p>Choose a palette, a length and a feeling. We will compose a single strand around you.</p>
        </div>
        <a class="custom-link" href="diy.html">
          Design your strand
          <svg class="icon" aria-hidden="true"><use href="#i-arrow-up-right"/></svg>
        </a>
      </div>
    </article>`;

  function renderHome() {
    const featured = $("[data-featured-products]");
    if (featured) featured.innerHTML = products().map(card).join("") + (featured.classList.contains("product-grid--custom") ? customCard : "");
    const themes = $("[data-theme-grid]");
    if (themes) themes.innerHTML = (window.AURELIA_THEMES || []).map(themeCard).join("");
    const essentials = $("[data-essentials-grid]");
    if (essentials) essentials.innerHTML = (window.AURELIA_ESSENTIALS || []).map(essentialCard).join("");
    const coming = $("[data-coming-grid]");
    if (coming) coming.innerHTML = (window.AURELIA_COMING_SOON || []).map((item, i) => `<article class="coming-card"><span>In the Atelier · 0${i + 1}</span><h3>${escape(item.name)}</h3><p>${escape(item.story)}</p></article>`).join("");
  }

  function renderShop() {
    const grid = $("[data-shop-grid]");
    if (!grid) return;
    const params = new URLSearchParams(location.search);
    const themeId = params.get("theme");
    const view = params.get("view");
    const category = params.get("category");
    const query = (params.get("q") || "").trim().toLowerCase();
    let list = products();
    let heading = "Pieces for the moments in between";
    let copy = "Three Signature stories, a few everyday palette studies, and room to make something of your own.";
    if (view === "coming") {
      list = [];
      heading = "In the Atelier";
      copy = "A few ideas on the studio table. Their details will come when they are ready.";
    } else if (view === "essentials") {
      list = [];
      heading = "Essentials · daily palette studies";
      copy = "Short, simple colour companions for everyday wear and layering. These are design studies; price, material and availability are being finalised.";
    } else if (view === "new") {
      heading = "New in the studio";
      copy = "The first edit, gathered around feeling and small rituals.";
    } else if (themeId) {
      const theme = (window.AURELIA_THEMES || []).find((item) => item.id === themeId);
      if (theme) {
        list = products().filter((product) => theme.productIds.includes(product.id));
        heading = theme.name;
        copy = theme.note;
        const recipe = (window.AURELIA_RECIPES || []).find((item) => item.id === theme.recipeId);
        const mount = $("[data-theme-recipe]");
        if (mount && recipe) mount.innerHTML = `<p class="eyebrow">Make it your own</p><h2>${escape(recipe.name)}</h2><p>${escape(recipe.note)}</p><a class="btn btn--outline" href="diy.html?recipe=${encodeURIComponent(recipe.id)}">Open this DIY recipe <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>`;
      }
    } else if (category) {
      list = category === "necklaces" ? list : [];
      heading = category === "necklaces" ? "Signature necklaces" : "A future studio direction";
      copy = category === "necklaces" ? "Stories told in colour, shape and the small details we choose to keep." : "This category is in the Atelier. No pieces or launch dates have been confirmed.";
    }
    if (query) {
      list = list.filter((p) => `${p.name} ${p.originalName} ${p.promise} ${p.story} ${p.materials}`.toLowerCase().includes(query));
      heading = `A search for “${params.get("q")}”`;
      copy = list.length ? "Stories from the studio that match your words." : "No Signature stories match this search yet.";
    }
    const headingEl = $("[data-shop-heading]"), copyEl = $("[data-shop-copy]"), countEl = $("[data-shop-count]");
    if (headingEl) headingEl.textContent = heading;
    if (copyEl) copyEl.textContent = copy;
    if (countEl) countEl.textContent = view === "essentials" ? `${window.AURELIA_ESSENTIALS.length} palette studies · not inventory` : view === "coming" ? `${window.AURELIA_COMING_SOON.length} notes from the Atelier` : `${list.length} Signature ${list.length === 1 ? "story" : "stories"}`;
    grid.innerHTML = list.map(card).join("");
    const essentials = $("[data-shop-essentials]");
    if (essentials) essentials.innerHTML = (window.AURELIA_ESSENTIALS || []).map(essentialCard).join("");
    const coming = $("[data-shop-coming]");
    if (coming) coming.innerHTML = (window.AURELIA_COMING_SOON || []).map((item) => `<article class="coming-card"><span>In the Atelier</span><h3>${escape(item.name)}</h3><p>${escape(item.story)}</p></article>`).join("");
    const showEssentials = view === "essentials";
    const showComing = view === "coming";
    const essentialsSection = $("#shop-essentials");
    const comingSection = $("#shop-coming");
    if (essentialsSection) essentialsSection.hidden = !(showEssentials || (!view && !themeId && !category && !query));
    if (comingSection) comingSection.hidden = !(showComing || (!view && !themeId && !category && !query));
    grid.closest(".shop-body").hidden = showEssentials || showComing;
    const recipe = $("[data-theme-recipe]");
    if (recipe && !themeId) recipe.innerHTML = "";
    const filters = $$("[data-shop-filter]");
    filters.forEach((link) => {
      const value = link.dataset.filterValue;
      const active = value === (themeId || view || category || "all");
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
  }

  function renderProduct() {
    const mount = $("[data-product-page]");
    if (!mount) return;
    const id = new URLSearchParams(location.search).get("id");
    const product = products().find((item) => item.id === id) || (id ? null : products()[0]);
    if (!product) {
      mount.innerHTML = `<div class="container page-hero"><p class="eyebrow">Signature stories</p><h1>This piece could not be found.</h1><a class="btn" href="shop.html">Back to the shop</a></div>`;
      return;
    }
    document.title = `${product.name} — Aurelia Atelier`;
    const meta = $('meta[name="description"]');
    if (meta) meta.content = product.promise;
    const gallery = product.gallery || [product.image];
    const related = products().filter((item) => item.id !== product.id);
    mount.innerHTML = `
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb"><a href="index.html">Home</a><span class="sep">/</span><a href="shop.html">Shop</a><span class="sep">/</span><span>${escape(product.name)}</span></nav>
        <div class="pdp-grid"><div class="pdp-gallery"><div class="pdp-main"><img src="${gallery[0]}" alt="${escape(product.alt)}" width="800" height="800" data-pdp-main><span class="badge pdp-badge">${escape(product.badge)}</span></div><div class="pdp-thumbs">${gallery.map((src, i) => `<button class="pdp-thumb${i === 0 ? " is-active" : ""}" type="button" data-pdp-thumb data-full="${src}" aria-label="View image ${i + 1}"><img src="${src}" alt="" width="300" height="300"></button>`).join("")}</div><p class="pdp-note">Studio photograph · colour may vary slightly</p></div>
          <div class="pdp-info"><p class="eyebrow">A story from the Signature line</p><h1>${escape(product.name)}</h1><p class="pdp-promise">${escape(product.promise)}</p><p class="pdp-price"><span>${priceLabel(product)}</span><span class="tax">${config.pricesConfirmed ? "Tax included" : "Confirmed on enquiry"}</span></p>
            <div class="pdp-story-copy"><h2>A small story</h2><p>${escape(product.story)}</p><h3>For this moment</h3><p>${escape(product.forMoment)}</p><h3>Material &amp; meaning</h3><p>${escape(product.materialMeaning)}</p></div>
            <div class="pdp-facts"><h2>Practical details</h2><dl><div><dt>Materials</dt><dd>${escape(product.materials)}</dd></div><div><dt>Length / dimensions</dt><dd>${escape(product.dimensions)}</dd></div><div><dt>Availability</dt><dd>${escape(product.stockLabel)}</dd></div><div><dt>Preparation &amp; dispatch</dt><dd>Confirmed on enquiry</dd></div><div><dt>Shipping</dt><dd>Confirmed on enquiry</dd></div></dl></div>
            <div class="pdp-buy"><button class="btn" type="button" data-add-to-cart data-id="${product.id}">Add to your edit <svg class="icon" aria-hidden="true"><use href="#i-bag"/></svg></button></div>
            <p class="template-hint">This first edit is available to preview in your local cart. Checkout remains a review only; price and availability are confirmed on enquiry.</p>
            <p class="pdp-diy-link">Would you like to choose each bead yourself? <a href="diy.html">Build a strand in the Atelier →</a></p>
          </div></div>
      </div>
      <section class="related"><div class="container"><div class="section-head"><div><p class="eyebrow">More to sit with</p><h2>Another story, another palette</h2></div><a class="link head-link" href="shop.html">Explore the themes →</a></div><div class="product-grid product-grid--three">${related.map(card).join("")}</div></div></section>`;
    $$("[data-pdp-thumb]", mount).forEach((thumb) => thumb.addEventListener("click", () => {
      const main = $("[data-pdp-main]", mount);
      main.src = thumb.dataset.full;
      $$("[data-pdp-thumb]", mount).forEach((item) => item.classList.remove("is-active"));
      thumb.classList.add("is-active");
    }));
  }

  const page = document.body.dataset.page;
  if (page === "home") renderHome();
  if (page === "shop") renderShop();
  if (page === "product") renderProduct();
})();
