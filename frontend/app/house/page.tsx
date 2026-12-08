"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type SellerAccount } from "@/lib/api";
import { catalogueLabel } from "@/lib/catalogues";
import { clearSellerId, readSellerId } from "@/lib/sellerSession";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});

export default function HousePage() {
  const [seller, setSeller] = useState<SellerAccount | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const id = readSellerId();
    if (!id) {
      setReady(true);
      return;
    }
    api.seller(id).then(setSeller).catch(() => clearSellerId()).finally(() => setReady(true));
  }, []);

  const booking = seller?.booking && (seller.booking.status === "active" || seller.booking.status === "expired") ? seller.booking : null;
  const use = booking?.utilization;

  return (
    <main className="wrap py-8">
      <p className="eyebrow">Tenant profile</p>
      <h1 className="mt-1 text-3xl font-bold">{seller ? seller.business_name : "House profile"}</h1>
      {ready && !seller && (
        <section className="card mt-6">
          <p className="text-sm text-ink2">Sign in from the showroom. The house profile records what this tenant has used.</p>
          <Link href="/showroom" className="btn btn-primary mt-4">Open the showroom</Link>
        </section>
      )}
      {seller && (
        <>
          <section className="card mt-6">
            <p className="text-sm text-ink2">{seller.contact_name} · {seller.email} · {seller.phone} · {seller.city}</p>
            <p className="mt-3 text-sm">Status: <b>{seller.status}</b>{seller.decision_note ? ` · ${seller.decision_note}` : ""}</p>
            <p className="mt-2 text-sm">Departments: {seller.catalogues.map(catalogueLabel).join(", ")}</p>
          </section>

          {use && booking && (
            <section className="mt-4">
              <h2 className="text-lg font-bold">Utilization</h2>
              <p className="mt-1 text-sm text-ink2">
                {booking.payment_ref} · paid {inr(booking.amount_inr)} · window until {new Date(booking.ends_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="card">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink3">Executions ran</p>
                  <p className="mt-1 text-2xl font-bold">{use.executions_used}</p>
                  <p className="text-xs text-ink3">{use.executions_remaining} left of {booking.executions}</p>
                </div>
                <div className="card">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink3">Photographs considered</p>
                  <p className="mt-1 text-2xl font-bold">{use.photographs_used}</p>
                  <p className="text-xs text-ink3">{use.photographs_remaining} left of {booking.photographs}</p>
                </div>
                <div className="card">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink3">Days left</p>
                  <p className="mt-1 text-2xl font-bold">{use.days_left}</p>
                  <p className="text-xs text-ink3">{use.days_used} used of {booking.days}</p>
                </div>
                <div className="card">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink3">Money left</p>
                  <p className="mt-1 text-2xl font-bold">{inr(use.money_left_inr)}</p>
                  <p className="text-xs text-ink3">{inr(use.money_used_inr)} used of {inr(booking.amount_inr)}</p>
                </div>
              </div>
            </section>
          )}

          <section className="card mt-4">
            <h2 className="text-lg font-bold">Log</h2>
            <p className="mt-1 text-sm text-ink2">Registration, approval, the prepaid payment, each photograph, and each execution are kept here.</p>
            <ul className="mt-4 grid gap-2">
              {(seller.log || []).length === 0 && <li className="text-sm text-ink3">Nothing has been recorded yet.</li>}
              {(seller.log || []).map((row) => (
                <li key={`${row.ts}-${row.action}`} className="rounded-lg bg-bg px-3 py-2 text-sm">
                  <span className="text-xs text-ink3">{when(row.ts)} · {row.actor}</span>
                  <span className="mt-0.5 block">{row.action}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/journey" className="btn btn-primary">{booking ? "Enter the journey" : "Open the journey"}</Link>
              <Link href="/showroom" className="btn">{booking ? "Show the receipt" : "Open the payment portal"}</Link>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
