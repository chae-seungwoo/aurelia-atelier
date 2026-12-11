/* Aurelia Atelier — one source for confirmed catalogue facts and editorial copy.
   Unknown business details stay null / explicitly marked as unconfirmed. */
window.AURELIA_CATEGORIES = [
  { id: "necklaces", name: "Necklaces", description: "The Signature first edit." }
];

window.AURELIA_PRODUCTS = [
  {
    id: "rose-01", originalName: "Rosé Garden", name: "A Letter to the Morning",
    line: "signature", category: "necklaces", price: null,
    image: "assets/img/sq-rose.jpg", gallery: ["assets/img/detail-rose.jpg", "assets/img/sq-rose.jpg"],
    alt: "Rose-toned beaded necklace with warm metal spacers on linen",
    promise: "A small reminder that a softer beginning still counts.",
    story: "The morning does not always arrive all at once. Sometimes it is only a pale light at the edge of the curtains, and the decision to begin with one kind thing. This strand gathers rose-toned beads and warm accents into a gentle rhythm, each colour allowed to keep its own quiet. It was imagined for the days when you want to meet yourself without a list of things to fix. Wear it close to a familiar shirt, or let it accompany a slower start. It asks for nothing more than a little room to begin again.",
    forMoment: "For a new chapter, a thoughtful gift, or a morning you would like to meet gently.",
    materialMeaning: "The rose and warm-metal palette is a visual note of tenderness and welcome; it is a design meaning, not a material or wellness claim.",
    materials: "Confirmed on enquiry", dimensions: "Confirmed on enquiry", stock: null,
    stockLabel: "Availability: on enquiry", published: true, isNew: false,
    badge: "Signature · 01", sortOrder: 1, themes: ["self-kindness", "slow-down"]
  },
  {
    id: "jade-02", originalName: "Jade Court", name: "A Quiet Green Hour",
    line: "signature", category: "necklaces", price: null,
    image: "assets/img/sq-jade.jpg", gallery: ["assets/img/banner-jade.jpg", "assets/img/detail-jade.jpg", "assets/img/sq-jade.jpg"],
    alt: "Green patterned beaded necklace with warm metal spacers on linen",
    promise: "A little green space to return to, wherever the day finds you.",
    story: "There is a particular quiet in looking through leaves: the world is still moving, but the eye finds one small place to rest. A Quiet Green Hour takes its cue from patterned green beads and warm accents, arranged with enough variation to feel collected rather than exact. The story is not about escaping a busy day; it is about carrying a small reminder to pause inside it. Wear it for a walk, a desk-side afternoon, or a visit with someone who makes you feel at home. Its green is a colour to notice, not a promise to change how you feel.",
    forMoment: "For a walk between plans, a considered present, or an ordinary afternoon that deserves a pause.",
    materialMeaning: "Green pattern and warm accents suggest a pocket of visual calm; the exact bead and finding materials remain to be confirmed.",
    materials: "Confirmed on enquiry", dimensions: "Confirmed on enquiry", stock: null,
    stockLabel: "Availability: on enquiry", published: true, isNew: false,
    badge: "Signature · 02", sortOrder: 2, themes: ["slow-down", "good-wishes"]
  },
  {
    id: "apricot-03", originalName: "Apricot Bloom", name: "The First Warm Day",
    line: "signature", category: "necklaces", price: null,
    image: "assets/img/sq-apricot.jpg", gallery: ["assets/img/product-apricot.jpg", "assets/img/detail-apricot.jpg", "assets/img/sq-apricot.jpg"],
    alt: "Apricot and cream beaded necklace with warm metal spacers on linen",
    promise: "For noticing the good that is already here, in small pieces.",
    story: "A first warm day can be ordinary: the walk home takes the longer route, a window stays open, a cup of tea cools beside a book. The First Warm Day brings apricot and cream tones together in a light, sunlit arrangement, with room for each shade to show. It was imagined as a keepsake for people who collect small comforts rather than grand occasions. Give it to someone beginning a new season, or wear it when you want colour near your collar without needing to make a statement. The beads hold a palette and a memory, not a promise of a particular outcome.",
    forMoment: "For a personal milestone, an easy weekend, or a gift that says I thought of you.",
    materialMeaning: "Apricot and cream are used here as a warm, hopeful colour story; bead composition and metal type are still unconfirmed.",
    materials: "Confirmed on enquiry", dimensions: "Confirmed on enquiry", stock: null,
    stockLabel: "Availability: on enquiry", published: true, isNew: false,
    badge: "Signature · 03", sortOrder: 3, themes: ["self-kindness", "good-wishes"]
  }
];

/* B line: palette studies only, not confirmed inventory or purchasable SKUs.
   Names and one-line companions can be kept while construction details are gathered. */
window.AURELIA_ESSENTIALS = [
  { id: "morning-mist", name: "Morning Mist", image: "assets/img/sq-jade.jpg", alt: "Soft green palette study", palette: "Soft green", line: "A quiet colour to keep close on an ordinary morning." },
  { id: "rose-rain", name: "Rose Rain", image: "assets/img/sq-rose.jpg", alt: "Rose-toned palette study", palette: "Rose", line: "A light touch of colour, made for easy everyday layering." },
  { id: "apricot-light", name: "Apricot Light", image: "assets/img/sq-apricot.jpg", alt: "Apricot and cream palette study", palette: "Apricot & cream", line: "An uncomplicated little warmth for the pieces you already love." }
];

window.AURELIA_THEMES = [
  { id: "slow-down", name: "Settle into the day", note: "A green hour, a softer pace, a little space between plans.", productIds: ["jade-02", "rose-01"], recipeId: "green-hour" },
  { id: "wind-down", name: "Ease into evening", note: "A small colour ritual for closing the day at your own pace.", productIds: ["rose-01", "apricot-03"], recipeId: "morning-letter" },
  { id: "good-wishes", name: "Send a small wish", note: "Colour chosen with someone in mind, for an occasion or no occasion at all.", productIds: ["apricot-03", "jade-02"], recipeId: "warm-wish" },
  { id: "self-kindness", name: "Make room for yourself", note: "A gentle beginning, a familiar ritual, something that feels like yours.", productIds: ["rose-01", "apricot-03"], recipeId: "morning-letter" }
];

window.AURELIA_COMING_SOON = [
  { name: "The Window Garden", story: "A small study in green and the shifting light that finds it." },
  { name: "After the Rain", story: "A future palette gathered around the quiet colours left behind by rain." },
  { name: "A Note for Later", story: "A keepsake in progress for the words we mean to say in person." }
];
