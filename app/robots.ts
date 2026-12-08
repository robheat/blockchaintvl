import type { MetadataRoute } from "next";

const BASE_URL = "https://www.chaintvl.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Every chain pair, range and metric is its own /compare?... URL, all
      // rendered on demand and all canonical to /compare. Crawling them is an
      // endless run of server renders for pages that never rank.
      disallow: "/compare?",
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  };
}
