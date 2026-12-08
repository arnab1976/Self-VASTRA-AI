"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { THEME_KEY, THEMES, isTheme, type ThemeId } from "@/lib/themes";

function applyTheme(id: ThemeId) {
  document.documentElement.setAttribute("data-theme", id);
  try { localStorage.setItem(THEME_KEY, id); } catch { /* private mode */ }
}

export default function ThemeSwitch() {
  const [theme, setTheme] = useState<ThemeId>("atelier");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = THEMES.find((item) => item.id === theme) ?? THEMES[0];

  useEffect(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (isTheme(saved)) {
        setTheme(saved);
        document.documentElement.setAttribute("data-theme", saved);
      }
    } catch { /* private mode */ }
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Theme, ${current.name}`}
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${open ? "bg-surface2 text-ink" : "text-ink2 hover:bg-surface2 hover:text-ink"}`}
      >
        <span className="h-2.5 w-2.5 rounded-full ring-1 ring-line" style={{ background: current.swatch }} />
        <span className="hidden md:inline">{current.name}</span>
        <ChevronDown size={14} className={`transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" aria-label="Theme" className="absolute right-0 top-full z-40 mt-1 w-72 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
          {THEMES.map((item) => {
            const selected = item.id === theme;
            return (
              <button
                key={item.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => { applyTheme(item.id); setTheme(item.id); setOpen(false); }}
                className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left ${selected ? "bg-accentSoft" : "hover:bg-surface2"}`}
              >
                <span className="mt-0.5 flex shrink-0 gap-1" aria-hidden>
                  <span className="h-4 w-4 rounded-full ring-1 ring-line" style={{ background: item.paper }} />
                  <span className="h-4 w-4 rounded-full ring-1 ring-line" style={{ background: item.swatch }} />
                  <span className="h-4 w-4 rounded-full ring-1 ring-line" style={{ background: item.ink }} />
                </span>
                <span className="min-w-0">
                  <b className={`block text-sm ${selected ? "text-accent" : "text-ink"}`}>{item.name}</b>
                  <span className="block text-xs leading-snug text-ink2">{item.line}</span>
                </span>
                {selected && <Check size={15} className="mt-0.5 shrink-0 text-accent" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
