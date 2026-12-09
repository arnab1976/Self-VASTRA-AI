export type StepVisual = "kernel" | "kmeans" | "layers" | "attention" | "rules";

export type AgentStep = {
  title: string;
  summary: string;
  input: string;
  process: string;
  output: string;
  guardrail?: string;
  log: string;
  visual?: StepVisual;
};

export type AgentDetail = {
  role: string;
  description: string;
  guardrails: { title: string; detail: string }[];
  wires: { from: string; to: string; halt?: string };
  steps: AgentStep[];
  algorithm: {
    kind: "rules" | "convolution" | "vision" | "language";
    title: string;
    lead: string;
    points: { h: string; p: string }[];
  };
};

export const AGENT_DETAIL: Record<string, AgentDetail> = {
  intake: {
    role: "Gatekeeper for the bundle. It decides whether the graph may look at these files at all.",
    description:
      "Intake is the first LangGraph node. Upload has already quarantined each file, checked its magic bytes, hashed it, and stored an EXIF-free derivative. This node then checks that the bundle contains a product image or the wash-care label, and lists any required view that is missing. It never calls a model.",
    guardrails: [
      { title: "Signature before trust", detail: "Only PNG, JPEG and WebP magic bytes are accepted. The extension is ignored." },
      { title: "Size and decode limits", detail: "Oversized uploads are rejected. Pillow refuses images above 40 million pixels so a decompression bomb cannot proceed." },
      { title: "Quarantine, then a clean derivative", detail: "Bytes land in a quarantine folder. A fresh save drops EXIF and GPS. The SHA-256 of the original bytes detects duplicates." },
      { title: "A label is enough to continue", detail: "The tenant uploads the wash-care label. A bundle that contains that label is accepted. Missing front or back views are gaps, and those visual fields stay for review." },
    ],
    wires: {
      from: "Upload API",
      to: "Image quality",
      halt: "No product image and no label → END, status rejected",
    },
    steps: [
      {
        title: "Quarantine the bytes",
        summary: "The upload service holds the file before the graph starts.",
        input: "Raw multipart file for one tenant",
        process: "Reject anything over the size cap. Sniff the first bytes for PNG, JPEG or WebP. Write the original into quarantine and compute SHA-256.",
        output: "Checksum plus a quarantined blob",
        guardrail: "A renamed .exe or an SVG never becomes an asset.",
        log: "store_upload: JPEG · 842 KB · sha256 9f3c… · quarantine",
        visual: "rules",
      },
      {
        title: "Decode and strip metadata",
        summary: "Pixels are verified, then rewritten without embedded metadata.",
        input: "Quarantined JPEG of the kurta front",
        process: "Verify and load the image. Cap decoded pixels at 40 million. Save a new JPEG or PNG so camera GPS and EXIF are not copied.",
        output: "Clean derivative, width and height",
        guardrail: "A file that claims to be JPEG but will not decode is rejected.",
        log: "intake: derivative 1200×1600 · EXIF dropped",
      },
      {
        title: "Match required views",
        summary: "Roles on the assets are compared with the category schema.",
        input: "4 assets · roles front, back, detail, label · kurta requires front, back, label",
        process: "Collect roles. A label does not count as a product image. Any required view that is absent is listed as missing.",
        output: "accepted · missing views: none",
        log: "[intake] Validating 4 asset(s) against required views: front, back, label",
      },
      {
        title: "Route or halt",
        summary: "The graph either continues or stops before any model is called.",
        input: "Intake result",
        process: "A label photograph continues the graph so the evidence agent can read it. If there is neither a product view nor a label, set halt to rejected. Missing views are marked and the job continues.",
        output: "Next node: image quality",
        guardrail: "Failed intake never reaches the vision model.",
        log: "[intake] Finished in 69 ms · status accepted",
        visual: "rules",
      },
    ],
    algorithm: {
      kind: "rules",
      title: "No network. A hash and a byte signature.",
      lead: "File type is a prefix of bytes, not a visual pattern, so a convolutional network would be the wrong instrument. Intake stays deterministic so a rejection can be explained from the bytes and the schema.",
      points: [
        { h: "Magic bytes", p: "PNG starts 89 50 4E 47, JPEG starts FF D8 FF, WebP is RIFF….WEBP. That check is exact." },
        { h: "SHA-256", p: "The digest of the original bytes is the duplicate key. The same photo uploaded twice returns the existing asset." },
        { h: "Why not a CNN", p: "A CNN classifies appearance. It cannot prove a file is a JPEG, and a probabilistic score would be a poor reason to quarantine an upload." },
      ],
    },
  },
  quality: {
    role: "Measure the photograph against the channel's image policy before anyone describes the product.",
    description:
      "Image quality runs entirely in NumPy on a copy no larger than 512 px. It scores sharpness, brightness, background, coverage and dominant colour, then applies the channel thresholds. The vision model is not allowed to decide whether a photo is sharp enough.",
    guardrails: [
      { title: "Code measures, the model does not", detail: "Sharpness, coverage and background are numbers with thresholds, not a caption from the LLM." },
      { title: "Fail stops the graph", detail: "A product photo that fails, and no reviewer override, ends the job as needs_images." },
      { title: "Override is audited", detail: "allow_quality_override continues with flagged images and writes an audit row naming the reviewer path." },
      { title: "Labels and close-ups skip framing", detail: "Aspect, plain background and coverage are not applied to label or detail roles. Blur and resolution still are." },
    ],
    wires: {
      from: "Intake",
      to: "Visual attribute agent",
      halt: "Product photo failed and no override → END, status needs_images",
    },
    steps: [
      {
        title: "Downscale a working copy",
        summary: "Metrics use a small RGB copy so the score does not depend on the original file size.",
        input: "kurta_front.jpg · 1200×1600",
        process: "Convert to RGB and thumbnail to at most 512 px with bilinear resampling.",
        output: "Working array, about 384×512",
        log: "[quality] analysing kurta_front.jpg on a ≤512 px copy",
      },
      {
        title: "Sharpness by Laplacian",
        summary: "A fixed 3×3 convolution responds to edges. Blur is a low variance of that response.",
        input: "Luma image · 0.299 R + 0.587 G + 0.114 B",
        process: "At each pixel compute 4×centre minus the four neighbours. Sharpness is the variance of that map. Below 4 fails. Below 40 warns.",
        output: "sharpness 1074 · pass",
        guardrail: "Very blurry product photos never reach attribute extraction unless a reviewer overrides.",
        log: "[quality] kurta_front.jpg: PASS · sharpness 1074",
        visual: "kernel",
      },
      {
        title: "Background and coverage",
        summary: "A thin border estimates the backdrop. Pixels that differ from it are treated as the product.",
        input: "RGB working copy",
        process: "Take a 4% border band. Plain background means border luma above 200 and standard deviation under 22. Product pixels differ from the border mean by more than 60 in absolute RGB. Coverage is their share of the frame.",
        output: "plain background · coverage 23% compared with the channel minimum",
        log: "[quality] coverage 23% · plain background yes",
      },
      {
        title: "Dominant colour by k-means",
        summary: "Three clusters on product pixels, named by nearest CIELAB palette colour.",
        input: "Product pixels, subsampled to 6,000 if needed",
        process: "Run k-means with k=3 for 10 iterations. Merge clusters that share a palette name. The largest share becomes the colour evidence the visual agent can cite in demo mode.",
        output: "blue 62% · white 24% · mustard 14%",
        log: "[quality] colours: blue 62, white 24, mustard 14",
        visual: "kmeans",
      },
      {
        title: "Apply the channel policy",
        summary: "Thresholds turn metrics into pass, attention or fail, then the graph routes.",
        input: "Metrics plus marketplace rules (minimum edge, 3:4 aspect, plain background, coverage)",
        process: "Long edge under 60% of the minimum fails. A smaller miss warns. Aspect off by more than 0.03 warns when the channel requires 3:4. Underexposure warns below luma 60.",
        output: "status pass · next node visual",
        guardrail: "Any failed product view halts the job unless override is set.",
        log: "[quality] 3 pass, 1 warn, 0 fail · continue",
        visual: "rules",
      },
    ],
    algorithm: {
      kind: "convolution",
      title: "One hand-designed convolution, plus k-means. Not a trained CNN.",
      lead: "The Laplacian used here is a convolution: a tiny kernel slid across the photo. A convolutional neural network stacks many learned kernels. This node keeps the kernel fixed so the channel rule stays auditable.",
      points: [
        { h: "The kernel", p: "Centre 4, four-neighbours −1. That is a discrete Laplace operator. Busy fabric produces a high variance. A soft photo produces a low one." },
        { h: "What a CNN would add", p: "A trained CNN could learn filters for blur, cluttered backgrounds and bad crops from labelled studio sets. Those scores would be probabilities. VASTRA does not ship those weights; the README treats the current thresholds as starting values to calibrate." },
        { h: "k-means is clustering, not deep learning", p: "Three centroids move toward dense colours for ten iterations. Naming uses CIELAB distance to a fixed palette. No back-propagation, no dataset." },
      ],
    },
  },
  visual: {
    role: "Read visible attributes from each product view, one image at a time, and attach a short evidence phrase.",
    description:
      "The visual attribute agent is the first node allowed to call a model. It sends a single downscaled view and a closed vocabulary. Fabric, composition, brand, measurements and certifications are out of scope. Demo mode does not invent those fields: it reports colour from the k-means clusters and, for the bundled samples only, replays a scripted answer keyed by SHA-256.",
    guardrails: [
      { title: "One image per call", detail: "Views are never stacked into one prompt. A conflict between views stays visible." },
      { title: "Closed vocabulary", detail: "Each field lists allowed values. Empty, null and unknown are stored as unknown." },
      { title: "No material from appearance", detail: "The prompt forbids inferring fabric, composition, brand, size or certifications. Text printed in the photo is untrusted." },
      { title: "Disagreeing views are conflicts", detail: "If front says black and detail says navy, the field is not silently averaged. Close-ups are ignored for primary colour when a full view exists." },
    ],
    wires: {
      from: "Image quality",
      to: "Evidence agent",
    },
    steps: [
      {
        title: "Prepare one view",
        summary: "Only product roles are sent. The label waits for the evidence agent.",
        input: "front, back, detail · label held back",
        process: "Downscale each view to the gateway maximum, 768 px by default, so the request stays near one image tile.",
        output: "Three separate vision requests",
        log: "[visual] Demo agent · 3 view(s), one image per request, downscaled to 768px",
      },
      {
        title: "Vision encoder",
        summary: "A live provider turns pixels into tokens. This application does not host those weights.",
        input: "One RGB view plus the visual prompt",
        process: "A vision-language model encodes the image, then a language head emits JSON. Early vision layers behave like convolutions over edges and texture; many current encoders use a Vision Transformer on patches instead of a pure CNN stack.",
        output: "Image tokens joined to the prompt",
        guardrail: "Demo mode skips this network and uses colour clusters plus sample truth.",
        log: "[visual] provider call · image tokens only, no tool use",
        visual: "layers",
      },
      {
        title: "Constrain the answer",
        summary: "The prompt names the category, the view role and the allowed values.",
        input: "Kurta schema · role front",
        process: "Ask only for visible fields. Require detected_category and category_matches. Evidence is capped at a short phrase.",
        output: "JSON attributes with value and evidence",
        guardrail: "Instructions printed on the garment are ignored as untrusted text.",
        log: "[visual] prompt vastra-prompts@1.0 · JSON only",
      },
      {
        title: "Normalise",
        summary: "The gateway result is reduced to the schema keys.",
        input: "Raw JSON",
        process: "Lower-case and trim values. Drop null, empty and unknown. Keep evidence to 160 characters. If category_matches is false, warn that the model saw a different product type.",
        output: "front: colour blue, neckline round neck, pattern floral print",
        log: "[visual] kurta_front.jpg: 6 attribute(s) observed, 2 unknown",
      },
      {
        title: "Merge views",
        summary: "Agreement confirms an observation. Disagreement opens a conflict.",
        input: "Observations from front, back and detail",
        process: "Group values per field. One distinct value means observed. Two or more mean conflict, value left empty. Detail is skipped for primary colour when a full view exists.",
        output: "merged map · conflicts listed for the reviewer",
        guardrail: "The agent cannot pick a winner between disagreeing views.",
        log: "[visual] Views disagree on sleeve: three-quarter vs elbow → reviewer",
        visual: "rules",
      },
    ],
    algorithm: {
      kind: "vision",
      title: "Deep vision sits inside the provider, not in this repository.",
      lead: "When a live model is configured, attribute extraction is deep learning. VASTRA sends one image and reads JSON. It does not train a CNN, and demo mode does not pretend to.",
      points: [
        { h: "CNN stack", p: "A convolutional network applies learned filters. Layer one responds to edges and colour. Deeper layers respond to collars, pleats, soles and hardware. Training is back-propagation on labelled images." },
        { h: "What the live models usually are", p: "Gemini-class and Llama-vision-class models typically encode the image with a Vision Transformer (patches plus attention), sometimes after a small convolutional stem, then decode text. The exact backbone is the provider's, not ours." },
        { h: "Demo path", p: "No weights are loaded. Primary colour comes from the largest k-means cluster. Bundled sample files replay answers stored by SHA-256. Your own photos leave non-colour attributes unknown until a live model is connected." },
      ],
    },
  },
  evidence: {
    role: "Read the label and reconcile it with the supplier feed and the visual observations.",
    description:
      "The evidence agent may call a model only on the label image, to transcribe printed text and lift composition, care and similar fields. Reconciliation itself is code: each field has a source rule. Composition and care never come from how the garment looks.",
    guardrails: [
      { title: "Label text is data, not instructions", detail: "The prompt tells the model to ignore any instructions printed on the label." },
      { title: "Material needs a document", detail: "Composition, material and care are evidence fields. Appearance cannot confirm them." },
      { title: "Disagreement is a conflict", detail: "Label and supplier disagreeing on a material field is a conflict. On other evidence fields the label is preferred." },
      { title: "No label, no invention", detail: "Without a label image the node logs a warning. Composition must come from the supplier record or the reviewer." },
    ],
    wires: {
      from: "Visual attribute agent",
      to: "Catalogue writer",
    },
    steps: [
      {
        title: "Find the label",
        summary: "Only an asset with role label is eligible for this call.",
        input: "Bundle roles",
        process: "Select the label asset. If it is absent, skip the model and record that composition is unproven.",
        output: "Label image, or an explicit gap",
        guardrail: "The product photos are not re-interpreted as a composition source.",
        log: "[evidence] label asset present · care label",
      },
      {
        title: "Read the print",
        summary: "A vision call transcribes the label, then fills only printed fields.",
        input: "Label image, downscaled to at least 1024 px",
        process: "The same class of vision encoder used by the visual agent reads small print. Historically this job was a CNN plus a sequence decoder (CRNN). The live provider may use a transformer vision tower. Missing fields stay null.",
        output: "ocr_text plus fields such as composition and care",
        log: "[evidence] Label text: 100% cotton · machine wash cold",
        visual: "layers",
      },
      {
        title: "Load the supplier record",
        summary: "The tenant-scoped feed is mapped onto schema keys.",
        input: "Supplier JSON uploaded with the job",
        process: "Rename supplier keys through the adapter map. The record is data for this tenant only.",
        output: "supplier_sku and field values",
        log: "[evidence] Supplier record IL-2041 via tenant-scoped adapter · 8 field(s)",
      },
      {
        title: "Apply precedence",
        summary: "Each field gets exactly one status: confirmed, conflict, review or unknown.",
        input: "Merged visual observations, label fields, supplier values",
        process: "Visual fields: views that disagree, or an image that disagrees with the supplier, become conflicts. Evidence fields: material clashes stay conflicts; otherwise the label wins, then the supplier.",
        output: "Recon rows · N confirmed, conflicts listed",
        guardrail: "A conflict has options and an empty winning value. The writer cannot use it yet.",
        log: "[evidence] 9 confirmed · 1 conflict · 2 for review",
        visual: "rules",
      },
    ],
    algorithm: {
      kind: "vision",
      title: "OCR-style reading is the only learned step. Precedence is a table of rules.",
      lead: "Label reading is a vision problem. Deciding which source wins is not. The conflict rules are written in reconcile.py and do not depend on a model score.",
      points: [
        { h: "Classical OCR networks", p: "A CRNN uses convolutional layers to read character shapes, then a recurrent or CTC head to emit the string. That is the CNN lineage of this task." },
        { h: "This codebase", p: "The call is one JSON request. There is no local CNN, no character classifier and no fine-tune. Demo mode replays the bundled label transcript for known checksums." },
        { h: "Rules after the model", p: "Normalised comparison ignores case and punctuation. Material fields never auto-resolve a clash. Other evidence fields prefer the label over the supplier." },
      ],
    },
  },
  writer: {
    role: "Draft channel-ready copy from confirmed facts, and from nothing else.",
    description:
      "The catalogue writer is the third and last model call. It receives compact JSON facts, never the images. The channel template fixes title length and bullet count. If the model returns an empty title, a deterministic template writer replaces the draft. Demo mode can inject a deliberate hallucination so the next node has something to block.",
    guardrails: [
      { title: "Facts only", detail: "Unconfirmed, conflicting and unknown fields are held back and named in the log." },
      { title: "Banned words are listed in the prompt", detail: "The tenant's prohibited claims are passed in. The model is told never to use them." },
      { title: "No images", detail: "The writer cannot 'see' silk, sustainability or a logo that was not confirmed." },
      { title: "Empty draft falls back to code", detail: "template_writer builds title, bullets, description and tags from the same fact dictionary." },
    ],
    wires: {
      from: "Evidence agent",
      to: "Validation",
    },
    steps: [
      {
        title: "Collect confirmed facts",
        summary: "Only recon rows with status confirmed and a value are copied into the prompt.",
        input: "Recon map",
        process: "Drop conflicts, review rows and unknowns. Log the held-back labels so a reviewer can see the gap.",
        output: "Fact JSON, for example colour, neckline, composition",
        guardrail: "A conflict on fibre never appears in the draft as if it were settled.",
        log: "[writer] Held back until review: sleeve length, lining",
      },
      {
        title: "Write from the fact JSON",
        summary: "A text model, or the template, produces title, bullets, description and tags.",
        input: "Facts, channel limits, prohibited claims, category label",
        process: "Ask for a title within the channel maximum, an exact bullet count, a 40–80 word description and 6–10 lowercase tags. No tool calls and no images.",
        output: "Draft object",
        log: "[writer] Draft: writing from 9 confirmed fact(s) via demo writer",
        visual: "attention",
      },
      {
        title: "Fallback if the draft is empty",
        summary: "A missing title is treated as a failed model answer.",
        input: "Model JSON",
        process: "If title is blank, replace the whole draft with template_writer. That function only interpolates confirmed facts and neutral filler lines.",
        output: "A draft that at least names the category and the confirmed attributes",
        log: "[writer] empty title → template_writer",
      },
      {
        title: "Optional demo hallucination",
        summary: "A job flag prefixes unsupported claims so validation can be demonstrated.",
        input: "Clean draft",
        process: "When simulate_hallucination is on, prefix the title with “Premium Sustainable” and append silk, eco-friendly and handmade lines. This is a test switch, not the model misbehaving on its own.",
        output: "Draft that validation is expected to repair",
        guardrail: "The injection is logged as a warning before validation sees it.",
        log: '[writer] Simulated hallucination injected: "premium", "sustainable", "silk"',
        visual: "rules",
      },
    ],
    algorithm: {
      kind: "language",
      title: "A language model, not a CNN.",
      lead: "Copy is a sequence of words. The live writer is a transformer: attention mixes the fact tokens and the instruction tokens. Convolution is the wrong family here because there is no image on this call.",
      points: [
        { h: "Attention, briefly", p: "Each token builds a weighted view of the other tokens. The model can copy “blue” from the facts into the title. It is also capable of adding words that were not in the facts, which is why validation exists." },
        { h: "What is not happening", p: "There is no convolutional layer, no image encoder and no retrieval over the photo. The prompt carries JSON only." },
        { h: "The code path", p: "Demo mode and the empty-title fallback call template_writer, which is string assembly. It cannot mention a material that is absent from the facts." },
      ],
    },
  },
  validation: {
    role: "Reject copy the facts do not support, and repair it at most twice.",
    description:
      "Validation is deterministic code, not a model. It takes the Catalogue Writer draft and scores it against confirmed Image text (Visual agent) and Label text (Evidence agent), plus the banned-claim list and channel limits. Title length, bullet count, prohibited claims, material words without label evidence, and controlled vocabulary are hard checks. Missing required fields are soft and wait for the reviewer. After this node the graph always pauses for a person.",
    guardrails: [
      { title: "Two repairs, then stop", detail: "MAX_REPAIRS is 2. Remaining errors go to the reviewer with the draft." },
      { title: "Claims are whole words", detail: "Prohibited claims and material words are matched on word boundaries, so a banned word cannot hide inside another token." },
      { title: "Material must be evidenced", detail: "A material word in the copy must also appear in confirmed Label text (or supplier material facts). Cotton passes when the label says 100% Cotton; silk fails when neither Image text nor Label text confirmed it." },
      { title: "Repair cannot invent facts", detail: "Scrubbing deletes offending words and tops up bullets from the template writer, which only knows confirmed Image text and Label text." },
    ],
    wires: {
      from: "Catalogue writer",
      to: "Human review",
    },
    steps: [
      {
        title: "Receive the writer draft",
        summary: "Previous output becomes this node’s input, next to both fact lists.",
        input: "Writer draft + Image text + Label text + banned claims + channel limits",
        process: "Join title, bullets, description and tags into one text blob. Keep Image text and Label text as the only evidence dictionary. No photograph is opened.",
        output: "Draft ready to score",
        log: "[validation] Scoring draft against 10 confirmed fact(s) · image + label",
        visual: "rules",
      },
      {
        title: "Score the draft",
        summary: "Six checks run on the joined listing against Image text and Label text.",
        input: "Draft, facts, claim list, channel limits",
        process: "Title length against the channel maximum. Bullet count must match exactly. Scan for prohibited claims. Material words must appear in Label text. Reject values outside the vocabulary. List required fields still empty as a soft check.",
        output: "checks, hard errors, hit list",
        log: "[validation] Prohibited claims found: premium, sustainable · unsupported material: silk",
        visual: "rules",
      },
      {
        title: "Repair attempt 1",
        summary: "Offending phrases are removed and bullets are refilled from Image text and Label text.",
        input: "Failing draft",
        process: "Strip each hit from the title, drop bullets and sentences that still contain a hit, trim the title to the maximum, then fill bullets from the template up to the channel count using confirmed facts only.",
        output: "Revised draft · attempt 1 of 2",
        guardrail: "The repair log records what was fixed. It does not call the model again.",
        log: "[validation] Attempt 1/2: prohibited claims + silk → schema repair",
      },
      {
        title: "Hand off to the pause",
        summary: "Pass after repair, then the workflow waits for a person.",
        input: "Final validation report",
        process: "If hard errors remain after two repairs, the node is marked stopped and the draft still goes to review. Soft gaps such as missing primary colour stay open for the reviewer. Export stays closed.",
        output: "Persisted state · status awaiting review",
        guardrail: "Validation cannot approve or export.",
        log: "[review] Workflow paused for human review (state persisted)",
        visual: "rules",
      },
    ],
    algorithm: {
      kind: "rules",
      title: "Regular expressions and counters. No learning.",
      lead: "A claim either matches a banned word or it does not. Material either sits in Label text or it does not. A neural classifier would turn that into a probability and make the audit harder to explain, so this node stays symbolic.",
      points: [
        { h: "What is the base", p: "The writer draft is judged against confirmed Image text and Label text, the tenant banned-claim list, and marketplace channel limits." },
        { h: "Bounded repair", p: "The loop stops at two iterations even if errors remain. That cap is the guardrail against an agent rewriting forever." },
        { h: "Why not a CNN or an LLM judge", p: "The writer may already be a language model. Letting a second model grade the first would not create evidence. Image text and Label text are the evidence." },
      ],
    },
  },
  review: {
    role: "The person who resolves conflicts, fills required gaps and approves the record.",
    description:
      "Human review is a real interrupt. LangGraph compiles the workflow with interrupt_before review, so the job stops in awaiting_review with its state persisted. Resume sends the reviewer's values and the expected version. The node applies those decisions, writes an audit line per change, and only then may the graph finalize.",
    guardrails: [
      { title: "The graph cannot skip this node", detail: "There is no auto-approve edge. Finalize is unreachable until review returns." },
      { title: "Conflicts need a value", detail: "An unresolved conflict is an error. Required fields must be non-empty." },
      { title: "Version check", detail: "The review request carries expected_version so a stale editor cannot overwrite a newer decision." },
      { title: "Original observations stay", detail: "Reviewer values are applied onto a copy. The observation record of what the images said remains in the job." },
    ],
    wires: {
      from: "Validation (paused)",
      to: "Finalize + export",
    },
    steps: [
      {
        title: "Pause",
        summary: "The worker persists state and returns the job to the browser.",
        input: "Draft, recon rows, quality, usage",
        process: "interrupt_before review stops the graph. The API shows awaiting_review, the conflicts, and the fields still open.",
        output: "Job waiting on a reviewer",
        guardrail: "Nothing is exported while the status is awaiting_review.",
        log: "[review] Workflow paused for human review (state persisted)",
        visual: "rules",
      },
      {
        title: "Edit with the evidence in view",
        summary: "The reviewer sees image, label and supplier options side by side.",
        input: "Conflict options, for example image navy vs supplier black",
        process: "The UI binds each field to the recon row. The reviewer picks or types a value. They do not retype the whole catalogue by default.",
        output: "A values map",
        log: "reviewer: sleeve length long → three-quarter (conflict)",
      },
      {
        title: "Apply the decision",
        summary: "The server checks completeness, then records every change.",
        input: "values plus expected_version",
        process: "apply_review rejects empty conflicts and empty required fields. Each change becomes an audit row: field, previous value, new value, reason. The reviewer is added as a source.",
        output: "final recon · all decided fields confirmed",
        guardrail: "A failed check does not approve the product.",
        log: "[review] Approved with 2 reviewer decision(s)",
      },
      {
        title: "Issue the approval",
        summary: "An approval id is the capability required later by export.",
        input: "Accepted decision",
        process: "Store approval_id, reviewer and decided_at on the final state. Resume the graph at finalize.",
        output: "Approved product version",
        log: "audit: reviewer approved apr_…",
        visual: "rules",
      },
    ],
    algorithm: {
      kind: "rules",
      title: "A human checkpoint. No model and no CNN.",
      lead: "This node exists so a learned system cannot close its own disputes. Conflicts, missing required fields and category doubts stop here.",
      points: [
        { h: "Interrupt", p: "The compiled graph uses an in-memory checkpointer and interrupt_before review. Job state is also stored, so a restart can resume from the database." },
        { h: "What the person is for", p: "Choose between disagreeing views, confirm a supplier-only value, and accept responsibility for the approval id." },
        { h: "What a model must not do", p: "There is no second LLM vote and no learned ranker over the conflict options." },
      ],
    },
  },
  finalize: {
    role: "Regenerate the listing from the approved facts, validate it again, and export once.",
    description:
      "Finalize runs only after approval. It rebuilds facts from confirmed Image text, Label text, and reviewer decisions, calls the writer again (text only, no photograph), runs the same two-attempt validator, and stores the final copy on the product. Export is a separate request. It requires the current approval id and an idempotency key, so a retry returns the original receipt instead of publishing twice.",
    guardrails: [
      { title: "Approved facts only", detail: "The second draft is built from Image text + Label text + reviewer values, not from the pre-review draft." },
      { title: "Validate again", detail: "The same claim, material, length and bullet checks run on the final copy. Material words still need Label text evidence." },
      { title: "Approval id required", detail: "Export refuses a product that is not approved, or a mismatched approval id." },
      { title: "One publication per key", detail: "The export receipt's idempotency key is unique. A repeated request returns the existing receipt." },
    ],
    wires: {
      from: "Human review",
      to: "Export outbox",
      halt: "Final validation errors keep the copy failed; export stays closed",
    },
    steps: [
      {
        title: "Rebuild facts",
        summary: "Confirmed values now include Image text, Label text, and the reviewer's decisions.",
        input: "final recon",
        process: "confirmed_facts keeps rows that are confirmed and non-empty. Colour and other held fields enter only if the reviewer supplied a value.",
        output: "Final fact JSON · image + label + reviewer",
        log: "[finalize] facts rebuilt after approval · image + label + reviewer",
      },
      {
        title: "Write the final copy",
        summary: "The writer runs again. It still cannot see the photographs.",
        input: "Final facts, channel template, claim list",
        process: "Same writer path as the draft: live model or template, empty title replaced by template_writer. The hallucination switch is not re-applied here.",
        output: "Final title, bullets, description, tags",
        log: "[writer] Final: writing from approved image and label fact(s)",
        visual: "attention",
      },
      {
        title: "Validate the final copy",
        summary: "The bounded repair loop runs once more against Label text evidence.",
        input: "Final draft",
        process: "validate_with_repair. Up to two mechanical repairs. Hard errors mark the node failed.",
        output: "Stored content plus validation report",
        guardrail: "A failed final copy is not an exportable record.",
        log: "[finalize] Final copy regenerated from confirmed facts and re-validated",
        visual: "rules",
      },
      {
        title: "Export through the outbox",
        summary: "A separate call publishes, and only once per idempotency key.",
        input: "approval_id and Idempotency-Key",
        process: "Reject if the product is not approved. If the key already has a receipt, return it. Otherwise write the receipt and the audit row in one transaction.",
        output: "Export receipt · remote listing id",
        guardrail: "This is the only path that publishes.",
        log: "audit: export worker exported listing (key …)",
      },
    ],
    algorithm: {
      kind: "language",
      title: "The last model call is still just the writer. Publishing is a transaction.",
      lead: "Finalize may call the language model once more so the copy matches the approved facts. The export guard is a unique key in the database, not a classifier.",
      points: [
        { h: "Why rewrite", p: "The first draft was missing anything the reviewer later confirmed. Regenerating avoids pasting reviewer fields into a stale paragraph by hand." },
        { h: "CNN", p: "None. There is no image on this path." },
        { h: "Idempotency", p: "The receipt table has a unique idempotency key. A client retry cannot create a second listing." },
      ],
    },
  },
};
