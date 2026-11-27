import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { DishForm } from "./DishForm";
import { Dish } from "@/components/Dish";
import { db } from "@/lib/db";
import { alternates, formatPrice, pick, siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/menu/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) return {};
  const i = await db.menuItem.findUnique({ where: { slug } });
  if (!i) return {};
  const title = pick(i, "name", lang);
  const description = pick(i, "desc", lang);
  return { title, description, alternates: alternates(lang, `/menu/${slug}`), openGraph: { title, description, url: `/${lang}/menu/${slug}`, locale: lang } };
}

export default async function DishPage({ params }: PageProps<"/[lang]/menu/[slug]">) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const item = await db.menuItem.findUnique({ where: { slug }, include: { groups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } } } });
  if (!item) notFound();
  const allergenName = (a: string) => (d.menu.allergenNames as Record<string, string>)[a] ?? a;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "MenuItem",
    name: pick(item, "name", lang),
    description: pick(item, "desc", lang),
    offers: { "@type": "Offer", price: (item.priceCents / 100).toFixed(2), priceCurrency: "EUR", availability: item.available ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", url: `${siteUrl}/${lang}/menu/${item.slug}` },
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Link href={`/${lang}/menu`} className="underline">← {d.menu.back}</Link>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <Dish hue={item.hue} className="h-auto w-full rounded" />
        <div>
          <h1 className="text-4xl font-bold">{pick(item, "name", lang)}</h1>
          <p className="mt-2 text-muted">{pick(item, "desc", lang)}</p>
          <p className="mt-2 text-sm">{item.allergens.length > 0 ? `${d.menu.allergens}: ${item.allergens.map(allergenName).join(", ")}` : d.menu.noAllergens}</p>
          <p className="mt-2 text-2xl font-bold">{formatPrice(item.priceCents, lang)}</p>
          {!item.available ? (
            <p className="err mt-4 text-base" role="status">{d.menu.unavailable}</p>
          ) : (
            <DishForm
              lang={lang}
              itemId={item.id}
              basePrice={item.priceCents}
              labels={{ add: d.menu.add, added: d.menu.added, viewCart: d.menu.viewCart, quantity: d.menu.quantity, required: d.menu.required, optional: d.menu.optional, one: d.menu.chooseOne, upTo: d.menu.chooseUpTo, soldOut: d.menu.soldOut, fix: d.menu.fixErrors }}
              groups={item.groups.map((g) => ({
                id: g.id, name: pick(g, "name", lang), min: g.minSelect, max: g.maxSelect,
                options: g.options.map((o) => ({ id: o.id, name: pick(o, "name", lang), delta: o.priceDeltaCents, deltaLabel: o.priceDeltaCents ? `+${formatPrice(o.priceDeltaCents, lang)}` : "", available: o.available })),
              }))}
            />
          )}
        </div>
      </div>
    </div>
  );
}
