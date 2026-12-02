import { brand } from "@/config/brand";

export const siteConfig = {
  name: brand.name,
  description: brand.description,
  url: brand.url,

  metadata: {
    title: {
      default: brand.name,
      template: `%s | ${brand.name}`,
    },
    description: brand.description,
    applicationName: brand.name,
    creator: brand.organization,
  },
} as const;

export type SiteConfig = typeof siteConfig;