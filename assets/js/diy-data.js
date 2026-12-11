/* Replace this illustrative bead library with confirmed studio inventory.
   All unverified material names, diameters and prices are null by design. */
window.AURELIA_BEADS = [
  { id: "rose-cloud", name: "Rose Cloud", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Rose", meaning: "A soft note of welcome", theme: "self-kindness", swatch: "#c98e8a" },
  { id: "blush-petal", name: "Blush Petal", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Rose", meaning: "A small beginning", theme: "self-kindness", swatch: "#dfb0a5" },
  { id: "warm-sand", name: "Warm Sand", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Neutral", meaning: "Room to take your time", theme: "slow-down", swatch: "#c7b397" },
  { id: "green-leaf", name: "Green Leaf", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Green", meaning: "A pocket of green", theme: "slow-down", swatch: "#758268" },
  { id: "olive-window", name: "Olive Window", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Green", meaning: "A moment to look again", theme: "slow-down", swatch: "#929579" },
  { id: "honey-note", name: "Honey Note", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Gold tone", meaning: "A wish sent warmly", theme: "good-wishes", swatch: "#bd965b" },
  { id: "cream-day", name: "Cream Day", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Neutral", meaning: "A little breathing room", theme: "slow-down", swatch: "#e4d7c2" },
  { id: "apricot-dawn", name: "Apricot Dawn", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Apricot", meaning: "A warm thought for later", theme: "good-wishes", swatch: "#dc9f75" },
  { id: "rain-soft", name: "Rain Soft", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Blue grey", meaning: "A quieter pace", theme: "slow-down", swatch: "#8c9a9a" },
  { id: "petal-light", name: "Petal Light", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Cream", meaning: "A note of kindness", theme: "self-kindness", swatch: "#e6cdbb" },
  { id: "olive-gift", name: "Olive Gift", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Green", meaning: "Thinking of you", theme: "good-wishes", swatch: "#61705e" },
  { id: "apricot-hour", name: "Apricot Hour", material: "Studio palette", diameterMm: null, unitPrice: null, color: "Apricot", meaning: "A bright little pause", theme: "self-kindness", swatch: "#d88768" }
];

window.AURELIA_RECIPES = [
  { id: "morning-letter", name: "A Morning Letter", note: "Rose, cream and warm neutrals for a gentle start.", sequence: ["rose-cloud", "warm-sand", "blush-petal", "cream-day", "rose-cloud", "petal-light", "warm-sand", "blush-petal", "cream-day", "rose-cloud", "warm-sand", "petal-light"] },
  { id: "green-hour", name: "A Green Hour", note: "A quiet green palette with space between the tones.", sequence: ["green-leaf", "olive-window", "warm-sand", "cream-day", "green-leaf", "rain-soft", "olive-window", "warm-sand", "green-leaf", "cream-day", "olive-window", "rain-soft"] },
  { id: "warm-wish", name: "A Warm Wish", note: "Apricot and cream gathered for someone on your mind.", sequence: ["apricot-dawn", "cream-day", "honey-note", "petal-light", "apricot-hour", "warm-sand", "honey-note", "cream-day", "apricot-dawn", "petal-light", "warm-sand", "apricot-hour"] }
];

window.AURELIA_DIY_CONFIG = {
  currency: "USD",
  assemblyFee: null,
  currencyNote: "Currency follows the store setting. Confirm rates before taking orders."
};
