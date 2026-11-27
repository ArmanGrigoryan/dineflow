import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "./dictionaries";
import { Dish } from "@/components/Dish";
import { getSettings } from "@/lib/orders";
import { parseHours } from "@/lib/rules";
import { alternates, siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return {
    title: d.meta.homeTitle,
    description: d.meta.homeDesc,
    alternates: alternates(lang),
    openGraph: { title: d.meta.homeTitle, description: d.meta.homeDesc, url: `/${lang}`, locale: lang },
    twitter: { title: d.meta.homeTitle, description: d.meta.homeDesc },
  };
}

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const EN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const settings = await getSettings();
  const hours = parseHours(settings.hours);
  const order = [1, 2, 3, 4, 5, 6, 0];

  // Structured data mirrors the real settings. No address, rating or phone is invented.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: "DineFlow Demo Kitchen",
    description: d.meta.homeDesc,
    url: `${siteUrl}/${lang}`,
    inLanguage: lang,
    hasMenu: `${siteUrl}/${lang}/menu`,
    openingHoursSpecification: order.filter((wd) => hours[wd]).map((wd) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: EN_DAYS[wd], opens: hm(hours[wd].open), closes: hm(hours[wd].close) })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="bg-charcoal text-[#fbf6ee]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#f2b84b]">{d.home.eyebrow}</p>
            <h1 className="text-4xl font-bold leading-tight md:text-6xl">{d.home.title}</h1>
            <p className="mt-5 max-w-lg text-lg text-[#e2d8c8]">{d.home.lead}</p>
            <Link href={`/${lang}/menu`} className="btn mt-8 !bg-[#f2b84b] !border-[#f2b84b] !text-[#23201d]">{d.home.cta}</Link>
          </div>
          <div aria-hidden="true" className="mx-auto grid w-full max-w-sm grid-cols-2 gap-3">
            {[8, 28, 12, 55].map((h) => <Dish key={h} hue={h} className="h-auto w-full rounded" />)}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-4 py-12 md:grid-cols-3">
        <div className="card">
          <h2 className="text-xl font-bold">{d.home.hoursTitle}</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {order.map((wd) => (
              <div key={wd} className="contents">
                <dt className="font-semibold">{d.days[wd]}</dt>
                <dd>{hours[wd] ? `${hm(hours[wd].open)} – ${hm(hours[wd].close)}` : d.home.closed}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-muted">{d.home.hoursNote.replace("{n}", String(settings.cutoffMin))}</p>
        </div>
        <div className="card"><h2 className="text-xl font-bold">{d.home.deliveryTitle}</h2><p className="mt-2 text-muted">{d.home.delivery}</p></div>
        <div className="card"><h2 className="text-xl font-bold">{d.home.allergenTitle}</h2><p className="mt-2 text-muted">{d.home.allergen}</p></div>
      </section>
    </>
  );
}
