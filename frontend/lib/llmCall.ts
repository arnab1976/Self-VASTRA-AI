export type LlmInfo = { provider: string; model: string; namedModel: string };

export function modelName(llm: LlmInfo) {
  if (llm.namedModel) return llm.namedModel;
  return llm.model === "demo-agent" ? "gemini-2.5-flash-lite" : llm.model;
}

export function providerRoute(provider: string) {
  if (provider === "gemini") return "Gemini generateContent";
  if (provider === "openrouter") return "OpenRouter chat";
  if (provider === "openai_compatible") return "OpenAI-compatible chat";
  return "Gemini generateContent";
}

/** Agents that call the configured model, and the agents that never do. */
export const LLM_TASKS: { id: string; label: string; how: string }[] = [
  { id: "visual", label: "Visual attribute agent", how: "vision, one request per product view" },
  { id: "evidence", label: "Evidence agent", how: "vision, the label image only" },
  { id: "writer", label: "Catalogue writer", how: "text only, no image" },
  { id: "finalize", label: "Finalize", how: "text only, the writer runs again" },
];

export const NO_LLM_TASKS = ["Intake", "Image quality", "Validation", "Human review"];

/** Which model this agent page calls when the live provider is on. */
export function callOnPage(nodeId: string, llm: LlmInfo) {
  const name = modelName(llm);
  const route = llm.provider === "demo" ? providerRoute("gemini") : providerRoute(llm.provider);
  const held = llm.provider === "demo" ? " The provider is demo, so the gateway answers in code and does not send this request." : "";
  if (nodeId === "visual") return `This page calls ${name} through ${route}. One vision request per product view, with the image.${held}`;
  if (nodeId === "evidence") return `This page calls ${name} through ${route}. One vision request, and only the label image.${held}`;
  if (nodeId === "writer") return `This page calls ${name} through ${route}. Text only. No image is sent.${held}`;
  if (nodeId === "finalize") return `This page calls ${name} through ${route}. Text only. The writer runs again on the approved facts.${held}`;
  return "No LLM is called on this page.";
}
