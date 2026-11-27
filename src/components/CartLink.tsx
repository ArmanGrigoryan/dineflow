"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";

export function CartLink({ lang, label }: { lang: string; label: string }) {
  const lines = useCart();
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  return (
    <Link href={`/${lang}/cart`} className="btn" aria-label={`${label} (${count})`}>
      {label} <span aria-hidden="true" className="rounded-full bg-white/25 px-2 text-sm" data-testid="cart-count">{count}</span>
    </Link>
  );
}
