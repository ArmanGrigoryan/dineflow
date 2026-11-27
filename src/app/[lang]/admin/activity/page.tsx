import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ActivityAdmin({ params }: PageProps<"/[lang]/admin/activity">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang, ["OWNER"]);
  const d = await getDictionary(lang);
  const t = d.admin.activity;
  const rows = await db.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      {rows.length === 0 ? (
        <p className="mt-6 text-muted">{t.empty}</p>
      ) : (
        <ul className="mt-4 grid gap-2">
          {rows.map((r) => (
            <li key={r.id} className="card flex flex-wrap gap-x-4 py-2 text-sm">
              <time className="font-mono" dateTime={r.createdAt.toISOString()}>{r.createdAt.toISOString().slice(0, 16).replace("T", " ")}</time>
              <strong>{r.action}</strong>
              <span className="text-muted">{r.actor}</span>
              {r.detail && <span>{r.detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
