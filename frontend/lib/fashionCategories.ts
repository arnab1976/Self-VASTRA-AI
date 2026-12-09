/** Fashion departments drawn from a marketplace "all categories" list. Groceries, books, devices and the rest are left out. */

export type CatalogueSchema = "kurta" | "shirt" | "sneakers" | "handbag" | "book" | "jewellery" | "watch" | "scarf" | "sandal";

export type ItemField = { label: string; source: "visual" | "evidence"; required: boolean; values?: string[] };

export type FashionItem = {
  id: string;
  name: string;
  example: string;
  image: string;
  attributes: string[];
  /** Claims the writer must not use unless a label, supplier record or reviewer proves them. */
  prohibited: string[];
  /** Fibre or metal words the validator strips when they are not in the evidence. */
  blockedMaterials: string[];
  schema?: CatalogueSchema;
  /** Used when the item has no kurta, shirt, sneaker, or handbag schema. */
  fields?: ItemField[];
  /** Sample evidence photo matched to this product (not always a wash-care label). */
  evidenceImage?: string;
  /** Short name shown in the upload UI, e.g. wash-care label, hallmark tag. */
  evidenceLabel?: string;
};

export type FashionCategory = {
  id: string;
  label: string;
  note: string;
  items: FashionItem[];
};

const SCHEMA_EVIDENCE: Record<CatalogueSchema, { image: string; label: string; file: string }> = {
  kurta: { image: "/samples/kurta-label.png", label: "wash-care label", file: "kurta-label.png" },
  shirt: { image: "/samples/shirt_label.jpg", label: "wash-care label", file: "shirt_label.jpg" },
  sneakers: { image: "/samples/sneakers_label.jpg", label: "size / material label", file: "sneakers_label.jpg" },
  handbag: { image: "/samples/handbag_label.jpg", label: "care / material tag", file: "handbag_label.jpg" },
  book: { image: "/samples/book-imprint.png", label: "title page / imprint", file: "book-imprint.png" },
  jewellery: { image: "/samples/jewellery-tag.png", label: "jewellery tag", file: "jewellery-tag.png" },
  watch: { image: "/samples/watch-tag.png", label: "watch spec tag", file: "watch-tag.png" },
  scarf: { image: "/samples/accessory-care.png", label: "fibre care tag", file: "accessory-care.png" },
  sandal: { image: "/samples/sandal-tag.png", label: "upper material tag", file: "sandal-tag.png" },
};

/** Evidence snapshot that belongs with the chosen product image. */
export function evidenceForItem(item: FashionItem | null | undefined) {
  if (item?.evidenceImage) {
    const raw = item.evidenceImage.split("/").pop() || "evidence-label.png";
    // Uploads are rasterized to PNG when the sample is SVG.
    const file = raw.replace(/\.svg$/i, ".png");
    return { image: item.evidenceImage, label: item.evidenceLabel || "evidence tag", file };
  }
  if (item?.schema && SCHEMA_EVIDENCE[item.schema]) return SCHEMA_EVIDENCE[item.schema];
  return SCHEMA_EVIDENCE.kurta;
}

export const FASHION_CATEGORIES: FashionCategory[] = [
  {
    id: "fashion",
    label: "Fashion",
    note: "The fashion storefront: apparel, shoes and bags sold as outfits.",
    items: [
      {
        id: "af-kurta",
        name: "Blue floral kurta",
        example: "A blue floral-print kurta with a round neck and three-quarter sleeves, shot on a plain ground.",
        image: "/samples/kurta_front.jpg",
        attributes: ["Blue", "Floral print", "Round neck", "Three-quarter sleeves"],
        // Keep in sync with writer demo injection: premium, sustainable, eco-friendly, handmade (+ silk material).
        prohibited: ["organic", "handmade", "sustainable", "premium", "eco-friendly"],
        blockedMaterials: ["silk"],
        schema: "kurta",
      },
      {
        id: "af-shirt",
        name: "Striped shirt",
        example: "A striped shirt with a spread collar and full sleeves. The photo shows the stripe and the collar, not the fibre.",
        image: "/samples/shirt_front.jpg",
        attributes: ["Stripes", "Spread collar", "Full sleeves"],
        prohibited: ["premium", "luxury", "best"],
        blockedMaterials: ["cotton"],
        schema: "shirt",
      },
      {
        id: "af-sneaker",
        name: "Low-top sneakers",
        example: "A low-top lace-up sneaker. Side and top views show colour, height and fastening.",
        image: "/samples/sneaker_side.jpg",
        attributes: ["Low-top", "Lace-up", "Side view"],
        prohibited: ["eco-friendly", "certified", "guaranteed"],
        blockedMaterials: ["leather"],
        schema: "sneakers",
      },
    ],
  },
  {
    id: "clothing",
    label: "Clothing & Accessories",
    note: "Garments and worn accessories. Colour, cut and pattern come from the photo.",
    items: [
      {
        id: "cl-kurta",
        name: "Straight kurta",
        example: "A straight-silhouette kurta. Length and neckline are visible; cloth content is not.",
        image: "/samples/kurta_front.jpg",
        attributes: ["Straight silhouette", "Round neck", "Hip to knee length"],
        prohibited: ["premium", "organic", "handmade"],
        blockedMaterials: ["cotton"],
        schema: "kurta",
      },
      {
        id: "cl-shirt",
        name: "Spread-collar shirt",
        example: "A shirt with a spread collar and a chest pocket. Fit words stay out unless the brand size chart says them.",
        image: "/samples/shirt_front.jpg",
        attributes: ["Spread collar", "Chest pocket", "Full sleeves"],
        prohibited: ["luxury", "best", "100% authentic"],
        blockedMaterials: ["linen"],
        schema: "shirt",
      },
      {
        id: "cl-scarf",
        name: "Printed scarf",
        example: "A rectangular scarf with a repeating print. Colour and pattern can be read from the photo. Fibre cannot.",
        image: "/samples/scarf.svg",
        attributes: ["Printed", "Rectangle", "Worn accessory"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["printed scarf"] },
          { label: "Pattern", source: "visual", required: true, values: ["floral print", "geometric print", "paisley"] },
          { label: "Shape", source: "visual", required: true, values: ["rectangle", "square"] },
          { label: "Primary colour", source: "visual", required: true },
          { label: "Fibre", source: "evidence", required: true },
        ],
        prohibited: ["luxury", "organic", "handmade"],
        blockedMaterials: ["silk"],
        schema: "scarf",
      },
    ],
  },
  {
    id: "shoes-handbags",
    label: "Shoes & Handbags",
    note: "Footwear and carried bags. Sole, fastening, closure and strap are visual. Materials are not.",
    items: [
      {
        id: "sh-sneaker",
        name: "Lace-up sneakers",
        example: "Trainers with laces and a low ankle. The upper material needs the label.",
        image: "/samples/sneaker_side.jpg",
        attributes: ["Lace-up", "Low-top", "Contrasting sole"],
        prohibited: ["eco-friendly", "premium", "certified"],
        blockedMaterials: ["leather"],
        schema: "sneakers",
      },
      {
        id: "sh-tote",
        name: "Open-top tote",
        example: "A tote with double handles and an open top. Hardware colour is visible; the shell fibre is not.",
        image: "/samples/tote_front.jpg",
        attributes: ["Tote", "Double handles", "Open top"],
        prohibited: ["luxury", "handmade", "premium"],
        blockedMaterials: ["leather"],
        schema: "handbag",
      },
      {
        id: "sh-sandal",
        name: "Block-heel sandal",
        example: "A heeled sandal with an ankle strap. Heel height and fastening are visible. The upper fibre is not.",
        image: "/samples/sandal.svg",
        attributes: ["Block heel", "Ankle strap", "Open toe"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["block-heel sandal"] },
          { label: "Heel", source: "visual", required: true, values: ["block heel", "kitten heel", "flat"] },
          { label: "Fastening", source: "visual", required: true, values: ["ankle strap", "toe loop", "slide"] },
          { label: "Toe", source: "visual", required: true, values: ["open toe", "closed toe"] },
          { label: "Upper material", source: "evidence", required: true },
        ],
        prohibited: ["handmade", "luxury", "guaranteed"],
        blockedMaterials: ["leather"],
        schema: "sandal",
      },
    ],
  },
  {
    id: "jewellery",
    label: "Jewellery",
    note: "Metal colour and form are visible. Purity, stones and certifications are not.",
    items: [
      {
        id: "jw-necklace",
        name: "Link necklace",
        example: "A short link necklace with a clasp. The photo can support colour and length, not karat or a hallmark.",
        image: "/samples/necklace.svg",
        attributes: ["Link chain", "Clasp", "Gold-tone colour"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["link necklace"] },
          { label: "Chain", source: "visual", required: true, values: ["link chain", "trace chain", "curb chain"] },
          { label: "Clasp", source: "visual", required: true, values: ["lobster clasp", "spring ring"] },
          { label: "Metal colour", source: "visual", required: true, values: ["gold-tone", "silver-tone"] },
          { label: "Length", source: "visual", required: false, values: ["choker", "princess", "matinee"] },
          { label: "Metal purity", source: "evidence", required: true },
          { label: "Hallmark", source: "evidence", required: false },
        ],
        prohibited: ["certified", "luxury", "100% authentic"],
        blockedMaterials: [],
        schema: "jewellery",
      },
      {
        id: "jw-hoops",
        name: "Hoop earrings",
        example: "A pair of plain hoops. Diameter can be estimated from a scale shot. Metal purity cannot.",
        image: "/samples/hoops.svg",
        attributes: ["Hoops", "Pair", "Polished finish"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["hoop earrings"] },
          { label: "Form", source: "visual", required: true, values: ["hoops", "huggies"] },
          { label: "Finish", source: "visual", required: true, values: ["polished", "matte"] },
          { label: "Sold as", source: "visual", required: true, values: ["pair"] },
          { label: "Metal purity", source: "evidence", required: true },
          { label: "Hallmark", source: "evidence", required: false },
        ],
        prohibited: ["handmade", "certified", "premium"],
        blockedMaterials: [],
        schema: "jewellery",
      },
      {
        id: "jw-bracelet",
        name: "Beaded bracelet",
        example: "A beaded bracelet on a cord. Bead colour is visible. Stone names and 'organic' need a supplier record.",
        image: "/samples/bracelet.png",
        attributes: ["Beads", "Cord", "Single strand"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["beaded bracelet"] },
          { label: "Beads", source: "visual", required: true, values: ["round beads"] },
          { label: "Cord", source: "visual", required: true, values: ["cord", "chain"] },
          { label: "Strands", source: "visual", required: true, values: ["single strand", "multi strand"] },
          { label: "Stone name", source: "evidence", required: false },
        ],
        prohibited: ["organic", "handmade", "luxury"],
        blockedMaterials: [],
        schema: "jewellery",
      },
    ],
  },
  {
    id: "watches",
    label: "Watches",
    note: "Case shape and strap colour are visual. Movement, water resistance and strap fibre are evidence.",
    items: [
      {
        id: "wa-strap",
        name: "Strap watch",
        example: "A round-case watch on a dark strap. Case shape is visible. Strap material and the movement are not.",
        image: "/samples/strap-watch.svg",
        attributes: ["Round case", "Dark strap", "Analogue dial"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["strap watch"] },
          { label: "Case", source: "visual", required: true, values: ["round case", "square case"] },
          { label: "Dial", source: "visual", required: true, values: ["analogue dial"] },
          { label: "Strap colour", source: "visual", required: true, values: ["dark", "brown", "black"] },
          { label: "Strap material", source: "evidence", required: true },
          { label: "Movement", source: "evidence", required: false },
        ],
        prohibited: ["luxury", "certified", "guaranteed"],
        blockedMaterials: ["leather"],
        schema: "watch",
      },
      {
        id: "wa-field",
        name: "Field watch",
        example: "A field-style watch with a plain dial and lugs. 'Best' and water-resistance claims need a spec sheet.",
        image: "/samples/field-watch.svg",
        attributes: ["Plain dial", "Fixed lugs", "Second hand"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["field watch"] },
          { label: "Dial", source: "visual", required: true, values: ["plain dial"] },
          { label: "Lugs", source: "visual", required: true, values: ["fixed lugs"] },
          { label: "Second hand", source: "visual", required: false, values: ["visible", "not visible"] },
          { label: "Water resistance", source: "evidence", required: false },
        ],
        prohibited: ["premium", "best", "guaranteed"],
        blockedMaterials: [],
        schema: "watch",
      },
      {
        id: "wa-dress",
        name: "Dress watch",
        example: "A slim dress watch. Thickness can be shown with a side photo. 'Swiss' or 'certified' cannot be inferred.",
        image: "/samples/dress-watch.svg",
        attributes: ["Slim case", "Dress dial", "Simple hands"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["dress watch"] },
          { label: "Case", source: "visual", required: true, values: ["slim case"] },
          { label: "Dial", source: "visual", required: true, values: ["dress dial"] },
          { label: "Hands", source: "visual", required: true, values: ["simple hands"] },
          { label: "Movement", source: "evidence", required: false },
        ],
        prohibited: ["luxury", "handmade", "certified"],
        blockedMaterials: [],
        schema: "watch",
      },
    ],
  },
  {
    id: "luggage",
    label: "Luggage & Bags",
    note: "Bags and soft luggage. Handles, straps and closures are visual. Shell fibre and capacity claims are not.",
    items: [
      {
        id: "lg-tote",
        name: "Structured tote",
        example: "A structured tote with twin handles. Shape and hardware are in the photo.",
        image: "/samples/tote_front.jpg",
        attributes: ["Structured", "Twin handles", "Front face"],
        prohibited: ["premium", "luxury", "handmade"],
        blockedMaterials: ["leather"],
        schema: "handbag",
      },
      {
        id: "lg-sling",
        name: "Sling bag",
        example: "A compact sling with one strap and a zip. Strap style and closure are visible.",
        image: "/samples/sling.svg",
        attributes: ["Single strap", "Zip closure", "Compact"],
        prohibited: ["premium", "luxury", "guaranteed"],
        blockedMaterials: ["leather"],
        schema: "handbag",
      },
      {
        id: "lg-duffel",
        name: "Weekender duffel",
        example: "A soft duffel with double handles. Volume and waterproof claims need the spec sheet, not the photo.",
        image: "/samples/duffel.svg",
        attributes: ["Double handles", "Soft shell", "Top zip"],
        fields: [
          { label: "Category", source: "visual", required: true, values: ["weekender duffel"] },
          { label: "Handles", source: "visual", required: true, values: ["double handles", "single handle"] },
          { label: "Shell", source: "visual", required: true, values: ["soft shell", "structured"] },
          { label: "Closure", source: "visual", required: true, values: ["top zip", "flap"] },
          { label: "Shell fibre", source: "evidence", required: true },
          { label: "Capacity", source: "evidence", required: false },
        ],
        prohibited: ["premium", "guaranteed", "best"],
        blockedMaterials: ["nylon"],
        schema: "handbag",
      },
    ],
  },
  {
    id: "books",
    label: "Books",
    note: "Cover colour and binding are visible. The author, the publisher and the ISBN come from the title page or the barcode.",
    items: [
      {
        id: "bk-hardcover",
        name: "Hardcover novel",
        example: "A navy hardcover. The binding and the cover colour are in the photo. The author and the ISBN are not.",
        image: "/samples/book-cover.svg",
        attributes: ["Hardcover", "Navy cover", "Novel"],
        prohibited: ["best", "guaranteed", "certified"],
        blockedMaterials: [],
        schema: "book",
      },
    ],
  },
];
