import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { saveItem, setOptionAvailable } from "../actions";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { pick } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function MenuAdmin({ params }: PageProps<"/[lang]/admin/menu">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const d = await getDictionary(lang);
  const t = d.admin.menu;
  const items = await db.menuItem.findMany({ include: { category: true, groups: { orderBy: { sortOrder: "asc" }, include: { options: { orderBy: { sortOrder: "asc" } } } } }, orderBy: [{ category: { sortOrder: "asc" } }, { priceCents: "asc" }] });
  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      {items.map((i) => (
        <article key={i.id} className="card mt-6">
          <form action={saveItem.bind(null, lang)} className="grid items-end gap-3 sm:grid-cols-[1fr_110px_1fr_auto_auto]">
            <input type="hidden" name="id" value={i.id} />
            <div><p className="label">{t.dish}</p><p className="py-2 font-bold">{pick(i, "name", lang)} <span className="text-sm font-normal text-muted">({pick(i.category, "name", lang)})</span></p></div>
            <div><label className="label" htmlFor={`pr-${i.id}`}>{t.price}</label><input id={`pr-${i.id}`} name="price" type="number" min={0} step="0.05" defaultValue={(i.priceCents / 100).toFixed(2)} className="field" /></div>
            <div><label className="label" htmlFor={`al-${i.id}`}>{t.allergens}</label><input id={`al-${i.id}`} name="allergens" defaultValue={i.allergens.join(", ")} className="field" /></div>
            <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" name="available" defaultChecked={i.available} className="size-5" /> {t.available}</label>
            <button className="btn">{t.save}</button>
          </form>
          {i.groups.length > 0 && (
            <div className="mt-3">
              <p className="label">{t.options}</p>
              <ul className="grid gap-1 text-sm">
                {i.groups.flatMap((g) => g.options.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center gap-3">
                    <span>{pick(g, "name", lang)}: <strong>{pick(o, "name", lang)}</strong>{o.priceDeltaCents ? ` (+${(o.priceDeltaCents / 100).toFixed(2)})` : ""}</span>
                    <form action={setOptionAvailable.bind(null, lang, o.id, !o.available)}>
                      <button className={`btn ${o.available ? "btn-ghost" : ""} !min-h-[32px] !px-2`}>{t.available}: {o.available ? "✓" : "✗"}</button>
                    </form>
                  </li>
                )))}
              </ul>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
