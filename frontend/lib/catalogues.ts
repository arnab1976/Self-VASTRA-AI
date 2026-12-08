/** Mirrors backend/app/domain/billing.py. Each paid catalogue lights one journey department. */
export const CATALOGUE_DEPARTMENTS: Record<string, string[]> = {
  fashion: ["fashion"],
  clothing: ["clothing"],
  "shoes-handbags": ["shoes-handbags"],
  jewellery: ["jewellery"],
  watches: ["watches"],
  luggage: ["luggage"],
  books: ["books"],
};

export const CATALOGUE_LABELS: Record<string, string> = {
  fashion: "Fashion",
  clothing: "Clothing & Accessories",
  "shoes-handbags": "Shoes & Handbags",
  jewellery: "Jewellery",
  watches: "Watches",
  luggage: "Luggage & Bags",
  books: "Books",
};

export function catalogueLabel(id: string): string {
  return CATALOGUE_LABELS[id] || id;
}

export function departmentsFor(ids: string[]): Set<string> {
  return new Set(ids.flatMap((id) => CATALOGUE_DEPARTMENTS[id] || []));
}
