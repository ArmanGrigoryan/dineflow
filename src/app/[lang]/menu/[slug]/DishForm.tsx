"use client";

import Link from "next/link";
import { useState } from "react";
import { cart } from "@/lib/cart";

type Opt = { id: string; name: string; delta: number; deltaLabel: string; available: boolean };
type Group = { id: string; name: string; min: number; max: number; options: Opt[] };
type Labels = { add: string; added: string; viewCart: string; quantity: string; required: string; optional: string; one: string; upTo: string; soldOut: string; fix: string };

export function DishForm({ lang, itemId, basePrice, groups, labels }: { lang: string; itemId: string; basePrice: number; groups: Group[]; labels: Labels }) {
  // Pre-select the first available option of single-choice required groups so the common case is one click.
  const [picked, setPicked] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(groups.map((g) => [g.id, g.min === 1 && g.max === 1 ? [g.options.find((o) => o.available)?.id ?? ""].filter(Boolean) : []])),
  );
  const [qty, setQty] = useState(1);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState(false);

  const toggle = (g: Group, id: string) => {
    setDone(false);
    setProblem(false);
    setPicked((p) => {
      const cur = p[g.id] ?? [];
      if (g.max === 1) return { ...p, [g.id]: [id] };
      return { ...p, [g.id]: cur.includes(id) ? cur.filter((x) => x !== id) : cur.length < g.max ? [...cur, id] : cur };
    });
  };
  const valid = groups.every((g) => (picked[g.id]?.length ?? 0) >= g.min);
  const delta = groups.flatMap((g) => g.options).filter((o) => Object.values(picked).flat().includes(o.id)).reduce((s, o) => s + o.delta, 0);
  const total = new Intl.NumberFormat(`${lang}-BE`, { style: "currency", currency: "EUR" }).format(((basePrice + delta) * qty) / 100);

  return (
    <div className="mt-4">
      {groups.map((g) => (
        <fieldset key={g.id} className="mb-4">
          <legend className="label">{g.name} <span className="text-sm font-normal text-muted">({g.min >= 1 ? labels.required : labels.optional}{g.max === 1 ? ` · ${labels.one}` : ` · ${labels.upTo.replace("{n}", String(g.max))}`})</span></legend>
          <div className="grid gap-2">
            {g.options.map((o) => (
              <label key={o.id} className={`flex cursor-pointer items-center gap-3 rounded border border-line bg-white p-3 has-[:checked]:border-charcoal has-[:checked]:ring-2 has-[:checked]:ring-brass ${o.available ? "" : "opacity-60"}`}>
                <input type={g.max === 1 ? "radio" : "checkbox"} name={g.id} className="size-5" disabled={!o.available} checked={picked[g.id]?.includes(o.id) ?? false} onChange={() => toggle(g, o.id)} />
                <span className="flex-1 font-semibold">{o.name}</span>
                <span className="text-sm text-muted">{o.available ? o.deltaLabel : labels.soldOut}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="label" htmlFor="qty">{labels.quantity}</label>
          <input id="qty" type="number" min={1} max={20} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} className="field w-24" />
        </div>
        <button type="button" className="btn" onClick={() => { if (!valid) return setProblem(true); cart.add(itemId, Object.values(picked).flat(), qty); setDone(true); }}>
          {labels.add} · <span data-testid="dish-total">{total}</span>
        </button>
      </div>
      <p className="mt-3 min-h-6" role="status" aria-live="polite">
        {problem && <span className="err">{labels.fix}</span>}
        {done && (<><span className="font-semibold text-ok">{labels.added}</span>{" · "}<Link href={`/${lang}/cart`} className="underline">{labels.viewCart}</Link></>)}
      </p>
    </div>
  );
}
