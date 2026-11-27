import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { moveOrder } from "./actions";
import { AutoRefresh } from "@/components/AutoRefresh";
import { db } from "@/lib/db";
import { nextStatus, type Fulfillment, type OrderStatus } from "@/lib/rules";
import { requireUser } from "@/lib/session";
import { formatPrice } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function Dashboard({ params, searchParams }: PageProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const sp = await searchParams;
  await requireUser(lang);
  const d = await getDictionary(lang);
  const t = d.admin.dashboard;
  const active = ["RECEIVED", "ACCEPTED", "PREPARING", "READY", "DISPATCHED", "PICKED_UP"] as const;

  const [incoming, sales, timed, top, history] = await Promise.all([
    db.order.findMany({ where: { status: { in: [...active] } }, include: { items: { include: { modifiers: true } } }, orderBy: { requestedAt: "asc" }, take: 30 }),
    db.order.aggregate({ where: { status: { not: "CANCELLED" } }, _sum: { totalCents: true } }),
    db.order.findMany({ where: { acceptedAt: { not: null }, readyAt: { not: null } }, select: { acceptedAt: true, readyAt: true }, take: 200, orderBy: { readyAt: "desc" } }),
    db.orderItem.groupBy({ by: ["name"], where: { order: { status: { not: "CANCELLED" } } }, _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 5 }),
    db.order.findMany({ where: { status: { in: ["COMPLETED", "CANCELLED"] } }, orderBy: { requestedAt: "desc" }, take: 8 }),
  ]);
  const avgPrep = timed.length ? Math.round(timed.reduce((s, o) => s + (o.readyAt!.getTime() - o.acceptedAt!.getTime()), 0) / timed.length / 60_000) : null;

  return (
    <div>
      <AutoRefresh seconds={8} />
      <h1 className="text-3xl font-bold">{t.title}</h1>
      <p className="text-sm text-muted">{t.live}</p>
      {sp.forbidden && <p className="err mt-2" role="alert">{d.admin.forbidden}</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="text-sm text-muted">{t.incoming}</p><p className="text-3xl font-bold" data-testid="incoming-count">{incoming.length}</p></div>
        <div className="card"><p className="text-sm text-muted">{t.sales}</p><p className="text-3xl font-bold">{formatPrice(sales._sum.totalCents ?? 0, lang)}</p></div>
        <div className="card"><p className="text-sm text-muted">{t.prep}</p><p className="text-3xl font-bold">{avgPrep == null ? "–" : `${avgPrep} ${t.minutes}`}</p></div>
      </div>

      <h2 className="mt-8 text-xl font-bold">{t.incoming}</h2>
      {incoming.length === 0 ? <p className="mt-2 text-muted">{t.none}</p> : (
        <ul className="mt-2 grid gap-3">
          {incoming.map((o) => {
            const next = nextStatus(o.status as OrderStatus, o.fulfillment as Fulfillment);
            return (
              <li key={o.id} className="card">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold">#{o.orderNo} · {o.customerName} · <span className="font-mono">{o.requestedAt.toISOString().slice(0, 10)} {o.requestedAt.toISOString().slice(11, 16)}</span></p>
                  <p className="font-semibold">{d.order.status[o.status]}</p>
                </div>
                <ul className="mt-1 text-sm">
                  {o.items.map((i) => <li key={i.id}>{i.quantity} × {i.name}{i.modifiers.length > 0 && <span className="text-muted"> ({i.modifiers.map((m) => m.name).join(", ")})</span>}</li>)}
                </ul>
                {o.notes && <p className="mt-1 text-sm italic">“{o.notes}”</p>}
                {next && (
                  <form action={moveOrder.bind(null, lang, o.id, next)} className="mt-2">
                    <button className="btn !min-h-[36px] !px-3">{d.admin.orders.advance}: {d.order.status[next]}</button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-8 text-xl font-bold">{t.popular}</h2>
      {top.length === 0 ? <p className="mt-2 text-muted">{t.none}</p> : (
        <ol className="mt-2 grid gap-2">
          {top.map((r) => <li key={r.name} className="card flex justify-between py-3"><span>{r.name}</span><strong>{r._sum.quantity}</strong></li>)}
        </ol>
      )}

      <h2 className="mt-8 text-xl font-bold">{t.history}</h2>
      {history.length === 0 ? <p className="mt-2 text-muted">{t.none}</p> : (
        <ul className="mt-2 grid gap-2">
          {history.map((o) => (
            <li key={o.id} className="card flex flex-wrap justify-between gap-2 py-3 text-sm">
              <span>#{o.orderNo} · {o.customerName}</span>
              <span className="font-mono">{o.requestedAt.toISOString().slice(0, 10)}</span>
              <span>{formatPrice(o.totalCents, lang)}</span>
              <span className="font-semibold">{d.order.status[o.status]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
