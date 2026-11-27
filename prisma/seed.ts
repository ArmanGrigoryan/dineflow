import "dotenv/config";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }) });

const categories = [
  { slug: "starters", sortOrder: 1, nameEn: "Starters", nameNl: "Voorgerechten", nameFr: "Entrées" },
  { slug: "mains", sortOrder: 2, nameEn: "Mains", nameNl: "Hoofdgerechten", nameFr: "Plats" },
  { slug: "desserts", sortOrder: 3, nameEn: "Desserts", nameNl: "Desserts", nameFr: "Desserts" },
  { slug: "drinks", sortOrder: 4, nameEn: "Drinks", nameNl: "Dranken", nameFr: "Boissons" },
];

type Opt = [string, string, string, number]; // en, nl, fr, delta cents
type Grp = { en: string; nl: string; fr: string; min: number; max: number; opts: Opt[] };
type Item = { slug: string; cat: string; hue: number; price: number; allergens: string[]; dietary: string[]; nameEn: string; nameNl: string; nameFr: string; descEn: string; descNl: string; descFr: string; groups: Grp[] };

// Allergen lists below are demo content only. A real restaurant must verify them for every dish.
const items: Item[] = [
  { slug: "tomato-soup", cat: "starters", hue: 8, price: 650, allergens: ["celery"], dietary: ["vegan"], nameEn: "Tomato soup", nameNl: "Tomatensoep", nameFr: "Soupe de tomates",
    descEn: "Roasted tomato soup with basil.", descNl: "Soep van geroosterde tomaten met basilicum.", descFr: "Soupe de tomates rôties au basilic.", groups: [] },
  { slug: "caesar-salad", cat: "starters", hue: 100, price: 975, allergens: ["gluten", "egg", "milk", "fish"], dietary: [], nameEn: "Caesar salad", nameNl: "Caesarsalade", nameFr: "Salade César",
    descEn: "Romaine, parmesan, croutons and dressing.", descNl: "Romaine, parmezaan, croutons en dressing.", descFr: "Romaine, parmesan, croûtons et sauce.",
    groups: [{ en: "Add protein", nl: "Eiwit toevoegen", fr: "Ajouter une protéine", min: 0, max: 1, opts: [["Grilled chicken", "Gegrilde kip", "Poulet grillé", 300], ["Extra egg", "Extra ei", "Œuf en plus", 150]] }] },
  { slug: "classic-burger", cat: "mains", hue: 28, price: 1450, allergens: ["gluten", "milk", "egg", "mustard", "sesame"], dietary: [], nameEn: "Classic burger", nameNl: "Klassieke burger", nameFr: "Burger classique",
    descEn: "Beef patty, lettuce, tomato, house sauce.", descNl: "Rundvleesburger, sla, tomaat, huissaus.", descFr: "Steak de bœuf, salade, tomate, sauce maison.",
    groups: [
      { en: "Choose a size", nl: "Kies een maat", fr: "Choisissez une taille", min: 1, max: 1, opts: [["Regular", "Gewoon", "Normal", 0], ["Large (double patty)", "Groot (dubbele burger)", "Grand (double steak)", 400]] },
      { en: "Extras", nl: "Extra's", fr: "Suppléments", min: 0, max: 3, opts: [["Cheese", "Kaas", "Fromage", 100], ["Bacon", "Spek", "Lard", 150], ["Fried egg", "Spiegelei", "Œuf au plat", 120], ["Jalapeños", "Jalapeños", "Jalapeños", 80]] },
    ] },
  { slug: "margherita", cat: "mains", hue: 12, price: 1200, allergens: ["gluten", "milk"], dietary: ["vegetarian"], nameEn: "Margherita pizza", nameNl: "Pizza margherita", nameFr: "Pizza margherita",
    descEn: "Tomato, mozzarella and basil.", descNl: "Tomaat, mozzarella en basilicum.", descFr: "Tomate, mozzarella et basilic.",
    groups: [{ en: "Choose a size", nl: "Kies een maat", fr: "Choisissez une taille", min: 1, max: 1, opts: [["26 cm", "26 cm", "26 cm", 0], ["32 cm", "32 cm", "32 cm", 300]] }] },
  { slug: "veggie-pasta", cat: "mains", hue: 48, price: 1325, allergens: ["gluten", "egg"], dietary: ["vegan"], nameEn: "Veggie pasta", nameNl: "Groentepasta", nameFr: "Pâtes aux légumes",
    descEn: "Tagliatelle with roasted vegetables.", descNl: "Tagliatelle met geroosterde groenten.", descFr: "Tagliatelles aux légumes rôtis.",
    groups: [{ en: "Choose a sauce", nl: "Kies een saus", fr: "Choisissez une sauce", min: 1, max: 1, opts: [["Tomato", "Tomaat", "Tomate", 0], ["Pesto (contains nuts)", "Pesto (bevat noten)", "Pesto (contient des noix)", 100]] }] },
  { slug: "tiramisu", cat: "desserts", hue: 30, price: 725, allergens: ["gluten", "milk", "egg"], dietary: ["vegetarian"], nameEn: "Tiramisu", nameNl: "Tiramisu", nameFr: "Tiramisu",
    descEn: "Classic coffee and mascarpone dessert.", descNl: "Klassiek dessert met koffie en mascarpone.", descFr: "Dessert classique au café et mascarpone.", groups: [] },
  { slug: "lemonade", cat: "drinks", hue: 55, price: 350, allergens: [], dietary: ["vegan"], nameEn: "Homemade lemonade", nameNl: "Huisgemaakte limonade", nameFr: "Limonade maison",
    descEn: "Fresh lemon, mint and sparkling water.", descNl: "Verse citroen, munt en bruiswater.", descFr: "Citron frais, menthe et eau pétillante.",
    groups: [{ en: "Choose a size", nl: "Kies een maat", fr: "Choisissez une taille", min: 1, max: 1, opts: [["Small (25 cl)", "Klein (25 cl)", "Petit (25 cl)", 0], ["Large (50 cl)", "Groot (50 cl)", "Grand (50 cl)", 150]] }] },
];

async function main() {
  await db.activityLog.deleteMany();
  await db.orderItemModifier.deleteMany();
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.modifierOption.deleteMany();
  await db.modifierGroup.deleteMany();
  await db.menuItem.deleteMany();
  await db.category.deleteMany();
  await db.deliveryZone.deleteMany();
  await db.setting.deleteMany();
  await db.user.deleteMany();

  const hash = await bcrypt.hash("demo1234", 10);
  await db.user.create({ data: { email: "owner@dineflow.demo", name: "Demo Owner", passwordHash: hash, role: "OWNER" } });
  await db.user.create({ data: { email: "staff@dineflow.demo", name: "Demo Cook", passwordHash: hash, role: "STAFF" } });
  await db.setting.create({ data: { id: 1 } });
  await db.deliveryZone.create({ data: { name: "City centre", postcodes: "9000,9030", feeCents: 350, freeOverCents: 3000, minOrderCents: 1500 } });
  await db.deliveryZone.create({ data: { name: "Outer area", postcodes: "9100,9200", feeCents: 500, minOrderCents: 2500 } });

  const cat: Record<string, string> = {};
  for (const c of categories) cat[c.slug] = (await db.category.create({ data: c })).id;
  const rows: Awaited<ReturnType<typeof db.menuItem.create>>[] = [];
  for (const it of items) {
    const { groups, cat: c, price, ...rest } = it;
    const row = await db.menuItem.create({ data: { ...rest, priceCents: price, categoryId: cat[c] } });
    rows.push(row);
    for (const [gi, g] of groups.entries()) {
      const grp = await db.modifierGroup.create({ data: { itemId: row.id, nameEn: g.en, nameNl: g.nl, nameFr: g.fr, minSelect: g.min, maxSelect: g.max, sortOrder: gi } });
      for (const [oi, o] of g.opts.entries()) await db.modifierOption.create({ data: { groupId: grp.id, nameEn: o[0], nameNl: o[1], nameFr: o[2], priceDeltaCents: o[3], sortOrder: oi } });
    }
  }
  // One option is sold out so the availability rule is visible in the demo.
  await db.modifierOption.updateMany({ where: { nameEn: "Jalapeños" }, data: { available: false } });

  // Demo history: completed orders over the last 2 weeks with real timestamps (for average preparation time).
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const names = ["Anna Peeters", "Luc Maes", "Sara Jacobs", "Tom Wouters", "Ines Claes"];
  let n = 0;
  for (let back = 1; back <= 14; back++) {
    for (let k = 0; k < 2; k++) {
      const it = rows[(n * 2 + k) % rows.length];
      const qty = 1 + (n % 3 === 0 ? 1 : 0);
      const pickup = (n + k) % 2 === 0;
      const fee = pickup ? 0 : 350;
      const sub = it.priceCents * qty;
      const requestedAt = new Date(today.getTime() - back * 86_400_000 + (12 * 60 + 15 * ((n + k) % 8) * 4) * 60_000);
      const accepted = new Date(requestedAt.getTime() - 40 * 60_000);
      const ready = new Date(accepted.getTime() + (12 + ((n + k) % 4) * 4) * 60_000);
      await db.order.create({ data: {
        token: randomBytes(18).toString("base64url"), status: n % 9 === 0 && k === 0 ? "CANCELLED" : "COMPLETED", fulfillment: pickup ? "PICKUP" : "DELIVERY",
        customerName: names[n % names.length], customerEmail: `demo.diner${(n % names.length) + 1}@example.com`, addressLine: pickup ? null : `${12 + n} Demo Street`, postcode: pickup ? null : "9000", city: pickup ? null : "Demo City",
        requestedAt, subtotalCents: sub, deliveryCents: fee, totalCents: sub + fee, acceptedAt: accepted, readyAt: ready, completedAt: new Date(ready.getTime() + 15 * 60_000),
        items: { create: [{ itemId: it.id, name: it.nameEn, unitPriceCents: it.priceCents, quantity: qty }] },
      } });
    }
    n++;
  }
  console.log(`Seeded: ${categories.length} categories, ${items.length} dishes with modifiers, 2 delivery zones, ${n * 2} past orders. Logins: owner@dineflow.demo / staff@dineflow.demo, password demo1234`);
}

main().finally(() => db.$disconnect());
