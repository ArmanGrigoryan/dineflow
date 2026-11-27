import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { canTransition, checkModifiers, checkRequestedTime, deliveryFee, findZone, parseHours, type Fulfillment, type OrderStatus } from "@/lib/rules";

export class OrderError extends Error {
  constructor(
    public code: "INVALID" | "EMPTY_CART" | "UNAVAILABLE" | "BAD_OPTIONS" | "NO_ZONE" | "MIN_ORDER" | "CLOSED" | "OUTSIDE_HOURS" | "CUTOFF" | "TOO_SOON" | "TOO_FAR" | "BAD_SLOT" | "SLOT_FULL" | "NOT_FOUND" | "BAD_TRANSITION",
    public detail?: string,
  ) {
    super(code);
  }
}

export const cartLine = z.object({ itemId: z.string().min(1), options: z.array(z.string()).max(30).default([]), quantity: z.number().int().min(1).max(20) });
export type CartLine = z.infer<typeof cartLine>;

export async function getSettings() {
  return (await db.setting.findUnique({ where: { id: 1 } })) ?? { id: 1, hours: "2:11:00-21:00,3:11:00-21:00,4:11:00-21:00,5:11:00-22:00,6:11:00-22:00,0:12:00-20:00", cutoffMin: 30, prepMin: 20, deliveryMin: 20, maxPerSlot: 4 };
}

/** Prices every line from the database (base price + chosen modifier deltas). Client-side prices are never trusted. */
export async function priceCart(cart: unknown, fulfillment: Fulfillment, postcode?: string) {
  const parsed = z.array(cartLine).min(1).max(30).safeParse(cart);
  if (!parsed.success) throw new OrderError(Array.isArray(cart) && cart.length === 0 ? "EMPTY_CART" : "INVALID");
  const items = await db.menuItem.findMany({ where: { id: { in: [...new Set(parsed.data.map((l) => l.itemId))] } }, include: { groups: { include: { options: true } } } });
  const lines = parsed.data.map((l) => {
    const item = items.find((i) => i.id === l.itemId);
    if (!item || !item.available) throw new OrderError("UNAVAILABLE", l.itemId);
    const check = checkModifiers(item.groups, l.options);
    if (!check.ok) throw new OrderError("BAD_OPTIONS", `${l.itemId}:${check.reason}`);
    const chosen = item.groups.flatMap((g) => g.options).filter((o) => l.options.includes(o.id));
    return { item, quantity: l.quantity, options: chosen, unitPriceCents: item.priceCents + check.deltaCents };
  });
  const subtotalCents = lines.reduce((s, l) => s + l.unitPriceCents * l.quantity, 0);
  const zones = await db.deliveryZone.findMany();
  const zone = fulfillment === "DELIVERY" ? findZone(zones, postcode ?? "") : null;
  if (fulfillment === "DELIVERY" && !zone) throw new OrderError("NO_ZONE");
  if (zone && subtotalCents < zone.minOrderCents) throw new OrderError("MIN_ORDER", String(zone.minOrderCents));
  const fee = deliveryFee(zone, fulfillment, subtotalCents);
  return { lines, zone, subtotalCents, deliveryCents: fee, totalCents: subtotalCents + fee };
}

export const orderInput = z.object({
  cart: z.array(cartLine).min(1).max(30),
  fulfillment: z.enum(["DELIVERY", "PICKUP"]),
  customerName: z.string().trim().min(2).max(80),
  customerEmail: z.string().trim().email().max(120),
  customerPhone: z.string().trim().max(30).optional(),
  addressLine: z.string().trim().max(120).optional(),
  postcode: z.string().trim().max(10).optional(),
  city: z.string().trim().max(60).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  minutes: z.number().int().min(0).max(24 * 60),
  notes: z.string().trim().max(300).optional(),
  locale: z.enum(["en", "nl", "fr"]).default("en"),
});

export async function createOrder(raw: unknown, now = new Date()) {
  const parsed = orderInput.safeParse(raw);
  if (!parsed.success) throw new OrderError("INVALID");
  const input = parsed.data;
  if (input.fulfillment === "DELIVERY" && (!input.addressLine || !input.postcode || !input.city)) throw new OrderError("INVALID");

  const settings = await getSettings();
  const slot = checkRequestedTime({ date: input.date, minutes: input.minutes }, { hours: parseHours(settings.hours), cutoffMin: settings.cutoffMin, prepMin: settings.prepMin, deliveryMin: settings.deliveryMin }, input.fulfillment, now);
  if (slot !== "OK") throw new OrderError(slot);

  const priced = await priceCart(input.cart, input.fulfillment, input.postcode);
  const requestedAt = new Date(new Date(`${input.date}T00:00:00.000Z`).getTime() + input.minutes * 60_000);
  const token = randomBytes(18).toString("base64url");

  return db.$transaction(async (tx) => {
    // Serialize orders for the same day so the per-slot capacity cannot be exceeded.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"dineflow:" + input.date}))`;
    const inSlot = await tx.order.count({ where: { requestedAt, status: { not: "CANCELLED" } } });
    if (inSlot >= settings.maxPerSlot) throw new OrderError("SLOT_FULL");

    const order = await tx.order.create({
      data: {
        token, fulfillment: input.fulfillment, customerName: input.customerName, customerEmail: input.customerEmail.toLowerCase(), customerPhone: input.customerPhone || null,
        addressLine: input.fulfillment === "DELIVERY" ? input.addressLine : null, postcode: input.fulfillment === "DELIVERY" ? input.postcode : null, city: input.fulfillment === "DELIVERY" ? input.city : null,
        zoneId: priced.zone?.id ?? null, requestedAt, notes: input.notes || null, subtotalCents: priced.subtotalCents, deliveryCents: priced.deliveryCents, totalCents: priced.totalCents, locale: input.locale,
        items: {
          create: priced.lines.map((l) => ({
            itemId: l.item.id, name: l.item.nameEn, unitPriceCents: l.unitPriceCents, quantity: l.quantity,
            modifiers: { create: l.options.map((o) => ({ optionId: o.id, name: o.nameEn, deltaCents: o.priceDeltaCents })) },
          })),
        },
      },
    });
    await tx.activityLog.create({ data: { actor: "customer", action: "order.received", entity: "Order", entityId: order.id, detail: `#${order.orderNo} ${input.fulfillment} ${input.date} ${input.minutes}` } });
    return order;
  });
}

export async function changeOrderStatus(orderId: string, to: OrderStatus, actor: string) {
  return db.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: orderId } });
    if (!o) throw new OrderError("NOT_FOUND");
    if (!canTransition(o.status as OrderStatus, to, o.fulfillment as Fulfillment)) throw new OrderError("BAD_TRANSITION");
    const now = new Date();
    // Timestamps are stored when the step happens, so preparation time is measured, not guessed.
    const stamp = to === "ACCEPTED" ? { acceptedAt: now } : to === "READY" ? { readyAt: now } : to === "COMPLETED" ? { completedAt: now } : {};
    const updated = await tx.order.update({ where: { id: orderId }, data: { status: to, ...stamp } });
    await tx.activityLog.create({ data: { actor, action: `order.${to.toLowerCase()}`, entity: "Order", entityId: orderId, detail: `#${o.orderNo} ${o.status} -> ${to}` } });
    return updated;
  });
}

export async function cancelOrderByToken(token: string) {
  const o = await db.order.findUnique({ where: { token } });
  if (!o) throw new OrderError("NOT_FOUND");
  if (o.status === "CANCELLED") return o;
  return changeOrderStatus(o.id, "CANCELLED", "customer");
}
