import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { saveZone } from "../actions";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ZonesAdmin({ params }: PageProps<"/[lang]/admin/zones">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const d = await getDictionary(lang);
  const t = d.admin.zones;
  const zones = await db.deliveryZone.findMany({ orderBy: { name: "asc" } });
  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <ul className="mt-6 grid gap-4">
        {zones.map((z) => (
          <li key={z.id} className="card">
            <form action={saveZone.bind(null, lang)} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_100px_100px_150px_auto_auto]">
              <input type="hidden" name="id" value={z.id} />
              <div><p className="label">{t.name}</p><p className="py-2 font-semibold">{z.name}</p></div>
              <div><label className="label" htmlFor={`pc-${z.id}`}>{t.postcodes}</label><input id={`pc-${z.id}`} name="postcodes" defaultValue={z.postcodes} className="field" /></div>
              <div><label className="label" htmlFor={`fee-${z.id}`}>{t.fee}</label><input id={`fee-${z.id}`} name="fee" type="number" min={0} step="0.01" defaultValue={(z.feeCents / 100).toFixed(2)} className="field" /></div>
              <div><label className="label" htmlFor={`mo-${z.id}`}>{t.minOrder}</label><input id={`mo-${z.id}`} name="minOrder" type="number" min={0} step="0.01" defaultValue={(z.minOrderCents / 100).toFixed(2)} className="field" /></div>
              <div><label className="label" htmlFor={`fo-${z.id}`}>{t.freeOver}</label><input id={`fo-${z.id}`} name="freeOver" type="number" min={0} step="0.01" defaultValue={z.freeOverCents == null ? "" : (z.freeOverCents / 100).toFixed(2)} className="field" /></div>
              <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" name="active" defaultChecked={z.active} className="size-5" /> {t.active}</label>
              <button className="btn">{t.save}</button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
