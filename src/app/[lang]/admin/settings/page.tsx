import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { saveSettings } from "../actions";
import { getSettings } from "@/lib/orders";
import { parseHours } from "@/lib/rules";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export default async function SettingsAdmin({ params }: PageProps<"/[lang]/admin/settings">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const d = await getDictionary(lang);
  const t = d.admin.settings;
  const s = await getSettings();
  const hours = parseHours(s.hours);
  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <form action={saveSettings.bind(null, lang)} className="card mt-6 grid gap-6">
        <table className="w-full max-w-xl text-sm">
          <thead><tr className="text-left"><th scope="col">{d.days[0] && ""}</th><th scope="col">{t.open}</th><th scope="col">{t.close}</th><th scope="col">{t.closedDay}</th></tr></thead>
          <tbody>
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
              <tr key={wd}>
                <th scope="row" className="py-1 pr-3 text-left font-normal">{d.days[wd]}</th>
                <td><input aria-label={`${d.days[wd]} ${t.open}`} name={`open${wd}`} type="time" defaultValue={hours[wd] ? hm(hours[wd].open) : "11:00"} className="field !min-h-[36px] max-w-[130px]" /></td>
                <td><input aria-label={`${d.days[wd]} ${t.close}`} name={`close${wd}`} type="time" defaultValue={hours[wd] ? hm(hours[wd].close) : "21:00"} className="field !min-h-[36px] max-w-[130px]" /></td>
                <td><input aria-label={`${d.days[wd]} ${t.closedDay}`} type="checkbox" name={`closed${wd}`} defaultChecked={!hours[wd]} className="size-5" /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="cutoffMin">{t.cutoff}</label><input id="cutoffMin" name="cutoffMin" type="number" min={0} max={240} defaultValue={s.cutoffMin} className="field max-w-[160px]" /></div>
          <div><label className="label" htmlFor="prepMin">{t.prep}</label><input id="prepMin" name="prepMin" type="number" min={0} max={240} defaultValue={s.prepMin} className="field max-w-[160px]" /></div>
          <div><label className="label" htmlFor="deliveryMin">{t.deliveryExtra}</label><input id="deliveryMin" name="deliveryMin" type="number" min={0} max={240} defaultValue={s.deliveryMin} className="field max-w-[160px]" /></div>
          <div><label className="label" htmlFor="maxPerSlot">{t.maxPerSlot}</label><input id="maxPerSlot" name="maxPerSlot" type="number" min={1} max={50} defaultValue={s.maxPerSlot} className="field max-w-[160px]" /></div>
        </div>
        <button className="btn w-fit">{t.save}</button>
      </form>
    </div>
  );
}
