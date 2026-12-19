/* Aurelia Atelier — shared interactions.
   Cart state lives in store.js, cart UI in cart-ui.js, catalogue pages in pages.js. */
(function () {
  "use strict";

  const $ = (selector, ctx = document) => ctx.querySelector(selector);
  const $$ = (selector, ctx = document) => Array.from(ctx.querySelectorAll(selector));
  const body = document.body;
  const config = window.AURELIA_CONFIG || {};
  const store = window.AureliaStore;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------------------------------------------------------------------
     Opening cover — handwritten signature + left/right slide + single-line
     "Welcome to your beauty" thread reveal into the storefront
     --------------------------------------------------------------------- */
  const introCover = $("[data-intro-cover]");
  if (introCover) {
    const introEnter = $("[data-intro-enter]", introCover);
    const unveilStage = $("[data-unveil-stage]");
    const forceIntro = new URLSearchParams(window.location.search).get("intro") === "1";
    let introSeen = false;
    try {
      introSeen = window.sessionStorage.getItem("aurelia.introSeen") === "1";
    } catch (error) {
      introSeen = false;
    }

    const shell = [
      $("[data-layout='header']"),
      $("main"),
      $("[data-layout='footer']"),
      $("[data-layout='overlays']")
    ].filter(Boolean);

    const playIntroEntrance = () => {
      const strokes = $$(".hw-stroke", introCover);
      strokes.forEach((p) => {
        const len = p.getTotalLength ? p.getTotalLength() : 600;
        p.style.strokeDasharray = `${len}`;
        p.style.strokeDashoffset = `${len}`;
      });

      if (reducedMotion.matches) {
        strokes.forEach((p) => { p.style.strokeDashoffset = "0"; });
        introCover.classList.add("is-ready");
        return;
      }

      introCover.classList.add("is-ready");
      if (window.gsap) {
        const tl = window.gsap.timeline({ defaults: { ease: "power3.out" } });
        // 1. Hand-drawn nib stroke of "Aurelia"
        if (strokes[0]) {
          tl.to(strokes[0], { strokeDashoffset: 0, duration: 1.55, ease: "power2.inOut" }, 0.12);
        }
        if (strokes[1]) {
          tl.to(strokes[1], { strokeDashoffset: 0, duration: 0.25 }, 1.15);
        }
        if (strokes[2]) {
          tl.to(strokes[2], { strokeDashoffset: 0, duration: 0.65, ease: "power2.out" }, 1.25);
        }
        // 2. Left copy slides in from screen left, right still life slides in from screen right
        const leftEls = $$("[data-intro-left] > :not(.intro-wordmark)", introCover);
        const rightEl = $("[data-intro-right]", introCover);
        const isMobile = window.innerWidth < 768;
        const dx = isMobile ? 34 : 78;
        tl.fromTo(leftEls, { x: -dx, opacity: 0 }, { x: 0, opacity: 1, duration: 0.85, stagger: 0.1 }, 0.35);
        if (rightEl) {
          tl.fromTo(rightEl, { x: dx, opacity: 0 }, { x: 0, opacity: 1, duration: 1.05 }, 0.42);
        }
        const subHand = $(".intro-sub-hand", introCover);
        if (subHand) {
          tl.fromTo(subHand, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.65 }, 1.15);
        }
      } else {
        strokes.forEach((p) => {
          p.style.transition = "stroke-dashoffset 1.4s cubic-bezier(0.22, 1, 0.36, 1)";
          window.requestAnimationFrame(() => { p.style.strokeDashoffset = "0"; });
        });
      }
    };

    if (!introSeen || forceIntro) {
      introCover.hidden = false;
      body.classList.add("intro-open");
      shell.forEach((element) => { element.inert = true; });
      window.requestAnimationFrame(playIntroEntrance);
    } else {
      introCover.hidden = true;
    }

    const revealSite = () => {
      if (introCover.classList.contains("is-leaving")) return;
      try { window.sessionStorage.setItem("aurelia.introSeen", "1"); } catch (_) {}

      const finish = () => {
        introCover.hidden = true;
        introCover.classList.remove("is-ready", "is-leaving", "is-blurring");
        if (unveilStage) {
          unveilStage.hidden = true;
          unveilStage.classList.remove("is-active");
        }
        body.classList.remove("intro-open");
        shell.forEach((element) => { element.inert = false; });
        window.scrollTo(0, 0);
        const main = $("#main-content");
        main?.setAttribute("tabindex", "-1");
        main?.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent("aurelia:storefront-entered"));
      };

      if (reducedMotion.matches || !unveilStage) {
        finish();
        return;
      }

      introCover.classList.add("is-leaving", "is-blurring");
      unveilStage.hidden = false;
      unveilStage.classList.add("is-active");

      const scriptPath = $("[data-unveil-script]", unveilStage);
      const straightLine = $("[data-unveil-straight]", unveilStage);
      const caption = $("[data-unveil-caption]", unveilStage);
      const scriptLen = scriptPath?.getTotalLength ? scriptPath.getTotalLength() : 2200;

      if (scriptPath) {
        scriptPath.style.strokeDasharray = `${scriptLen}`;
        scriptPath.style.strokeDashoffset = `${scriptLen}`;
        scriptPath.style.opacity = "1";
      }
      if (straightLine) {
        straightLine.style.opacity = "0";
        straightLine.style.transform = "scaleX(0)";
      }

      if (window.gsap && scriptPath && straightLine && caption) {
        const tl = window.gsap.timeline({ onComplete: finish });
        // 1. Blur cover & float translucent veil in
        tl.fromTo(unveilStage, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: "power2.out" }, 0);
        // 2. Single continuous line draws through cursive "Welcome to your beauty"
        tl.to(scriptPath, { strokeDashoffset: 0, duration: 1.55, ease: "power2.inOut" }, 0.25);
        tl.fromTo(caption, { opacity: 0, y: 12, letterSpacing: "0.26em" }, { opacity: 1, y: 0, letterSpacing: "0.14em", duration: 0.9, ease: "power3.out" }, 0.72);
        // 3. Hold gently, then dissolve cursive loops into a single taut straight thread
        tl.to(scriptPath, { opacity: 0, duration: 0.42, ease: "power2.in" }, 2.05);
        tl.to(caption, { opacity: 0, y: -8, duration: 0.42, ease: "power2.in" }, 2.05);
        tl.fromTo(straightLine, { opacity: 0, scaleX: 0.15, transformOrigin: "left center" }, { opacity: 1, scaleX: 1, duration: 0.45, ease: "power3.out" }, 2.02);
        // 4. Straight silk line pulls & accelerates smoothly to the right, parting into the storefront
        tl.to(straightLine, { x: "115vw", duration: 0.62, ease: "power4.in" }, 2.52);
        tl.to([unveilStage, introCover], { opacity: 0, duration: 0.56, ease: "power2.inOut" }, 2.65);
      } else {
        if (scriptPath) {
          scriptPath.style.transition = "stroke-dashoffset 1.3s ease";
          window.requestAnimationFrame(() => { scriptPath.style.strokeDashoffset = "0"; });
        }
        window.setTimeout(finish, 1800);
      }
    };

    introEnter?.addEventListener("click", revealSite);
  }

  /* ---------------------------------------------------------------------
     Overlays
     --------------------------------------------------------------------- */
  const scrim = $("[data-scrim]");
  const mobileMenu = $("[data-mobile-menu]");
  const searchPanel = $("[data-search-panel]");
  const cartDrawer = $("[data-cart-drawer]");
  const menuButton = $("[data-open-menu]");
  const toast = $("[data-toast]");
  let toastTimer;

  const setMenuButton = (open) => {
    menuButton?.classList.toggle("is-active", open);
    menuButton?.setAttribute("aria-expanded", String(open));
    menuButton?.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };

  const lockBody = (locked) => body.classList.toggle("is-locked", locked);

  const closeAll = () => {
    mobileMenu?.classList.remove("is-open");
    searchPanel?.classList.remove("is-open");
    cartDrawer?.classList.remove("is-open");
    scrim?.classList.remove("is-open");
    mobileMenu?.setAttribute("aria-hidden", "true");
    searchPanel?.setAttribute("aria-hidden", "true");
    cartDrawer?.setAttribute("aria-hidden", "true");
    setMenuButton(false);
    lockBody(false);
  };

  const openLayer = (layer) => {
    closeAll();
    layer?.classList.add("is-open");
    layer?.setAttribute("aria-hidden", "false");
    scrim?.classList.add("is-open");
    setMenuButton(layer === mobileMenu);
    lockBody(true);
  };

  const showToast = (message) => {
    if (!toast || !message) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
  };

  window.addEventListener("ui:toast", (event) => showToast(event.detail));
  window.addEventListener("social:pending", (event) => {
    showToast(`Our ${event.detail.name} studio journal is opening soon.`);
  });

  $("[data-open-menu]")?.addEventListener("click", () => {
    if (mobileMenu?.classList.contains("is-open")) closeAll();
    else openLayer(mobileMenu);
  });

  $("[data-open-search]")?.addEventListener("click", () => {
    openLayer(searchPanel);
    window.setTimeout(() => $("#site-search")?.focus(), 220);
  });

  $("[data-open-cart]")?.addEventListener("click", () => openLayer(cartDrawer));

  $$("[data-close-search], [data-close-cart]").forEach((button) => {
    button.addEventListener("click", closeAll);
  });

  $$("[data-mobile-menu] a").forEach((link) => link.addEventListener("click", closeAll));
  scrim?.addEventListener("click", closeAll);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAll();
  });

  /* ---------------------------------------------------------------------
     Header scroll + back to top
     --------------------------------------------------------------------- */
  const header = $("#siteHeader");
  const toTop = $("[data-to-top]");
  const onScroll = () => {
    const y = window.scrollY;
    header?.classList.toggle("is-scrolled", y > 40);
    toTop?.classList.toggle("is-visible", y > 700);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  toTop?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  /* ---------------------------------------------------------------------
     Search
     --------------------------------------------------------------------- */
  const searchInput = $("[data-search-input]");
  const searchResults = $("[data-search-results]");

  const renderSearch = (query) => {
    if (!searchResults) return;
    const products = (window.AURELIA_PRODUCTS || []).filter((product) => product.published);
    const q = query.trim().toLowerCase();

    if (!q) {
      searchResults.innerHTML = `
        <span>Popular:</span>
        <a href="shop.html?category=necklaces">Necklaces</a>
        <a href="shop.html?view=coming">Coming soon</a>`;
      return;
    }

    const matches = products.filter((product) =>
      `${product.name} ${product.description} ${product.category} ${product.materials}`
        .toLowerCase()
        .includes(q)
    );

    searchResults.innerHTML = matches.length
      ? matches
          .map(
            (product) =>
              `<a href="product.html?id=${encodeURIComponent(product.id)}">${product.name}</a>`
          )
          .join("")
      : `<span class="search-empty">No finished pieces match “${query.replaceAll("<", "&lt;")}” yet.</span>`;
  };

  searchInput?.addEventListener("input", () => renderSearch(searchInput.value));
  $("[data-search-form]")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const q = searchInput?.value.trim() || "";
    window.location.href = q ? `shop.html?q=${encodeURIComponent(q)}` : "shop.html";
  });

  /* ---------------------------------------------------------------------
     Add to cart + quantity
     --------------------------------------------------------------------- */
  $$("[data-add-to-cart]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!store) return;
      const id = button.dataset.id;
      const qtyOutput = $("[data-qty-output]");
      const qty = qtyOutput ? Math.max(1, Number(qtyOutput.textContent) || 1) : 1;
      const result = store.add(id, qty);
      showToast(result.message);
      if (result.ok) openLayer(cartDrawer);
    });
  });

  const qtyOutput = $("[data-qty-output]");
  const qtyRoot = qtyOutput?.closest(".qty");
  const maxQty = Math.max(1, Number(qtyRoot?.dataset.max) || 1);
  let qty = 1;

  $$("[data-qty]").forEach((button) => {
    button.addEventListener("click", () => {
      qty = Math.min(maxQty, Math.max(1, qty + Number(button.dataset.qty)));
      if (qtyOutput) qtyOutput.textContent = String(qty);
    });
  });

  /* ---------------------------------------------------------------------
     Accordions
     --------------------------------------------------------------------- */
  $$(".acc-trigger").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const item = trigger.closest(".acc-item");
      const group = trigger.closest(".accordion");
      $$(".acc-item", group).forEach((other) => {
        if (other !== item) other.classList.remove("is-open");
      });
      item?.classList.toggle("is-open");
      trigger.setAttribute("aria-expanded", String(item?.classList.contains("is-open")));
    });
  });

  /* ---------------------------------------------------------------------
     Forms: newsletter, contact, checkout
     --------------------------------------------------------------------- */
  const emailValid = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

  const setFormMessage = (container, message, type = "") => {
    let status = container?.querySelector("[data-form-message]");
    if (container && !status) {
      status = document.createElement("div");
      status.className = "form-status";
      status.setAttribute("data-form-message", "");
      container.appendChild(status);
    }
    if (!status) return;
    status.textContent = message;
    status.className = `form-status${type ? ` is-${type}` : ""}`;
    status.hidden = false;
  };

  $$("[data-newsletter]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const input = $("input[type='email']", form);
      const value = input?.value.trim() || "";
      const wrap = form.closest("section") || form.parentElement;

      if (!emailValid(value)) {
        setFormMessage(wrap, "Please enter a valid email address.", "error");
        input?.focus();
        return;
      }

      if (!config.newsletterEndpoint) {
        setFormMessage(
          wrap,
          "Thank you — your invitation request has been noted for our next studio release.",
          "success"
        );
        form.reset();
        return;
      }

      try {
        const response = await fetch(config.newsletterEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: value })
        });
        if (!response.ok) throw new Error("Request failed");
        setFormMessage(wrap, "Thank you — you're on the list.", "success");
        form.reset();
      } catch (error) {
        setFormMessage(wrap, "We could not add you to the list. Please try again later.", "error");
      }
    });
  });

  $$("[data-contact-form]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const name = $("[name='name']", form)?.value.trim();
      const email = $("[name='email']", form)?.value.trim();
      const message = $("[name='message']", form)?.value.trim();

      if (!name || !emailValid(email) || !message) {
        setFormMessage(form, "Please add your name, a valid email address and a message.", "error");
        return;
      }

      if (!config.contactEndpoint) {
        setFormMessage(
          form,
          "Thank you — your studio note has been received. We will follow up with personal sizing and crafting details.",
          "success"
        );
        form.reset();
        return;
      }

      try {
        const response = await fetch(config.contactEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, message })
        });
        if (!response.ok) throw new Error("Request failed");
        setFormMessage(form, "Thank you — your message has been sent to the studio.", "success");
        form.reset();
      } catch (error) {
        setFormMessage(form, "Your message could not be sent. Please try again later.", "error");
      }
    });
  });

  const checkoutForm = $("[data-checkout-form]");
  if (checkoutForm) {
    const requiredFields = $$("[required]", checkoutForm);

    const markInvalid = (field, invalid) => {
      const wrap = field.closest(".field");
      wrap?.classList.toggle("has-error", invalid);
      field.setAttribute("aria-invalid", String(invalid));
      let error = wrap?.querySelector(".field-error");
      if (invalid && !error) {
        error = document.createElement("span");
        error.className = "field-error";
        error.textContent = "This field is required.";
        wrap?.appendChild(error);
      }
      if (!invalid) error?.remove();
    };

    requiredFields.forEach((field) => {
      field.addEventListener("input", () => {
        if (field.value.trim()) markInvalid(field, false);
      });
    });

    checkoutForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!store || store.count() === 0) {
        setFormMessage(checkoutForm, "Your edit is empty. Add a piece before checkout.", "error");
        return;
      }

      requiredFields.forEach((field) => markInvalid(field, !field.value.trim()));
      const invalid = requiredFields.filter((field) => !field.value.trim());
      if (invalid.length) {
        setFormMessage(checkoutForm, "Please complete the required delivery details.", "error");
        invalid[0].focus();
        return;
      }

      const email = $("[name='email']", checkoutForm);
      if (email && !emailValid(email.value.trim())) {
        markInvalid(email, true);
        setFormMessage(checkoutForm, "Please enter a valid email address.", "error");
        email.focus();
        return;
      }

      const result = $("[data-checkout-result]");
      const name = $("[name='firstName']", checkoutForm)?.value.trim() || "there";
      if (result) {
        result.hidden = false;
        result.innerHTML = `
          <h2>Studio inquiry recorded.</h2>
          <p>Thank you, ${name.replaceAll("<", "&lt;")}. Your edit and delivery preferences have been saved for bespoke studio confirmation. No payment has been taken at this step.</p>
          <p>Our studio will confirm custom sizing, private pricing and tracked dispatch directly with you.</p>
          <a href="shop.html">Continue exploring the studio</a>`;
        result.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setFormMessage(
        checkoutForm,
        "Thank you — your bespoke studio inquiry is recorded. No card was charged.",
        "success"
      );
    });
  }

  /* ---------------------------------------------------------------------
     Pointer polish: magnetic buttons, 3D tilt, ripples
     --------------------------------------------------------------------- */
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  $$(".btn, .text-btn, .icon-btn")
    .filter((el) => !el.disabled)
    .forEach((el) => {
      el.classList.add("is-magnetic");
      el.addEventListener("pointermove", (event) => {
        if (event.pointerType !== "mouse" || reducedMotion.matches) return;
        const rect = el.getBoundingClientRect();
        const x = (event.clientX - rect.left - rect.width / 2) * 0.17;
        const y = (event.clientY - rect.top - rect.height / 2) * 0.17;
        el.style.translate = `${clamp(x, -6, 6).toFixed(2)}px ${clamp(y, -6, 6).toFixed(2)}px`;
      });
      el.addEventListener("pointerleave", () => {
        el.style.translate = "0px 0px";
      });
    });

  $$(".product, .cat, .insta-item, .look-media").forEach((el) => {
    el.classList.add("is-tilt");
    el.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse" && !reducedMotion.matches) el.classList.add("is-tilting");
    });
    el.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || reducedMotion.matches) return;
      const rect = el.getBoundingClientRect();
      const px = (event.clientX - rect.left) / rect.width - 0.5;
      const py = (event.clientY - rect.top) / rect.height - 0.5;
      const strength = el.classList.contains("look-media") || el.classList.contains("insta-item") ? 4.2 : 6;
      el.style.setProperty("--tilt-x", `${(-py * strength).toFixed(2)}deg`);
      el.style.setProperty("--tilt-y", `${(px * strength).toFixed(2)}deg`);
    });
    el.addEventListener("pointerleave", () => {
      el.classList.remove("is-tilting");
      el.style.setProperty("--tilt-x", "0deg");
      el.style.setProperty("--tilt-y", "0deg");
    });
  });

  const rippleEls = $$(".btn, .text-btn, button.option-btn, .buy-shop").filter((el) => !el.disabled);

  rippleEls.forEach((el) => {
    el.classList.add("has-ripple");
    const content = document.createElement("span");
    content.className = "btn-content";
    while (el.firstChild) content.appendChild(el.firstChild);
    el.appendChild(content);

    const spawnRipple = (clientX, clientY) => {
      if (reducedMotion.matches) return;
      const rect = el.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 1.9;
      const ripple = document.createElement("span");
      ripple.className = "ripple";
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${clientX - rect.left - size / 2}px`;
      ripple.style.top = `${clientY - rect.top - size / 2}px`;
      el.insertBefore(ripple, content);
      ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
    };

    el.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      spawnRipple(event.clientX, event.clientY);
    });

    el.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const rect = el.getBoundingClientRect();
      spawnRipple(rect.left + rect.width / 2, rect.top + rect.height / 2);
    });
  });

  /* ---------------------------------------------------------------------
     Hotspots in Look section
     --------------------------------------------------------------------- */
  const hotspots = $$(".hotspot");
  if (hotspots.length) {
    hotspots.forEach((pin) => {
      pin.addEventListener("click", () => {
        hotspots.forEach((other) => other.classList.toggle("is-active", other === pin));
      });
    });
  }

  /* ---------------------------------------------------------------------
     Scroll progress hairline, hero depth parallax & editorial reveals
     --------------------------------------------------------------------- */
  if (!reducedMotion.matches) {
    const progressBar = document.createElement("div");
    progressBar.className = "scroll-progress";
    progressBar.setAttribute("aria-hidden", "true");
    document.body.appendChild(progressBar);

    const hero = $(".hero");
    let ticking = false;
    const syncScrollMotion = () => {
      ticking = false;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;
      progressBar.style.setProperty("--scroll-progress", ratio.toFixed(4));

      if (hero) {
        const offset = Math.min(28, Math.max(-12, window.scrollY * 0.045));
        hero.style.setProperty("--hero-parallax", `${offset.toFixed(1)}px`);
      }
    };

    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(syncScrollMotion);
      }
    }, { passive: true });
    syncScrollMotion();
  }

  /* Editorial left/right slide reveals are choreographed by GSAP + ScrollTrigger in motion.js. */
})();


