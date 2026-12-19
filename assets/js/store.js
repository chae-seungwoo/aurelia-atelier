/* Aurelia Atelier — local cart state for Signature pieces and saved DIY strands. */
(function () {
  "use strict";
  const KEY = "aurelia.cart.v1";
  const config = window.AURELIA_CONFIG || {};
  const readRaw = () => {
    try { return JSON.parse(window.localStorage.getItem(KEY) || "[]"); }
    catch (_) { return []; }
  };
  const writeRaw = (value) => {
    try { window.localStorage.setItem(KEY, JSON.stringify(value)); } catch (_) { /* in-memory use remains available */ }
  };
  const products = () => (window.AURELIA_PRODUCTS || []).filter((p) => p.published);
  const findProduct = (id) => products().find((p) => p.id === id);
  const previewLimit = () => Math.max(1, Number(config.cartPreviewMax) || 10);
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const clean = (rows) => {
    const result = [];
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      const qty = Math.min(previewLimit(), Math.max(1, Math.floor(Number(row.qty) || 1)));
      if (row.type === "diy" && row.design && Array.isArray(row.design.sequence)) {
        result.push({ type: "diy", id: String(row.id || `diy-${Date.now()}-${result.length}`), qty, design: row.design });
        return;
      }
      const product = findProduct(row.id);
      if (!product || product.stock === 0) return;
      result.push({ id: product.id, qty: Math.min(qty, product.stock == null ? previewLimit() : product.stock) });
    });
    return result;
  };
  let items = clean(readRaw());
  const formatMoney = (value) => {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "Price on request";
    return new Intl.NumberFormat(config.locale || "en-US", { style: "currency", currency: config.currency || "USD" }).format(Number(value));
  };
  const asLine = (row) => {
    if (row.type === "diy") {
      const design = row.design;
      const product = { id: row.id, name: design.name || "Untitled strand", image: design.image || "assets/img/mirror-trio.jpg", alt: "User-designed bead strand", category: "DIY · made to order", isDIY: true };
      const unitTotal = design.priceTotal == null ? null : Number(design.priceTotal);
      return { ...row, product, diyDesign: design, lineTotal: unitTotal == null ? null : unitTotal * row.qty };
    }
    const product = findProduct(row.id);
    if (!product) return null;
    const lineTotal = product.price == null ? null : Number(product.price) * row.qty;
    return { ...row, product, lineTotal };
  };
  const getItems = () => items.map(asLine).filter(Boolean);
  const count = () => items.reduce((sum, row) => sum + row.qty, 0);
  const subtotal = () => {
    const lines = getItems();
    if (!lines.length || lines.some((line) => line.lineTotal === null)) return lines.length ? null : 0;
    return lines.reduce((sum, line) => sum + line.lineTotal, 0);
  };
  const snapshot = () => ({ items: getItems(), count: count(), subtotal: subtotal(), hasPricePending: getItems().some((line) => line.lineTotal === null) });
  const persist = () => {
    writeRaw(items);
    window.dispatchEvent(new CustomEvent("cart:updated", { detail: snapshot() }));
  };
  const add = (id, qty = 1) => {
    const product = findProduct(id);
    if (!product) return { ok: false, message: "This piece is not available." };
    const existing = items.find((row) => row.type !== "diy" && row.id === id);
    const next = (existing ? existing.qty : 0) + Math.max(1, Math.floor(Number(qty) || 1));
    const max = product.stock == null ? previewLimit() : Number(product.stock);
    if (max === 0 || next > max) return { ok: false, message: `Small-batch limit: ${max} per inquiry.` };
    if (existing) existing.qty = next; else items.push({ id, qty: Math.max(1, Math.floor(Number(qty) || 1)) });
    persist();
    return { ok: true, message: `${product.name} added to your edit.` };
  };
  const addDIY = (design) => {
    if (!design || !Array.isArray(design.sequence) || !design.sequence.length) return { ok: false, message: "Add a few beads before saving your strand." };
    const id = `diy-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    items.push({ type: "diy", id, qty: 1, design: clone({ ...design, name: String(design.name || "Untitled strand").slice(0, 60) }) });
    persist();
    return { ok: true, id, message: "Your strand and its bead list were added to the edit." };
  };
  const setQty = (id, quantity) => {
    const row = items.find((item) => item.id === id);
    if (!row) return { ok: false, message: "This piece is not in your edit." };
    const qty = Math.floor(Number(quantity) || 0);
    if (qty <= 0) return remove(id);
    if (qty > previewLimit()) return { ok: false, message: `Small-batch limit: ${previewLimit()} per inquiry.` };
    if (!row.type && findProduct(id)?.stock != null && qty > findProduct(id).stock) return { ok: false, message: `Only ${findProduct(id).stock} available.` };
    row.qty = qty;
    persist();
    return { ok: true };
  };
  const remove = (id) => {
    const line = getItems().find((item) => item.id === id);
    items = items.filter((row) => row.id !== id);
    persist();
    return { ok: true, message: line ? `${line.product.name} removed.` : "Removed." };
  };
  const clear = () => { items = []; persist(); };
  window.AureliaStore = { add, addDIY, setQty, remove, clear, getItems, count, subtotal, formatMoney, findProduct, getSnapshot: snapshot, storageKey: KEY };
  writeRaw(items);
})();
