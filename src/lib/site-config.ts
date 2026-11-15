/**
 * Marketing copy values that are still being decided.
 * Anything marked TODO shows on the live landing page; fill these in before launch.
 */
export const siteConfig = {
  // TODO: real support inbox
  contactEmail: "[EMAIL]",
  hubUrl: "https://vikidemyhub.com",

  pricing: {
    // TODO: yearly saving, e.g. "17"
    yearlySavingPercent: "[X]",
    basic: {
      // TODO: Naira amounts, e.g. "5,000"
      monthly: "[PRICE]",
      yearly: "[PRICE]",
      // TODO: e.g. "10"
      studentLimit: "Up to [X] students",
    },
    pro: {
      monthly: "[PRICE]",
      yearly: "[PRICE]",
      // TODO: e.g. "Unlimited students"
      studentLimit: "[UNLIMITED / X] students",
    },
  },
} as const;
