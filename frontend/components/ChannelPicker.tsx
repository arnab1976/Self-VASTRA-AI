"use client";

import { useState } from "react";
import type { Channel } from "@/lib/api";

export function aspectLabel(aspect: number | null) {
  if (aspect == null) return "any aspect";
  if (Math.abs(aspect - 0.75) < 0.02) return "3:4";
  if (Math.abs(aspect - 0.8) < 0.02) return "4:5";
  if (Math.abs(aspect - 1) < 0.02) return "square";
  return `${aspect} aspect`;
}

export function channelPolicy(channel: Channel) {
  return `Min ${channel.min_edge}px · ${aspectLabel(channel.aspect)} · ${channel.plain_bg ? "plain background" : "any background"} · title ≤ ${channel.title_max} · ${channel.bullets} bullets`;
}

export default function ChannelPicker({
  channels,
  value,
  onChange,
}: {
  channels: Record<string, Channel>;
  value: string;
  onChange: (id: string) => void;
}) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const current = channels[hoverId && channels[hoverId] ? hoverId : value];
  return (
    <div>
      <div className="text-sm font-semibold text-ink2">Destination channel</div>
      <div className="mt-2 flex flex-wrap gap-2" onMouseLeave={() => setHoverId(null)}>
        {Object.entries(channels).map(([id, channel]) => {
          const on = id === value;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              aria-describedby="destination-channel-definition"
              title={channel.definition}
              onClick={() => onChange(id)}
              onMouseEnter={() => setHoverId(id)}
              onFocus={() => setHoverId(id)}
              onBlur={() => setHoverId(null)}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? "border-accent bg-accentSoft text-ink" : "border-line bg-surface text-ink2"}`}
            >
              {channel.label}
            </button>
          );
        })}
      </div>
      {current && (
        <div id="destination-channel-definition" role="tooltip" className="mt-2 rounded-lg border border-line bg-bg px-3 py-2">
          <p className="text-sm text-ink2"><span className="font-semibold text-ink">{current.label}.</span> {current.definition}</p>
          <p className="mt-1 text-xs text-ink3">{channelPolicy(current)}</p>
        </div>
      )}
    </div>
  );
}
