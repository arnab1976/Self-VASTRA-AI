import { Cloud, Database, Images, Plug, ShoppingBag, Store, type LucideIcon } from "lucide-react";

export type ImageSource = { id: string; name: string; detail: string; icon: LucideIcon; sample: string; itemId: string };

/** External places a tenant can send product photos from. The sample stands in until that network is connected. */
export const IMAGE_SOURCES: ImageSource[] = [
  { id: "selling-partner", name: "Selling Partner API", detail: "Listing images from a seller account.", icon: Store, sample: "/samples/shirt_front.jpg", itemId: "cl-shirt" },
  { id: "shopify", name: "Shopify Admin API", detail: "Product media on a brand store.", icon: ShoppingBag, sample: "/samples/kurta_front.jpg", itemId: "cl-kurta" },
  { id: "pim", name: "Supplier PIM", detail: "Akeneo, Salsify or a similar product feed.", icon: Database, sample: "/samples/sneaker_side.jpg", itemId: "sh-sneaker" },
  { id: "s3", name: "Cloud storage", detail: "An S3-compatible studio drop.", icon: Cloud, sample: "/samples/tote_front.jpg", itemId: "lg-tote" },
  { id: "dam", name: "Brand DAM", detail: "Approved assets from a digital asset library.", icon: Images, sample: "/samples/shirt_back.jpg", itemId: "af-shirt" },
  { id: "https", name: "Custom HTTPS API", detail: "The tenant's own upload endpoint.", icon: Plug, sample: "/samples/kurta_back.jpg", itemId: "af-kurta" },
];
