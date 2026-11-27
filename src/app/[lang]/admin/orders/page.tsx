import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { moveOrder } from "../actions";
import { db } from "@/lib/db";
import { nextStatus, type Fulfillment, type OrderStatus } from "@/lib/rules";
import { requireUser } from "@/lib/session";
import { formatPrice } from "@/lib/site";

export const dynamic = "force-dynamic";

const ACTIVE = ["RECEIVED", "ACCEPTED", "PREPARING", "READY", "DISPATCHED", "PICKED_UP"] as const;
const STATUSES = ["RECEIVED", "ACCEPTED", "PREPARING", "READY", "DISPATCHED", "PICKED_UP", "COMPLETED", "CANCELLED"] as const;

export default async function Orders({ params, searchParams }: PageProps<"/[lang]/admin/orders">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  await requireUser(lang);
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const q = one(sp.q).trim();
  const view = one(sp.view) === "history" ? "history" : "active";
  const status = one(sp.status);
  const d = await getDictionary(lang);
  const t = d.admin.orders;
  const num = /^#?\d+$/.test(q) ? Number(q.replace("#", "")) : null;

  const rows = await db.order.findMany({
    where: {
      ...(STATUSES.includes(status as never) ? { status: status as (typeof STATUSES)[number] } : view === "active" ? { status: { in: [...ACTIVE] } } : { status: { in: ["COMPLETED", "CANCELLED"] } }),
      ...(q ? { OR: [{ customerName: { contains: q, mode: "insensitive" } }, { customerEmail: { contains: q, mode: "insensitive" } }, ...(num != null ? [{ orderNo: num }] : [])] } : {}),
    },
    include: { items: { include: { modifiers: true } } },
    orderBy: [{ requestedAt: view === "active" ? "asc" : "desc" }, { orderNo: "desc" }],
    take: 100,
  });

  return (
    <div>
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <nav aria-label={t.title} className="mt-4 flex gap-2">
        <Link href={`/${lang}/admin/orders`} aria-current={view === "active" ? "true" : undefined} className={`btn ${view === "active" ? "" : "btn-ghost"} !min-h-[36px]`}>{t.active}</Link>
        <Link href={`/${lang}/admin/orders?view=history`} aria-current={view === "history" ? "true" : undefined} className={`btn ${view === "history" ? "" : "btn-ghost"} !min-h-[36px]`}>{t.history}</Link>
      </nav>
      <form className="mt-4 flex flex-wrap gap-3" role="search">
        {view === "history" && <input type="hidden" name="view" value="history" />}
        <input name="q" defaultValue={q} placeholder={t.search} aria-label={t.search} className="field max-w-xs" />
        <select name="status" defaultValue={status} aria-label={t.status} className="field max-w-[220px]">
          <option value="">{t.all}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{d.order.status[s]}</option>)}
        </select>
        <button className="btn">OK</button>
      </form>

      {rows.length === 0 ? (
        <p className="mt-6 text-muted">{t.empty}</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {rows.map((o) => {
            const next = nextStatus(o.status as OrderStatus, o.fulfillment as Fulfillment);
            const canCancel = o.status === "RECEIVED" || o.status === "ACCEPTED";
            return (
              <li key={o.id} className="card">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold">#{o.orderNo} · {o.customerName}</p>
                  <p className="font-semibold" data-testid="row-status">{d.order.status[o.status]}</p>
                </div>
                <p className="text-sm text-muted">{o.customerEmail} · {o.fulfillment === "DELIVERY" ? t.delivery : t.pickup} · <span className="font-mono">{o.requestedAt.toISOString().slice(0, 10)} {o.requestedAt.toISOString().slice(11, 16)}</span> · {formatPrice(o.totalCents, lang)}</p>
                <ul className="mt-1 text-sm">
                  {o.items.map((i) => <li key={i.id}>{i.quantity} × {i.name}{i.modifiers.length > 0 && <span className="text-muted"> ({i.modifiers.map((m) => m.name).join(", ")})</span>}</li>)}
                </ul>
                {o.notes && <p className="mt-1 text-sm italic">“{o.notes}”</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {next && (
                    <form action={moveOrder.bind(null, lang, o.id, next)}>
                      <button className="btn !min-h-[36px] !px-3">{t.advance}: {d.order.status[next]}</button>
                    </form>
                  )}
                  {canCancel && (
                    <form action={moveOrder.bind(null, lang, o.id, "CANCELLED")}>
                      <button className="btn btn-danger !min-h-[36px] !px-3">{t.cancel}</button>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
