export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const locales = ["en", "nl", "fr"] as const;
export type Lang = (typeof locales)[number];

/** hreflang alternates + canonical for a locale-relative path ("" for home). */
export function alternates(lang: Lang, path = "") {
  return {
    canonical: `/${lang}${path}`,
    languages: {
      en: `/en${path}`,
      nl: `/nl${path}`,
      fr: `/fr${path}`,
      "x-default": `/en${path}`,
    },
  };
}

export function formatPrice(cents: number, lang: Lang) {
  return new Intl.NumberFormat(lang === "en" ? "en-BE" : `${lang}-BE`, { style: "currency", currency: "EUR" }).format(cents / 100);
}

export const pick = <T extends Record<string, unknown>>(row: T, base: string, lang: Lang) =>
  row[`${base}${lang === "en" ? "En" : lang === "nl" ? "Nl" : "Fr"}`] as string;
