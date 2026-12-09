"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Quote, type RateCard, type SellerAccount, type SellerInput } from "@/lib/api";
import { catalogueLabel } from "@/lib/catalogues";
import { clearSellerId, readSellerId, writeSellerId } from "@/lib/sellerSession";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const inrFine = (n: number) => {
  const rounded = Math.round(n * 100) / 100;
  const paise = Math.abs(rounded - Math.trunc(rounded)) > 0.001;
  return `₹${rounded.toLocaleString("en-IN", { minimumFractionDigits: paise ? 2 : 0, maximumFractionDigits: 2 })}`;
};

const EMPTY: SellerInput = {
  business_name: "",
  contact_name: "",
  email: "",
  phone: "",
  city: "",
  catalogues: ["fashion"],
};

export default function ShowroomPage() {
  const router = useRouter();
  const [seller, setSeller] = useState<SellerAccount | null>(null);
  const [door, setDoor] = useState<"new" | "existing" | null>(null);
  const [ready, setReady] = useState(false);
  const [card, setCard] = useState<RateCard | null>(null);
  const [form, setForm] = useState<SellerInput>(EMPTY);
  const [signName, setSignName] = useState("");
  const [signPassword, setSignPassword] = useState("");
  const [choice, setChoice] = useState({ days: 90, executions: 100, photographs: 400, catalogues: ["fashion"] });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [payer, setPayer] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.rateCard().then(setCard).catch(() => setCard(null));
    const id = readSellerId();
    if (!id) {
      setReady(true);
      return;
    }
    api.seller(id).then((row) => {
      setSeller(row);
      setPayer(row.contact_name);
      setChoice((c) => ({ ...c, catalogues: row.catalogues }));
    }).catch(() => clearSellerId()).finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (seller?.status !== "approved" || seller.booking?.status === "active" || choice.catalogues.length === 0) return;
    const t = setTimeout(() => {
      api.quoteBooking(seller.id, choice).then(setQuote).catch((e) => setErr(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [seller, choice]);

  const enter = (row: SellerAccount) => {
    writeSellerId(row.id);
    setSeller(row);
    setPayer(row.contact_name);
    setChoice((c) => ({ ...c, catalogues: row.catalogues }));
    setErr(null);
  };

  const signIn = async () => {
    setBusy(true);
    setErr(null);
    try {
      enter(await api.loginSeller(signName, signPassword));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const register = async () => {
    setBusy(true);
    setErr(null);
    try {
      enter(await api.registerSeller(form));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const pay = async () => {
    if (!seller) return;
    setBusy(true);
    setErr(null);
    try {
      const next = await api.payBooking(seller.id, { ...choice, agreed, payer_name: payer || seller.contact_name });
      setSeller(next);
      router.push("/journey");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    clearSellerId();
    setSeller(null);
    setDoor(null);
    setQuote(null);
    setAgreed(false);
  };

  const toggleCatalogue = (id: string, onForm: boolean) => {
    const apply = (current: string[]) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    if (onForm) setForm({ ...form, catalogues: apply(form.catalogues) });
    else setChoice({ ...choice, catalogues: apply(choice.catalogues) });
  };

  const booking = seller?.booking?.status === "active" ? seller.booking : null;
  const offers = card?.catalogues ?? [];

  return (
    <main className="wrap py-8">
      <p className="eyebrow">Your showroom</p>
      <h1 className="mt-1 text-3xl font-bold">
        {!seller && "New to the portal, or an existing house"}
        {seller?.status === "approved" && !booking && `Choose the payment for ${seller.business_name}`}
        {seller?.status === "pending" && `${seller.business_name} is with the provider`}
        {seller?.status === "rejected" && `${seller.business_name} was declined`}
        {seller && booking && `${seller.business_name} is open`}
      </h1>
      <p className="mt-2 max-w-[70ch] text-sm text-ink2">
        {!seller && "New to Portal registers the house. Existing portal signs in with the company name in full. The password is that name followed by 123, and capital letters do not matter. After sign-in the house chooses the departments, pays, and then enters the journey."}
        {seller?.status === "approved" && !booking && "Change the departments chosen at registration if you need to. The duration is charged once. Each ticked department adds its own execution price and its own photograph price. Payment comes before the journey."}
        {seller?.status === "pending" && "The provider reviews the registration before the payment opens."}
        {seller && booking && "This house has paid. The journey uses the house name, and the paid departments are marked as yours."}
      </p>
      {err && <p className="mt-4 rounded-lg bg-badSoft px-3 py-2 text-sm text-bad">{err}</p>}

      {ready && !seller && door === null && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <button type="button" className="card text-left" onClick={() => { setDoor("new"); setErr(null); }}>
            <h2 className="text-xl font-bold">New to Portal</h2>
            <p className="mt-2 text-sm text-ink2">Register the house and choose the departments. The provider approves it before payment opens.</p>
          </button>
          <button type="button" className="card text-left" onClick={() => { setDoor("existing"); setErr(null); }}>
            <h2 className="text-xl font-bold">Existing portal</h2>
            <p className="mt-2 text-sm text-ink2">Sign in with the company name. Then change the departments if you need to, pay, and enter the journey.</p>
          </button>
        </div>
      )}

      {ready && !seller && door === "existing" && (
        <form className="card mt-6 max-w-xl" onSubmit={(e) => { e.preventDefault(); signIn(); }}>
            <h2 className="text-xl font-bold">Existing portal</h2>
            <p className="mt-2 text-sm text-ink2">Enter the company name exactly as it was registered, then the password.</p>
            <label className="mt-4 block text-sm font-semibold text-ink2">Company name
              <input className="input mt-1" required value={signName} onChange={(e) => setSignName(e.target.value)} placeholder="Feuji Software Solutions Pvt. Ltd" />
            </label>
            <label className="mt-3 block text-sm font-semibold text-ink2">Password
              <input className="input mt-1" required type="password" value={signPassword} onChange={(e) => setSignPassword(e.target.value)} placeholder="Company name followed by 123" />
            </label>
            <p className="mt-2 text-xs text-ink3">For Loom House the password is Loom House123. LOOM HOUSE123 is the same password.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={busy} type="submit">Sign in</button>
              <button className="btn" type="button" onClick={() => setDoor(null)}>Back</button>
            </div>
          </form>
      )}

      {ready && !seller && door === "new" && (
          <form className="card mt-6" onSubmit={(e) => { e.preventDefault(); register(); }}>
            <h2 className="text-xl font-bold">New to Portal</h2>
            <p className="mt-2 text-sm text-ink2">Register the house and choose the departments. After the provider approves it, sign in through Existing portal, adjust the departments if you need to, and pay before the journey.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-ink2">Company name<input className="input mt-1" required value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} /></label>
              <label className="text-sm font-semibold text-ink2">Contact name<input className="input mt-1" required value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} /></label>
              <label className="text-sm font-semibold text-ink2">Email<input className="input mt-1" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              <label className="text-sm font-semibold text-ink2">Phone<input className="input mt-1" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <label className="text-sm font-semibold text-ink2 sm:col-span-2">City<input className="input mt-1" required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
            </div>
            <p className="mt-4 text-sm font-semibold text-ink2">Catalogues this house will sell</p>
            <div className="mt-2 grid gap-2">
              {offers.map((offer) => (
                <label key={offer.id} className="flex items-start gap-2 rounded-lg bg-bg px-3 py-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={form.catalogues.includes(offer.id)} onChange={() => toggleCatalogue(offer.id, true)} />
                  <span><b>{offer.label}.</b> {offer.detail} Executions {inr(offer.execution_inr)}, photographs {inr(offer.photograph_inr)}.</span>
                </label>
              ))}
              {offers.length === 0 && <p className="text-sm text-ink3">The rate card is still loading.</p>}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={busy || form.catalogues.length === 0} type="submit">Submit for approval</button>
              <button className="btn" type="button" onClick={() => setDoor(null)}>Back</button>
            </div>
          </form>
      )}

      {seller?.status === "pending" && (
        <section className="card mt-6">
          <h2 className="text-xl font-bold">{seller.business_name} is waiting for approval</h2>
          <p className="mt-2 text-sm text-ink2">The provider reviews the registration before the payment portal opens. The house profile is already available.</p>
          <p className="mt-3 text-sm">Contact {seller.contact_name} · {seller.email} · {seller.city}</p>
          <p className="mt-1 text-sm">Catalogues: {seller.catalogues.map(catalogueLabel).join(", ")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/house" className="btn btn-primary">Open the house profile</Link>
            <Link href="/provider" className="btn">Open the provider desk</Link>
            <button className="btn" onClick={signOut}>Sign out</button>
          </div>
        </section>
      )}

      {seller?.status === "rejected" && (
        <section className="card mt-6">
          <h2 className="text-xl font-bold">The provider declined {seller.business_name}</h2>
          <p className="mt-2 text-sm text-ink2">{seller.decision_note || "No note was attached."}</p>
          <button className="btn mt-4" onClick={signOut}>Sign out and register a different house</button>
        </section>
      )}

      {seller?.status === "approved" && !booking && (
        <section className="mt-6 grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="card">
            <p className="eyebrow">Payment portal</p>
            <h2 className="mt-1 text-xl font-bold">Rate card for {seller.business_name}</h2>
            <p className="mt-2 text-sm text-ink2">The ticks start from the departments chosen at registration. Add or remove any department before you pay. Vision reads and listing writes stay inside the execution.</p>
            <p className="mt-4 text-sm font-semibold text-ink2">Departments on this invoice</p>
            <div className="mt-2 grid gap-2">
              {offers.map((offer) => (
                <label key={offer.id} className="flex items-start gap-2 rounded-lg bg-bg px-3 py-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={choice.catalogues.includes(offer.id)} onChange={() => toggleCatalogue(offer.id, false)} />
                  <span><b>{offer.label}.</b> {inr(offer.execution_inr)} an execution and {inr(offer.photograph_inr)} a photograph. {offer.detail}</span>
                </label>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="text-sm font-semibold text-ink2">Duration
                <select className="input mt-1" value={choice.days} onChange={(e) => setChoice({ ...choice, days: Number(e.target.value) })}>
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                  <option value={180}>180 days</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-ink2">Executions
                <input className="input mt-1" type="number" min={10} value={choice.executions} onChange={(e) => setChoice({ ...choice, executions: Number(e.target.value) })} />
              </label>
              <label className="text-sm font-semibold text-ink2">Photographs
                <input className="input mt-1" type="number" min={40} value={choice.photographs} onChange={(e) => setChoice({ ...choice, photographs: Number(e.target.value) })} />
              </label>
            </div>
          </div>
          <aside className="card h-fit">
            <p className="eyebrow">Prepaid total</p>
            <p className="mt-1 text-3xl font-bold">{quote ? inr(quote.amount_inr) : "…"}</p>
            {quote && quote.catalogues.length > 0 && (
              <p className="mt-2 text-sm text-ink2">
                Cost efficiency: {inrFine(quote.amount_inr / (quote.executions * quote.catalogues.length))} average for one listing on this mix. The department breakdown is under the rate card.
              </p>
            )}
            <ul className="mt-3 grid gap-1 text-sm text-ink2">
              {quote?.lines.map((line) => (
                <li key={line.parameter} className="flex justify-between gap-3"><span>{line.quantity} × {line.parameter}</span><span>{inr(line.amount_inr)}</span></li>
              ))}
            </ul>
            <label className="mt-4 block text-sm font-semibold text-ink2">Payer name<input className="input mt-1" value={payer} onChange={(e) => setPayer(e.target.value)} /></label>
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>I agree this rate card and I am paying the total prepaid for this duration.</span>
            </label>
            <button className="btn btn-primary mt-4 w-full" disabled={busy || !agreed || !quote || choice.catalogues.length === 0} onClick={pay}>Pay {quote ? inr(quote.amount_inr) : ""} and enter the journey</button>
            <p className="mt-2 text-[11px] text-ink3">The receipt is recorded in this portal. No card number is collected.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/house" className="btn">House profile</Link>
              <button className="btn" onClick={signOut}>Sign out</button>
            </div>
          </aside>
        </section>
      )}

      {seller?.status === "approved" && !booking && quote && quote.catalogues.length > 0 && (
        <CostEfficiency quote={quote} />
      )}

      {seller && booking && (
        <section className="card mt-6">
          <p className="eyebrow">Prepaid receipt {booking.payment_ref}</p>
          <h2 className="mt-1 text-xl font-bold">{seller.business_name} is open</h2>
          <p className="mt-2 text-sm text-ink2">Paid {inr(booking.amount_inr)} by {booking.payer_name}. The window runs until {new Date(booking.ends_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}. Catalogues on this receipt: {(booking.catalogues || []).map(catalogueLabel).join(", ")}.</p>
          <p className="mt-2 text-sm text-ink2">The journey now works under this house name. Every other department stays on the page as knowledge.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-bg px-3 py-2"><b className="block">{booking.executions_remaining}</b><span className="text-xs text-ink3">executions left of {booking.executions}</span></div>
            <div className="rounded-lg bg-bg px-3 py-2"><b className="block">{booking.photographs_remaining}</b><span className="text-xs text-ink3">photographs left of {booking.photographs}</span></div>
            <div className="rounded-lg bg-bg px-3 py-2"><b className="block">{booking.days} days</b><span className="text-xs text-ink3">booked duration</span></div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/journey" className="btn btn-primary">Enter the journey</Link>
            <Link href="/house" className="btn">House profile</Link>
            <button className="btn" onClick={signOut}>Sign out</button>
          </div>
        </section>
      )}
    </main>
  );
}

function CostEfficiency({ quote }: { quote: Quote }) {
  const departments = quote.catalogues.length;
  const runs = quote.executions * departments;
  const photosEach = quote.executions > 0 ? quote.photographs / quote.executions : 0;
  const photosLabel = Number.isInteger(photosEach) ? String(photosEach) : photosEach.toFixed(1);
  const door = quote.lines.find((line) => line.parameter === "Booked duration")?.amount_inr ?? 0;
  const doorEach = runs > 0 ? door / runs : 0;
  const average = runs > 0 ? quote.amount_inr / runs : 0;
  const rows = quote.catalogues.map((cat) => {
    const listing = cat.execution_inr + photosEach * cat.photograph_inr;
    return { id: cat.id, label: cat.label, listing, withDoor: listing + doorEach };
  });
  const fashion = rows.find((row) => row.id === "fashion");
  const included = quote.included_in_each_execution;

  return (
    <section className="card mt-4" aria-label="Cost efficiency">
      <p className="eyebrow">Cost efficiency</p>
      <h2 className="mt-1 text-xl font-bold">What this prepaid buys a small ethnic-wear workshop</h2>
      <p className="mt-2 max-w-[78ch] text-sm text-ink2">
        The industry is small-scale Indian ethnic wear. These figures are this invoice. They move when a department, the days, the executions, or the photographs change. The duration is charged once. Each ticked department repeats the executions and the photographs.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-bg px-3 py-3">
          <b className="block text-2xl">{inrFine(average)}</b>
          <span className="text-xs text-ink3">average for one listing on this mix, photographs and a share of the {quote.days}-day door included</span>
        </div>
        <div className="rounded-lg bg-bg px-3 py-3">
          <b className="block text-2xl">{runs.toLocaleString("en-IN")}</b>
          <span className="text-xs text-ink3">listings this prepaid can run: {quote.executions.toLocaleString("en-IN")} executions in each of {departments} department{departments === 1 ? "" : "s"}</span>
        </div>
        <div className="rounded-lg bg-bg px-3 py-3">
          <b className="block text-2xl">{fashion ? inrFine(fashion.withDoor) : "—"}</b>
          <span className="text-xs text-ink3">{fashion ? `one Fashion listing, the ethnic-wear line, with ${photosLabel} photograph${photosEach === 1 ? "" : "s"} and its share of the door` : "Fashion is off this invoice, so the ethnic-wear rate is not in the total"}</span>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto rounded-xl border border-line">
        <table className="tbl">
          <thead>
            <tr>
              <th>Department on this invoice</th>
              <th>One listing</th>
              <th>With a share of the door</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className={`font-bold ${row.id === "fashion" ? "text-accent" : ""}`}>{row.label}</td>
                <td>{inrFine(row.listing)}</td>
                <td className="font-semibold">{inrFine(row.withDoor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-ink3">One listing here is the department’s execution price plus {photosLabel} photograph{photosEach === 1 ? "" : "s"} at that department’s photograph price. The door is {inr(door)} for {quote.days} days, shared across the {runs.toLocaleString("en-IN")} listings.</p>
      <p className="mt-3 max-w-[78ch] text-sm text-ink2">
        A fashion order in India is commonly returned at about 25–40% of orders. More than 40% of those returns are the size. A marketplace also holds a listing when the words say silk or organic and the label does not. Each execution already includes {included.vision_reads} vision reads and {included.listing_writes} listing writes. Colour, pattern, neck and sleeve come from the photo. Cloth, care, origin and size come only from the label. The rupee in the table is the cost of preparing that listing.
      </p>
      <p className="mt-2 max-w-[78ch] text-sm text-ink2">
        Untick a department and its lines leave the total. A kurta workshop keeps Fashion. Clothing &amp; Accessories stays when that shelf is a separate catalogue. Jewellery, watches and luggage wait until the house sells them.
      </p>
    </section>
  );
}
