"use client";

import { useEffect, useState } from "react";
import { api, type SellerAccount } from "@/lib/api";
import { catalogueLabel } from "@/lib/catalogues";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default function ProviderPage() {
  const [rows, setRows] = useState<SellerAccount[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => api.sellers().then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const decide = async (id: string, approve: boolean) => {
    setBusy(id);
    setErr(null);
    try {
      await api.decideSeller(id, approve, notes[id] || "");
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const pending = rows.filter((row) => row.status === "pending");
  const decided = rows.filter((row) => row.status !== "pending");

  return (
    <main className="wrap py-8">
      <p className="eyebrow">Provider desk</p>
      <h1 className="mt-1 text-3xl font-bold">Approve sellers before they can pay</h1>
      <p className="mt-2 max-w-[70ch] text-sm text-ink2">
        A seller cannot agree a rate card, pay, or upload photographs until this desk approves the registration. The charge, once they pay, is the booked duration, the number of end-to-end executions, and the number of photographs.
      </p>
      {err && <p className="mt-4 rounded-lg bg-badSoft px-3 py-2 text-sm text-bad">{err}</p>}

      <section className="mt-6">
        <h2 className="text-lg font-bold">Waiting · {pending.length}</h2>
        <div className="mt-3 grid gap-3">
          {pending.length === 0 && <p className="text-sm text-ink3">No seller is waiting.</p>}
          {pending.map((seller) => (
            <article key={seller.id} className="card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold">{seller.business_name}</h3>
                  <p className="mt-1 text-sm text-ink2">{seller.contact_name} · {seller.email} · {seller.phone} · {seller.city}</p>
                  <p className="mt-1 text-sm text-ink2">Catalogues {(seller.catalogues || []).map(catalogueLabel).join(", ")} · registered {new Date(seller.created_at).toLocaleString("en-IN")}</p>
                </div>
                <span className="chip">pending</span>
              </div>
              <label className="mt-3 block text-sm font-semibold text-ink2">Note to the seller
                <input className="input mt-1" value={notes[seller.id] || ""} onChange={(e) => setNotes({ ...notes, [seller.id]: e.target.value })} placeholder="Optional" />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn btn-primary" disabled={busy === seller.id} onClick={() => decide(seller.id, true)}>Approve</button>
                <button className="btn" disabled={busy === seller.id} onClick={() => decide(seller.id, false)}>Decline</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-bold">Decided · {decided.length}</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr><th>Seller</th><th>Status</th><th>Booking</th><th>Used</th></tr>
            </thead>
            <tbody>
              {decided.map((seller) => (
                <tr key={seller.id}>
                  <td><b>{seller.business_name}</b><div className="text-xs text-ink3">{seller.city} · {seller.email}</div></td>
                  <td>{seller.status}{seller.decision_note ? ` · ${seller.decision_note}` : ""}</td>
                  <td>{seller.booking ? `${seller.booking.status} · ${inr(seller.booking.amount_inr)} · ${seller.booking.days} days` : "Not paid"}</td>
                  <td>{seller.booking ? `${seller.booking.executions_used}/${seller.booking.executions} runs · ${seller.booking.photographs_used}/${seller.booking.photographs} photos` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
