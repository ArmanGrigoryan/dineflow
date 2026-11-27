import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../../dictionaries";
import { CancelButton } from "./CancelButton";
import { AutoRefresh } from "@/components/AutoRefresh";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/site";

export const dynamic = "force-dynamic";

// Private page: never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

const FLOW_DELIVERY = ["RECEIVED", "ACCEPTED", "PREPARING", "READY", "DISPATCHED", "COMPLETED"] as const;
const FLOW_PICKUP = ["RECEIVED", "ACCEPTED", "PREPARING", "READY", "PICKED_UP", "COMPLETED"] as const;

export default async function OrderPage({ params }: PageProps<"/[lang]/order/[token]">) {
  const { lang, token } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);
  const o = await db.order.findUnique({ where: { token }, include: { items: { include: { modifiers: true } } } });
  if (!o) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <h1 className="text-3xl font-bold">{d.order.notFound}</h1>
      </div>
    );
  }
  const when = new Intl.DateTimeFormat(lang, { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(o.requestedAt);
  const flow = o.fulfillment === "DELIVERY" ? FLOW_DELIVERY : FLOW_PICKUP;
  const idx = (flow as readonly string[]).indexOf(o.status);
  const cancelled = o.status === "CANCELLED";
  const final = cancelled || o.status === "COMPLETED";
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <AutoRefresh seconds={8} enabled={!final} />
      <h1 className="text-4xl font-bold">{d.order.title}</h1>
      <p className="mt-3 text-lg">{d.order.thanks.replace("{name}", o.customerName.split(" ")[0])}</p>
      <p className="mt-1 font-mono">{d.order.number} #{o.orderNo}</p>

      <h2 className="mt-6 text-lg font-bold">{d.order.progress}</h2>
      {cancelled ? (
        <p className="mt-2 font-semibold text-danger" data-testid="status">{d.order.status.CANCELLED}</p>
      ) : (
        <ol className="mt-2 grid gap-2" aria-label={d.order.progress}>
          {flow.map((s, i) => (
            <li key={s} aria-current={i === idx ? "step" : undefined} className={`flex items-center gap-3 rounded border p-2 ${i < idx ? "border-ok text-ok" : i === idx ? "border-charcoal bg-charcoal font-bold text-white" : "border-line text-muted"}`}>
              <span aria-hidden="true" className="grid size-6 place-items-center rounded-full border text-xs">{i < idx ? "✓" : i + 1}</span>
              <span {...(i === idx ? { "data-testid": "status" } : {})}>{d.order.status[s]}</span>
            </li>
          ))}
        </ol>
      )}

      <dl className="card mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="font-semibold">{d.order.items}</dt>
        <dd>
          <ul>
            {o.items.map((i) => (
              <li key={i.id}>{i.quantity} × {i.name}{i.modifiers.length > 0 && <span className="text-muted"> ({i.modifiers.map((m) => m.name).join(", ")})</span>}</li>
            ))}
          </ul>
        </dd>
        <dt className="font-semibold">{d.order.when}</dt>
        <dd>{when}</dd>
        <dt className="font-semibold">{o.fulfillment === "DELIVERY" ? d.order.where : d.order.pickupAt}</dt>
        <dd>{o.fulfillment === "DELIVERY" ? `${o.addressLine}, ${o.postcode} ${o.city}` : "–"}</dd>
        <dt className="font-semibold">{d.order.total}</dt>
        <dd>{formatPrice(o.totalCents, lang)}</dd>
      </dl>
      <p className="mt-2 text-sm text-muted">{d.order.payment}</p>

      {(o.status === "RECEIVED" || o.status === "ACCEPTED") && <CancelButton token={token} labels={d.order} />}
      {!final && <p className="mt-2 text-sm text-muted">{d.order.cancelNote}</p>}
      <p className="mt-6 text-sm text-muted">{d.order.keep} <span className="break-all font-mono">/{lang}/order/{token}</span></p>
      <p className="mt-1 text-sm text-muted">{d.order.emailNote}</p>
    </div>
  );
}
