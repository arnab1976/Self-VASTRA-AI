"use client";

import { useState } from "react";
import { Clapperboard, ListChecks } from "lucide-react";
import ExtractDiagram from "@/components/ExtractDiagram";

const STEPS: { title: string; body: string; tools: string }[] = [
  {
    title: "The table is the schema",
    body: "Each row is a field this picture is allowed to fill. A row marked image may be read from the photo. A row marked label or supplier only is never guessed from the product photo. The live model is given this list and cannot add fields.",
    tools: "Category schema · visual prompt vastra-prompts@1.0",
  },
  {
    title: "Prepare the file",
    body: "Intake checks the file signature. Only PNG, JPEG, and WebP continue. Pillow decodes the pixels, drops EXIF, and keeps a SHA-256 of the original bytes. The live model never sees the original file.",
    tools: "FastAPI · Pillow · magic bytes · SHA-256",
  },
  {
    title: "Measure the pixels",
    body: "Image quality still runs in code, before the model. The copy is at most 512 px. One fixed Laplacian kernel scores blur. k-means, with k = 3, names dominant colours in CIELAB. Those numbers are the image-quality verdict. With a live model they do not fill the attribute table.",
    tools: "NumPy · one fixed Laplacian convolution · k-means · CIELAB",
  },
  {
    title: "Send one view to the live model",
    body: "The gateway turns each product view into a JPEG no larger than 768 px and sends that image with the prompt. One request per view. The provider encodes the pixels and a language head returns JSON: one allowed value, or empty, plus a short evidence phrase. Fabric, brand, size, and certifications are refused even if the model offers them.",
    tools: "Model gateway · httpx · Gemini generateContent, or OpenAI-compatible chat (OpenRouter, Ollama, vLLM) · temperature 0.1 · JSON reply",
  },
  {
    title: "Normalise the JSON",
    body: "Values are lower-cased and trimmed. Empty, null, and unknown are dropped. Evidence is kept to 160 characters. If the model says the product is a different category, the field stays and a reviewer warning is raised.",
    tools: "visual() in the agent graph · closed vocabulary from the schema",
  },
  {
    title: "Agree across views",
    body: "Front, back, and detail are compared field by field. One agreed value is kept. Two different values leave the field empty and send it to a reviewer. A close-up is skipped for primary colour when a full view exists.",
    tools: "reconcile.py · merge_views",
  },
  {
    title: "Read the label with a second live call",
    body: "Material, care, purity, hallmark, and the other evidence rows stay empty until a label photo or the supplier record states them. The evidence agent sends only the label image, at up to 1024 px, to the same vision model. Precedence rules then choose among the photo, the printed label, and the supplier. A conflict waits for a person.",
    tools: "Model gateway on the label image · supplier adapter · reconcile.py",
  },
];

export default function ExtractSteps({
  visual,
  evidence,
  image,
  imageAlt,
  examples,
}: {
  visual: string[];
  evidence: string[];
  image: string;
  imageAlt: string;
  examples: string[];
}) {
  const [open, setOpen] = useState(false);
  const [diagram, setDiagram] = useState(false);
  return (
    <>
      <div className="flex flex-wrap justify-end gap-2 sm:col-start-3 sm:row-start-1 sm:flex-col sm:items-stretch">
        <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <ListChecks size={16} /> How values are extracted
        </button>
        <button type="button" className="btn" aria-expanded={diagram} onClick={() => setDiagram((v) => !v)}>
          <Clapperboard size={16} /> Watch extraction
        </button>
      </div>
      {diagram && <ExtractDiagram src={image} alt={imageAlt} visual={visual} evidence={evidence} examples={examples} />}
      {open && (
        <div className="rounded-xl border border-line bg-surface p-3 sm:col-span-3">
          <p className="text-sm font-semibold text-ink">Step by step, with a live model</p>
          <p className="mt-1 text-xs text-ink3">
            Image fields: {visual.length ? visual.join(", ") : "none"}. Evidence fields: {evidence.length ? evidence.join(", ") : "none"}.
          </p>
          <ol className="mt-3 grid gap-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[1.5rem_1fr] gap-2 text-sm">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-accentSoft font-mono text-xs text-accent">{i + 1}</span>
                <div>
                  <b>{step.title}</b>
                  <p className="mt-0.5 text-ink2">{step.body}</p>
                  <p className="mt-1 text-xs text-ink3">Tools. {step.tools}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-3 rounded-lg bg-bg px-3 py-2 text-sm text-ink2">
            <b className="text-ink">Where a CNN fits.</b> This application does not train or run a convolutional network. The Laplacian in step 3 is one fixed blur filter, not a learned stack. Inside Gemini or Llama Vision the encoder is usually a Vision Transformer on image patches, sometimes after a small convolutional stem: a few learned filters for edges and texture, then attention. Those weights stay at the provider. Older label readers used a CNN plus a sequence decoder (CRNN). The live label call here uses the same vision-language model, not that CRNN.
          </div>
        </div>
      )}
    </>
  );
}
