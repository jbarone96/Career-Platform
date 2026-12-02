export const brand = {
  name: "Mission 2030",
  shortName: "M2030",
  internalName: "career-platform",
  organization: "Sine Innovations",

  tagline: "Your next move starts here.",

  description:
    "A data-driven career intelligence platform for tracking, analyzing, and optimizing your job search.",

  url:
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000",

  assets: {
    logo: "/brand/logo.svg",
    logoDark: "/brand/logo-dark.svg",
    logoLight: "/brand/logo-light.svg",
    icon: "/brand/icon.svg",
    wordmark: "/brand/wordmark.svg",
  },
} as const;

export type BrandConfig = typeof brand;