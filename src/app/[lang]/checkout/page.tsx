import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { CheckoutForm } from "./CheckoutForm";

export const metadata: Metadata = { robots: { index: false, follow: true } };

export default async function CheckoutPage({ params }: PageProps<"/[lang]/checkout">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-4xl font-bold">{d.checkout.title}</h1>
      <CheckoutForm lang={lang} dict={d.checkout} cartLabels={{ empty: d.cart.empty, menu: d.nav.menu, loading: d.cart.loading }} />
    </div>
  );
}
