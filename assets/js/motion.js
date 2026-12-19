/* Aurelia Atelier — 「拈花」 Cross-Page Transitions, Shared Element Morph & UI Polish */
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
     1. Shared-element product hero transition (Home/Shop <-> Product)
     ---------------------------------------------------------------------- */
  const extractProductId = (href) => {
    try {
      const url = new URL(href, window.location.href);
      if (url.pathname.endsWith("product.html")) {
        return url.searchParams.get("id");
      }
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
     2. 「拈花」 Petal-Aperture Transition Veil
        Blooms outward from exact click coordinates with drifting petal silhouettes.
        Always fires smoothly on internal navigation links (unless reduced-motion).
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
        window.setTimeout(() => {
          veil.classList.remove("is-entering", "is-opened", "is-leaving");
        }, 680);
      });
    };

    // If native View Transition already animated the arrival, clear immediately
    if (supportsCrossDocVT) {
      veil.classList.remove("is-entering");
    } else if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", openVeil, { once: true });
    } else {
      openVeil();
    }

    window.addEventListener("pageshow", () => {
      veil.classList.remove("is-leaving", "is-entering", "is-opened");
    });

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
            document.querySelectorAll("[data-product-id]").forEach((el) => {
              el.style.viewTransitionName = "";
            });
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
      window.setTimeout(() => {
        window.location.href = targetUrl.href;
      }, 320);
    });
  }

  /* ----------------------------------------------------------------------
     3. Cart count bump feedback across all pages
     ---------------------------------------------------------------------- */
  window.addEventListener("cart:updated", () => {
    document.querySelectorAll("[data-cart-count]").forEach((el) => {
      el.classList.remove("is-bump");
      void el.offsetWidth;
      el.classList.add("is-bump");
    });
  });
})();
