import type { MetadataRoute } from "next";
import { locales, siteUrl } from "@/lib/site";

// Public pages only. Admin, login, booking tokens and manage pages are deliberately excluded.
const paths = ["", "/shop"];

export default function sitemap(): MetadataRoute.Sitemap {
  return paths.flatMap((p) =>
    locales.map((l) => ({
      url: `${siteUrl}/${l}${p}`,
      changeFrequency: "weekly" as const,
      priority: p === "" ? 1 : 0.7,
      alternates: { languages: Object.fromEntries(locales.map((x) => [x, `${siteUrl}/${x}${p}`])) },
    })),
  );
}
