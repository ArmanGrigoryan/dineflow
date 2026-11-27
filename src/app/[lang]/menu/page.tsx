import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { Dish } from "@/components/Dish";
import { db } from "@/lib/db";
import { alternates, formatPrice, pick, siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/menu">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return {
    title: d.meta.menuTitle,
    description: d.meta.menuDesc,
    alternates: alternates(lang, "/menu"),
    openGraph: { title: d.meta.menuTitle, description: d.meta.menuDesc, url: `/${lang}/menu`, locale: lang },
  };
}

export default async function Menu({ params }: PageProps<"/[lang]/menu">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, include: { items: { orderBy: { priceCents: "asc" } } } });
  const allergenName = (a: string) => (d.menu.allergenNames as Record<string, string>)[a] ?? a;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Menu",
    inLanguage: lang,
    hasMenuSection: categories.map((c) => ({
      "@type": "MenuSection",
      name: pick(c, "name", lang),
      hasMenuItem: c.items.map((i) => ({
        "@type": "MenuItem",
        name: pick(i, "name", lang),
        description: pick(i, "desc", lang),
        offers: { "@type": "Offer", price: (i.priceCents / 100).toFixed(2), priceCurrency: "EUR", url: `${siteUrl}/${lang}/menu/${i.slug}` },
        ...(i.dietary.includes("vegan") ? { suitableForDiet: "https://schema.org/VeganDiet" } : i.dietary.includes("vegetarian") ? { suitableForDiet: "https://schema.org/VegetarianDiet" } : {}),
      })),
    })),
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <h1 className="text-4xl font-bold">{d.menu.title}</h1>
      <p className="mt-2 text-sm text-muted">{d.home.allergen}</p>
      {categories.map((c) => (
        <section key={c.id} className="mt-10" aria-labelledby={`cat-${c.slug}`}>
          <h2 id={`cat-${c.slug}`} className="border-b-2 border-charcoal pb-1 text-2xl font-bold">{pick(c, "name", lang)}</h2>
          <ul className="mt-4 grid gap-4 md:grid-cols-2">
            {c.items.map((i) => (
              <li key={i.id} className={`card flex gap-4 !p-3 ${i.available ? "" : "opacity-60"}`}>
                <Dish hue={i.hue} className="size-24 shrink-0 rounded" />
                <div className="flex-1">
                  <h3 className="text-lg font-bold"><Link href={`/${lang}/menu/${i.slug}`} className="hover:underline">{pick(i, "name", lang)}</Link></h3>
                  <p className="text-sm text-muted">{pick(i, "desc", lang)}</p>
                  <p className="mt-1 text-xs">
                    {i.dietary.map((x) => <span key={x} className="mr-1 rounded bg-ok px-1.5 py-0.5 font-semibold text-white">{(d.menu.dietaryNames as Record<string, string>)[x] ?? x}</span>)}
                    {i.allergens.length > 0 ? `${d.menu.allergens}: ${i.allergens.map(allergenName).join(", ")}` : d.menu.noAllergens}
                  </p>
                  <p className="mt-2 flex items-center justify-between">
                    <strong>{formatPrice(i.priceCents, lang)}</strong>
                    {i.available ? <Link href={`/${lang}/menu/${i.slug}`} className="btn !min-h-[36px] !px-3">{d.menu.customise}</Link> : <span className="font-semibold text-danger">{d.menu.soldOut}</span>}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
