# Aurelia Atelier · local preview

This is the static first version of Aurelia Atelier. It keeps the supplied HTML, local fonts, image assets, shared header and existing no-payment checkout review. No framework or build step is required.

## Run locally

From this folder:

```powershell
python -m http.server 8080
```

Open `http://localhost:8080/` for the home page, `http://localhost:8080/diy.html` for the bead worktable, or `http://localhost:8080/shop.html` for the collection.

## Data files

- `assets/js/products.js` — three Signature products and their individual stories; confirmed prices, materials, dimensions and stock stay `null` / `TODO: 待补充`.
- `assets/js/diy-data.js` — replaceable bead palette and three starting recipes. Material, diameter and unit price fields are intentionally unconfirmed.
- `assets/js/config.js` — currency, service endpoints, shipping and checkout placeholders.
- `assets/js/store.js` — local product and DIY cart state (`aurelia.cart.v1`).
- `assets/js/diy.js` — editor, estimates and device-local saved designs (`aurelia.designs.v1`, `aurelia.diy.pricing.v1`).

On the DIY page, open **Set confirmed bead sizes and prices** to enter studio-confirmed values. The estimator remains `TODO: 待补充` until every chosen bead and the assembly fee have a value. These entries are saved only in the current browser. They are not official product prices.

Essentials shown on the site are named palette studies, not confirmed SKUs or stock. The Coming Soon notes have no price or launch date. Newsletter/contact endpoints, social URLs, email, shipping rates, production timing and final policy text remain unconfigured. Checkout validates and reviews details locally; it does not place an order or take payment.

## DIY worktable

`diy.html` is a local-first bead editor built around a circular cord:

- The ring is an SVG braided rope with two woven strands, a small clasp and a loose end.
- Adding a bead from the library creates a **flying bead** that travels from the swatch to the ring, then settles with a small bounce.
- Existing beads **FLIP** to their new positions instead of jumping.
- Applying a recipe places its beads **one at a time**, with staggered flight and a soft rope tug on each landing.
- The rope draws itself in on page load; motion is disabled under `prefers-reduced-motion`.
- All original DIY functions remain: recipes, filters, drag/swap, undo, clear, name, save, load, pricing setup and add-to-cart.

Implementation files: `assets/js/diy.js`, `assets/css/diy.css`, `assets/js/diy-data.js`.
The homepage Custom Strand card now links directly to `diy.html`, and the same link is in the header and footer.

## Existing pages

`index.html`, `shop.html`, `product.html?id=rose-01`, `cart.html`, `checkout.html`, `diy.html`, `about.html`, `contact.html`, `faq.html`, `shipping.html`, `returns.html`, `privacy.html`, and `terms.html`.
