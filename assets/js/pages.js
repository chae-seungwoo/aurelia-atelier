/* Aurelia Atelier — data-driven cards, Norse myth story pages, Essentials & Rings Coming Soon showcase. */
(function () {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const store = window.AureliaStore;
  const config = window.AURELIA_CONFIG || {};
  const products = () => (window.AURELIA_PRODUCTS || []).filter((item) => item.published).sort((a, b) => a.sortOrder - b.sortOrder);
  const escape = (value) => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  const money = (value) => (store ? store.formatMoney(value) : "Price on request");
  const href = (product) => `product.html?id=${encodeURIComponent(product.id)}`;
  const priceLabel = (product) => (product.price == null ? "Price on request" : money(product.price));

  const card = (product) => `
    <article class="product signature-card">
      <a class="product-media" href="${href(product)}" aria-label="Read the myth of ${escape(product.name)}">
        <img src="${product.image}" alt="${escape(product.alt || product.name)}" width="909" height="682" loading="lazy" data-product-id="${escape(product.id)}">
        <span class="badge">${escape(product.badge)}</span>
        <span class="quick">Read its legend <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></span>
      </a>
      <div class="product-info">
        <div>
          <p class="product-rune-line"><span class="rune-glyph" aria-hidden="true">${escape(product.rune || "✧")}</span>${escape(product.norseEpithet || "Norse edit")}</p>
          <h3><a href="${href(product)}">${escape(product.name)}</a></h3>
          <p class="product-material">${escape(product.promise)}</p>
        </div>
        <p class="price">${priceLabel(product)}</p>
      </div>
      <div class="product-meta">
        <span>${product.category === "bracelets" ? "Bracelet" : "Necklace"}</span>
        <span>Read myth →</span>
      </div>
    </article>`;

  const essentialCard = (item) => `
    <article class="essential-card">
      <img src="${item.image}" alt="${escape(item.alt)}" width="682" height="682" loading="lazy">
      <div>
        <p class="eyebrow">Essentials · ${escape(item.palette)}</p>
        <h3>${escape(item.name)}</h3>
        <p>${escape(item.line)}</p>
        <p class="essential-price">Price on request · Made to order</p>
        <a class="link" href="diy.html${item.recipeId ? `?recipe=${encodeURIComponent(item.recipeId)}` : ""}">Customise in Bead Studio <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>
      </div>
    </article>`;

  const themeCard = (theme) => {
    const pid = (theme.productIds || [])[0];
    const target = pid ? `product.html?id=${encodeURIComponent(pid)}` : `shop.html?theme=${encodeURIComponent(theme.id)}`;
    return `<a class="theme-card" href="${target}"><span class="theme-index"><span class="rune-glyph" aria-hidden="true">${escape(theme.rune || "✧")}</span> ${escape(theme.pieceName || "One story")}</span><h3>${escape(theme.name)}</h3><p>${escape(theme.note)}</p><span class="theme-link">Read this story →</span></a>`;
  };

  const comingCategoryMarkup = (catName) => `
    <div class="category-teaser">
      <div class="category-teaser-media">
        <img src="assets/img/mirror-trio.jpg" alt="Studio mirror tray study for upcoming ${escape(catName)}" width="1024" height="682">
        <img class="category-teaser-crest" src="assets/img/illust-sol.jpg" alt="" aria-hidden="true" width="180" height="180">
      </div>
      <div class="category-teaser-copy">
        <p class="eyebrow">Coming Soon · In the Atelier</p>
        <h2>${escape(catName)}, shaped slowly by hand.</h2>
        <p>Our ${escape(catName.toLowerCase())} collection is currently on the studio bench — sculptural gold-tone settings paired with our signature botanical glass and amber stones.</p>
        <p>Leave your email to receive the private studio invitation the moment the first small batch opens.</p>
        <form class="newsletter-form teaser-form" action="#" method="post" data-newsletter novalidate>
          <label class="visually-hidden" for="teaser-email">Email address</label>
          <input id="teaser-email" name="email" type="email" placeholder="Your email address" autocomplete="email" required>
          <button type="submit">Notify me <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></button>
        </form>
        <div class="form-status" data-form-message hidden></div>
        <div class="teaser-links">
          <a class="link" href="shop.html?category=necklaces">Explore Necklaces →</a>
          <a class="link" href="shop.html?category=bracelets">Explore Bracelets →</a>
          <a class="link" href="diy.html">Open 3D Bead Studio →</a>
        </div>
      </div>
    </div>`;

  function renderHome() {
    const featured = $("[data-featured-products]");
    if (featured) featured.innerHTML = products().map(card).join("");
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
    let heading = "Stories woven from the North";
    let copy = "Three handcrafted pieces — two necklaces and one bracelet — each anchored in its own Norse legend.";
    let emptyCategoryName = null;

    if (view === "coming") {
      list = [];
      heading = "In the Atelier";
      copy = "Quiet pieces taking shape on the studio table, released one small batch at a time.";
    } else if (view === "essentials") {
      list = [];
      heading = "Everyday Essentials";
      copy = "Lighter single-strand companions crafted to layer effortlessly or wear on their own. Price on request.";
    } else if (view === "new") {
      heading = "New in the studio";
      copy = "The latest mirror-tray additions, gathered around light and myth.";
    } else if (themeId) {
      const theme = (window.AURELIA_THEMES || []).find((item) => item.id === themeId);
      if (theme) {
        list = products().filter((product) => theme.productIds.includes(product.id));
        heading = theme.name;
        copy = theme.note;
        const recipe = (window.AURELIA_RECIPES || []).find((item) => item.id === theme.recipeId);
        const mount = $("[data-theme-recipe]");
        if (mount && recipe) mount.innerHTML = `<p class="eyebrow">Weave this myth yourself</p><h2>${escape(recipe.name)}</h2><p>${escape(recipe.note)}</p><a class="btn btn--outline" href="diy.html?recipe=${encodeURIComponent(recipe.id)}">Open in 3D Bead Studio <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>`;
      }
    } else if (category) {
      list = products().filter((p) => p.category === category);
      if (category === "necklaces") {
        heading = "Signature necklaces";
        copy = "Iðunn's Orchard and Freyja's Tears — two necklaces anchored in their own Norse tales.";
      } else if (category === "bracelets") {
        heading = "Bracelets";
        copy = "Sól's Ember opens our bracelet shelf — late honey light coiled close to the wrist.";
      } else {
        emptyCategoryName = category.charAt(0).toUpperCase() + category.slice(1);
        heading = `${emptyCategoryName} · Coming Soon`;
        copy = "Currently being shaped by hand on the studio table. Join the private list for first access.";
      }
    }

    if (query) {
      list = list.filter((p) => `${p.name} ${p.norseFigure || ""} ${p.norseEpithet || ""} ${p.originalName} ${p.promise} ${p.story} ${p.materials}`.toLowerCase().includes(query));
      heading = `A search for “${params.get("q")}”`;
      copy = list.length ? "Stories from the studio that match your words." : "No pieces match this search yet.";
    }

    const headingEl = $("[data-shop-heading]"), copyEl = $("[data-shop-copy]"), countEl = $("[data-shop-count]");
    if (headingEl) headingEl.textContent = heading;
    if (copyEl) copyEl.textContent = copy;
    if (countEl) {
      countEl.textContent = emptyCategoryName
        ? `${emptyCategoryName} · Coming soon`
        : view === "essentials"
          ? `${window.AURELIA_ESSENTIALS.length} Everyday Essentials`
          : view === "coming"
            ? `${window.AURELIA_COMING_SOON.length} upcoming editions`
            : `${list.length} Signature ${list.length === 1 ? "story" : "stories"}`;
    }

    if (emptyCategoryName) {
      grid.classList.add("product-grid--teaser");
      grid.innerHTML = comingCategoryMarkup(emptyCategoryName);
    } else {
      grid.classList.remove("product-grid--teaser");
      grid.innerHTML = list.map(card).join("");
    }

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
    const all = products();
    const id = new URLSearchParams(location.search).get("id");
    const idx = all.findIndex((item) => item.id === id);
    const product = idx >= 0 ? all[idx] : (id ? null : all[0]);
    if (!product) {
      mount.innerHTML = `<div class="container page-hero"><p class="eyebrow">Signature stories</p><h1>This legend could not be found.</h1><a class="btn" href="shop.html">Back to the shop</a></div>`;
      return;
    }
    const activeIdx = all.indexOf(product);
    const prevProduct = all[(activeIdx - 1 + all.length) % all.length];
    const nextProduct = all[(activeIdx + 1) % all.length];

    document.title = `${product.name} — Aurelia Atelier`;
    const meta = $('meta[name="description"]');
    if (meta) meta.content = product.promise;
    const gallery = product.gallery || [product.image];
    const related = all.filter((item) => item.id !== product.id);
    const symbolismHtml = (product.symbolism || []).map((s) => `
      <div class="pdp-symbol-item">
        <strong>${escape(s.label)}</strong>
        <p>${escape(s.note)}</p>
      </div>`).join("");

    mount.innerHTML = `
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="index.html">Home</a><span class="sep">/</span>
          <a href="shop.html">Shop</a><span class="sep">/</span>
          <a href="shop.html?category=${encodeURIComponent(product.category)}">${product.category === "bracelets" ? "Bracelets" : "Necklaces"}</a><span class="sep">/</span>
          <span>${escape(product.name)}</span>
        </nav>

        <div class="pdp-grid">
          <div class="pdp-gallery">
            <div class="pdp-main">
              <img src="${gallery[0]}" alt="${escape(product.alt)}" width="1024" height="682" data-pdp-main data-product-id="${escape(product.id)}">
              <span class="badge pdp-badge">${escape(product.badge)}</span>
            </div>
            ${gallery.length > 1 ? `<div class="pdp-thumbs">${gallery.map((src, i) => `<button class="pdp-thumb${i === 0 ? " is-active" : ""}" type="button" data-pdp-thumb data-full="${src}" aria-label="View image ${i + 1}"><img src="${src}" alt="" width="300" height="300"></button>`).join("")}</div>` : ""}
            <p class="pdp-note">Mirror-tray studio photograph · colour may vary slightly in natural light</p>
          </div>

          <div class="pdp-info">
            <div class="pdp-myth-head">
              <div>
                <p class="eyebrow"><span class="rune-glyph" aria-hidden="true">${escape(product.rune || "✧")}</span> ${escape(product.norseFigure || "Norse Collection")}</p>
                <h1>${escape(product.name)}</h1>
                <p class="pdp-promise">${escape(product.promise)}</p>
              </div>
              ${product.ornament ? `<img class="pdp-ornament" src="${product.ornament}" alt="" aria-hidden="true" width="140" height="140">` : ""}
            </div>

            <p class="pdp-price"><span>${priceLabel(product)}</span><span class="tax">${config.pricesConfirmed ? "Tax included" : "Private studio pricing"}</span></p>

            <section class="pdp-myth-card" aria-label="Exclusive myth story">
              <span class="pdp-myth-kicker">Chapter ${String(activeIdx + 1).padStart(2, "0")} · ${escape(product.mythTitle || "Origin Story")}</span>
              <p>${escape(product.story)}</p>
              ${symbolismHtml ? `<div class="pdp-symbols">${symbolismHtml}</div>` : ""}
            </section>

            <div class="pdp-story-copy">
              <h3>For this moment</h3>
              <p>${escape(product.forMoment)}</p>
              <h3>Material &amp; craft note</h3>
              <p>${escape(product.materialMeaning)}</p>
            </div>

            <div class="pdp-facts">
              <h2>Craft details</h2>
              <dl>
                <div><dt>Category</dt><dd>${product.category === "bracelets" ? "Bracelet" : "Necklace"}</dd></div>
                <div><dt>Materials</dt><dd>${escape(product.materials)}</dd></div>
                <div><dt>Fit</dt><dd>${escape(product.dimensions)}</dd></div>
                <div><dt>Edition</dt><dd>${escape(product.stockLabel)}</dd></div>
                <div><dt>Crafting</dt><dd>Handcrafted to order · studio dispatch</dd></div>
              </dl>
            </div>

            <div class="pdp-buy pdp-buy--dual">
              <button class="btn" type="button" data-add-to-cart data-id="${product.id}">Add to your edit <svg class="icon" aria-hidden="true"><use href="#i-bag"/></svg></button>
              ${product.recipeId ? `<a class="btn btn--outline" href="diy.html?recipe=${encodeURIComponent(product.recipeId)}">String this palette <svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a>` : ""}
            </div>
            <p class="template-hint">Each piece is made to order in our studio. Add it to your edit to request private pricing and bespoke sizing.</p>
          </div>
        </div>

        <nav class="pdp-chapter-nav" aria-label="Browse product myths">
          <a href="${href(prevProduct)}"><span>← Previous story</span><strong>${escape(prevProduct.name)}</strong></a>
          <a href="shop.html" class="pdp-chapter-all">All stories</a>
          <a href="${href(nextProduct)}" class="pdp-chapter-next"><span>Next story →</span><strong>${escape(nextProduct.name)}</strong></a>
        </nav>
      </div>
      <section class="related">
        <div class="container">
          <div class="section-head">
            <div><p class="eyebrow">More Norse legends</p><h2>Another story, another palette</h2></div>
            <a class="link head-link" href="shop.html">Explore all stories →</a>
          </div>
          <div class="product-grid product-grid--three">${related.map(card).join("")}</div>
        </div>
      </section>`;

    $$("[data-pdp-thumb]", mount).forEach((thumb) => thumb.addEventListener("click", () => {
      const main = $("[data-pdp-main]", mount);
      if (main.getAttribute("src") === thumb.dataset.full) return;
      $$("[data-pdp-thumb]", mount).forEach((item) => item.classList.remove("is-active"));
      thumb.classList.add("is-active");
      main.classList.add("is-swapping");
      window.setTimeout(() => {
        main.src = thumb.dataset.full;
        main.classList.remove("is-swapping");
      }, 150);
    }));
  }

  const page = document.body.dataset.page;
  if (page === "home") renderHome();
  if (page === "shop") renderShop();
  if (page === "product") renderProduct();
})();
