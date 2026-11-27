"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Dish } from "@/components/Dish";
import { cart, lineKey, useCart } from "@/lib/cart";
import { cartDetails } from "../actions";

type Labels = { empty: string; remove: string; subtotal: string; checkout: string; continue: string; loading: string; problem: string; qty: string; menu: string };
type Row = Awaited<ReturnType<typeof cartDetails>>["lines"][number];

const euro = (c: number, lang: string) => new Intl.NumberFormat(`${lang}-BE`, { style: "currency", currency: "EUR" }).format(c / 100);

export function CartView({ lang, labels }: { lang: "en" | "nl" | "fr"; labels: Labels }) {
  const lines = useCart();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [removed, setRemoved] = useState(false);
  const key = JSON.stringify(lines);

  useEffect(() => {
    let cancelled = false;
    cartDetails(lang, JSON.parse(key)).then((r) => {
      if (cancelled) return;
      setRows(r.lines);
      if (r.gone.length) {
        cart.removeMany(r.gone); // drop dishes that are sold out or whose options changed
        setRemoved(true);
      }
    });
    return () => { cancelled = true; };
  }, [key, lang]);

  if (rows === null && lines.length > 0) return <p className="text-muted">{labels.loading}</p>;
  const shown = lines.length === 0 ? [] : (rows ?? []);
  const subtotal = shown.reduce((s, r) => s + r.unitPriceCents * r.quantity, 0);

  return (
    <div>
      {removed && <p className="err mb-4 text-base" role="status">{labels.problem}</p>}
      {shown.length === 0 ? (
        <div>
          <p className="text-muted">{labels.empty}</p>
          <Link href={`/${lang}/menu`} className="btn mt-4">{labels.menu}</Link>
        </div>
      ) : (
        <>
          <ul className="grid gap-3">
            {shown.map((r) => (
              <li key={r.key} className="card flex flex-wrap items-center gap-4 !p-3">
                <Dish hue={r.hue} className="size-20 rounded" />
                <div className="flex-1">
                  <p className="font-bold">{r.name}</p>
                  {r.optionNames.length > 0 && <p className="text-sm text-muted">{r.optionNames.join(", ")}</p>}
                  <p className="text-sm text-muted">{euro(r.unitPriceCents, lang)}</p>
                </div>
                <input type="number" min={1} max={20} value={r.quantity} aria-label={`${labels.qty}: ${r.name}`} className="field w-20" onChange={(e) => cart.set(lineKey(r), Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
                <p className="w-24 text-right font-bold">{euro(r.unitPriceCents * r.quantity, lang)}</p>
                <button type="button" className="btn btn-ghost !min-h-[36px] !px-3" onClick={() => cart.remove(lineKey(r))}>{labels.remove}</button>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex justify-between text-xl font-bold"><span>{labels.subtotal}</span><span data-testid="cart-subtotal">{euro(subtotal, lang)}</span></p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/${lang}/checkout`} className="btn">{labels.checkout}</Link>
            <Link href={`/${lang}/menu`} className="btn btn-ghost">{labels.continue}</Link>
          </div>
        </>
      )}
    </div>
  );
}
