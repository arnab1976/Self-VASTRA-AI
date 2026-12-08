const KEY = "vastra.sellerId";

export function readSellerId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

function notify() {
  window.dispatchEvent(new Event("vastra-seller"));
}

export function writeSellerId(id: string) {
  localStorage.setItem(KEY, id);
  notify();
}

export function clearSellerId() {
  localStorage.removeItem(KEY);
  notify();
}
