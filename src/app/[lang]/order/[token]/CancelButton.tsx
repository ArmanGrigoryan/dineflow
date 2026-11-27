"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelOrder } from "../../actions";

export function CancelButton({ token, labels }: { token: string; labels: { cancelBtn: string; cancelling: string; sure: string; yes: string; no: string } }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  if (!asking)
    return (
      <button type="button" className="btn btn-ghost mt-6" onClick={() => setAsking(true)}>
        {labels.cancelBtn}
      </button>
    );
  return (
    <div className="card mt-6" role="alertdialog" aria-label={labels.sure}>
      <p className="font-semibold">{labels.sure}</p>
      <div className="mt-3 flex gap-3">
        <button type="button" className="btn btn-danger" disabled={pending} onClick={() => start(async () => { await cancelOrder(token); router.refresh(); })}>
          {pending ? labels.cancelling : labels.yes}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setAsking(false)}>{labels.no}</button>
      </div>
    </div>
  );
}
