import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { CartView } from "./CartView";

export const metadata: Metadata = { robots: { index: false, follow: true } };

export default async function CartPage({ params }: PageProps<"/[lang]/cart">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-4xl font-bold">{d.cart.title}</h1>
      <CartView lang={lang} labels={{ ...d.cart, menu: d.nav.menu }} />
    </div>
  );
}
