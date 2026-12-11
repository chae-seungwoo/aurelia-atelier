/* Aurelia Atelier — global configuration.
   Replace the placeholder values below when the real services are connected. */
window.AURELIA_CONFIG = {
  brandName: "Aurelia Atelier",
  currency: "USD",
  locale: "en-US",

  /* No real prices have been supplied yet.
     Set pricesConfirmed to true only after the price fields in products.js are real. */
  pricesConfirmed: false,
  /* Quantity cap while stock is unknown (cart preview only). */
  cartPreviewMax: 10,

  /* Payment is deliberately not simulated. Set this only after connecting a provider. */
  paymentProvider: null,
  checkoutEnabled: false,

  /* Newsletter / contact endpoints. Leave null until a real service is connected. */
  newsletterEndpoint: null,
  contactEndpoint: null,

  /* Social URLs. Leave null to render a clearly marked "pending" control,
     rather than a link to a fake account. */
  instagramUrl: null,
  tiktokUrl: null,
  pinterestUrl: null,

  contactEmail: null,

  shipping: {
    note: "Shipping rates are confirmed at checkout.",
    methods: []
  },

  policiesUpdated: "Draft — requires business and legal review"
};

