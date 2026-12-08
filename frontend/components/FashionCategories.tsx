"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ImageIcon, ShieldBan } from "lucide-react";
import { FASHION_CATEGORIES, type FashionCategory, type FashionItem } from "@/lib/fashionCategories";

export default function FashionCategories({ onSchema }: { onSchema?: (schema: FashionItem["schema"]) => void }) {
  const [categoryId, setCategoryId] = useState(FASHION_CATEGORIES[0].id);
  const [open, setOpen] = useState(false);
  const [item, setItem] = useState<FashionItem | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const category = FASHION_CATEGORIES.find((c) => c.id === categoryId) ?? FASHION_CATEGORIES[0];

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const chooseCategory = (next: FashionCategory) => {
    setCategoryId(next.id);
    setItem(null);
    setOpen(false);
  };

  const chooseItem = (next: FashionItem) => {
    setItem(next);
    if (next.schema) onSchema?.(next.schema);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <div ref={boxRef} className="relative">
        <div className="eyebrow">Fashion category</div>
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((v) => !v)}
          className="mt-2 flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left text-sm font-semibold shadow-sm"
        >
          <span className="truncate">{category.label}</span>
          <ChevronDown size={16} className={`shrink-0 text-ink3 transition ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Fashion categories"
            className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-line bg-surface py-1 shadow-lg"
          >
            {FASHION_CATEGORIES.map((c) => {
              const selected = c.id === category.id;
              return (
                <li key={c.id} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => chooseCategory(c)}
                    className={`block w-full px-3 py-2 text-left text-sm ${selected ? "bg-accent font-semibold text-accentInk" : "text-ink hover:bg-surface2"}`}
                  >
                    {c.label}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-[13px] text-ink2">{category.note}</p>
      </div>

      <div>
        <div className="eyebrow">Top {category.items.length} items</div>
        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {category.items.map((entry) => {
            const selected = item?.id === entry.id;
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => chooseItem(entry)}
                  aria-pressed={selected}
                  className={`flex w-full flex-col gap-2 px-4 py-3 text-left transition sm:flex-row sm:items-center sm:justify-between ${selected ? "bg-accentSoft" : "hover:bg-bg"}`}
                >
                  <span className="font-semibold">{entry.name}</span>
                  <span className="flex flex-wrap gap-1.5">
                    {entry.prohibited.map((claim) => (
                      <span key={claim} className="chip chip-bad">{claim}</span>
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {item ? (
          <article className="mt-4 grid gap-4 rounded-xl border border-line bg-bg p-4 sm:grid-cols-[180px_1fr]" aria-live="polite">
            <div className="overflow-hidden rounded-lg border border-line bg-surface2">
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.image} alt={item.name} className="aspect-[3/4] h-full w-full object-cover" />
              ) : (
                <div className="flex aspect-[3/4] flex-col items-center justify-center gap-2 px-3 text-center text-ink3">
                  <ImageIcon size={22} />
                  <span className="text-xs">Example record. No sample photo for this item.</span>
                </div>
              )}
            </div>
            <div>
              <div className="eyebrow">Example</div>
              <h3 className="mt-1 text-xl font-bold">{item.name}</h3>
              <p className="mt-2 text-sm text-ink2">{item.example}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {item.attributes.map((attr) => (
                  <span key={attr} className="chip">{attr}</span>
                ))}
              </div>
              <div className="mt-4">
                <div className="flex items-center gap-1.5 text-sm font-bold text-bad">
                  <ShieldBan size={15} /> Prohibited claims
                </div>
                <ul className="mt-2 space-y-1.5 text-[13px] text-ink2">
                  {item.prohibited.map((claim) => (
                    <li key={claim}>
                      <span className="font-semibold text-bad">{claim}</span>
                      <span> — blocked unless a label, supplier record or reviewer proves it.</span>
                    </li>
                  ))}
                  {item.blockedMaterials.map((word) => (
                    <li key={word}>
                      <span className="font-semibold text-bad">{word}</span>
                      <span> — a material word. Appearance alone is not evidence.</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        ) : (
          <p className="mt-4 text-sm text-ink3">Click an item to see its example and the claims that stay blocked.</p>
        )}
      </div>
    </div>
  );
}
