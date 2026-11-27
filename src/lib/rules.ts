// Pure restaurant rules (no database access). Times are shop-local wall-clock treated as UTC (documented simplification).

export type OrderStatus = "RECEIVED" | "ACCEPTED" | "PREPARING" | "READY" | "DISPATCHED" | "PICKED_UP" | "COMPLETED" | "CANCELLED";
export type Fulfillment = "DELIVERY" | "PICKUP";

export type Hours = Record<number, { open: number; close: number }>; // minutes from midnight, weekday 0 = Sunday

/** "2:11:00-21:00,3:11:00-21:00" -> { 2: {open: 660, close: 1260}, ... } */
export function parseHours(s: string): Hours {
  const out: Hours = {};
  for (const part of s.split(",").map((p) => p.trim()).filter(Boolean)) {
    const m = /^([0-6]):(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(part);
    if (!m) continue;
    out[Number(m[1])] = { open: Number(m[2]) * 60 + Number(m[3]), close: Number(m[4]) * 60 + Number(m[5]) };
  }
  return out;
}

export const SLOT_MIN = 15;

/** Requested-time slots (minutes) for a weekday: from opening to (closing - cutoff), every 15 minutes. */
export function slotsFor(hours: Hours, weekday: number, cutoffMin: number): number[] {
  const h = hours[weekday];
  if (!h) return [];
  const out: number[] = [];
  for (let t = h.open; t <= h.close - cutoffMin; t += SLOT_MIN) out.push(t);
  return out;
}

export type SlotCheck = "OK" | "CLOSED" | "OUTSIDE_HOURS" | "CUTOFF" | "TOO_SOON" | "TOO_FAR" | "BAD_SLOT";

/**
 * Validates a requested date + time against opening hours, the cut-off, the minimum preparation time and the booking horizon.
 * `now` is a Date treated as shop-local wall-clock.
 */
export function checkRequestedTime(
  req: { date: string; minutes: number },
  s: { hours: Hours; cutoffMin: number; prepMin: number; deliveryMin: number },
  fulfillment: Fulfillment,
  now: Date,
  horizonDays = 7,
): SlotCheck {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.date) || !Number.isInteger(req.minutes) || req.minutes % SLOT_MIN !== 0) return "BAD_SLOT";
  const requestedAt = new Date(new Date(`${req.date}T00:00:00.000Z`).getTime() + req.minutes * 60_000);
  const weekday = requestedAt.getUTCDay();
  const h = s.hours[weekday];
  if (!h) return "CLOSED";
  if (req.minutes < h.open || req.minutes > h.close) return "OUTSIDE_HOURS";
  if (req.minutes > h.close - s.cutoffMin) return "CUTOFF";
  const minAt = now.getTime() + (s.prepMin + (fulfillment === "DELIVERY" ? s.deliveryMin : 0)) * 60_000;
  if (requestedAt.getTime() < minAt) return "TOO_SOON";
  if (requestedAt.getTime() > now.getTime() + horizonDays * 86_400_000) return "TOO_FAR";
  return "OK";
}

export type Group = { id: string; minSelect: number; maxSelect: number; options: { id: string; priceDeltaCents: number; available: boolean }[] };

export type ModifierCheck = { ok: true; deltaCents: number } | { ok: false; reason: "UNKNOWN_OPTION" | "UNAVAILABLE_OPTION" | "TOO_FEW" | "TOO_MANY" };

/** Checks selected option ids against the item's modifier groups (min/max per group, availability) and sums price deltas. */
export function checkModifiers(groups: Group[], selected: string[]): ModifierCheck {
  const ids = new Set(selected);
  if (ids.size !== selected.length) return { ok: false, reason: "UNKNOWN_OPTION" };
  const known = new Map<string, { groupId: string; delta: number; available: boolean }>();
  for (const g of groups) for (const o of g.options) known.set(o.id, { groupId: g.id, delta: o.priceDeltaCents, available: o.available });
  let delta = 0;
  const perGroup = new Map<string, number>();
  for (const id of selected) {
    const o = known.get(id);
    if (!o) return { ok: false, reason: "UNKNOWN_OPTION" };
    if (!o.available) return { ok: false, reason: "UNAVAILABLE_OPTION" };
    perGroup.set(o.groupId, (perGroup.get(o.groupId) ?? 0) + 1);
    delta += o.delta;
  }
  for (const g of groups) {
    const n = perGroup.get(g.id) ?? 0;
    if (n < g.minSelect) return { ok: false, reason: "TOO_FEW" };
    if (n > g.maxSelect) return { ok: false, reason: "TOO_MANY" };
  }
  return { ok: true, deltaCents: delta };
}

export type Zone = { id: string; name: string; postcodes: string; feeCents: number; freeOverCents: number | null; minOrderCents: number; active: boolean };

export function findZone(zones: Zone[], postcode: string): Zone | null {
  const pc = postcode.replace(/\s+/g, "");
  return zones.find((z) => z.active && z.postcodes.split(",").map((p) => p.trim()).filter(Boolean).some((p) => pc.startsWith(p))) ?? null;
}

export function deliveryFee(zone: Zone | null, fulfillment: Fulfillment, subtotalCents: number): number {
  if (fulfillment === "PICKUP" || !zone) return 0;
  return zone.freeOverCents != null && subtotalCents >= zone.freeOverCents ? 0 : zone.feeCents;
}

export function nextStatus(s: OrderStatus, f: Fulfillment): OrderStatus | null {
  switch (s) {
    case "RECEIVED": return "ACCEPTED";
    case "ACCEPTED": return "PREPARING";
    case "PREPARING": return "READY";
    case "READY": return f === "DELIVERY" ? "DISPATCHED" : "PICKED_UP";
    case "DISPATCHED":
    case "PICKED_UP": return "COMPLETED";
    default: return null;
  }
}

export function canTransition(from: OrderStatus, to: OrderStatus, f: Fulfillment): boolean {
  if (to === "CANCELLED") return from === "RECEIVED" || from === "ACCEPTED";
  return nextStatus(from, f) === to;
}
