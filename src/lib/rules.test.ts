import { describe, expect, it } from "vitest";
import { canTransition, checkModifiers, checkRequestedTime, deliveryFee, findZone, nextStatus, parseHours, slotsFor } from "./rules";

const hours = parseHours("2:11:00-21:00,3:11:00-21:00,5:11:00-22:00"); // Tue, Wed, Fri
const s = { hours, cutoffMin: 30, prepMin: 20, deliveryMin: 20 };

describe("opening hours", () => {
  it("parses weekday ranges and ignores invalid parts", () => {
    expect(hours[2]).toEqual({ open: 660, close: 1260 });
    expect(hours[1]).toBeUndefined();
    expect(parseHours("garbage,9:1:00-2:00")).toEqual({});
  });
  it("lists 15-minute slots up to closing minus cut-off", () => {
    const slots = slotsFor(hours, 2, 30);
    expect(slots[0]).toBe(660);
    expect(slots[slots.length - 1]).toBe(1230); // 20:30
    expect(slotsFor(hours, 1, 30)).toEqual([]);
  });
});

describe("requested time validation", () => {
  const now = new Date("2030-01-07T10:00:00.000Z"); // Monday
  it("rejects closed days, times outside hours and past the cut-off", () => {
    expect(checkRequestedTime({ date: "2030-01-07", minutes: 12 * 60 }, s, "PICKUP", now)).toBe("CLOSED"); // Monday closed
    expect(checkRequestedTime({ date: "2030-01-08", minutes: 10 * 60 }, s, "PICKUP", now)).toBe("OUTSIDE_HOURS");
    expect(checkRequestedTime({ date: "2030-01-08", minutes: 20 * 60 + 45 }, s, "PICKUP", now)).toBe("CUTOFF");
    expect(checkRequestedTime({ date: "2030-01-08", minutes: 20 * 60 + 30 }, s, "PICKUP", now)).toBe("OK");
  });
  it("enforces minimum preparation time, with extra time for delivery", () => {
    const tue = new Date("2030-01-08T12:00:00.000Z");
    expect(checkRequestedTime({ date: "2030-01-08", minutes: 12 * 60 + 15 }, s, "PICKUP", tue)).toBe("TOO_SOON"); // 15 < 20
    expect(checkRequestedTime({ date: "2030-01-08", minutes: 12 * 60 + 30 }, s, "PICKUP", tue)).toBe("OK");
    expect(checkRequestedTime({ date: "2030-01-08", minutes: 12 * 60 + 30 }, s, "DELIVERY", tue)).toBe("TOO_SOON"); // needs 40
    expect(checkRequestedTime({ date: "2030-01-08", minutes: 12 * 60 + 45 }, s, "DELIVERY", tue)).toBe("OK");
  });
  it("rejects slots that are not on the 15-minute grid and dates beyond the horizon", () => {
    expect(checkRequestedTime({ date: "2030-01-08", minutes: 12 * 60 + 7 }, s, "PICKUP", now)).toBe("BAD_SLOT");
    expect(checkRequestedTime({ date: "2030-02-12", minutes: 12 * 60 }, s, "PICKUP", now)).toBe("TOO_FAR");
  });
});

describe("modifier validation", () => {
  const groups = [
    { id: "size", minSelect: 1, maxSelect: 1, options: [{ id: "s", priceDeltaCents: 0, available: true }, { id: "l", priceDeltaCents: 200, available: true }] },
    { id: "extra", minSelect: 0, maxSelect: 2, options: [{ id: "cheese", priceDeltaCents: 100, available: true }, { id: "egg", priceDeltaCents: 150, available: true }, { id: "bacon", priceDeltaCents: 200, available: false }] },
  ];
  it("sums deltas for valid selections", () => expect(checkModifiers(groups, ["l", "cheese", "egg"])).toEqual({ ok: true, deltaCents: 450 }));
  it("requires the minimum per group", () => expect(checkModifiers(groups, ["cheese"])).toEqual({ ok: false, reason: "TOO_FEW" }));
  it("rejects more than the maximum per group", () => {
    expect(checkModifiers(groups, ["s", "l"])).toEqual({ ok: false, reason: "TOO_MANY" });
    expect(checkModifiers(groups, ["s", "cheese", "egg", "bacon"]).ok).toBe(false);
  });
  it("rejects unavailable, unknown and duplicate options", () => {
    expect(checkModifiers(groups, ["s", "bacon"])).toEqual({ ok: false, reason: "UNAVAILABLE_OPTION" });
    expect(checkModifiers(groups, ["s", "nope"])).toEqual({ ok: false, reason: "UNKNOWN_OPTION" });
    expect(checkModifiers(groups, ["s", "s"])).toEqual({ ok: false, reason: "UNKNOWN_OPTION" });
  });
});

describe("delivery zones and fees", () => {
  const zones = [{ id: "a", name: "City", postcodes: "9000", feeCents: 350, freeOverCents: 3000, minOrderCents: 1500, active: true }];
  it("matches by prefix and waives the fee over the threshold, never charging for pickup", () => {
    expect(findZone(zones, "9 000")?.id).toBe("a");
    expect(findZone(zones, "1000")).toBeNull();
    expect(deliveryFee(zones[0], "DELIVERY", 2000)).toBe(350);
    expect(deliveryFee(zones[0], "DELIVERY", 3000)).toBe(0);
    expect(deliveryFee(zones[0], "PICKUP", 2000)).toBe(0);
  });
});

describe("order workflow", () => {
  it("delivery ends dispatched -> completed, pickup picked up -> completed", () => {
    expect(nextStatus("READY", "DELIVERY")).toBe("DISPATCHED");
    expect(nextStatus("READY", "PICKUP")).toBe("PICKED_UP");
    expect(nextStatus("DISPATCHED", "DELIVERY")).toBe("COMPLETED");
    expect(nextStatus("PICKED_UP", "PICKUP")).toBe("COMPLETED");
  });
  it("cannot skip steps, and cannot cancel once preparing", () => {
    expect(canTransition("RECEIVED", "PREPARING", "PICKUP")).toBe(false);
    expect(canTransition("RECEIVED", "CANCELLED", "PICKUP")).toBe(true);
    expect(canTransition("ACCEPTED", "CANCELLED", "DELIVERY")).toBe(true);
    expect(canTransition("PREPARING", "CANCELLED", "DELIVERY")).toBe(false);
    expect(canTransition("COMPLETED", "RECEIVED", "PICKUP")).toBe(false);
  });
});
