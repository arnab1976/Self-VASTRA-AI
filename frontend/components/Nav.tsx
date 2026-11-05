"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function Nav() {
  const path = usePathname();
  const [model, setModel] = useState<{ provider: string; model: string } | null>(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    api.config().then((c) => setModel(c.llm)).catch(() => setOffline(true));
  }, []);
  const link = (href: string, label: string) => (
    <Link href={href} className={`rounded-lg px-3 py-2 text-sm font-medium transition ${path === href ? "bg-surface2 text-ink" : "text-ink2 hover:bg-surface2 hover:text-ink"}`}>
      {label}
    </Link>
  );
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
      <div className="wrap flex items-center gap-4 py-2.5">
        <Link href="/" className="flex items-center gap-2.5 text-ink no-underline">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent font-display text-base font-extrabold text-accentInk">V</span>
          <span>
            <b className="block font-display text-lg font-extrabold tracking-wider leading-none">VASTRA AI</b>
            <span className="hidden text-[11px] text-ink3 sm:block">Visual Attribute &amp; Specification Tagging for Retail Assets</span>
          </span>
        </Link>
        <nav className="ml-auto flex items-center gap-1">
          {link("/", "Home")}
          {link("/architecture", "Solution Architecture")}
          {link("/journey", "Journey")}
          <span className="ml-1 hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[11px] sm:inline-flex" title="Model gateway (set in backend .env)">
            <i className={`h-2 w-2 rounded-full ${offline ? "bg-bad" : model?.provider === "demo" ? "bg-saffron" : "bg-good"}`} />
            {offline ? "API offline" : model ? (model.provider === "demo" ? "demo mode" : model.model) : "…"}
          </span>
        </nav>
      </div>
    </header>
  );
}
