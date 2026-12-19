/* Aurelia Atelier — one source for confirmed catalogue facts and editorial copy.
   Unknown business details stay null / explicitly marked TODO. */
window.AURELIA_CATEGORIES = [
  { id: "necklaces", name: "Necklaces", description: "The Signature first edit." },
  { id: "bracelets", name: "Bracelets", description: "Multi-strand colour studies on the mirror tray." }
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
    materials: "TODO: 待补充", dimensions: "TODO: 待补充", stock: null,
    stockLabel: "Availability: TODO: 待补充", published: true, isNew: false,
    badge: "Signature · 01", sortOrder: 1, themes: ["self-kindness", "slow-down"]
  },
  {
    id: "jade-02", originalName: "Jade Court", name: "A Quiet Green Hour",
    line: "signature", category: "necklaces", price: null,
    image: "assets/img/card-jade-mirror.jpg",
    gallery: [
      "assets/img/jade-mirror-detail.jpg",
      "assets/img/jade-mirror-full.jpg",
      "assets/img/jade-clasp-macro.jpg",
      "assets/img/jade-mirror-portrait.jpg",
      "assets/img/jade-mirror-vertical.jpg",
      "assets/img/mirror-trio.jpg"
    ],
    alt: "Green patterned beaded strand with rose tube beads and gold-tone clasp on a vintage mirror tray",
    promise: "A little green space to return to, wherever the day finds you.",
    story: "There is a particular quiet in looking through leaves: the world is still moving, but the eye finds one small place to rest. A Quiet Green Hour takes its cue from patterned green beads and warm accents, arranged with enough variation to feel collected rather than exact. The story is not about escaping a busy day; it is about carrying a small reminder to pause inside it. Wear it for a walk, a desk-side afternoon, or a visit with someone who makes you feel at home. Its green is a colour to notice, not a promise to change how you feel.",
    forMoment: "For a walk between plans, a considered present, or an ordinary afternoon that deserves a pause.",
    materialMeaning: "Green pattern and warm accents suggest a pocket of visual calm; the exact bead and finding materials remain to be confirmed.",
    materials: "TODO: 待补充", dimensions: "TODO: 待补充", stock: null,
    stockLabel: "Availability: TODO: 待补充", published: true, isNew: false,
    badge: "Signature · 02", sortOrder: 2, themes: ["slow-down", "good-wishes"]
  },
  {
    id: "apricot-03", originalName: "Apricot Bloom", name: "The First Warm Day",
    line: "signature", category: "necklaces", price: null,
    image: "assets/img/card-apricot-mirror.jpg",
    gallery: [
      "assets/img/apricot-mirror-wide.jpg",
      "assets/img/apricot-mirror-angle.jpg",
      "assets/img/apricot-mirror-detail.jpg",
      "assets/img/mirror-trio.jpg",
      "assets/img/product-apricot.jpg"
    ],
    alt: "Pastel apricot and rose speckled beaded strand with gold-tone floral caps on a vintage mirror tray",
    promise: "For noticing the good that is already here, in small pieces.",
    story: "A first warm day can be ordinary: the walk home takes the longer route, a window stays open, a cup of tea cools beside a book. The First Warm Day brings apricot and cream tones together in a light, sunlit arrangement, with room for each shade to show. It was imagined as a keepsake for people who collect small comforts rather than grand occasions. Give it to someone beginning a new season, or wear it when you want colour near your collar without needing to make a statement. The beads hold a palette and a memory, not a promise of a particular outcome.",
    forMoment: "For a personal milestone, an easy weekend, or a gift that says I thought of you.",
    materialMeaning: "Apricot and cream are used here as a warm, hopeful colour story; bead composition and metal type are still unconfirmed.",
    materials: "TODO: 待补充", dimensions: "TODO: 待补充", stock: null,
    stockLabel: "Availability: TODO: 待补充", published: true, isNew: false,
    badge: "Signature · 03", sortOrder: 3, themes: ["self-kindness", "good-wishes"]
  },
  {
    id: "amber-04", originalName: "Amber Study", name: "Late Light in Honey",
    line: "signature", category: "bracelets", price: null,
    image: "assets/img/amber-mirror-detail.jpg",
    gallery: [
      "assets/img/amber-mirror-detail.jpg",
      "assets/img/mirror-trio.jpg",
      "assets/img/jade-group-angle.jpg"
    ],
    alt: "Warm honey and amber-toned translucent beaded bracelet with banded dark focal bead on a vintage mirror tray",
    promise: "A pocket of late-afternoon amber, coiled close to the wrist.",
    story: "There is a short hour before dusk when the light turns honeyed and everything on the table casts a longer shadow. Late Light in Honey gathers translucent golden beads around a deep banded focal bead so each turn of the wrist catches a slightly different warmth. Set on our mirror tray alongside the first necklace stories, it opens the bracelet shelf with the same unhurried attention to colour and clasp detail.",
    forMoment: "For quiet evenings, layered autumn sleeves, or gifting a warm note without an occasion.",
    materialMeaning: "Honey, amber and dark banded tones evoke late-afternoon warmth; confirmed bead and metal materials remain TODO: 待补充.",
    materials: "TODO: 待补充", dimensions: "TODO: 待补充", stock: null,
    stockLabel: "Availability: TODO: 待补充", published: true, isNew: true,
    badge: "New · Bracelet", sortOrder: 4, themes: ["wind-down", "good-wishes"]
  }
];

/* B line: palette studies only, not confirmed inventory or purchasable SKUs.
   Names and one-line companions can be kept while construction details are gathered. */
window.AURELIA_ESSENTIALS = [
  { id: "morning-mist", name: "Morning Mist", image: "assets/img/sq-jade-mirror.jpg", alt: "Green floral beaded study on mirror tray", palette: "Soft green", line: "A quiet colour to keep close on an ordinary morning." },
  { id: "rose-rain", name: "Rose Rain", image: "assets/img/sq-apricot-mirror.jpg", alt: "Pastel rose and apricot beaded study on mirror tray", palette: "Rose", line: "A light touch of colour, made for easy everyday layering." },
  { id: "apricot-light", name: "Amber Light", image: "assets/img/sq-amber-mirror.jpg", alt: "Honey amber beaded study on mirror tray", palette: "Honey & amber", line: "An uncomplicated little warmth for the pieces you already love." }
];

window.AURELIA_THEMES = [
  { id: "slow-down", name: "Settle into the day", note: "A green hour, a softer pace, a little space between plans.", productIds: ["jade-02", "rose-01"], recipeId: "green-hour" },
  { id: "wind-down", name: "Ease into evening", note: "A small colour ritual for closing the day at your own pace.", productIds: ["amber-04", "rose-01", "apricot-03"], recipeId: "morning-letter" },
  { id: "good-wishes", name: "Send a small wish", note: "Colour chosen with someone in mind, for an occasion or no occasion at all.", productIds: ["apricot-03", "amber-04", "jade-02"], recipeId: "warm-wish" },
  { id: "self-kindness", name: "Make room for yourself", note: "A gentle beginning, a familiar ritual, something that feels like yours.", productIds: ["rose-01", "apricot-03"], recipeId: "morning-letter" }
];

window.AURELIA_COMING_SOON = [
  { name: "The Window Garden", story: "A small study in green and the shifting light that finds it." },
  { name: "After the Rain", story: "A future palette gathered around the quiet colours left behind by rain." },
  { name: "A Note for Later", story: "A keepsake in progress for the words we mean to say in person." }
];
