import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "color-mix(in srgb, var(--bg) calc(<alpha-value> * 100%), transparent)", surface: "color-mix(in srgb, var(--surface) calc(<alpha-value> * 100%), transparent)", surface2: "color-mix(in srgb, var(--surface-2) calc(<alpha-value> * 100%), transparent)", ink: "color-mix(in srgb, var(--ink) calc(<alpha-value> * 100%), transparent)", ink2: "color-mix(in srgb, var(--ink-2) calc(<alpha-value> * 100%), transparent)",
        ink3: "color-mix(in srgb, var(--ink-3) calc(<alpha-value> * 100%), transparent)", line: "color-mix(in srgb, var(--line) calc(<alpha-value> * 100%), transparent)", accent: "color-mix(in srgb, var(--accent) calc(<alpha-value> * 100%), transparent)", accentInk: "color-mix(in srgb, var(--accent-ink) calc(<alpha-value> * 100%), transparent)",
        accentSoft: "color-mix(in srgb, var(--accent-soft) calc(<alpha-value> * 100%), transparent)", saffron: "color-mix(in srgb, var(--saffron) calc(<alpha-value> * 100%), transparent)", saffronSoft: "color-mix(in srgb, var(--saffron-soft) calc(<alpha-value> * 100%), transparent)",
        good: "color-mix(in srgb, var(--good) calc(<alpha-value> * 100%), transparent)", goodSoft: "color-mix(in srgb, var(--good-soft) calc(<alpha-value> * 100%), transparent)", warn: "color-mix(in srgb, var(--warn) calc(<alpha-value> * 100%), transparent)", warnSoft: "color-mix(in srgb, var(--warn-soft) calc(<alpha-value> * 100%), transparent)",
        bad: "color-mix(in srgb, var(--bad) calc(<alpha-value> * 100%), transparent)", badSoft: "color-mix(in srgb, var(--bad-soft) calc(<alpha-value> * 100%), transparent)", code: "color-mix(in srgb, var(--code-bg) calc(<alpha-value> * 100%), transparent)", codeInk: "color-mix(in srgb, var(--code-ink) calc(<alpha-value> * 100%), transparent)",
      },
      fontFamily: {
        display: ["'Bricolage Grotesque'", "Segoe UI", "system-ui", "sans-serif"],
        body: ["Figtree", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
