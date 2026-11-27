"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { OrderError, changeOrderStatus } from "@/lib/orders";
import { requireUser } from "@/lib/session";
import type { OrderStatus } from "@/lib/rules";

// Every mutation re-checks the session on the server. Hiding buttons in the UI is not authorization.

async function log(actor: string, action: string, entity: string, entityId?: string, detail?: string) {
  await db.activityLog.create({ data: { actor, action, entity, entityId, detail } });
}

export async function moveOrder(lang: string, orderId: string, to: OrderStatus) {
  const user = await requireUser(lang); // owner and staff run the order queue
  try {
    await changeOrderStatus(orderId, to, user.email);
  } catch (e) {
    if (!(e instanceof OrderError)) throw e; // stale page: ignore invalid transitions
  }
  revalidatePath(`/${lang}/admin`, "layout");
}

const itemSchema = z.object({ id: z.string(), priceEur: z.coerce.number().min(0).max(500), allergens: z.string().max(200) });
const ALLERGENS = ["gluten", "milk", "egg", "fish", "peanuts", "nuts", "soy", "celery", "mustard", "sesame", "sulphites", "lupin", "molluscs", "crustaceans"];

export async function saveItem(lang: string, formData: FormData) {
  const user = await requireUser(lang, ["OWNER"]);
  const p = itemSchema.safeParse({ id: formData.get("id"), priceEur: formData.get("price"), allergens: String(formData.get("allergens") ?? "") });
  if (!p.success) return;
  const allergens = [...new Set(p.data.allergens.split(",").map((a) => a.trim().toLowerCase()).filter((a) => ALLERGENS.includes(a)))];
  await db.menuItem.update({ where: { id: p.data.id }, data: { priceCents: Math.round(p.data.priceEur * 100), available: formData.get("available") === "on", allergens } });
  await log(user.email, "menu.item.updated", "MenuItem", p.data.id);
  revalidatePath(`/${lang}`, "layout");
}

export async function setOptionAvailable(lang: string, optionId: string, available: boolean) {
  const user = await requireUser(lang, ["OWNER"]);
  await db.modifierOption.update({ where: { id: optionId }, data: { available } });
  await log(user.email, available ? "menu.option.on" : "menu.option.off", "ModifierOption", optionId);
  revalidatePath(`/${lang}`, "layout");
}

const toMin = (v: FormDataEntryValue | null) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? ""));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const fmt = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

const rulesSchema = z.object({
  cutoffMin: z.coerce.number().int().min(0).max(240),
  prepMin: z.coerce.number().int().min(0).max(240),
  deliveryMin: z.coerce.number().int().min(0).max(240),
  maxPerSlot: z.coerce.number().int().min(1).max(50),
});

export async function saveSettings(lang: string, formData: FormData) {
  const user = await requireUser(lang, ["OWNER"]);
  const r = rulesSchema.safeParse({ cutoffMin: formData.get("cutoffMin"), prepMin: formData.get("prepMin"), deliveryMin: formData.get("deliveryMin"), maxPerSlot: formData.get("maxPerSlot") });
  if (!r.success) return;
  const parts: string[] = [];
  for (let wd = 0; wd < 7; wd++) {
    if (formData.get(`closed${wd}`) === "on") continue;
    const open = toMin(formData.get(`open${wd}`));
    const close = toMin(formData.get(`close${wd}`));
    if (open == null || close == null || close <= open) continue;
    parts.push(`${wd}:${fmt(open)}-${fmt(close)}`);
  }
  await db.setting.upsert({ where: { id: 1 }, update: { hours: parts.join(","), ...r.data }, create: { id: 1, hours: parts.join(","), ...r.data } });
  await log(user.email, "settings.updated", "Setting", "1");
  revalidatePath(`/${lang}`, "layout");
}

const zoneSchema = z.object({
  id: z.string(),
  postcodes: z.string().trim().min(2).max(200).regex(/^[0-9A-Za-z, ]+$/),
  feeEur: z.coerce.number().min(0).max(500),
  minOrderEur: z.coerce.number().min(0).max(1000),
  freeOverEur: z.coerce.number().min(0).max(5000).optional(),
});

export async function saveZone(lang: string, formData: FormData) {
  const user = await requireUser(lang, ["OWNER"]);
  const free = String(formData.get("freeOver") ?? "").trim();
  const p = zoneSchema.safeParse({ id: formData.get("id"), postcodes: formData.get("postcodes"), feeEur: formData.get("fee"), minOrderEur: formData.get("minOrder"), freeOverEur: free === "" ? undefined : free });
  if (!p.success) return;
  await db.deliveryZone.update({
    where: { id: p.data.id },
    data: { postcodes: p.data.postcodes.replace(/\s+/g, ""), feeCents: Math.round(p.data.feeEur * 100), minOrderCents: Math.round(p.data.minOrderEur * 100), freeOverCents: p.data.freeOverEur == null ? null : Math.round(p.data.freeOverEur * 100), active: formData.get("active") === "on" },
  });
  await log(user.email, "zone.updated", "DeliveryZone", p.data.id);
  revalidatePath(`/${lang}`, "layout");
}
