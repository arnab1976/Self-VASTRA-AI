"use client";

import { useState } from "react";
import { Download, ExternalLink, Image as ImageIcon, MonitorPlay, X } from "lucide-react";

const HTML_SRC = "/gtm/go-to-market-architecture.html";
const PNG_SRC = "/gtm/go-to-market-architecture.png";

type View = "none" | "interactive" | "diagram";

export default function GoToMarket() {
  const [view, setView] = useState<View>("none");
  const toggle = (v: View) => setView((cur) => (cur === v ? "none" : v));

  return (
    <div className="rounded-xl border border-line bg-bg p-5">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => toggle("interactive")}
          className={`btn btn-lg ${view === "interactive" ? "btn-primary" : "border-accent text-accent hover:bg-accentSoft"}`}
        >
          <MonitorPlay size={18} /> Interactive go-to-market page
        </button>
        <button
          type="button"
          onClick={() => toggle("diagram")}
          className={`btn btn-lg ${view === "diagram" ? "btn-primary" : "border-accent text-accent hover:bg-accentSoft"}`}
        >
          <ImageIcon size={18} /> Go-to-market diagram
        </button>
        <a href={HTML_SRC} target="_blank" rel="noopener noreferrer" className="btn btn-lg">
          <ExternalLink size={18} /> Open full page
        </a>
        <a href={PNG_SRC} download className="btn btn-lg">
          <Download size={18} /> Download diagram
        </a>
      </div>

      {view !== "none" && (
        <div className="mt-5 overflow-hidden rounded-lg border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-2 text-xs text-ink2">
            <span className="font-semibold">
              {view === "interactive" ? "VASTRA AI go-to-market architecture" : "VASTRA AI go-to-market architecture (image)"}
            </span>
            <button type="button" onClick={() => setView("none")} className="flex items-center gap-1 hover:text-ink">
              <X size={14} /> Close
            </button>
          </div>
          {view === "interactive" ? (
            <iframe src={HTML_SRC} title="VASTRA AI go-to-market architecture" className="h-[80vh] w-full bg-white" />
          ) : (
            <a href={PNG_SRC} target="_blank" rel="noopener noreferrer" className="block max-h-[80vh] overflow-auto bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={PNG_SRC} alt="VASTRA AI go-to-market architecture diagram" className="w-full" />
            </a>
          )}
        </div>
      )}
    </div>
  );
}
