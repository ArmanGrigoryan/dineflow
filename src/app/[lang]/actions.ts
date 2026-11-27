"use server";

import { db } from "@/lib/db";
import { OrderError, cancelOrderByToken, createOrder, getSettings, priceCart } from "@/lib/orders";
import { checkModifiers, checkRequestedTime, parseHours, slotsFor } from "@/lib/rules";
import { pick, type Lang } from "@/lib/site";

type Line = { itemId: string; options: string[]; quantity: number };
const keyOf = (l: { itemId: string; options: string[] }) => `${l.itemId}|${[...l.options].sort().join(",")}`;

/** Cart lines with current names and prices. Lines that can no longer be ordered are reported so the client can drop them. */
export async function cartDetails(lang: Lang, lines: Line[]) {
  const items = await db.menuItem.findMany({ where: { id: { in: lines.map((l) => l.itemId).slice(0, 30) } }, include: { groups: { include: { options: true } } } });
  const out: { key: string; itemId: string; options: string[]; quantity: number; name: string; optionNames: string[]; unitPriceCents: number; hue: number }[] = [];
  const gone: string[] = [];
  for (const l of lines) {
    const item = items.find((i) => i.id === l.itemId);
    const check = item ? checkModifiers(item.groups, l.options) : null;
    if (!item || !item.available || !check || !check.ok) {
      gone.push(keyOf(l));
      continue;
    }
    const chosen = item.groups.flatMap((g) => g.options).filter((o) => l.options.includes(o.id));
    out.push({ key: keyOf(l), itemId: l.itemId, options: l.options, quantity: l.quantity, name: pick(item, "name", lang), optionNames: chosen.map((o) => pick(o, "name", lang)), unitPriceCents: item.priceCents + check.deltaCents, hue: item.hue });
  }
  return { lines: out, gone };
}

/** Time slots that can still be ordered for a date (opening hours, cut-off, preparation time, slot capacity). */
export async function daySlots(date: string, fulfillment: "DELIVERY" | "PICKUP") {
  const s = await getSettings();
  const hours = parseHours(s.hours);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { slots: [] as number[], closeMinutes: null as number | null };
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  const now = new Date();
  const all = slotsFor(hours, weekday, s.cutoffMin);
  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const taken = await db.order.groupBy({ by: ["requestedAt"], where: { requestedAt: { gte: dayStart, lt: new Date(dayStart.getTime() + 86_400_000) }, status: { not: "CANCELLED" } }, _count: true });
  const slots = all.filter((m) => {
    if (checkRequestedTime({ date, minutes: m }, { hours, cutoffMin: s.cutoffMin, prepMin: s.prepMin, deliveryMin: s.deliveryMin }, fulfillment, now) !== "OK") return false;
    const at = new Date(dayStart.getTime() + m * 60_000).getTime();
    return (taken.find((t) => t.requestedAt.getTime() === at)?._count ?? 0) < s.maxPerSlot;
  });
  return { slots, closeMinutes: hours[weekday] ? hours[weekday].close : null };
}

export async function quote(lines: Line[], fulfillment: "DELIVERY" | "PICKUP", postcode: string) {
  try {
    const q = await priceCart(lines, fulfillment, postcode);
    return { ok: true as const, subtotalCents: q.subtotalCents, deliveryCents: q.deliveryCents, totalCents: q.totalCents, zone: q.zone?.name ?? null };
  } catch (e) {
    if (e instanceof OrderError && e.code === "MIN_ORDER") return { ok: false as const, code: e.code, minCents: Number(e.detail ?? 0) };
    return { ok: false as const, code: e instanceof OrderError ? e.code : "INVALID", minCents: 0 };
  }
}

export type PlaceError = "unavailable" | "options" | "zone" | "minOrder" | "closed" | "outside" | "cutoff" | "tooSoon" | "tooFar" | "time" | "slotFull" | "empty" | "name" | "email" | "address" | "generic";
export type PlaceResult = { ok: true; token: string } | { ok: false; error: PlaceError };

export async function placeOrder(input: Record<string, unknown>): Promise<PlaceResult> {
  try {
    const o = await createOrder(input);
    return { ok: true, token: o.token };
  } catch (e) {
    if (e instanceof OrderError) {
      const map: Record<string, PlaceError> = {
        UNAVAILABLE: "unavailable", BAD_OPTIONS: "options", NO_ZONE: "zone", MIN_ORDER: "minOrder", CLOSED: "closed", OUTSIDE_HOURS: "outside", CUTOFF: "cutoff", TOO_SOON: "tooSoon", TOO_FAR: "tooFar", BAD_SLOT: "time", SLOT_FULL: "slotFull", EMPTY_CART: "empty",
      };
      if (map[e.code]) return { ok: false, error: map[e.code] };
      if (e.code === "INVALID") {
        if (String(input.customerName ?? "").trim().length < 2) return { ok: false, error: "name" };
        if (!/^\S+@\S+\.\S+$/.test(String(input.customerEmail ?? "").trim())) return { ok: false, error: "email" };
        return { ok: false, error: "address" };
      }
    }
    console.error("placeOrder failed", e);
    return { ok: false, error: "generic" };
  }
}

export async function cancelOrder(token: string) {
  try {
    await cancelOrderByToken(token);
    return { ok: true as const };
  } catch {
    return { ok: false as const };
  }
}
