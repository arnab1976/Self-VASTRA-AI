export type NodeType = "det" | "llm" | "human";
export type AgentNode = { id: string; name: string; short: string; type: NodeType; tools: string; stack: string; perm: string; desc: string };

// Mirrors backend/app/agents/graph.py NODE_ORDER
export const NODES: AgentNode[] = [
  { id: "intake", name: "Intake node", short: "Intake", type: "det", tools: "File signature, SHA-256, size limits", stack: "FastAPI · Pillow · SHA-256 · magic bytes", perm: "Quarantine only", desc: "Validates files and required views." },
  { id: "quality", name: "Image quality node", short: "Image quality", type: "det", tools: "Pixel metrics, Laplacian blur", stack: "NumPy · fixed Laplacian convolution · k-means · CIELAB", perm: "Read-only images", desc: "Checks resolution, aspect, blur, background, coverage." },
  { id: "visual", name: "Visual attribute agent", short: "Visual agent", type: "llm", tools: "Vision LLM, one image per call", stack: "Model gateway · vision encoder · JSON schema · demo colour clusters", perm: "Read-only images", desc: "Extracts visible attributes with evidence." },
  { id: "evidence", name: "Evidence agent", short: "Evidence agent", type: "llm", tools: "Label OCR, supplier adapter", stack: "Vision read of the label · reconcile.py precedence rules", perm: "Tenant-scoped read", desc: "Reads labels, reconciles supplier data, flags conflicts." },
  { id: "writer", name: "Catalogue writer agent", short: "Writer agent", type: "llm", tools: "Text LLM, channel template", stack: "Text model · confirmed-fact JSON · template writer fallback", perm: "No write, no publish", desc: "Writes copy from confirmed facts only." },
  { id: "validation", name: "Validation node", short: "Validation", type: "det", tools: "Schema, vocabulary, claim rules", stack: "Word-boundary checks · vocabulary · at most 2 repairs", perm: "Read-only", desc: "Blocks unsupported claims, repairs at most twice." },
  { id: "review", name: "Human review", short: "Human review", type: "human", tools: "Evidence editor", stack: "LangGraph interrupt · persisted state · audit log", perm: "Reviewer role", desc: "Resolves conflicts and approves." },
  { id: "finalize", name: "Finalize + export", short: "Finalize", type: "det", tools: "Outbox, idempotency key", stack: "Writer rerun · validation · unique export receipt", perm: "Only path to publish", desc: "Regenerates final copy; exports approved records once." },
];

export const STEPS = [
  { n: 1, title: "Configure", sub: "Schema & channel" },
  { n: 2, title: "Upload", sub: "Images & supplier feed" },
  { n: 3, title: "Agents run", sub: "One at a time" },
  { n: 4, title: "Image quality", sub: "Pixel checks" },
  { n: 5, title: "Attributes & evidence", sub: "Vision + label" },
  { n: 6, title: "Draft & validation", sub: "Claim checks" },
  { n: 7, title: "Review & export", sub: "Approve, publish" },
];
