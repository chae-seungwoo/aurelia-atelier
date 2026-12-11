/* Aurelia Atelier — shared header, footer and overlays.
   Injected into every page so navigation and cart UI stay in one place. */
(function () {
  "use strict";

  const config = window.AURELIA_CONFIG || {};
  const page = document.body.dataset.page || "home";
  const mount = (name) => document.querySelector(`[data-layout="${name}"]`);

  const nav = [
    { id: "shop", label: "Shop", href: "shop.html" },
    { id: "diy", label: "Make a Strand", href: "diy.html" },
    { id: "essentials", label: "Essentials", href: "shop.html?view=essentials" },
    { id: "coming", label: "In the Atelier", href: "shop.html?view=coming" },
    { id: "about", label: "About", href: "about.html" },
    { id: "contact", label: "Contact", href: "contact.html" }
  ];

  const current = {
    shop: ["shop", "product"],
    necklaces: ["necklaces"],
    bracelets: ["bracelets"],
    rings: ["rings"],
    about: ["about"],
    contact: ["contact"],
    diy: ["diy"],
    essentials: [],
    coming: []
  };

  const activeNav = (item) =>
    (current[item.id] || []).includes(page) ? ' aria-current="page"' : "";

  const icon = (name, cls = "icon") =>
    `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  const social = (name, url, symbol) => {
    if (url) {
      return `<a href="${url}" target="_blank" rel="noreferrer" aria-label="${name}">${icon(symbol)}</a>`;
    }
    return `<button class="social-pending" type="button" data-social-pending="${name}" aria-label="${name} — link to be configured" title="${name} link to be configured">${icon(symbol)}</button>`;
  };

  const sprite = `
    <svg class="svg-defs" aria-hidden="true" focusable="false">
      <defs>
        <symbol id="i-search" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></symbol>
        <symbol id="i-user" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21c.8-4.2 3.4-6.5 7.5-6.5s6.7 2.3 7.5 6.5"/></symbol>
        <symbol id="i-bag" viewBox="0 0 24 24"><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></symbol>
        <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M4 12h16M14 6l6 6-6 6"/></symbol>
        <symbol id="i-arrow-up-right" viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></symbol>
        <symbol id="i-menu" viewBox="0 0 24 24"><path d="M3 7h18M3 12h18M3 17h18"/></symbol>
        <symbol id="i-close" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></symbol>
        <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
        <symbol id="i-minus" viewBox="0 0 24 24"><path d="M5 12h14"/></symbol>
        <symbol id="i-chevron-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
        <symbol id="i-arrow-up" viewBox="0 0 24 24"><path d="M12 20V4M6 10l6-6 6 6"/></symbol>
        <symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.6"/><path d="M12 2v3.2M12 18.8V22M2 12h3.2M18.8 12H22M4.9 4.9l2.3 2.3M16.8 16.8l2.3 2.3M19.1 4.9l-2.3 2.3M7.2 16.8l-2.3 2.3"/></symbol>
        <symbol id="i-star" viewBox="0 0 24 24"><path d="M12 2c.6 6.2 3.8 9.4 10 10-6.2.6-9.4 3.8-10 10-.6-6.2-3.8-9.4-10-10 6.2-.6 9.4-3.8 10-10Z"/></symbol>
        <symbol id="i-gem" viewBox="0 0 24 24"><path d="m4 9 4-5h8l4 5-8 11L4 9Z"/><path d="M4 9h16M9 9l3 11 3-11M8 4l1 5M16 4l-1 5"/></symbol>
        <symbol id="i-truck" viewBox="0 0 24 24"><path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.7"/><circle cx="18" cy="18" r="1.7"/></symbol>
        <symbol id="i-return" viewBox="0 0 24 24"><path d="M4 9h11a5 5 0 0 1 0 10H8"/><path d="m8 5-4 4 4 4"/></symbol>
        <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3 20 6v6c0 4.4-3 7.5-8 9-5-1.5-8-4.6-8-9V6l8-3Z"/><path d="m8.5 12 2.3 2.3 4.7-4.8"/></symbol>
        <symbol id="i-instagram" viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.6" cy="6.4" r=".7" fill="currentColor" stroke="none"/></symbol>
        <symbol id="i-tiktok" viewBox="0 0 24 24"><path d="M14 3v11.2a4.3 4.3 0 1 1-3.7-4.2"/><path d="M14 3c.3 3 2.2 4.7 5 5"/></symbol>
        <symbol id="i-pinterest" viewBox="0 0 24 24"><path d="M9.5 21c1-2.7 1.7-5.6 2.2-8.4"/><path d="M8.2 10.4c0-3 2.3-5.4 5.2-5.4 2.8 0 4.6 1.8 4.6 4.3 0 3-1.8 5.2-4.2 5.2-1.3 0-2.3-.7-2.7-1.7"/><circle cx="12" cy="12" r="9.2"/></symbol>
      </defs>
    </svg>`;

  const header = `
    <div class="announcement">
      <a href="diy.html">Follow a story, choose a palette, or make a strand at the studio table <span class="sep">·</span> Explore the Atelier</a>
    </div>
    <header class="site-header" id="siteHeader">
      <div class="container header-main">
        <div class="header-left">
          <button class="menu-btn icon-btn" type="button" aria-label="Open menu" aria-expanded="false" data-open-menu>
            <span class="menu-lines" aria-hidden="true"><span></span><span></span><span></span></span>
          </button>
          <button class="text-btn" type="button" data-open-search>
            ${icon("search")}
            <span>Search</span>
          </button>
        </div>

        <a class="logo" href="index.html" aria-label="Aurelia Atelier — home">
          ${icon("sun", "logo-mark icon")}
          <span class="logo-name">Aurelia</span>
          <span class="logo-sub">Atelier</span>
        </a>

        <div class="header-right">
          <a class="text-btn" href="contact.html">${icon("user")}<span>Contact</span></a>
          <button class="icon-btn" type="button" aria-label="Open shopping bag" data-open-cart>
            ${icon("bag")}
            <span class="cart-count" data-cart-count>0</span>
          </button>
        </div>
      </div>

      <nav class="nav" aria-label="Main navigation">
        <ul class="container nav-list">
          ${nav.map((item) => `<li><a href="${item.href}"${activeNav(item)}>${item.label}</a></li>`).join("")}
        </ul>
      </nav>
    </header>`;

  const footer = `
    <footer class="footer">
      <div class="container">
        <div class="footer-grid">
          <div class="footer-brand">
            <a class="logo" href="index.html" aria-label="Aurelia Atelier — home">
              <span class="logo-name">Aurelia</span>
              <span class="logo-sub">Atelier</span>
            </a>
            <p>A small jewellery studio for thoughtful colour, individual stories and hands-on design.</p>
            <div class="footer-social">
              ${social("Instagram", config.instagramUrl, "instagram")}
              ${social("TikTok", config.tiktokUrl, "tiktok")}
              ${social("Pinterest", config.pinterestUrl, "pinterest")}
            </div>
          </div>

          <div>
            <h4>Shop</h4>
            <div class="footer-links">
              <a href="shop.html">Shop all</a>
              <a href="shop.html?category=necklaces">Necklaces</a>
              <a href="shop.html?view=essentials">Everyday Essentials</a>
              <a href="diy.html">Make a Strand</a>
              <a href="shop.html?category=bracelets">Bracelets</a>
              <a href="shop.html?category=rings">Rings</a>
              <a href="shop.html?view=coming">In the Atelier</a>
            </div>
          </div>

          <div>
            <h4>Studio</h4>
            <div class="footer-links">
              <a href="about.html">Our story</a>
              <a href="contact.html">Contact</a>
              <a href="faq.html">FAQ</a>
              <a href="index.html#newsletter">Newsletter</a>
            </div>
          </div>

          <div>
            <h4>Help</h4>
            <div class="footer-links">
              <a href="shipping.html">Shipping Policy</a>
              <a href="returns.html">Return &amp; Refund Policy</a>
              <a href="privacy.html">Privacy Policy</a>
              <a href="terms.html">Terms &amp; Conditions</a>
            </div>
          </div>

          <div class="footer-contact">
            <h4>The studio</h4>
            <p>Made and packed by hand.<br>Contact details to be configured.</p>
            <p>${config.contactEmail ? `<a href="mailto:${config.contactEmail}">${config.contactEmail}</a>` : `<a href="contact.html">Contact the studio</a>`}</p>
          </div>
        </div>

        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} Aurelia Atelier · Jewelry with character</span>
          <div class="payments" aria-label="Payment methods">
            <span class="pay">PAYMENT TO BE CONFIGURED</span>
          </div>
        </div>
      </div>
    </footer>`;

  const overlays = `
    <div class="scrim" data-scrim></div>

    <div class="mobile-menu" data-mobile-menu aria-hidden="true">
      <nav class="mobile-nav" aria-label="Mobile navigation">
        ${nav.map((item, index) => `<a href="${item.href}"><span class="num">0${index + 1}</span>${item.label}</a>`).join("")}
        <a href="index.html#newsletter"><span class="num">07</span>Newsletter</a>
      </nav>
      <div class="mobile-menu-foot">
        <a href="contact.html">Contact the studio</a>
        <span class="socials">
          ${social("Instagram", config.instagramUrl, "instagram")}
          ${social("TikTok", config.tiktokUrl, "tiktok")}
          ${social("Pinterest", config.pinterestUrl, "pinterest")}
        </span>
      </div>
    </div>

    <div class="search-panel" data-search-panel aria-hidden="true">
      <div class="container">
        <div class="search-head">
          <p class="eyebrow">Search the studio</p>
          <button class="icon-btn" type="button" aria-label="Close search" data-close-search>${icon("close")}</button>
        </div>
        <form class="search-box" data-search-form>
          ${icon("search")}
          <label class="visually-hidden" for="site-search">Search</label>
          <input id="site-search" type="search" placeholder="Try “rose”, “jade”, or “necklace”" autocomplete="off" data-search-input>
        </form>
        <div class="search-suggest" data-search-results>
          <span>Popular:</span>
          <a href="shop.html?category=necklaces">Necklaces</a>
          <a href="shop.html?view=coming">Coming soon</a>
        </div>
      </div>
    </div>

    <aside class="cart-drawer" data-cart-drawer aria-hidden="true" aria-label="Shopping bag">
      <div class="cart-head">
        <h2>Your edit <span data-cart-title-count>(0)</span></h2>
        <button class="icon-btn" type="button" aria-label="Close bag" data-close-cart>${icon("close")}</button>
      </div>
      <div class="cart-body" data-cart-body></div>
      <div class="cart-foot">
        <div class="cart-subtotal"><span>Subtotal</span><span data-cart-subtotal>On enquiry</span></div>
        <a class="btn" href="checkout.html" data-cart-checkout>Checkout ${icon("arrow")}</a>
        <a class="cart-view-link" href="cart.html">View full bag</a>
        <button class="cart-clear" type="button" data-cart-clear>Clear edit</button>
        <p class="cart-note" data-cart-note>Shipping is confirmed at checkout.</p>
      </div>
    </aside>

    <button class="to-top" type="button" aria-label="Back to top" data-to-top>${icon("arrow-up")}</button>
    <div class="toast" role="status" aria-live="polite" data-toast></div>`;

  const headerMount = mount("header");
  const footerMount = mount("footer");
  const overlaysMount = mount("overlays");

  if (headerMount) headerMount.innerHTML = header;
  if (footerMount) footerMount.innerHTML = footer;
  if (overlaysMount) overlaysMount.innerHTML = overlays;
  document.body.insertAdjacentHTML("afterbegin", sprite);

  /* Social links are not invented: when a URL is absent the icon responds
     with a clear "not configured" message instead of a fake external link. */
  document.querySelectorAll("[data-social-pending]").forEach((button) => {
    button.addEventListener("click", () => {
      window.dispatchEvent(
        new CustomEvent("social:pending", {
          detail: { name: button.dataset.socialPending }
        })
      );
    });
  });
})();
