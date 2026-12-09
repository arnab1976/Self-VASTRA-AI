// Typed client for the VASTRA AI FastAPI backend.
export const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export type Field = { key: string; label: string; source: "visual" | "evidence"; required: boolean; values: string[] | null };
export type Category = { label: string; family: string; views: string[]; fields: Field[] };
export type Channel = { label: string; definition: string; min_edge: number; aspect: number | null; plain_bg: boolean; min_cover: number; title_max: number; bullets: number };
export type Config = {
  categories: Record<string, Category>;
  channels: Record<string, Channel>;
  default_claims: string[];
  roles: string[];
  llm: { provider: string; model: string; named_model?: string; price_in_per_m: number; price_out_per_m: number; image_max_px: number };
};
export type Tenant = { id: string; name: string; category: string; channel: string; claims: string[]; config_version: number };
export type Asset = { id: string; filename: string; role: string; checksum: string; mime: string; size: number; width: number; height: number; url: string; duplicate: boolean };
export type JobEvent = { id: number; ts: string; node: string; level: string; message: string };
export type NodeUsage = { calls: number; tokens: number; model: string };
export type Usage = { calls: number; tokens_in: number; tokens_out: number; cost_usd: number; estimated: boolean; model?: string; by_node?: Record<string, number | NodeUsage> };

export type Quality = {
  blur: number; brightness: number; plain_bg: boolean; coverage: number; status: "pass" | "warn" | "fail";
  reasons: string[]; long_edge: number; aspect: number; colours: { name: string; rgb: number[]; share: number }[];
};
export type ReconRow = {
  field: string; label: string; required: boolean; source: string; visual: string | null; label_value: string | null;
  supplier_value: string | null; value: string | null; status: "confirmed" | "conflict" | "review" | "unknown";
  rule: string; sources: string[]; options: { value: string; source: string }[];
};
export type Draft = { title: string; bullets: string[]; description: string; tags: string[] };
export type Check = { id: string; ok: boolean; soft?: boolean; message: string };
export type JobResult = {
  category: string; channel: string; halt: string | null; category_warning: string | null;
  intake?: { status: string; missing: string[]; reason?: string };
  quality?: Record<string, Quality>;
  observations?: Record<string, { role: string; name: string; live: boolean; attrs: Record<string, { value: string | null; evidence: string }> }>;
  merged?: Record<string, { status: string; value: string | null }>;
  label?: { ocr_text: string; fields: Record<string, string>; live: boolean };
  recon?: Record<string, ReconRow>;
  draft?: { raw: Draft; facts: Record<string, string>; draft: Draft; original: Draft; original_hits?: string[]; validation: { checks: Check[]; errors: string[]; hits: string[] }; repairs: { attempt: number; fixed: string[] }[]; live: boolean };
  final?: { content: Draft; edits: { field: string; from: string | null; to: string; reason: string }[]; approval_id: string; validation: { checks: Check[]; errors: string[] } };
  assets?: { id: string; name: string; role: string; width: number; height: number }[];
};
export type Job = {
  job_id: string; tenant_id: string; status: string; current_node: string | null; next_node?: string | null; stepwise?: boolean;
  node_status: Record<string, string>;
  usage: Usage; error: string | null; product_id: string | null; product_version: number | null; events: JobEvent[]; result: JobResult;
};
export type Receipt = { export_id: string; remote_listing_id: string; destination: string; status: string; mapping_version: string; idempotency_key: string; approval_id: string; created_at: string; duplicate: boolean };
export type Product = { id: string; status: string; version: number; approval_id: string | null; record: Record<string, unknown> & { content?: Draft }; receipts: Receipt[] };

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, init);
  } catch {
    throw new Error(`Cannot reach the API at ${API}. Start the backend (see README) and try again.`);
  }
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      const j = await res.json();
      const d = j.detail;
      msg = typeof d === "string" ? d : d?.errors ? d.errors.join("; ") : JSON.stringify(d ?? j);
    } catch { /* keep status text */ }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  config: () => req<Config>("/v1/config"),
  createTenant: (b: Omit<Tenant, "id" | "config_version">) => req<Tenant>("/v1/tenants", json("POST", b)),
  updateTenant: (id: string, b: Omit<Tenant, "id" | "config_version">) => req<Tenant>(`/v1/tenants/${id}`, json("PUT", b)),
  upload: (tenantId: string, file: File, role?: string, sellerId?: string) => {
    const fd = new FormData();
    fd.append("tenant_id", tenantId);
    if (role) fd.append("role", role);
    if (sellerId) fd.append("seller_id", sellerId);
    fd.append("file", file);
    return req<Asset>("/v1/assets/uploads", { method: "POST", body: fd });
  },
  setRole: (id: string, role: string) => req<Asset>(`/v1/assets/${id}`, json("PATCH", { role })),
  sampleSupplier: (cat: string) => req<Record<string, string>>(`/v1/samples/${cat}/supplier`),
  createJob: (b: { tenant_id: string; asset_ids: string[]; supplier_record: Record<string, unknown>; allow_quality_override: boolean; simulate_hallucination: boolean; stepwise?: boolean; seller_id?: string }) =>
    req<{ job_id: string; status: string }>("/v1/catalogue/jobs", json("POST", b)),
  advance: (id: string) => req<{ job_id: string; status: string; next_node: string | null }>(`/v1/jobs/${id}/advance`, { method: "POST" }),
  job: (id: string, after = 0) => req<Job>(`/v1/jobs/${id}?after=${after}`),
  audit: (id: string) => req<{ ts: string; actor: string; action: string }[]>(`/v1/jobs/${id}/audit`),
  review: (pid: string, values: Record<string, string>, expected_version: number) =>
    req<{ job_id: string; approval_id: string; status: string }>(`/v1/products/${pid}/review`, json("PATCH", { values, expected_version, reviewer: "reviewer@tenant" })),
  product: (pid: string) => req<Product>(`/v1/products/${pid}`),
  exportTo: (pid: string, approval_id: string) => req<Receipt>(`/v1/products/${pid}/exports`, json("POST", { approval_id, destination: "marketplace-sandbox" })),
  exportUrl: (pid: string, fmt: "json" | "csv") => `${API}/v1/products/${pid}/export?format=${fmt}`,
  fileUrl: (a: { url: string }) => `${API}${a.url}`,
  rateCard: () => req<RateCard>("/v1/billing/rate-card"),
  registerSeller: (b: SellerInput) => req<SellerAccount>("/v1/sellers", json("POST", b)),
  sellers: () => req<SellerAccount[]>("/v1/sellers"),
  seller: (id: string) => req<SellerAccount>(`/v1/sellers/${id}`),
  decideSeller: (id: string, approve: boolean, note: string) => req<SellerAccount>(`/v1/sellers/${id}/decision`, json("POST", { approve, note })),
  quoteBooking: (id: string, b: BookingChoice) => req<Quote>(`/v1/sellers/${id}/quote`, json("POST", b)),
  payBooking: (id: string, b: BookingChoice & { agreed: boolean; payer_name: string }) => req<SellerAccount>(`/v1/sellers/${id}/bookings`, json("POST", b)),
  loginSeller: (business_name: string, password: string) => req<SellerAccount>("/v1/sellers/login", json("POST", { business_name, password })),
};

export type RateParameter = { name: string; unit: string; rate_inr: number; billed: string; choices?: number[]; minimum?: number; included?: number };
export type QuoteLine = { parameter: string; detail: string; quantity: number; unit_inr: number; amount_inr: number };
export type CatalogueOffer = {
  id: string; label: string; detail: string; execution_inr: number; photograph_inr: number; departments: string[];
};
export type Quote = {
  days: number; executions: number; photographs: number; catalogues: CatalogueOffer[]; lines: QuoteLine[]; amount_inr: number;
  included_in_each_execution: { vision_reads: number; listing_writes: number; note: string };
  rates: { day_inr: number; durations: number[]; min_executions: number; min_photographs: number };
};
export type RateCard = { currency: string; catalogues: CatalogueOffer[]; parameters: RateParameter[]; example: Quote };
export type BookingChoice = { days: number; executions: number; photographs: number; catalogues: string[] };
export type Utilization = {
  days_left: number; days_used: number;
  executions_used: number; executions_remaining: number;
  photographs_used: number; photographs_remaining: number;
  money_left_inr: number; money_used_inr: number;
};
export type UsageLog = { ts: string; actor: string; action: string };
export type Booking = {
  id: string; status: string; days: number; executions: number; photographs: number; catalogues: string[];
  executions_used: number; photographs_used: number; executions_remaining: number; photographs_remaining: number;
  amount_inr: number; payer_name: string; payment_ref: string; quote: Quote; starts_at: string; ends_at: string;
  utilization: Utilization;
};
export type SellerInput = { business_name: string; contact_name: string; email: string; phone: string; city: string; catalogues: string[] };
export type SellerAccount = SellerInput & {
  id: string; category: string; status: "pending" | "approved" | "rejected"; decision_note: string; created_at: string; decided_at: string | null; booking: Booking | null;
  log: UsageLog[];
};

export const SAMPLE_BUNDLES: Record<string, [string, string][]> = {
  kurta: [["kurta_front.jpg", "front"], ["kurta_back.jpg", "back"], ["kurta_neckline_detail.jpg", "detail"], ["kurta_label.jpg", "label"]],
  shirt: [["shirt_front.jpg", "front"], ["shirt_back.jpg", "back"], ["shirt_collar_detail.jpg", "detail"], ["shirt_label.jpg", "label"]],
  sneakers: [["sneaker_side.jpg", "side"], ["sneaker_top.jpg", "top"], ["sneakers_label.jpg", "label"]],
  handbag: [["tote_front.jpg", "front"], ["tote_side.jpg", "side"], ["handbag_label.jpg", "label"]],
};
export const SAMPLE_TENANTS: Record<string, string> = {
  kurta: "Indigo Loom Apparel",
  shirt: "Coastline & Co.",
  sneakers: "Stride Works Footwear",
  handbag: "Meridian Bags",
  book: "Paper Lantern Press",
  jewellery: "Bead & Hallmark Co.",
  watch: "Dial & Lug Works",
  scarf: "Loom & Fringe",
  sandal: "Step & Strap",
};
