"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Copy, Download, Loader2, RotateCcw, Send, Trash2, UploadCloud, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AgentRail } from "@/components/journey/AgentGraph";
import AgentRunner, { agentFinished, agentReached } from "@/components/journey/AgentRunner";
import { Bar, Log, Panel, StatusChip, Val } from "@/components/journey/ui";
import { api, SAMPLE_BUNDLES, SAMPLE_TENANTS, type Asset, type Config, type Job, type JobEvent, type Product, type Receipt, type SellerAccount, type Tenant } from "@/lib/api";
import { departmentsFor } from "@/lib/catalogues";
import { readSellerId } from "@/lib/sellerSession";
import { NODES, STEPS } from "@/lib/agents";
import { evidenceForItem, FASHION_CATEGORIES, type FashionItem } from "@/lib/fashionCategories";
import { IMAGE_SOURCES } from "@/lib/integrations";
import { LLM_TASKS, NO_LLM_TASKS, modelName, providerRoute } from "@/lib/llmCall";
import ChannelPicker from "@/components/ChannelPicker";
import ExtractSteps from "@/components/ExtractSteps";

const ACTIVE = new Set(["queued", "running", "finalizing"]);
const usd = (n: number) => (n === 0 ? "$0" : n < 0.01 ? `$${n.toFixed(5)}` : `$${n.toFixed(4)}`);

const FILE_HINTS: { test: RegExp; ids: string[] }[] = [
  { test: /dress[\s_-]*watch/, ids: ["wa-dress"] },
  { test: /field[\s_-]*watch/, ids: ["wa-field"] },
  { test: /watch/, ids: ["wa-strap"] },
  { test: /shirt/, ids: ["cl-shirt", "af-shirt"] },
  { test: /kurta|kurti/, ids: ["cl-kurta", "af-kurta"] },
  { test: /scarf/, ids: ["cl-scarf"] },
  { test: /sandal/, ids: ["sh-sandal"] },
  { test: /sneaker|trainer/, ids: ["sh-sneaker", "af-sneaker"] },
  { test: /necklace/, ids: ["jw-necklace"] },
  { test: /hoop|earring/, ids: ["jw-hoops"] },
  { test: /bracelet|bead/, ids: ["jw-bracelet"] },
  { test: /sling/, ids: ["lg-sling"] },
  { test: /duffel|weekender/, ids: ["lg-duffel"] },
  { test: /tote|handbag/, ids: ["lg-tote", "sh-tote"] },
];

function itemById(id: string) {
  for (const dept of FASHION_CATEGORIES) {
    const item = dept.items.find((entry) => entry.id === id);
    if (item) return { deptId: dept.id, item };
  }
  return null;
}

async function asUploadable(blob: Blob, name: string): Promise<File> {
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const png = head[0] === 0x89 && head[1] === 0x50;
  const jpeg = head[0] === 0xff && head[1] === 0xd8;
  const webp = head[0] === 0x52 && head[1] === 0x49 && head[8] === 0x57;
  if (png || jpeg || webp) {
    const type = png ? "image/png" : jpeg ? "image/jpeg" : "image/webp";
    const ext = png ? ".png" : jpeg ? ".jpg" : ".webp";
    return new File([blob], name.replace(/\.[^.]+$/, "") + ext, { type });
  }
  const url = URL.createObjectURL(blob);
  try {
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || 800;
        canvas.height = img.naturalHeight || 600;
        const ctx = canvas.getContext("2d");
        if (!ctx) { reject(new Error("Could not read that image.")); return; }
        ctx.fillStyle = "#f4f1ea";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("Could not read that image."))), "image/png");
      };
      img.onerror = () => reject(new Error("Could not read that image."));
      img.src = url;
    });
    return new File([pngBlob], name.replace(/\.[^.]+$/, "") + ".png", { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function itemFromFilename(name: string, currentDeptId: string) {
  const hint = FILE_HINTS.find((h) => h.test.test(name.toLowerCase()));
  if (!hint) return null;
  const pairs = hint.ids.flatMap((id) => {
    const dept = FASHION_CATEGORIES.find((c) => c.items.some((item) => item.id === id));
    const item = dept?.items.find((i) => i.id === id);
    return dept && item ? [{ deptId: dept.id, item }] : [];
  });
  return pairs.find((pair) => pair.deptId === currentDeptId) ?? pairs[0] ?? null;
}

export default function JourneyPage() {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [done, setDone] = useState<Set<number>>(new Set());
  const openingItem = FASHION_CATEGORIES[0].items[0];
  const [form, setForm] = useState({
    name: SAMPLE_TENANTS[openingItem.schema || "kurta"],
    category: openingItem.schema || "kurta",
    channel: "marketplace",
    claims: [...openingItem.prohibited, ...openingItem.blockedMaterials],
  });
  const [deptId, setDeptId] = useState(FASHION_CATEGORIES[0].id);
  const [pickedId, setPickedId] = useState<string | null>(openingItem.id);
  const [intakeFile, setIntakeFile] = useState<File | null>(null);
  const [intakePreview, setIntakePreview] = useState<string | null>(null);
  const [labelFile, setLabelFile] = useState<File | null>(null);
  const [imageChoice, setImageChoice] = useState<"example" | "source" | "upload">("example");
  const [sourceId, setSourceId] = useState(IMAGE_SOURCES[0].id);
  const [imagesReady, setImagesReady] = useState(false);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [supplier, setSupplier] = useState("");
  const [opts, setOpts] = useState({ override: false, hallucinate: true });
  const [job, setJob] = useState<Job | null>(null);
  const [events, setEvents] = useState<JobEvent[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [product, setProduct] = useState<Product | null>(null);
  const [audit, setAudit] = useState<{ ts: string; actor: string; action: string }[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [agentIx, setAgentIx] = useState(0);
  const [seller, setSeller] = useState<SellerAccount | null>(null);
  const lastEvent = useRef(0);
  const polling = useRef(false);
  const pollAgain = useRef(false);

  useEffect(() => {
    api.config().then(setCfg).catch((e) => setErr(e.message));
    const id = readSellerId();
    if (id) api.seller(id).then(setSeller).catch(() => setSeller(null));
  }, []);
  const booking = seller?.booking?.status === "active" ? seller.booking : null;
  const paidDepartments = departmentsFor(booking?.catalogues || []);
  useEffect(() => {
    if (!booking || !seller) return;
    setForm((f) => (f.name === seller.business_name ? f : { ...f, name: seller.business_name }));
  }, [booking, seller]);
  const refreshSeller = async () => {
    if (!seller) return;
    setSeller(await api.seller(seller.id));
  };

  const finish = (n: number) => setDone((d) => new Set(d).add(n));
  const go = (n: number) => { setStep(n); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const cat = cfg && cfg.categories[form.category];
  const chan = cfg && cfg.channels[form.channel];
  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label); setErr(null);
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };

  // ------- job polling -------
  const poll = useCallback(async (id: string) => {
    if (polling.current) { pollAgain.current = true; return null; }
    polling.current = true;
    try {
      const j = await api.job(id, lastEvent.current);
      if (j.events.length) {
        lastEvent.current = Math.max(lastEvent.current, ...j.events.map((e) => e.id));
        setEvents((ev) => {
          const seen = new Set(ev.map((e) => e.id));
          const add = j.events.filter((e) => !seen.has(e.id));
          return add.length ? [...ev, ...add] : ev;
        });
      }
      setJob(j);
      return j;
    } finally {
      polling.current = false;
      if (pollAgain.current) {
        pollAgain.current = false;
        queueMicrotask(() => { poll(id).catch((e) => setErr(e.message)); });
      }
    }
  }, []);
  const jobId = job?.job_id;
  const jobStatus = job?.status;
  useEffect(() => {
    if (!jobId || !jobStatus || !ACTIVE.has(jobStatus)) return;
    const t = setInterval(() => { poll(jobId).catch((e) => setErr(e.message)); }, 650);
    return () => clearInterval(t);
  }, [jobId, jobStatus, poll]);
  useEffect(() => {
    if (!job) return;
    if (job.status === "awaiting_review") {
      [3, 4, 5, 6].forEach(finish);
      const r = job.result.recon || {};
      setValues((v) => (Object.keys(v).length ? v : Object.fromEntries(Object.values(r).map((x) => [x.field, x.value || ""]))));
    }
    if (job.status === "approved" && job.product_id && !product) {
      api.product(job.product_id).then((p) => { setProduct(p); setReceipts(p.receipts); });
      api.audit(job.job_id).then(setAudit);
    }
  }, [job, product]);

  // ------- actions -------
  const dept = FASHION_CATEGORIES.find((c) => c.id === deptId) ?? FASHION_CATEGORIES[0];
  const picked = dept.items.find((item) => item.id === pickedId) ?? null;
  const evidence = evidenceForItem(picked);
  const schemaCat = picked?.schema && cfg ? cfg.categories[picked.schema] : undefined;
  const attributeRows = schemaCat
    ? schemaCat.fields.map((f) => ({ label: f.label, source: f.source, required: f.required, values: f.values }))
    : (picked?.fields || []).map((f) => ({ label: f.label, source: f.source, required: f.required, values: f.values ?? null }));
  const attributeTitle = schemaCat?.label || picked?.name || "";
  const usingUpload = imageChoice === "upload" && !!intakeFile;
  const activeSource = IMAGE_SOURCES.find((s) => s.id === sourceId) ?? IMAGE_SOURCES[0];
  const chooseSource = (id: string) => {
    const source = IMAGE_SOURCES.find((s) => s.id === id);
    if (!source) return;
    setSourceId(id);
    setImagesReady(false);
    const match = itemById(source.itemId);
    if (match) {
      setDeptId(match.deptId);
      pickFashionItem(match.item, "source");
    } else setImageChoice("source");
  };
  const chooseIntakeFile = (file: File | null) => {
    setIntakeFile(file);
    setImagesReady(false);
    setImageChoice(file ? "upload" : "example");
    setIntakePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
    if (!file) return;
    const match = itemFromFilename(file.name, deptId);
    if (!match) return;
    setDeptId(match.deptId);
    pickFashionItem(match.item, "upload");
  };
  const pickFashionItem = (item: FashionItem, choice: "example" | "source" | "upload" = "example") => {
    setImageChoice(choice);
    setPickedId(item.id);
    setLabelFile(null);
    setImagesReady(false);
    setAssets([]);
    setForm((f) => {
      const category = item.schema || f.category;
      const stillSample = Object.values(SAMPLE_TENANTS).includes(f.name);
      return {
        ...f,
        category,
        name: booking && seller ? seller.business_name : (item.schema && stillSample ? (SAMPLE_TENANTS[item.schema] || f.name) : f.name),
        claims: [...item.prohibited, ...item.blockedMaterials],
      };
    });
  };
  const saveConfig = () => run("config", async () => {
    const body = { name: form.name, category: form.category, channel: form.channel, claims: form.claims };
    const t = tenant && tenant.category === form.category ? await api.updateTenant(tenant.id, body) : await api.createTenant(body);
    if (tenant && tenant.category !== form.category) setAssets([]);
    setTenant(t); finish(1); go(2);
  });
  const loadImages = () => run("sample", async () => {
    if (!tenant) throw new Error("Save the configuration first.");
    if (!booking) throw new Error("Approve the seller, agree the rate card, and pay the prepaid booking before uploading a photograph.");
    if (booking.photographs_remaining < 2) throw new Error(`The product photograph and the ${evidence.label} are stored together, so two photographs are required.`);
    const matched = evidenceForItem(picked);
    let garment: File | null = null;
    if (imageChoice === "upload" && intakeFile) garment = await asUploadable(intakeFile, intakeFile.name);
    else if (imageChoice === "source") {
      const blob = await (await fetch(activeSource.sample)).blob();
      garment = await asUploadable(blob, `${activeSource.name}.jpg`);
    } else if (picked?.image) {
      const blob = await (await fetch(picked.image)).blob();
      garment = await asUploadable(blob, picked.image.split("/").pop() || "example.png");
    }
    if (!garment) throw new Error("Choose the product photograph first.");
    let label: File;
    if (labelFile) {
      const name = /label|tag|imprint|care|hallmark/i.test(labelFile.name) ? labelFile.name : `label-${labelFile.name}`;
      label = await asUploadable(labelFile, name);
    } else {
      const blob = await (await fetch(matched.image)).blob();
      label = await asUploadable(blob, matched.file);
    }
    const productAsset = await api.upload(tenant.id, garment, "front", seller?.id);
    const labelAsset = await api.upload(tenant.id, label, "label", seller?.id);
    await refreshSeller();
    setAssets([productAsset, labelAsset]);
    setImagesReady(true);
    if (tenant.category in SAMPLE_BUNDLES && !supplier.trim()) {
      setSupplier(JSON.stringify(await api.sampleSupplier(tenant.category), null, 2));
    }
  });
  const setRole = (a: Asset, role: string) => run("role", async () => {
    const u = await api.setRole(a.id, role);
    setAssets((xs) => xs.map((x) => (x.id === u.id ? u : x)));
  });
  const startJob = (override = opts.override) => run("job", async () => {
    if (!tenant) return;
    let rec: Record<string, unknown> = {};
    if (supplier.trim()) { try { rec = JSON.parse(supplier); } catch { throw new Error("Supplier record is not valid JSON. Fix it or clear the box."); } }
    setEvents([]); lastEvent.current = 0; setValues({}); setProduct(null); setReceipts([]); setAudit([]); setAgentIx(0);
    setDone((d) => new Set([...d].filter((n) => n <= 2)));
    if (!booking || booking.executions_remaining < 1) throw new Error("The prepaid booking has no executions left.");
    const r = await api.createJob({ tenant_id: tenant.id, asset_ids: assets.map((a) => a.id), supplier_record: rec, allow_quality_override: override, simulate_hallucination: opts.hallucinate, stepwise: true, seller_id: seller?.id });
    await refreshSeller();
    finish(2); go(3);
    await poll(r.job_id);
  });
  const approve = () => run("approve", async () => {
    if (!job?.product_id) return;
    await api.review(job.product_id, values, job.product_version || 1);
    await poll(job.job_id);
  });
  const advance = () => run("advance", async () => {
    if (!job) return;
    setJob({ ...job, status: "running", current_node: job.next_node || job.current_node });
    await api.advance(job.job_id);
    await poll(job.job_id);
  });
  const sendExport = () => run("export", async () => {
    if (!product?.approval_id) return;
    const r = await api.exportTo(product.id, product.approval_id);
    setReceipts((xs) => [...xs, r]); finish(7);
    api.audit(job!.job_id).then(setAudit);
  });

  const res = job?.result;
  const status = job?.status;
  const canOpen = (n: number) => n === 1 || done.has(n - 1) || done.has(n);
  const conflicts = useMemo(() => Object.values(res?.recon || {}).filter((r) => r.status === "conflict"), [res]);
  const assetById = (id: string) => assets.find((a) => a.id === id);

  if (!cfg) {
    return (
      <main className="wrap py-16">
        <div className="card max-w-xl">
          {err ? (<><h2 className="text-xl font-bold">The API isn&apos;t reachable</h2><p className="mt-2 text-ink2">{err}</p><pre className="mt-4 rounded-lg bg-code p-3 font-mono text-xs text-codeInk">cd backend && uvicorn app.main:app --reload</pre></>)
            : <p className="flex items-center gap-2 text-ink2"><Loader2 className="animate-spin" size={16} /> Loading configuration…</p>}
        </div>
      </main>
    );
  }

  const llm = { provider: cfg.llm.provider, model: cfg.llm.model, namedModel: cfg.llm.named_model || "" };
  const named = modelName(llm);
  const route = cfg.llm.provider === "demo" ? providerRoute("gemini") : providerRoute(cfg.llm.provider);
  const meterNote = cfg.llm.provider === "demo"
    ? `Every model call on this run is ${named} through ${route}. The provider is demo, so the gateway does not send the request.`
    : `Every model call on this run is ${named} through ${route}.`;
  const callsFor = (id: string) => {
    const row = job?.usage?.by_node?.[id];
    if (row && typeof row === "object") return row.calls;
    return 0;
  };

  return (
    <main>
      <div className="border-b border-line bg-surface">
        <div className="wrap flex flex-wrap items-center justify-between gap-4 py-4">
          <div>
            <div className="eyebrow">Catalogue job <span className="font-mono normal-case">{job?.job_id || "not started"}</span></div>
            <h1 className="text-2xl font-bold">Step {step} · {STEPS[step - 1].title}</h1>
            <div className="mt-2 h-1 w-[min(380px,70vw)] overflow-hidden rounded bg-surface2">
              <motion.div className="h-full bg-accent" animate={{ width: `${(done.size / 7) * 100}%` }} />
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-ink3">
            <span className="chip">{cfg.llm.provider === "demo" ? "Demo agents (offline)" : cfg.llm.model}</span>
            <button className="btn" onClick={() => window.location.reload()}><RotateCcw size={14} /> Reset</button>
          </div>
        </div>
      </div>

      <div className="wrap grid items-start gap-5 py-5 lg:grid-cols-[210px_minmax(0,1fr)_290px]">
        {/* stepper */}
        <nav className="flex gap-1 overflow-x-auto lg:sticky lg:top-20 lg:flex-col">
          {STEPS.map((s) => (
            <div key={s.n} className="shrink-0 lg:shrink">
              <button disabled={!canOpen(s.n)} onClick={() => go(s.n)}
                className={`relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${step === s.n ? "text-ink" : "text-ink2 hover:bg-surface"}`}>
                {step === s.n && <motion.span layoutId="stepbg" className="absolute inset-0 rounded-xl bg-surface shadow-sm" transition={{ type: "spring", stiffness: 300, damping: 30 }} />}
                <span className={`relative grid h-7 w-7 place-items-center rounded-full border-2 font-mono text-xs ${done.has(s.n) ? "border-good bg-good text-white" : step === s.n ? "border-accent text-accent" : "border-line bg-surface"}`}>
                  {done.has(s.n) ? <Check size={14} /> : s.n}
                </span>
                <span className="relative"><b className="block text-sm font-semibold">{s.title}</b><small className="hidden text-[11px] text-ink3 lg:block">{s.sub}</small></span>
              </button>
              {s.n === 3 && (
                <div className="mt-0.5 hidden flex-col pl-9 lg:flex">
                  {NODES.map((n, i) => {
                    const reached = agentReached(job, i, status);
                    const finished = agentFinished(job, n.id);
                    const running = !!status && ACTIVE.has(status) && (job?.current_node === n.id || (!job?.current_node && n.id === "intake" && status !== "queued"));
                    const here = step === 3 && agentIx === i;
                    const ready = job?.next_node === n.id && !finished && !running;
                    return (
                      <button key={n.id} type="button" disabled={!reached || !canOpen(3)} aria-current={here ? "step" : undefined}
                        onClick={() => { setAgentIx(i); if (step !== 3) setStep(3); }}
                        className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-left text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-40 ${here ? "bg-surface text-ink shadow-sm" : ready ? "text-accent" : "text-ink2 hover:bg-surface hover:text-ink"}`}>
                        <span className="grid h-3.5 w-3.5 shrink-0 place-items-center" aria-hidden="true">
                          {running ? <Loader2 className="animate-spin text-accent" size={12} /> : finished ? <Check className="text-good" size={12} /> : <span className={`h-1.5 w-1.5 rounded-full ${ready ? "animate-pulse bg-accent" : "bg-line"}`} />}
                        </span>
                        <span className="min-w-0 leading-tight">
                          <span className="block">{n.name}</span>
                          {(n.type === "llm" || n.id === "finalize") && <span className="block text-[10px] font-normal text-ink3">{named}</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </nav>

        {/* workbench */}
        <section className="min-w-0">
          {seller && booking && (
            <div className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
              <b>{seller.business_name}</b>
              <span className="text-ink2"> · prepaid {booking.payment_ref} · {booking.executions_remaining} executions left · {booking.photographs_remaining} photographs left · open until {new Date(booking.ends_at).toLocaleDateString("en-IN")}</span>
            </div>
          )}
          {!booking && (
            <div className="mb-4 rounded-xl border border-line bg-accentSoft px-4 py-3 text-sm">
              <b>Photographs stay closed until the house is approved and has paid.</b>
              <p className="mt-1 text-ink2">Sign in from the showroom, or register the house first. After the provider approves it, pay prepaid for the duration and for each department the house opens. Fashion, clothing, shoes, jewellery, watches, luggage and books each have their own price.</p>
              <Link href="/showroom" className="btn mt-3">Open your showroom</Link>
            </div>
          )}
          <AnimatePresence>
            {err && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-4 flex items-start gap-3 rounded-xl bg-badSoft p-3 text-sm text-bad">
                <AlertTriangle size={18} className="mt-0.5 shrink-0" /><span className="flex-1">{err}</span><button onClick={() => setErr(null)} aria-label="Dismiss"><X size={16} /></button>
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.3 }} className="flex flex-col gap-4">

              {step === 1 && cat && chan && (<>
                <Panel eyebrow="Step 1" title={booking && seller ? `Configure ${seller.business_name}` : "Configure the tenant"} right={tenant && <span className="chip">config v1.{tenant.config_version - 1}</span>}>
                  <div className="text-sm font-semibold text-ink2">1 · Catalogue</div>
                  <p className="mt-1 text-xs font-normal text-ink3">
                    {booking
                      ? "Departments marked your catalogue are the ones this house paid for. Every other department stays here as knowledge, with the same examples and the same agents."
                      : "Select a department, then select an example. The category schema for that picture is shown below."}
                  </p>
                  <label className="mt-2 block text-sm font-semibold text-ink2">Department
                    <select className="input mt-1" value={deptId} onChange={(e) => {
                      const next = FASHION_CATEGORIES.find((c) => c.id === e.target.value) ?? FASHION_CATEGORIES[0];
                      setDeptId(next.id);
                      pickFashionItem(next.items[0]);
                    }}>
                      {FASHION_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {booking ? `${c.label} · ${paidDepartments.has(c.id) ? "your catalogue" : "knowledge"}` : c.label}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block text-xs font-normal text-ink3">{dept.note}</span>
                  </label>
                  <div className="eyebrow mb-2 mt-4">Top {dept.items.length} items</div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {dept.items.map((item) => (
                      <button key={item.id} type="button" onClick={() => pickFashionItem(item)}
                        className={`overflow-hidden rounded-xl border-2 text-left transition ${pickedId === item.id ? "border-accent" : "border-line"}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.image} alt={item.name} className="aspect-[4/3] w-full bg-[#f4f1ea] object-contain" />
                        <div className="p-2.5">
                          <b className="text-sm">{item.name}</b>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {item.prohibited.map((claim) => <span key={claim} className="chip chip-bad">{claim}</span>)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 text-sm font-semibold text-ink2">Prohibited claims (blocked unless evidenced){picked ? ` · ${picked.name}` : ""}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <AnimatePresence>
                      {form.claims.map((c) => (
                        <motion.span key={c} layout initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} className="chip chip-bad">
                          {c}<button aria-label={`Remove ${c}`} onClick={() => setForm({ ...form, claims: form.claims.filter((x) => x !== c) })}><X size={12} /></button>
                        </motion.span>
                      ))}
                    </AnimatePresence>
                    <input className="w-40 rounded-full border border-dashed border-line bg-transparent px-3 py-0.5 text-xs" placeholder="+ add claim, Enter"
                      onKeyDown={(e) => { const v = (e.target as HTMLInputElement).value.trim().toLowerCase(); if (e.key === "Enter" && v) { setForm({ ...form, claims: [...new Set([...form.claims, v])] }); (e.target as HTMLInputElement).value = ""; } }} />
                  </div>
                  <label className="mt-5 block text-sm font-semibold text-ink2">Retailer / tenant name<input className="input mt-1" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                  <div className="mt-5 text-sm font-semibold text-ink2">2 · Image source</div>
                  <p className="mt-1 text-xs text-ink3">Select where the photo comes from. Load Images uses that source&apos;s picture. The external network is not called.</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {IMAGE_SOURCES.map((s) => {
                      const Icon = s.icon;
                      const on = imageChoice === "source" && s.id === sourceId;
                      return (
                        <button key={s.id} type="button" aria-pressed={on} onClick={() => chooseSource(s.id)}
                          className={`flex items-start gap-2 rounded-xl border p-2.5 text-left ${on ? "border-accent bg-accentSoft" : "border-line bg-surface"}`}>
                          <Icon size={16} className="mt-0.5 shrink-0 text-accent" />
                          <span><b className="block text-sm">{s.name}</b><span className="text-xs text-ink3">{s.detail}</span></span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-5 text-sm font-semibold text-ink2">3 · Upload an image</div>
                  <p className="mt-1 text-xs text-ink3">Choose a photo from this computer. The category schema below follows that file.</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="btn cursor-pointer">
                      <UploadCloud size={16} /> {usingUpload && intakeFile ? intakeFile.name : "Upload image"}
                      <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { chooseIntakeFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
                    </label>
                  </div>
                  <div className="mt-5">
                    <ChannelPicker channels={cfg.channels} value={form.channel} onChange={(channel) => setForm({ ...form, channel })} />
                  </div>
                  {picked && attributeRows.length > 0 && (
                    <div className="relative mt-4 rounded-xl border border-line bg-bg p-3">
                      <div className="grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-start">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={usingUpload && intakePreview ? intakePreview : imageChoice === "source" ? activeSource.sample : picked.image} alt={usingUpload && intakeFile ? intakeFile.name : picked.name} className="aspect-[4/3] w-full rounded-lg bg-[#f4f1ea] object-contain" />
                        <div>
                          <div className="eyebrow">Category schema</div>
                          <h4 className="mt-1 text-lg font-bold">{attributeTitle} attributes</h4>
                          <p className="mt-1 text-sm text-ink2">{usingUpload && intakeFile ? `From ${intakeFile.name}, for ${picked.name}.` : imageChoice === "source" ? `From ${activeSource.name}, for ${picked.name}.` : `For the selected ${picked.name}.`}</p>
                          <div className="mt-2 flex flex-wrap gap-1">{picked.attributes.map((attr) => <span key={attr} className="chip">{attr}</span>)}</div>
                        </div>
                        <ExtractSteps
                          image={usingUpload && intakePreview ? intakePreview : imageChoice === "source" ? activeSource.sample : picked.image}
                          imageAlt={usingUpload && intakeFile ? intakeFile.name : picked.name}
                          examples={picked.attributes}
                          visual={attributeRows.filter((f) => f.source === "visual").map((f) => f.label)}
                          evidence={attributeRows.filter((f) => f.source !== "visual").map((f) => f.label)}
                        />
                      </div>
                      <div className="mt-3 overflow-x-auto">
                        <table className="tbl"><thead><tr><th>Field</th><th>Source policy</th><th>Required</th><th>Allowed values</th></tr></thead><tbody>
                          {attributeRows.map((f) => (
                            <tr key={f.label}><td className="whitespace-nowrap font-semibold">{f.label}</td>
                              <td>{f.source === "visual" ? <span className="chip chip-llm">image</span> : <span className="chip chip-human">label or supplier only</span>}</td>
                              <td>{f.required ? "Yes" : "—"}</td>
                              <td className="text-xs text-ink2">{f.values && f.values.length ? f.values.slice(0, 7).join(", ") + (f.values.length > 7 ? ` … (${f.values.length})` : "") : "Free text from evidence"}</td></tr>
                          ))}
                        </tbody></table>
                      </div>
                    </div>
                  )}
                </Panel>
                <div className="flex justify-end"><button className="btn btn-primary" disabled={!!busy} onClick={saveConfig}>{busy === "config" ? <Loader2 className="animate-spin" size={16} /> : null} Save config &amp; continue <ArrowRight size={16} /></button></div>
              </>)}

              {step === 2 && tenant && cat && (<>
                <Panel eyebrow="Step 2" title="Images" right={<span className="chip">{imagesReady ? assets.length : 0} file(s)</span>}>
                  <p className="text-sm text-ink2">
                    The tenant provides the product photograph and the matching {evidence.label} together
                    {picked ? ` for ${picked.name}` : ""}. One load stores both. The visual agent reads the product. The evidence agent reads the {evidence.label} from the same bundle.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-bg px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={picked?.image || "/samples/kurta_front.jpg"} alt={picked?.name || "Product"} className="h-14 w-11 rounded-md object-cover" />
                      <span className="text-xs text-ink2"><b className="block text-ink">{picked?.name || "Selected product"}</b>product photo</span>
                    </div>
                    <span className="text-ink3" aria-hidden>→</span>
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={evidence.image} alt={evidence.label} className="h-14 w-11 rounded-md border border-line object-cover" />
                      <span className="text-xs text-ink2"><b className="block text-ink">{evidence.file}</b>{evidence.label}</span>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button className="btn btn-primary" onClick={loadImages} disabled={!!busy || !booking || booking.photographs_remaining < 2}>{busy === "sample" && <Loader2 className="animate-spin" size={16} />} Load product and {evidence.label}</button>
                    <label className="btn cursor-pointer">
                      <UploadCloud size={16} /> {labelFile ? labelFile.name : `Upload the ${evidence.label}`}
                      <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => { setLabelFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
                    </label>
                    {!booking && <p className="w-full text-xs text-ink3">Loading opens after the prepaid booking is active. The product is the picture chosen in Configure. Until an evidence file is chosen, the load uses the sample {evidence.label} for this item.</p>}
                    {booking && booking.photographs_remaining < 2 && <p className="w-full text-xs text-ink3">Two photographs are required: the product and the {evidence.label}.</p>}
                  </div>
                  {imagesReady && <div className="mt-3 flex flex-wrap gap-1.5">
                    {cat.views.map((v) => <span key={v} className={`chip ${assets.some((a) => a.role === v) ? "chip-good" : "chip-warn"}`}>{assets.some((a) => a.role === v) ? "✓" : "○"} {v}</span>)}
                    <span className="text-xs text-ink3">required views</span>
                  </div>}
                  {imagesReady && <motion.div layout className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                    <AnimatePresence>
                      {assets.map((a) => (
                        <motion.div key={a.id} layout initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} className="overflow-hidden rounded-xl border border-line bg-surface">
                          <div className="relative aspect-[3/4] bg-surface2 bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url(${api.fileUrl(a)})` }}>
                            <span className="chip absolute left-2 top-2">{a.mime.split("/")[1].toUpperCase()}</span>
                            <button className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-surface shadow" aria-label={`Remove ${a.filename}`} onClick={() => setAssets((xs) => xs.filter((x) => x.id !== a.id))}><Trash2 size={13} /></button>
                          </div>
                          <div className="grid gap-1.5 p-2.5 text-xs">
                            <b className="truncate text-[13px]">{a.filename}</b>
                            <select className="input py-1 text-xs" value={a.role} onChange={(e) => setRole(a, e.target.value)} aria-label="View role">{cfg.roles.map((r) => <option key={r}>{r}</option>)}</select>
                            <span className="tabular-nums text-ink2">{a.width}×{a.height} · {(a.size / 1024).toFixed(0)} KB</span>
                            <span className="truncate font-mono text-[10.5px] text-ink3" title={a.checksum}>sha256 {a.checksum.slice(0, 14)}…</span>
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </motion.div>}
                </Panel>
                <Panel eyebrow="Supplier feed" title="Supplier record (tenant-scoped adapter)">
                  <textarea className="input min-h-[150px] font-mono text-xs" spellCheck={false} value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder='{"supplier_sku":"…","colour":"…","material_composition":"…"}' />
                  <p className="mt-1 text-xs text-ink3">Edit values to see how conflicts are routed. Composition comes from the label first; a visible attribute that disagrees with the supplier goes to the reviewer.</p>
                  <div className="mt-3 flex flex-wrap gap-5 text-sm">
                    <label className="flex items-center gap-2"><input type="checkbox" checked={opts.hallucinate} onChange={(e) => setOpts({ ...opts, hallucinate: e.target.checked })} /> Simulate a writer hallucination</label>
                    <label className="flex items-center gap-2"><input type="checkbox" checked={opts.override} onChange={(e) => setOpts({ ...opts, override: e.target.checked })} /> Override failed image quality</label>
                  </div>
                </Panel>
                <div className="flex justify-between">
                  <button className="btn" onClick={() => go(1)}><ArrowLeft size={16} /> Back</button>
                  <button className="btn btn-primary" disabled={!imagesReady || !assets.some((asset) => asset.role !== "label") || !assets.some((asset) => asset.role === "label") || !!busy} onClick={() => { finish(2); go(3); }}>Continue to agents <ArrowRight size={16} /></button>
                </div>
              </>)}

              {step === 3 && cat && (<>
                <AgentRunner
                  key={job?.job_id || "new"}
                  job={job}
                  events={events}
                  assets={assets}
                  supplier={supplier}
                  prior={{
                    page: "Step 2 · Images",
                    chosen: imageChoice === "upload" && intakeFile
                      ? `Uploaded file · ${intakeFile.name}`
                      : imageChoice === "source"
                        ? `Image source · ${activeSource.name}`
                        : `Fashion category · ${picked?.name || "selected example"}`,
                  }}
                  views={cat.views}
                  fields={cat.fields}
                  values={values}
                  setValues={setValues}
                  busy={busy}
                  status={status}
                  ix={agentIx}
                  onIndex={setAgentIx}
                  onRunIntake={() => startJob()}
                  onAdvance={advance}
                  onApprove={approve}
                  onOverride={() => startJob(true)}
                  product={product}
                  receipts={receipts}
                  onExport={sendExport}
                  exportLinks={product ? { json: api.exportUrl(product.id, "json"), csv: api.exportUrl(product.id, "csv"), channel: chan?.label } : undefined}
                  llm={llm}
                />
                {status === "needs_images" && (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl bg-badSoft p-4 text-sm text-bad">
                    <AlertTriangle size={18} /><span className="flex-1"><b>Request another image.</b> A product photo failed the channel policy. Replace it in step 2, or override (recorded in the audit trail).</span>
                    <button className="btn" onClick={() => startJob(true)}>Re-run with override</button>
                  </div>
                )}
                {status === "rejected" && <div className="rounded-xl bg-badSoft p-4 text-sm text-bad"><b>Intake rejected.</b> {res?.intake?.reason}. The tenant supplies the wash-care label. A bundle that contains that label is accepted, and the Evidence Agent reads it. Run the agents again with the label attached.</div>}
                {status === "failed" && <div className="rounded-xl bg-badSoft p-4 text-sm text-bad"><b>Job failed.</b> {job?.error}</div>}
                <div className="flex justify-between">
                  <button className="btn" onClick={() => go(2)}><ArrowLeft size={16} /> Back</button>
                  <button className="btn btn-primary" disabled={status !== "awaiting_review" && status !== "approved"} onClick={() => go(4)}>Inspect results <ArrowRight size={16} /></button>
                </div>
              </>)}

              {step === 4 && res?.quality && chan && (<>
                <Panel eyebrow="Step 4 · Image quality node" title="Image specification check" right={<span className="chip">{chan.label} policy</span>}>
                  <p className="mb-4 text-sm text-ink2">Measured with code on the server: resolution, aspect ratio, sharpness (variance of the Laplacian), background plainness and frame coverage. Thresholds are starting values; calibrate them on real studio images.</p>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {(res.assets || []).map((a, i) => {
                      const q = res.quality![a.id];
                      const asset = assetById(a.id);
                      const tone = q.blur < 8 ? "bad" : q.blur < 40 ? "warn" : "good";
                      return (
                        <motion.div key={a.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className="overflow-hidden rounded-xl border border-line">
                          <div className="aspect-[4/3] bg-surface2 bg-contain bg-center bg-no-repeat" style={{ backgroundImage: asset ? `url(${api.fileUrl(asset)})` : undefined }} />
                          <div className="grid gap-1 p-3 text-[12.5px]">
                            <div className="flex items-center justify-between"><b className="truncate">{a.name}</b><StatusChip s={q.status} /></div>
                            <div className="flex justify-between"><span className="text-ink3">Resolution</span><b className="tabular-nums">{a.width}×{a.height}</b></div>
                            <div className="flex justify-between"><span className="text-ink3">Aspect</span><b className="tabular-nums">{q.aspect.toFixed(2)}</b></div>
                            <div className="flex justify-between"><span className="text-ink3">Sharpness</span><b className="tabular-nums">{q.blur}</b></div>
                            <Bar value={q.blur} max={400} tone={tone} />
                            <div className="flex justify-between"><span className="text-ink3">Background</span><b>{q.plain_bg ? "plain, light" : "busy or dark"}</b></div>
                            <div className="flex justify-between"><span className="text-ink3">Coverage</span><b className="tabular-nums">{(q.coverage * 100).toFixed(0)}%</b></div>
                            {a.role !== "label" && q.colours.length > 0 && <div className="flex justify-between"><span className="text-ink3">Colours</span><span className="flex gap-1">{q.colours.slice(0, 3).map((c) => <span key={c.name} title={`${c.name} ${(c.share * 100).toFixed(0)}%`} className="h-3.5 w-3.5 rounded border border-line" style={{ background: `rgb(${c.rgb.join(",")})` }} />)}</span></div>}
                            {q.reasons.length > 0 && <ul className="mt-1 list-disc pl-4 text-ink2">{q.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </Panel>
                <div className="flex justify-between"><button className="btn" onClick={() => go(3)}><ArrowLeft size={16} /> Back</button><button className="btn btn-primary" onClick={() => go(5)}>Continue <ArrowRight size={16} /></button></div>
              </>)}

              {step === 5 && res?.recon && cat && (<>
                {res.category_warning && <div className="rounded-xl bg-warnSoft p-3 text-sm text-warn"><b>Ambiguous category.</b> {res.category_warning}. The reviewer decides in step 7.</div>}
                <Panel eyebrow="Visual attribute agent" title="What each view shows" right={<span className="chip chip-llm">{Object.keys(res.observations || {}).length} call(s) · 1 image each</span>}>
                  <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Field</th>{Object.values(res.observations || {}).map((o) => <th key={o.name}>{o.role}</th>)}<th>Merged</th></tr></thead><tbody>
                    {cat.fields.filter((f) => f.source === "visual").map((f, i) => (
                      <motion.tr key={f.key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.04 }}>
                        <td className="whitespace-nowrap font-semibold">{f.label}</td>
                        {Object.values(res.observations || {}).map((o) => <td key={o.name}><Val v={o.attrs[f.key]?.value} /><span className="block text-[11px] text-ink3">{o.attrs[f.key]?.evidence}</span></td>)}
                        <td><StatusChip s={res.merged?.[f.key]?.status || "unknown"} /></td>
                      </motion.tr>
                    ))}</tbody></table></div>
                </Panel>
                <Panel eyebrow="Evidence agent" title="Label OCR and supplier reconciliation" right={<div className="flex gap-1.5"><span className="chip chip-good">{Object.values(res.recon).filter((r) => r.status === "confirmed").length} confirmed</span><span className="chip chip-warn">{conflicts.length} conflict</span></div>}>
                  {res.label?.ocr_text && <pre className="mb-4 whitespace-pre-wrap rounded-lg border border-line bg-bg p-3 font-mono text-xs">{res.label.ocr_text}</pre>}
                  <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Field</th><th>Image</th><th>Label</th><th>Supplier</th><th>Resolved</th><th>Rule</th></tr></thead><tbody>
                    {Object.values(res.recon).map((r) => (
                      <tr key={r.field} className={r.status === "conflict" ? "bg-warnSoft/50" : ""}>
                        <td className="whitespace-nowrap font-semibold">{r.label}{r.required ? " *" : ""}</td>
                        <td>{r.source === "visual" ? <Val v={r.visual} /> : <span className="text-xs text-ink3">n/a</span>}</td>
                        <td>{r.source === "evidence" ? <Val v={r.label_value} /> : <span className="text-xs text-ink3">n/a</span>}</td>
                        <td>{r.supplier_value ? <b>{String(r.supplier_value)}</b> : <span className="text-ink3">—</span>}</td>
                        <td>{r.value && <Val v={r.value} />} <StatusChip s={r.status} /></td>
                        <td className="text-xs text-ink2">{r.rule}</td>
                      </tr>
                    ))}</tbody></table></div>
                </Panel>
                <div className="flex justify-between"><button className="btn" onClick={() => go(4)}><ArrowLeft size={16} /> Back</button><button className="btn btn-primary" onClick={() => go(6)}>Continue <ArrowRight size={16} /></button></div>
              </>)}

              {step === 6 && res?.draft && (<>
                <Panel eyebrow={`Catalogue writer agent · ${res.draft.live ? cfg.llm.model : "demo writer"}`} title="Channel copy" right={res.draft.repairs.length ? <span className="chip chip-warn">{res.draft.repairs.length} repair(s)</span> : <span className="chip chip-good">no repairs needed</span>}>
                  <div className={`grid gap-4 ${res.draft.repairs.length ? "md:grid-cols-2" : ""}`}>
                    {res.draft.repairs.length > 0 && <DraftCard label="Before repair" d={res.draft.original} hits={res.draft.original_hits || []} faded />}
                    <DraftCard label={res.draft.repairs.length ? "After repair" : "Draft"} d={res.draft.draft} hits={res.draft.validation.hits} />
                  </div>
                </Panel>
                <Panel eyebrow="Validation node" title="Checks">
                  <ul className="grid gap-1.5">
                    {res.draft.validation.checks.map((c, i) => (
                      <motion.li key={c.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }} className="flex items-start gap-2.5 rounded-lg bg-bg px-3 py-2 text-sm">
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${c.ok ? "bg-good" : c.soft ? "bg-warn" : "bg-bad"}`}>{c.ok ? "✓" : c.soft ? "!" : "×"}</span>{c.message}
                      </motion.li>
                    ))}
                    {res.draft.repairs.map((r) => <li key={r.attempt} className="flex gap-2.5 rounded-lg bg-warnSoft px-3 py-2 text-sm"><RotateCcw size={16} className="text-warn" /> Repair attempt {r.attempt}: {r.fixed.join("; ")}</li>)}
                  </ul>
                </Panel>
                <div className="flex justify-between"><button className="btn" onClick={() => go(5)}><ArrowLeft size={16} /> Back</button><button className="btn btn-primary" onClick={() => go(7)}>Go to review <ArrowRight size={16} /></button></div>
              </>)}

              {step === 7 && res?.recon && cat && (<>
                {status !== "approved" ? (
                  <Panel eyebrow="Step 7 · workflow paused" title="Review evidence and approve" right={<span className="chip chip-human">{conflicts.length} conflict(s) to resolve</span>}>
                    <div className="grid gap-5 md:grid-cols-[0.8fr_1.2fr]">
                      <Gallery assets={assets} />
                      <div>
                        {cat.fields.map((f) => {
                          const r = res.recon![f.key];
                          return (
                            <div key={f.key} className={`grid grid-cols-1 gap-2 border-b border-line py-2.5 sm:grid-cols-[140px_1fr] ${r.status === "conflict" ? "-mx-2 rounded-lg bg-warnSoft/60 px-2" : ""}`}>
                              <div className="text-[13px] font-semibold">{f.label}{f.required ? " *" : ""}<div className="mt-0.5"><StatusChip s={r.status} /></div></div>
                              <div>
                                {f.values ? (
                                  <select className="input py-1.5" value={values[f.key] || ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                                    <option value="">— choose —</option>
                                    {[...new Set([...(f.values || []), ...(values[f.key] ? [values[f.key]] : [])])].map((o) => <option key={o}>{o}</option>)}
                                  </select>
                                ) : (
                                  <input className="input py-1.5" value={values[f.key] || ""} placeholder={r.status === "unknown" ? "No evidence; enter only if verified" : ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
                                )}
                                {r.status === "conflict" && (
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {r.options.map((o) => (
                                      <motion.button whileTap={{ scale: 0.95 }} key={o.value + o.source} onClick={() => setValues({ ...values, [f.key]: o.value })}
                                        className={`rounded-lg border px-2.5 py-1 text-left text-xs ${values[f.key] === o.value ? "border-accent bg-accentSoft" : "border-line bg-surface"}`}>
                                        {o.value}<small className="block font-mono text-[10px] text-ink3">{o.source}</small>
                                      </motion.button>
                                    ))}
                                  </div>
                                )}
                                <div className="mt-1 flex flex-wrap items-center gap-1">{r.sources.map((s) => <span key={s} className="chip chip-src">{s}</span>)}<span className="text-[11px] text-ink3">{r.rule}</span></div>
                              </div>
                            </div>
                          );
                        })}
                        <div className="mt-4 flex justify-end">
                          <button className="btn btn-primary btn-lg" disabled={!!busy || status === "finalizing"} onClick={approve}>
                            {(busy === "approve" || status === "finalizing") && <Loader2 className="animate-spin" size={16} />} Approve record
                          </button>
                        </div>
                      </div>
                    </div>
                  </Panel>
                ) : product?.record?.content ? (<>
                  <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-3 rounded-xl bg-goodSoft p-4 text-sm text-good">
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", delay: 0.2 }} className="grid h-8 w-8 place-items-center rounded-full bg-good text-white"><Check size={18} /></motion.span>
                    <span><b>Approved as {product.approval_id}.</b> Final copy regenerated from confirmed facts and re-validated.</span>
                  </motion.div>
                  <Panel eyebrow={`Catalogue preview · ${chan?.label}`} title="How shoppers will see it">
                    <div className="grid gap-4 sm:grid-cols-[150px_1fr]">
                      <div className="aspect-[3/4] rounded-lg bg-surface2 bg-cover bg-center" style={{ backgroundImage: assets[0] ? `url(${api.fileUrl(assets.find((a) => a.role !== "label") || assets[0])})` : undefined }} />
                      <div className="min-w-0"><div className="eyebrow">{tenant?.name}</div><h4 className="mt-1 text-lg font-bold">{product.record.content.title}</h4>
                        <ul className="mt-2 list-disc pl-5 text-sm">{product.record.content.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
                        <p className="mt-2 text-sm text-ink2">{product.record.content.description}</p></div>
                    </div>
                  </Panel>
                  <Panel eyebrow="Export worker" title="Export the approved record">
                    <pre className="max-h-[300px] overflow-auto rounded-lg bg-code p-3 font-mono text-xs text-codeInk">{JSON.stringify(product.record, null, 2)}</pre>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className="btn btn-primary" onClick={sendExport} disabled={!!busy}><Send size={15} /> Send to {chan?.label} (sandbox)</button>
                      <a className="btn" href={api.exportUrl(product.id, "json")}><Download size={15} /> JSON</a>
                      <a className="btn" href={api.exportUrl(product.id, "csv")}><Download size={15} /> CSV</a>
                      <button className="btn" onClick={() => navigator.clipboard?.writeText(JSON.stringify(product.record, null, 2))}><Copy size={15} /> Copy</button>
                    </div>
                    <div className="mt-3 grid gap-2">
                      <AnimatePresence>
                        {[...receipts].reverse().map((r, i) => (
                          <motion.div key={r.created_at + i + String(r.duplicate)} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className={`grid gap-0.5 rounded-lg border border-dashed p-3 font-mono text-xs ${r.duplicate ? "border-warn bg-warnSoft" : "border-line bg-bg"}`}>
                            <b>{r.duplicate ? "Duplicate prevented: same idempotency key" : "Export receipt"}</b>
                            <span>export_id: {r.export_id} · remote_listing_id: {r.remote_listing_id}</span>
                            <span>idempotency_key: {r.idempotency_key}</span>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      {!receipts.length && <p className="text-xs text-ink3">Click Send twice to see idempotency stop a duplicate listing.</p>}
                    </div>
                  </Panel>
                  <Panel eyebrow="Audit trail" title="Who did what" right={<span className="chip">{audit.length} event(s)</span>}>
                    <ul className="max-h-60 overflow-auto text-[12.5px]">{[...audit].reverse().map((a, i) => <li key={i} className="grid grid-cols-[70px_110px_1fr] gap-2 border-b border-dotted border-line py-1.5"><span className="font-mono text-[11px] text-ink3">{a.ts.slice(11, 19)}</span><b>{a.actor}</b><span>{a.action}</span></li>)}</ul>
                  </Panel>
                </>) : <p className="flex items-center gap-2 text-ink2"><Loader2 className="animate-spin" size={16} /> Loading approved record…</p>}
                <div className="flex justify-between"><button className="btn" onClick={() => go(6)}><ArrowLeft size={16} /> Back</button></div>
              </>)}
            </motion.div>
          </AnimatePresence>
        </section>

        {/* agent rail */}
        <aside className="grid gap-4 lg:sticky lg:top-20">
          <div className="card p-4"><h4 className="mb-2 flex justify-between text-sm font-bold">Agent graph <span className="text-xs font-normal text-ink3">{status?.replace(/_/g, " ") || "idle"}</span></h4><AgentRail status={job?.node_status || {}} viewing={step === 3 ? NODES[agentIx]?.id : job?.current_node} nextId={job?.next_node} model={named} /></div>
          <div className="card p-4">
            <h4 className="mb-2 flex justify-between text-sm font-bold">Cost meter <span className="text-xs font-normal text-ink3">{job?.usage?.estimated === false ? "measured" : "estimated"}</span></h4>
            <p className="mb-2 text-sm font-semibold text-ink">{named}</p>
            <p className="mb-2 text-xs text-ink2">{meterNote}</p>
            <ul className="mb-3 grid gap-1.5 text-xs text-ink2">
              {LLM_TASKS.map((task) => {
                const calls = callsFor(task.id);
                return (
                  <li key={task.id} className="rounded-lg bg-bg px-2 py-1.5">
                    <b className="text-ink">{task.label}.</b> {named}. {task.how}.{calls > 0 ? ` ${calls} call${calls === 1 ? "" : "s"} this run.` : ""}
                  </li>
                );
              })}
              <li className="rounded-lg bg-bg px-2 py-1.5"><b className="text-ink">{NO_LLM_TASKS.join(", ")}.</b> No LLM.</li>
            </ul>
            <div className="grid grid-cols-3 gap-1.5 text-center">
              {[["LLM calls", job?.usage?.calls ?? 0], ["tokens", (job?.usage?.tokens_in ?? 0) + (job?.usage?.tokens_out ?? 0)], ["cost", usd(job?.usage?.cost_usd ?? 0)]].map(([k, v]) => (
                <div key={String(k)} className="rounded-lg bg-surface2 p-2"><motion.b key={String(v)} initial={{ scale: 1.2 }} animate={{ scale: 1 }} className="block font-mono text-[13px]">{typeof v === "number" ? v.toLocaleString() : v}</motion.b><span className="text-[10.5px] text-ink3">{k}</span></div>
              ))}
            </div>
          </div>
          {step !== 3 && <div className="card p-4"><h4 className="mb-2 text-sm font-bold">Agent log</h4><Log events={events} /></div>}
          <p className="px-1 text-[11px] text-ink3">Visual, Evidence, Writer, and Finalize each call {named}. Intake, image quality, validation, and review do not.</p>
        </aside>
      </div>
    </main>
  );
}

function DraftCard({ label, d, hits, faded }: { label: string; d: { title: string; bullets: string[]; description: string; tags: string[] }; hits: string[]; faded?: boolean }) {
  const mark = (s: string) => {
    const words = hits.filter(Boolean).map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!words.length) return s;
    const parts = s.split(new RegExp(`\\b(${words.join("|")})\\b`, "gi"));
    return parts.map((p, i) => (i % 2 ? <mark key={i} className="rounded bg-badSoft px-0.5 text-bad">{p}</mark> : p));
  };
  return (
    <div className={`rounded-xl border border-line bg-bg p-4 ${faded ? "opacity-80" : ""}`}>
      <div className="eyebrow mb-1.5">{label}</div>
      <h4 className="text-lg font-bold">{mark(d.title)}</h4>
      <ul className="mt-2 list-disc pl-5 text-sm">{d.bullets.map((b) => <li key={b}>{mark(b)}</li>)}</ul>
      <p className="mt-2 text-sm text-ink2">{mark(d.description)}</p>
      <div className="mt-2 flex flex-wrap gap-1">{d.tags.map((t) => <span key={t} className="chip">#{t}</span>)}</div>
    </div>
  );
}

function Gallery({ assets }: { assets: Asset[] }) {
  const [sel, setSel] = useState(0);
  const a = assets[sel];
  return (
    <div>
      <AnimatePresence mode="wait">
        <motion.div key={a?.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="aspect-[3/4] rounded-xl border border-line bg-surface2 bg-contain bg-center bg-no-repeat" style={{ backgroundImage: a ? `url(${api.fileUrl(a)})` : undefined }} />
      </AnimatePresence>
      <div className="mt-2 flex flex-wrap gap-2">
        {assets.map((x, i) => (
          <button key={x.id} onClick={() => setSel(i)} aria-label={`Show ${x.role}`} className={`h-16 w-12 rounded-md border-2 bg-surface2 bg-cover bg-center ${i === sel ? "border-accent" : "border-transparent"}`} style={{ backgroundImage: `url(${api.fileUrl(x)})` }} />
        ))}
      </div>
      <p className="mt-1 text-xs text-ink3">{a ? `${a.role} · ${a.filename}` : ""}</p>
    </div>
  );
}
