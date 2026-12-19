/* Aurelia Atelier — GSAP Alternating Left/Right Storefront Reveals,
   「拈花」 Cross-Page Transitions & Shared-Element Product Morph */
(function () {
  "use strict";

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const VT_KEY = "aurelia.vt.product";
  const supportsCrossDocVT =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("view-transition-name: none") &&
    "onpagereveal" in window;

  /* ----------------------------------------------------------------------
     1. Alternating Left / Right Horizontal Slide-In & Lock (GSAP + ScrollTrigger)
        - Split 2-col sections slide left column from left, right column from right
        - Full-width editorial sections alternate left / right smoothly
        - Syncs gently on mobile (±26px) with zero horizontal scrollbars
     ---------------------------------------------------------------------- */
  function initStorefrontSlides() {
    if (document.body.classList.contains("studio-body")) return;
    if (reducedMotion.matches) return;

    const isMobile = window.innerWidth < 768;
    const dist = isMobile ? 28 : 68;

    const pairedSelectors = [
      [".hero-copy", ".hero-visual"],
      [".diy-home-copy", ".diy-home-studio"],
      [".look-media", ".look-copy"],
      [".story-collage", ".story-copy"],
      [".newsletter-copy", ".newsletter-grid > div:last-child"],
      [".category-teaser-media", ".category-teaser-copy"],
      [".pdp-gallery", ".pdp-info"]
    ];

    const alternatingSections = [
      ".products-section .container",
      ".atelier-themes .container",
      ".essentials-home .container",
      ".categories .container",
      ".manifesto-inner",
      ".instagram .container",
      ".coming-home .container",
      ".shop-body .container",
      ".shop-diy-invite .container"
    ];

    if (window.gsap && window.ScrollTrigger) {
      window.gsap.registerPlugin(window.ScrollTrigger);

      const animateHeroPair = () => {
        const hc = document.querySelector(".hero-copy");
        const hv = document.querySelector(".hero-visual");
        if (hc && hv) {
          window.gsap.fromTo(hc, { x: -dist, opacity: 0 }, { x: 0, opacity: 1, duration: 0.95, ease: "power3.out", clearProps: "transform" });
          window.gsap.fromTo(hv, { x: dist, opacity: 0 }, { x: 0, opacity: 1, duration: 1.05, delay: 0.08, ease: "power3.out", clearProps: "transform" });
        }
      };

      // If intro cover is currently open, trigger hero left/right slide right after the thread reveal completes
      if (document.body.classList.contains("intro-open")) {
        window.addEventListener("aurelia:storefront-entered", () => {
          animateHeroPair();
          window.ScrollTrigger.refresh();
        }, { once: true });
      } else {
        animateHeroPair();
      }

      // Paired split sections (excluding .hero which runs immediately above)
      pairedSelectors.slice(1).forEach(([leftSel, rightSel]) => {
        const l = document.querySelector(leftSel);
        const r = document.querySelector(rightSel);
        if (l) {
          window.gsap.fromTo(l,
            { x: -dist, opacity: 0 },
            {
              x: 0, opacity: 1, duration: 0.9, ease: "power3.out", clearProps: "transform",
              scrollTrigger: { trigger: l, start: "top 86%", once: true }
            }
          );
        }
        if (r) {
          window.gsap.fromTo(r,
            { x: dist, opacity: 0 },
            {
              x: 0, opacity: 1, duration: 0.9, delay: 0.08, ease: "power3.out", clearProps: "transform",
              scrollTrigger: { trigger: r, start: "top 86%", once: true }
            }
          );
        }
      });

      // Full-width alternating left / right sections
      alternatingSections.forEach((sel, idx) => {
        const el = document.querySelector(sel);
        if (!el) return;
        const fromX = idx % 2 === 0 ? -dist : dist;
        window.gsap.fromTo(el,
          { x: fromX, opacity: 0 },
          {
            x: 0, opacity: 1, duration: 0.88, ease: "power3.out", clearProps: "transform",
            scrollTrigger: { trigger: el, start: "top 88%", once: true }
          }
        );
      });
    } else if ("IntersectionObserver" in window) {
      // Lightweight fallback if CDN GSAP is offline
      const targets = [];
      pairedSelectors.forEach(([ls, rs]) => {
        const l = document.querySelector(ls), r = document.querySelector(rs);
        if (l) { l.dataset.slide = "left"; targets.push(l); }
        if (r) { r.dataset.slide = "right"; targets.push(r); }
      });
      alternatingSections.forEach((sel, idx) => {
        const el = document.querySelector(sel);
        if (el) { el.dataset.slide = idx % 2 === 0 ? "left" : "right"; targets.push(el); }
      });
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-slid-in");
            io.unobserve(e.target);
          }
        });
      }, { threshold: 0.08 });
      targets.forEach((t) => io.observe(t));
    }
  }

  /* ----------------------------------------------------------------------
     2. Shared-element product hero transition (Home/Shop <-> Product)
     ---------------------------------------------------------------------- */
  const extractProductId = (href) => {
    try {
      const url = new URL(href, window.location.href);
      if (url.pathname.endsWith("product.html")) return url.searchParams.get("id");
    } catch (_) {}
    return null;
  };

  if (supportsCrossDocVT) {
    window.addEventListener("pageswap", (event) => {
      if (!event.viewTransition) return;
      if (document.body.dataset.page === "product") {
        const pdpImg = document.querySelector("[data-pdp-main]");
        if (pdpImg) {
          pdpImg.style.viewTransitionName = "product-hero";
          if (pdpImg.dataset.productId) {
            try { sessionStorage.setItem(VT_KEY, pdpImg.dataset.productId); } catch (_) {}
          }
        }
      }
    });

    window.addEventListener("pagereveal", (event) => {
      if (!event.viewTransition) return;
      const page = document.body.dataset.page;
      let target = null;
      if (page === "product") {
        target = document.querySelector("[data-pdp-main]");
      } else {
        let lastId = null;
        try { lastId = sessionStorage.getItem(VT_KEY); } catch (_) {}
        if (lastId) {
          target = document.querySelector(`.product-media img[data-product-id="${CSS.escape(lastId)}"]`);
        }
      }
      if (target) {
        target.style.viewTransitionName = "product-hero";
        event.viewTransition.finished.finally(() => {
          target.style.viewTransitionName = "";
        });
      }
    });
  }

  /* ----------------------------------------------------------------------
     3. 「拈花」 Petal-Aperture Transition Veil across internal pages
     ---------------------------------------------------------------------- */
  if (!reducedMotion.matches) {
    const veil = document.createElement("div");
    veil.className = "nianhua-veil is-entering";
    veil.setAttribute("aria-hidden", "true");
    veil.innerHTML = `
      <span class="nianhua-petal" style="--px:46%;--py:48%;--dx:-90px;--dy:-70px;--pr:-22deg"></span>
      <span class="nianhua-petal" style="--px:54%;--py:46%;--dx:95px;--dy:-60px;--pr:28deg"></span>
      <span class="nianhua-petal" style="--px:44%;--py:54%;--dx:-75px;--dy:65px;--pr:64deg"></span>
      <span class="nianhua-petal" style="--px:56%;--py:54%;--dx:82px;--dy:72px;--pr:-55deg"></span>
      <span class="nianhua-petal" style="--px:50%;--py:44%;--dx:8px;--dy:-110px;--pr:6deg"></span>
      <div class="nianhua-ring">
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <path d="M20 5c2.2 8.2 6.8 12.8 15 15-8.2 2.2-12.8 6.8-15 15-2.2-8.2-6.8-12.8-15-15 8.2-2.2 12.8-6.8 15-15Z"/>
          <circle cx="20" cy="20" r="2.2" fill="#a98552" stroke="none"/>
        </svg>
      </div>`;
    document.body.appendChild(veil);

    const openVeil = () => {
      window.requestAnimationFrame(() => {
        veil.classList.add("is-opened");
        window.setTimeout(() => veil.classList.remove("is-entering", "is-opened", "is-leaving"), 650);
      });
    };

    if (supportsCrossDocVT) veil.classList.remove("is-entering");
    else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", openVeil, { once: true });
    else openVeil();

    window.addEventListener("pageshow", () => veil.classList.remove("is-leaving", "is-entering", "is-opened"));

    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[href]");
      if (!link) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;

      const rawHref = link.getAttribute("href") || "";
      const productId = extractProductId(rawHref);
      if (productId) {
        try { sessionStorage.setItem(VT_KEY, productId); } catch (_) {}
        if (supportsCrossDocVT) {
          const card = link.closest(".product, .signature-card");
          const img = card?.querySelector("img");
          if (img) {
            document.querySelectorAll("[data-product-id]").forEach((el) => { el.style.viewTransitionName = ""; });
            img.style.viewTransitionName = "product-hero";
          }
        }
      }

      if (event.defaultPrevented || supportsCrossDocVT) return;
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return;
      if (link.target === "_blank" || link.hasAttribute("download")) return;

      let targetUrl;
      try { targetUrl = new URL(rawHref, window.location.href); } catch (_) { return; }
      if (targetUrl.origin !== window.location.origin) return;
      if (targetUrl.pathname === window.location.pathname && targetUrl.search === window.location.search && targetUrl.hash) return;

      event.preventDefault();
      veil.style.setProperty("--pt-x", `${event.clientX}px`);
      veil.style.setProperty("--pt-y", `${event.clientY}px`);
      veil.classList.remove("is-entering", "is-opened");
      void veil.offsetWidth;
      veil.classList.add("is-leaving");
      window.setTimeout(() => { window.location.href = targetUrl.href; }, 310);
    });
  }

  /* ----------------------------------------------------------------------
     4. Cart count bump feedback across all pages
     ---------------------------------------------------------------------- */
  window.addEventListener("cart:updated", () => {
    document.querySelectorAll("[data-cart-count]").forEach((el) => {
      el.classList.remove("is-bump");
      void el.offsetWidth;
      el.classList.add("is-bump");
    });
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initStorefrontSlides, { once: true });
  } else {
    initStorefrontSlides();
  }
})();
