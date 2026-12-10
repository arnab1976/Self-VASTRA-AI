"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Boxes,
  Cpu,
  Database,
  FileJson,
  Layers,
  Network,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Workflow,
  LayoutDashboard,
  Scale,
  CheckCircle2,
  Lock,
  Activity,
  GitBranch
} from "lucide-react";
import Link from "next/link";
import FashionCategories from "@/components/FashionCategories";
import GoToMarket from "@/components/GoToMarket";
import HeroArt from "@/components/HeroArt";
import JourneyPreview from "@/components/JourneyPreview";
import Reveal from "@/components/Reveal";
import SolutionArchitecture from "@/components/SolutionArchitecture";
import TenantIntake from "@/components/TenantIntake";
import { NODES } from "@/lib/agents";
import type { CatalogueSchema } from "@/lib/fashionCategories";

const FITS = [
  "The industry is small-scale Indian ethnic wear: kurtas, kurta sets, and tunics.",
  "A family workshop, a few hundred styles in a season.",
  "Sales through Meesho, Amazon, or a WhatsApp catalogue, plus maybe one small Shopify page.",
  "Photos in a folder. The supplier record is a short sheet: colour, cloth, care, size, and country of origin.",
];
const OTHER_DESK = [
  "A large apparel house already runs its own catalogue desk.",
  "A content team, a brand studio, or an agency already writes every listing.",
  "Tens of thousands of styles already live in a product-information system.",
  "Cloth, silk, or organic would have to be guessed from the photograph. Those fields stay empty unless the label or the sheet prints them.",
];
const PURPOSE = [
  { t: "One engine, many categories", d: "Apparel, footwear and accessories each get their own schema. A handbag needs closure and strap; a sneaker needs fastening and sole." },
  { t: "Three separate outputs", d: "Image specification, product specification and customer-facing copy are produced and stored separately." },
  { t: "Configured per tenant", d: "Taxonomies, required attributes, channel rules and prohibited claims are set per retailer and versioned." },
  { t: "Swappable, low-cost model", d: "A model gateway starts on a cheap vision LLM and can change provider without touching the workflow." },
  { t: "No claim without evidence", d: "Fabric, certifications, “sustainable” or “premium” are blocked unless a label or supplier record proves them." },
];
const BENEFITS = [
  ["Family workshop", "Uploads the folder of photos and the wash-care label, then approves the held listing.", "Copy names only what the photo or the label supports"],
  ["Marketplace seller", "Sends that record toward Meesho, Amazon, WhatsApp, or a small Shopify page.", "Fewer holds for a missing attribute or an unsupported claim"],
  ["The person who publishes", "Reads the held listing before anything goes out.", "A person still decides what is published"],
];
const STACK = [
  { icon: Layers, k: "Frontend", v: "Next.js 14, React 18, Tailwind CSS, Framer Motion" },
  { icon: Cpu, k: "API", v: "FastAPI, Pydantic v2, OpenAPI docs at /docs" },
  { icon: Workflow, k: "Agent workflow", v: "LangGraph StateGraph with checkpointed human-review pause" },
  { icon: Sparkles, k: "Low-cost LLM", v: "Gemini 2.5 Flash-Lite by default · OpenRouter · Ollama / vLLM (Llama 3.2 Vision)" },
  { icon: ScanSearch, k: "Image analysis", v: "Pillow + NumPy: Laplacian blur, coverage, k-means colour in CIELAB" },
  { icon: Database, k: "Data", v: "SQLAlchemy 2 · SQLite locally, PostgreSQL in Docker" },
  { icon: ShieldCheck, k: "Safety", v: "Quarantine uploads, EXIF stripping, claim rules, idempotent exports, audit trail" },
  { icon: Boxes, k: "Delivery", v: "Docker Compose; Cloud Run + Cloud SQL ready" },
];

export default function Home() {
  const [homeTab, setHomeTab] = useState<"overview" | "architecture">("overview");
  const [intakeSchema, setIntakeSchema] = useState<CatalogueSchema>("kurta");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const hash = window.location.hash;
      const search = new URLSearchParams(window.location.search);
      if (hash === "#architecture" || search.get("tab") === "architecture") {
        setHomeTab("architecture");
      }
    }
  }, []);

  const switchTab = (tab: "overview" | "architecture", target = "tab-top") => {
    setHomeTab(tab);
    if (typeof window === "undefined") return;
    const url = tab === "architecture" ? `/?tab=architecture#${target}` : `/#${target}`;
    window.history.replaceState(null, "", url);
    // The target section only exists after the tab content re-renders, and sections above it
    // can grow while the smooth scroll runs, so the scroll is repeated once it settles.
    const scroll = () => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(scroll, 50);
    window.setTimeout(scroll, 1100);
  };

  const showFit = () => switchTab("overview", "fit");
  const showGtm = () => switchTab("overview", "gtm");
  const showHow = () => switchTab("overview", "how");

  return (
    <main>
      {/* HERO */}
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_420px_at_85%_-10%,var(--accent-soft),transparent_60%)]" />
        <div className="wrap relative grid items-center gap-14 py-14 lg:grid-cols-[1.1fr_0.9fr] lg:py-20">
          <div>
            <motion.div className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>Fashion catalogue intelligence</motion.div>
            <motion.h1 className="hero-title mt-5 max-w-[11em]" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.05 }}>
              Turn product photos
              <span className="hero-accent">into listings you can prove.</span>
            </motion.h1>
            <motion.p className="mt-5 max-w-[56ch] text-lg text-ink2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
              VASTRA AI reads garment, footwear and accessory photos, checks image quality, extracts attributes, reconciles them with labels and supplier
              feeds, and drafts channel-ready copy. Every claim stays traceable to an image, a label, a supplier record or a reviewer.
            </motion.p>
            <motion.div className="mt-8 flex flex-wrap gap-3" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }}>
              <Link href="/journey" className="btn btn-primary btn-lg group">
                Start the journey <ArrowRight size={18} className="transition group-hover:translate-x-1" />
              </Link>
              <button onClick={() => switchTab("architecture")} className="btn btn-lg border-accent text-accent hover:bg-accentSoft">
                Solution Architecture
              </button>
              <button type="button" onClick={showHow} className="btn btn-lg">See how it works</button>
              <button type="button" onClick={showFit} className="btn btn-lg">Is this for you?</button>
              <button type="button" onClick={showGtm} className="btn btn-lg">Go-to-market</button>
            </motion.div>
            <motion.dl className="mt-10 flex flex-wrap gap-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2 }}>
              {[["7", "guided steps"], ["3 of 8", "nodes call an LLM"], ["≈ $0.0009", "LLM cost per SKU"]].map(([b, s]) => (
                <div key={s}><dt className="font-display text-2xl font-bold">{b}</dt><dd className="text-xs text-ink3">{s}</dd></div>
              ))}
            </motion.dl>
          </div>
          <div className="pb-10"><HeroArt /></div>
        </div>
      </section>

      {/* HOME PAGE TABS */}
      <div id="tabs" className="sticky top-14 z-20 border-b border-line bg-surface/95 backdrop-blur">
        <div className="wrap flex items-center justify-between py-2.5">
          <div className="flex gap-2">
            <button
              onClick={() => switchTab("overview")}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
                homeTab === "overview"
                  ? "bg-accent text-accentInk shadow-sm"
                  : "text-ink2 hover:bg-surface2 hover:text-ink"
              }`}
            >
              <LayoutDashboard size={16} />
              <span>Overview &amp; Experience</span>
            </button>
            <button
              onClick={() => switchTab("architecture")}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
                homeTab === "architecture"
                  ? "bg-accent text-accentInk shadow-sm"
                  : "text-ink2 hover:bg-surface2 hover:text-ink"
              }`}
            >
              <Workflow size={16} />
              <span>Solution Architecture</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${homeTab === "architecture" ? "bg-accentInk text-accent" : "bg-accentSoft text-accent"}`}>
                Deep Dive
              </span>
            </button>
          </div>
          <Link href="/journey" className="hidden items-center gap-1.5 rounded-lg border border-accent bg-accentSoft/30 px-3 py-1.5 text-xs font-semibold text-accent transition hover:bg-accentSoft sm:inline-flex">
            Try Live Journey <ArrowRight size={14} />
          </Link>
        </div>
      </div>

      <div id="tab-top" className="scroll-mt-28" />

      {/* TAB CONTENT: SOLUTION ARCHITECTURE */}
      {homeTab === "architecture" && (
        <section className="bg-bg">
          <SolutionArchitecture />
        </section>
      )}

      {/* TAB CONTENT: OVERVIEW & EXPERIENCE */}
      {homeTab === "overview" && (
        <>
          {/* ARCHITECTURE TEASER CARD */}
          <section className="border-b border-line bg-accentSoft/20 py-8">
            <div className="wrap">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-accent/20 bg-surface p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-lg bg-accent text-accentInk">
                    <Workflow size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold">Looking for the Technical Solution Architecture?</h3>
                    <p className="text-xs text-ink2">
                      Review purpose, detailed agent roles, 6 enterprise safety guardrails, step-by-step lifecycle, and complete tech stack breakdown.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => switchTab("architecture")}
                  className="btn btn-primary btn-sm flex items-center gap-2 text-xs"
                >
                  View Solution Architecture Tab <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </section>

          {/* GO-TO-MARKET */}
          <section id="gtm" className="scroll-mt-28 border-b border-line bg-surface py-12">
            <div className="wrap">
              <div className="mb-6 grid gap-4 lg:grid-cols-[280px_1fr]">
                <div><div className="eyebrow">Go-to-market</div><h2 className="mt-2 text-3xl font-bold">One engine, two front doors</h2></div>
                <p className="max-w-[62ch] text-ink2">
                  Model A is a hosted VASTRA Store for sellers without a website. Model B is the VASTRA Engine behind a seller&apos;s own Shopify,
                  WooCommerce or custom site. Open the interactive page or the diagram to see the funnel, both models, the shared platform and the roadmap.
                </p>
              </div>
              <GoToMarket />
            </div>
          </section>

          <section id="fit" className="scroll-mt-28 border-b border-line bg-surface py-16">
            <div className="wrap">
              <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
                <Reveal>
                  <div className="eyebrow">01 · Who it is for</div>
                  <h2 className="mt-2 text-3xl font-bold">The person typing the listing</h2>
                  <p className="mt-4 text-[13px] font-bold uppercase tracking-[0.08em] text-accent">Industry</p>
                  <p className="mt-1 text-sm text-ink2">Small-scale Indian ethnic wear. A family workshop that makes kurtas, kurta sets, and tunics.</p>
                </Reveal>
                <Reveal delay={0.1}>
                  <p className="max-w-[68ch] text-ink2">
                    The industry is small-scale Indian ethnic wear. A family workshop makes kurtas and related apparel and lists them on a marketplace. There is no content team, no product-information system, and no digital asset library. Photos come from a phone or a small studio. The wash-care label is its own picture. The owner types every listing by hand. A listing gets held when an attribute is missing, or when the words say silk or organic and the label does not.
                  </p>
                  <p className="mt-4 max-w-[68ch] font-display text-[clamp(18px,2vw,22px)] font-medium leading-snug">
                    The pipeline reads those photos, checks them, writes only what the photo or the label supports, and <span className="phrase">holds the listing for a person</span> before anything is published.
                  </p>
                </Reveal>
              </div>
              <div className="mt-8 grid gap-4 lg:grid-cols-2">
                <Reveal>
                  <div className="h-full rounded-xl border border-line bg-bg p-5">
                    <h3 className="text-base font-bold">You are in this shape when</h3>
                    <ul className="mt-3 space-y-2 text-[13.5px] text-ink2">
                      {FITS.map((line) => (
                        <li key={line} className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-good" /><span>{line}</span></li>
                      ))}
                    </ul>
                  </div>
                </Reveal>
                <Reveal delay={0.08}>
                  <div className="h-full rounded-xl border border-line bg-bg p-5">
                    <h3 className="text-base font-bold">A different operation already covers this</h3>
                    <ul className="mt-3 space-y-2 text-[13.5px] text-ink2">
                      {OTHER_DESK.map((line) => (
                        <li key={line} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink3" /><span>{line}</span></li>
                      ))}
                    </ul>
                  </div>
                </Reveal>
              </div>
              <Reveal className="mt-6">
                <p className="max-w-[78ch] text-sm text-ink2">
                  The worked example is a kurta, because that is the industry this catalogue is built for. Colour, pattern, neck, sleeve, and silhouette come from the photo. Cloth, care, country of origin, and size come only from the label or the supplier sheet. Write only what the photo or the label supports.
                </p>
              </Reveal>
            </div>
          </section>

          {/* OBJECTIVE + PURPOSE */}
          <section className="border-b border-line bg-surface py-16">
            <div className="wrap">
              <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
                <Reveal><div className="eyebrow">02 · Objective</div><h2 className="mt-2 text-3xl font-bold">Why it exists</h2></Reveal>
                <Reveal delay={0.1}>
                  <p className="max-w-[48ch] font-display text-[clamp(20px,2.2vw,26px)] font-medium leading-snug">
                    Cut repeated catalogue entry while keeping <span className="phrase">every product claim traceable</span> to an image, a label, a supplier record or a reviewer decision.
                  </p>
                </Reveal>
              </div>
              <Reveal className="mt-10"><div className="eyebrow">Purpose</div></Reveal>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {PURPOSE.map((p, i) => (
                  <Reveal key={p.t} delay={i * 0.07}>
                    <motion.div whileHover={{ y: -4 }} className="h-full rounded-xl border border-line bg-bg p-5">
                      <span className="font-mono text-[11px] text-accent">P{i + 1}</span>
                      <h3 className="mt-2 text-base font-bold">{p.t}</h3>
                      <p className="mt-1.5 text-[13.5px] text-ink2">{p.d}</p>
                    </motion.div>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* FASHION CATEGORIES */}
          <section id="categories" className="border-b border-line py-16">
            <div className="wrap">
              <Reveal className="mb-8 grid gap-4 lg:grid-cols-[280px_1fr]">
                <div><div className="eyebrow">03 · Categories</div><h2 className="mt-2 text-3xl font-bold">Fashion departments only</h2></div>
                <p className="max-w-[62ch] text-ink2">
                  The marketplace list also contains books, fresh meat, devices and the rest. This box keeps the fashion departments.
                  Pick one, then click an item. Each department shows its top three examples and the claims that stay blocked.
                </p>
              </Reveal>
              <Reveal>
                <FashionCategories onSchema={(s) => s && setIntakeSchema(s)} />
              </Reveal>
            </div>
          </section>

          {/* TENANT IMAGE SOURCES */}
          <section id="intake" className="border-b border-line bg-surface py-16">
            <div className="wrap">
              <Reveal className="mb-8 grid gap-4 lg:grid-cols-[280px_1fr]">
                <div><div className="eyebrow">04 · Image intake</div><h2 className="mt-2 text-3xl font-bold">Where the tenant&apos;s photos come from</h2></div>
                <p className="max-w-[62ch] text-ink2">
                  Choose the external API or library the tenant uses, write the tenant name, and write the destination channel.
                  Then upload the product photo that should enter the catalogue for that tenant.
                </p>
              </Reveal>
              <Reveal>
                <TenantIntake schema={intakeSchema} onSchema={setIntakeSchema} />
              </Reveal>
            </div>
          </section>

          {/* ANIMATED JOURNEY */}
          <section id="how" className="scroll-mt-28 border-b border-line py-16">
            <div className="wrap">
              <Reveal className="mb-8 grid gap-4 lg:grid-cols-[280px_1fr]">
                <div><div className="eyebrow">05 · The journey</div><h2 className="mt-2 text-3xl font-bold">Seven steps, one record</h2></div>
                <p className="max-w-[62ch] text-ink2">Watch a kurta travel from upload to an approved, exportable record. Hover to pause, or click any step.</p>
              </Reveal>
              <Reveal><JourneyPreview /></Reveal>
            </div>
          </section>

          {/* AGENTS */}
          <section className="border-b border-line bg-surface py-16">
            <div className="wrap">
              <Reveal className="mb-8 grid gap-4 lg:grid-cols-[280px_1fr]">
                <div><div className="eyebrow">06 · Agents</div><h2 className="mt-2 text-3xl font-bold">A bounded agent graph</h2></div>
                <p className="max-w-[62ch] text-ink2">Eight nodes run in a fixed order with persisted state. Only three call a model; the rest are code, so the LLM never decides what a rule can measure.</p>
              </Reveal>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {NODES.map((n, i) => (
                  <Reveal key={n.id} delay={i * 0.05}>
                    <Link href={`/agents/${n.id}`} className={`relative block h-full rounded-xl border bg-bg p-4 no-underline transition hover:-translate-y-0.5 ${n.type === "llm" ? "border-accent ring-1 ring-accent" : n.type === "human" ? "border-saffron" : "border-line"}`}>
                      <div className="flex items-center justify-between">
                        <span className="eyebrow">{String(i + 1).padStart(2, "0")}</span>
                        <span className={`chip ${n.type === "llm" ? "chip-llm" : n.type === "human" ? "chip-human" : ""}`}>{n.type === "llm" ? "LLM" : n.type === "human" ? "Human" : "Rule"}</span>
                      </div>
                      <h3 className="mt-2 text-[15px] font-bold text-ink">{n.name}</h3>
                      <p className="mt-1 text-[13px] text-ink2">{n.desc}</p>
                      <p className="mt-2 text-xs font-semibold text-accent">Execution architecture</p>
                    </Link>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>

          {/* BENEFITS */}
          <section className="border-b border-line py-16">
            <div className="wrap">
              <Reveal className="mb-8"><div className="eyebrow">07 · Benefits</div><h2 className="mt-2 text-3xl font-bold">Who gains what</h2></Reveal>
              <Reveal>
                <div className="overflow-x-auto rounded-xl border border-line bg-surface">
                  <table className="tbl">
                    <thead><tr><th>User</th><th>What they do</th><th>Benefit</th></tr></thead>
                    <tbody>
                      {BENEFITS.map(([u, w, b]) => (
                        <tr key={u}><td className="whitespace-nowrap font-bold">{u}</td><td className="text-ink2">{w}</td><td className="font-semibold text-good">{b}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Reveal>
            </div>
          </section>

          {/* TECH STACK */}
          <section className="border-b border-line bg-surface py-16">
            <div className="wrap">
              <Reveal className="mb-8"><div className="eyebrow">08 · Tools &amp; tech stack</div><h2 className="mt-2 text-3xl font-bold">What it is built with</h2></Reveal>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {STACK.map(({ icon: I, k, v }, i) => (
                  <Reveal key={k} delay={i * 0.05}>
                    <div className="flex h-full gap-3 rounded-xl border border-line bg-bg p-4">
                      <I className="mt-0.5 shrink-0 text-accent" size={20} />
                      <div><div className="text-sm font-bold">{k}</div><div className="mt-0.5 text-[13px] text-ink2">{v}</div></div>
                    </div>
                  </Reveal>
                ))}
              </div>
              <Reveal className="mt-6 flex flex-wrap gap-2 text-xs text-ink3">
                <Network size={14} /> Request path: browser → FastAPI → quarantine → job queue → LangGraph → model gateway → review pause → outbox export
                <FileJson size={14} className="ml-3" /> Exports: JSON / CSV with attribute-level evidence
              </Reveal>
            </div>
          </section>

          {/* CTA */}
          <section className="py-16">
            <div className="wrap">
              <Reveal>
                <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-accent p-8 text-accentInk">
                  <div><h2 className="text-3xl font-bold">See it work on a real image</h2><p className="mt-1 opacity-85">Upload your own photos or load a sample bundle and walk all seven steps.</p></div>
                  <Link href="/journey" className="btn btn-lg border-accentInk bg-accentInk text-accent">Start the journey <ArrowRight size={18} /></Link>
                </div>
              </Reveal>
              <p className="mt-6 text-xs text-ink3">Based on the Fashion Catalogue Application Blueprint (proposed design). Sample brands and products are fictional.</p>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
