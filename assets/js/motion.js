/* Aurelia Atelier — Cross-Document View Transitions, Shared Element Morph & UI Polish */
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
     1. Shared-element product hero transition (Shop/Home <-> Product)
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

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === "_blank") return;

    const productId = extractProductId(link.getAttribute("href") || "");
    if (!productId) return;

    try { sessionStorage.setItem(VT_KEY, productId); } catch (_) {}

    if (supportsCrossDocVT && !reducedMotion.matches) {
      const card = link.closest(".product, .signature-card");
      const img = card?.querySelector("img");
      if (img) {
        document.querySelectorAll("[data-product-id]").forEach((el) => {
          el.style.viewTransitionName = "";
        });
        img.style.viewTransitionName = "product-hero";
      }
    }
  });

  if (supportsCrossDocVT) {
    window.addEventListener("pageswap", (event) => {
      if (!event.viewTransition) return;
      const page = document.body.dataset.page;
      if (page === "product") {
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
     2. Fallback page transition veil (when native @view-transition is absent)
     ---------------------------------------------------------------------- */
  if (!supportsCrossDocVT && !reducedMotion.matches) {
    const veil = document.createElement("div");
    veil.className = "page-veil is-entering";
    veil.setAttribute("aria-hidden", "true");
    document.body.appendChild(veil);

    const clearVeil = () => {
      window.requestAnimationFrame(() => {
        veil.classList.remove("is-entering", "is-leaving");
      });
    };

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", clearVeil, { once: true });
    } else {
      clearVeil();
    }

    window.addEventListener("pageshow", clearVeil);

    document.addEventListener("click", (event) => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;

      const link = event.target.closest("a[href]");
      if (!link) return;
      const rawHref = link.getAttribute("href") || "";
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) return;
      if (link.target === "_blank" || link.hasAttribute("download")) return;

      let targetUrl;
      try { targetUrl = new URL(rawHref, window.location.href); } catch (_) { return; }
      if (targetUrl.origin !== window.location.origin) return;
      if (targetUrl.pathname === window.location.pathname && targetUrl.search === window.location.search && targetUrl.hash) return;

      event.preventDefault();
      veil.classList.add("is-leaving");
      window.setTimeout(() => {
        window.location.href = targetUrl.href;
      }, 185);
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
