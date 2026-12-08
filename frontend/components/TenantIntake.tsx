"use client";

import { FormEvent, useEffect, useState } from "react";
import { UploadCloud } from "lucide-react";
import { api, type Asset, type Channel, type Tenant } from "@/lib/api";
import ChannelPicker from "@/components/ChannelPicker";
import type { CatalogueSchema } from "@/lib/fashionCategories";
import { IMAGE_SOURCES } from "@/lib/integrations";

const SCHEMAS: { id: CatalogueSchema; label: string }[] = [
  { id: "kurta", label: "Kurta" },
  { id: "shirt", label: "Shirt" },
  { id: "sneakers", label: "Sneakers" },
  { id: "handbag", label: "Handbag" },
];

export default function TenantIntake({ schema, onSchema }: { schema?: CatalogueSchema; onSchema?: (schema: CatalogueSchema) => void }) {
  const [sourceId, setSourceId] = useState(IMAGE_SOURCES[0].id);
  const [tenantName, setTenantName] = useState("");
  const [channels, setChannels] = useState<Record<string, Channel>>({});
  const [channelId, setChannelId] = useState("marketplace");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ tenant: Tenant; asset: Asset; source: string; channelLabel: string } | null>(null);
  const activeSchema = schema && SCHEMAS.some((s) => s.id === schema) ? schema : "kurta";

  useEffect(() => {
    api.config().then((cfg) => setChannels(cfg.channels)).catch(() => setChannels({}));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    const name = tenantName.trim();
    if (!name) {
      setError("Write the tenant name.");
      return;
    }
    const channel = channels[channelId];
    if (!channel) {
      setError("Choose a destination channel.");
      return;
    }
    if (!file) {
      setError("Choose an image file to upload for this tenant.");
      return;
    }
    const source = IMAGE_SOURCES.find((s) => s.id === sourceId)!;
    setBusy(true);
    try {
      const cfg = await api.config();
      const tenant = await api.createTenant({
        name,
        category: activeSchema,
        channel: channelId,
        claims: cfg.default_claims,
      });
      const asset = await api.upload(tenant.id, file);
      setResult({ tenant, asset, source: source.name, channelLabel: channel.label });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div>
        <div className="eyebrow">Image source</div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {IMAGE_SOURCES.map((source) => {
            const Icon = source.icon;
            const selected = source.id === sourceId;
            return (
              <button
                key={source.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setSourceId(source.id)}
                className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${selected ? "border-accent bg-accentSoft" : "border-line bg-surface hover:border-ink3"}`}
              >
                <Icon size={18} className="mt-0.5 shrink-0 text-accent" />
                <span>
                  <span className="block text-sm font-bold">{source.name}</span>
                  <span className="mt-0.5 block text-[12.5px] text-ink2">{source.detail}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-[13px] text-ink3">
          The source names where the tenant&apos;s images live. This demo receives the file through VASTRA&apos;s upload API. It does not call those external networks.
        </p>
      </div>

      <div className="rounded-xl border border-line bg-bg p-4">
        <label className="block text-sm font-semibold text-ink2">
          Tenant name
          <input
            className="input mt-1"
            value={tenantName}
            onChange={(e) => setTenantName(e.target.value)}
            placeholder="Indigo Loom Apparel"
            autoComplete="organization"
            required
          />
        </label>
        <div className="mt-3">
          <ChannelPicker channels={channels} value={channelId} onChange={setChannelId} />
        </div>
        <label className="mt-3 block text-sm font-semibold text-ink2">
          Catalogue schema
          <select
            className="input mt-1"
            value={activeSchema}
            onChange={(e) => onSchema?.(e.target.value as CatalogueSchema)}
          >
            {SCHEMAS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="mt-3 block text-sm font-semibold text-ink2">
          Image file
          <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line bg-surface px-3 py-3 text-sm font-medium text-ink">
            <UploadCloud size={16} className="text-accent" />
            <span className="truncate">{file ? file.name : "Choose a product photo"}</span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </span>
        </label>
        <button className="btn btn-primary mt-4 w-full" type="submit" disabled={busy}>
          {busy ? "Uploading…" : "Connect and upload"}
        </button>
        {error && <p className="mt-3 text-sm text-bad" role="alert">{error}</p>}
        {result && (
          <div className="mt-3 rounded-lg border border-line bg-surface p-3 text-[13px]" role="status">
            <p className="font-bold">Image stored for {result.tenant.name}</p>
            <p className="mt-1 text-ink2">Source: {result.source}</p>
            <p className="text-ink2">Channel: {result.channelLabel}</p>
            <p className="text-ink2">File: {result.asset.filename} · {result.asset.width}×{result.asset.height}</p>
            {result.asset.duplicate && <p className="mt-1 text-warn">This file matches an image already uploaded for a tenant. The existing asset was returned.</p>}
          </div>
        )}
      </div>
    </form>
  );
}
