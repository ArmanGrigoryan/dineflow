import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { OrderError, cancelOrderByToken, changeOrderStatus, createOrder, priceCart } from "@/lib/orders";

// Runs against the demo database (seeded). Times are injected through `now`, far in the future, so the real clock never interferes.
const NOW = new Date("2030-06-03T08:00:00.000Z"); // Monday 08:00 (shop closed on Mondays in the demo)
const WED = "2030-06-05";
const emailDomain = "@dineflow-test.example";
const id: Record<string, string> = {};
const opt: Record<string, string> = {};
let settingsBackup: { hours: string; cutoffMin: number; prepMin: number; deliveryMin: number; maxPerSlot: number };

const base = (over: Record<string, unknown> = {}) => ({
  cart: [{ itemId: id.burger, options: [opt.regular], quantity: 1 }], fulfillment: "PICKUP" as const, customerName: "Test Diner", customerEmail: `diner${emailDomain}`,
  date: WED, minutes: 12 * 60, locale: "en" as const, ...over,
});
const cleanup = async () => {
  const orders = await db.order.findMany({ where: { customerEmail: { endsWith: emailDomain } }, select: { id: true } });
  await db.order.deleteMany({ where: { id: { in: orders.map((o) => o.id) } } });
};

beforeAll(async () => {
  const item = async (slug: string) => (await db.menuItem.findUniqueOrThrow({ where: { slug } })).id;
  id.burger = await item("classic-burger");
  id.soup = await item("tomato-soup");
  const o = async (nameEn: string) => (await db.modifierOption.findFirstOrThrow({ where: { nameEn } })).id;
  opt.regular = await o("Regular");
  opt.large = await o("Large (double patty)");
  opt.cheese = await o("Cheese");
  opt.egg = await o("Fried egg");
  opt.bacon = await o("Bacon");
  opt.jalapenos = await o("Jalapeños");
  opt.pizza26 = await o("26 cm");
  const s = await db.setting.findUniqueOrThrow({ where: { id: 1 } });
  settingsBackup = { hours: s.hours, cutoffMin: s.cutoffMin, prepMin: s.prepMin, deliveryMin: s.deliveryMin, maxPerSlot: s.maxPerSlot };
  await cleanup();
});
afterAll(async () => {
  await cleanup();
  await db.setting.update({ where: { id: 1 }, data: settingsBackup });
  await db.menuItem.updateMany({ data: { available: true } });
  await db.$disconnect();
});

describe("server-side pricing and modifiers", () => {
  it("prices a large burger with extras (1450 + 400 + 100 + 120) x 2", async () => {
    const q = await priceCart([{ itemId: id.burger, options: [opt.large, opt.cheese, opt.egg], quantity: 2 }], "PICKUP");
    expect(q.subtotalCents).toBe(2070 * 2);
    expect(q.deliveryCents).toBe(0);
  });
  it("rejects a missing required choice, too many extras, an unavailable option and a foreign option", async () => {
    const bad = (options: string[]) => priceCart([{ itemId: id.burger, options, quantity: 1 }], "PICKUP");
    await expect(bad([])).rejects.toMatchObject({ code: "BAD_OPTIONS" }); // size is required
    await expect(bad([opt.regular, opt.cheese, opt.egg, opt.bacon, opt.cheese])).rejects.toMatchObject({ code: "BAD_OPTIONS" });
    await expect(bad([opt.regular, opt.jalapenos])).rejects.toMatchObject({ code: "BAD_OPTIONS" }); // sold out
    await expect(bad([opt.regular, opt.pizza26])).rejects.toMatchObject({ code: "BAD_OPTIONS" }); // belongs to another dish
  });
  it("ignores client-supplied prices", async () => {
    const o = await createOrder({ ...base({ unitPriceCents: 1, totalCents: 1 }) }, NOW);
    expect(o.totalCents).toBe(1450);
  });
  it("does not sell unavailable dishes", async () => {
    await db.menuItem.update({ where: { id: id.soup }, data: { available: false } });
    await expect(priceCart([{ itemId: id.soup, options: [], quantity: 1 }], "PICKUP")).rejects.toMatchObject({ code: "UNAVAILABLE" });
    await db.menuItem.update({ where: { id: id.soup }, data: { available: true } });
  });
});

describe("delivery rules", () => {
  it("enforces the zone minimum order, the fee and the free-delivery threshold", async () => {
    await expect(priceCart([{ itemId: id.soup, options: [], quantity: 1 }], "DELIVERY", "9000")).rejects.toMatchObject({ code: "MIN_ORDER" }); // 650 < 1500
    await expect(priceCart([{ itemId: id.burger, options: [opt.regular], quantity: 1 }], "DELIVERY", "9000")).rejects.toMatchObject({ code: "MIN_ORDER" }); // 1450 < 1500
    await expect(priceCart([{ itemId: id.soup, options: [], quantity: 1 }], "PICKUP")).resolves.toMatchObject({ totalCents: 650 }); // pickup has no minimum
    await expect(priceCart([{ itemId: id.burger, options: [opt.regular], quantity: 1 }], "DELIVERY", "9100")).rejects.toMatchObject({ code: "MIN_ORDER" }); // outer zone minimum is 2500 (1450 is below it)
    const ok = await priceCart([{ itemId: id.burger, options: [opt.regular], quantity: 2 }], "DELIVERY", "9100"); // 2900 >= 2500, fee 5.00
    expect(ok.deliveryCents).toBe(500);
  });
  it("charges 3.50 below 30 EUR and nothing above, and rejects postcodes outside every zone", async () => {
    const small = await priceCart([{ itemId: id.burger, options: [opt.regular], quantity: 2 }], "DELIVERY", "9000"); // 2900
    expect(small.deliveryCents).toBe(350);
    const big = await priceCart([{ itemId: id.burger, options: [opt.regular], quantity: 3 }], "DELIVERY", "9000"); // 4350
    expect(big.deliveryCents).toBe(0);
    await expect(priceCart([{ itemId: id.burger, options: [opt.regular], quantity: 3 }], "DELIVERY", "1000")).rejects.toMatchObject({ code: "NO_ZONE" });
  });
});

describe("opening hours, cut-off and slot capacity", () => {
  it("rejects Mondays (closed), times outside hours, after the cut-off and too soon", async () => {
    await expect(createOrder(base({ date: "2030-06-03", minutes: 12 * 60 }), new Date("2030-06-02T08:00:00.000Z"))).rejects.toMatchObject({ code: "CLOSED" });
    await expect(createOrder(base({ minutes: 10 * 60 }), NOW)).rejects.toMatchObject({ code: "OUTSIDE_HOURS" });
    await expect(createOrder(base({ minutes: 20 * 60 + 45 }), NOW)).rejects.toMatchObject({ code: "CUTOFF" }); // Wed closes 21:00, cut-off 30 min
    await expect(createOrder(base({ minutes: 12 * 60 + 5 }), NOW)).rejects.toMatchObject({ code: "BAD_SLOT" });
    await expect(createOrder(base({ minutes: 12 * 60 }), new Date("2030-06-05T11:55:00.000Z"))).rejects.toMatchObject({ code: "TOO_SOON" });
  });
  it("limits the number of orders per 15-minute slot and frees the slot on cancellation", async () => {
    await db.setting.update({ where: { id: 1 }, data: { maxPerSlot: 1 } });
    const first = await createOrder(base({ minutes: 18 * 60, customerName: "Slot A" }), NOW);
    await expect(createOrder(base({ minutes: 18 * 60, customerName: "Slot B" }), NOW)).rejects.toMatchObject({ code: "SLOT_FULL" });
    await createOrder(base({ minutes: 18 * 60 + 15, customerName: "Slot C" }), NOW); // next slot is free
    await cancelOrderByToken(first.token);
    await createOrder(base({ minutes: 18 * 60, customerName: "Slot D" }), NOW);
    await db.setting.update({ where: { id: 1 }, data: { maxPerSlot: settingsBackup.maxPerSlot } });
  });
  it("never exceeds the slot capacity under simultaneous orders", async () => {
    await db.setting.update({ where: { id: 1 }, data: { maxPerSlot: 2 } });
    const results = await Promise.allSettled([1, 2, 3, 4].map((i) => createOrder(base({ minutes: 19 * 60, customerName: `Racer ${i}` }), NOW)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    expect(failed.every((f) => f.reason instanceof OrderError && f.reason.code === "SLOT_FULL")).toBe(true);
    await db.setting.update({ where: { id: 1 }, data: { maxPerSlot: settingsBackup.maxPerSlot } });
  });
});

describe("order status workflow", () => {
  it("pickup: received -> accepted -> preparing -> ready -> picked up -> completed, with measured timestamps", async () => {
    const o = await createOrder(base({ minutes: 13 * 60, customerName: "Flow Pickup" }), NOW);
    await expect(changeOrderStatus(o.id, "READY", "test")).rejects.toMatchObject({ code: "BAD_TRANSITION" });
    for (const s of ["ACCEPTED", "PREPARING", "READY", "PICKED_UP", "COMPLETED"] as const) expect((await changeOrderStatus(o.id, s, "test")).status).toBe(s);
    const done = await db.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(done.acceptedAt && done.readyAt && done.completedAt).toBeTruthy();
    expect(done.readyAt!.getTime()).toBeGreaterThanOrEqual(done.acceptedAt!.getTime());
  });
  it("delivery goes through dispatched; cancelling is blocked once preparing", async () => {
    const o = await createOrder(base({ fulfillment: "DELIVERY", cart: [{ itemId: id.burger, options: [opt.regular], quantity: 3 }], addressLine: "1 Test Street", postcode: "9000", city: "Demo City", minutes: 13 * 60 + 30, customerName: "Flow Delivery" }), NOW);
    await changeOrderStatus(o.id, "ACCEPTED", "test");
    await changeOrderStatus(o.id, "PREPARING", "test");
    await expect(changeOrderStatus(o.id, "CANCELLED", "test")).rejects.toMatchObject({ code: "BAD_TRANSITION" });
    await changeOrderStatus(o.id, "READY", "test");
    await expect(changeOrderStatus(o.id, "PICKED_UP", "test")).rejects.toMatchObject({ code: "BAD_TRANSITION" });
    expect((await changeOrderStatus(o.id, "DISPATCHED", "test")).status).toBe("DISPATCHED");
  });
});
