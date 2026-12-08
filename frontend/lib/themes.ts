export const THEME_KEY = "vastra-theme";

export const THEMES = [
  {
    id: "atelier",
    name: "Atelier",
    line: "Indigo dye on cool studio paper. The working light of a catalogue floor.",
    swatch: "#2e3aa0",
    paper: "#f4f5fa",
    ink: "#141829",
  },
  {
    id: "maison",
    name: "Maison",
    line: "Ivory paper, espresso type, a burgundy mark. A fashion-house showroom.",
    swatch: "#6e2434",
    paper: "#f7f1e8",
    ink: "#241c17",
  },
  {
    id: "runway",
    name: "Runway",
    line: "Charcoal and bone, with a champagne accent. An evening lookbook.",
    swatch: "#e7c4a0",
    paper: "#12110f",
    ink: "#f6f1ea",
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export function isTheme(value: string | null): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}
