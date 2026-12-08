"use client";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NODES } from "@/lib/agents";
import { api } from "@/lib/api";
import { readSellerId } from "@/lib/sellerSession";
import ThemeSwitch from "@/components/ThemeSwitch";

export default function Nav() {
  const path = usePathname();
  const [model, setModel] = useState<{ provider: string; model: string } | null>(null);
  const [offline, setOffline] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [house, setHouse] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    api.config().then((c) => setModel(c.llm)).catch(() => setOffline(true));
  }, []);
  useEffect(() => { setAgentsOpen(false); }, [path]);
  useEffect(() => {
    const load = () => {
      const id = readSellerId();
      if (!id) {
        setHouse(null);
        return;
      }
      api.seller(id).then((row) => setHouse(row.business_name)).catch(() => setHouse(null));
    };
    load();
    window.addEventListener("vastra-seller", load);
    return () => window.removeEventListener("vastra-seller", load);
  }, [path]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setAgentsOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const link = (href: string, label: string) => (
    <Link href={href} className={`rounded-md px-2.5 py-1.5 text-[13px] font-medium tracking-[0.01em] transition ${path === href ? "bg-surface2 text-ink" : "text-ink2 hover:bg-surface2 hover:text-ink"}`}>
      {label}
    </Link>
  );
  const onAgents = path.startsWith("/agents");
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="wrap flex h-14 items-center gap-6">
        <Link href="/" className="flex shrink-0 items-center gap-3 text-ink no-underline">
          <span className="grid h-8 w-8 place-items-center border border-accent/80 font-body text-[12px] font-semibold tracking-[0.08em] text-accent">V</span>
          <b className="wordmark">Vastra AI</b>
        </Link>
        <nav className="ml-auto flex items-center gap-0.5">
          {link("/", "Home")}
          {link("/architecture", "Solution Architecture")}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-expanded={agentsOpen}
              aria-haspopup="menu"
              onClick={() => setAgentsOpen((o) => !o)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[13px] font-medium tracking-[0.01em] transition ${onAgents || agentsOpen ? "bg-surface2 text-ink" : "text-ink2 hover:bg-surface2 hover:text-ink"}`}
            >
              Agent Run <ChevronDown size={14} className={`transition ${agentsOpen ? "rotate-180" : ""}`} />
            </button>
            {agentsOpen && (
              <div role="menu" className="absolute right-0 top-full z-40 mt-1 w-64 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
                <Link href="/agents" className="block rounded-lg px-2.5 py-2 text-sm font-semibold text-ink hover:bg-surface2">All agents</Link>
                {NODES.map((n) => (
                  <Link key={n.id} href={`/agents/${n.id}`} role="menuitem" className={`block rounded-lg px-2.5 py-1.5 text-sm hover:bg-surface2 ${path === `/agents/${n.id}` ? "bg-accentSoft font-semibold text-accent" : "text-ink2"}`}>
                    {n.name}
                  </Link>
                ))}
              </div>
            )}
          </div>
          {link("/journey", "Journey")}
          {link("/showroom", "Showroom")}
          {house && link("/house", "House")}
          {link("/provider", "Provider")}
          <ThemeSwitch />
          <span className="ml-1 hidden items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[11px] lg:inline-flex" title="Model gateway (set in backend .env)">
            <i className={`h-2 w-2 rounded-full ${offline ? "bg-bad" : model?.provider === "demo" ? "bg-saffron" : "bg-good"}`} />
            {offline ? "API offline" : model ? (model.provider === "demo" ? "demo mode" : model.model) : "…"}
          </span>
        </nav>
      </div>
    </header>
  );
}
