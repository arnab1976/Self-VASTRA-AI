"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState } from "react";
import { MeasuredVision, MeasuredWriter } from "@/components/MeasuredCall";

type Stage = { id: string; short: string; title: string; body: string };

const VISUAL: Stage[] = [
  { id: "pixels", short: "Pixels", title: "Read the RGB numbers of this photograph", body: "The 8×8 grid is one sample from each region of the file on this call. Click a square. Red, green, and blue stay with that square." },
  { id: "normalize", short: "Normalize", title: "Rescale each channel", body: "Each channel is divided by 255, then shifted by a fixed mean and spread. The colour on screen is unchanged. The three results are the numbers the next step groups." },
  { id: "patch", short: "Patch", title: "Four neighbouring pixels", body: "The sample is cut into 2×2 squares. The pixel you clicked stays with its three neighbours. Four pixels, three normalized numbers each." },
  { id: "matrix", short: "Matrix", title: "Multiply the 12 numbers", body: "Mean red, mean green, and mean blue each add one channel from the four pixels and divide by 4. Brightness adds all 12 and divides by 12." },
  { id: "token", short: "Token", title: "The four sums stay numbers", body: "The patch is now four numbers. A word has not been chosen. Cosine compares this patch with the other fifteen." },
  { id: "score", short: "Score", title: "Colour shares pick an id", body: "h is the count of each measured colour divided by 64. Each word is a vector and an id. The score is h multiplied by that vector. Silk is listed so an unsupported word can lose." },
  { id: "letters", short: "Letters", title: "The winning id is spelled", body: "The tokenizer turns the winning id into letters. The field name comes from the instruction, not from the pixels." },
];

const EVIDENCE: Stage[] = [
  { id: "pixels", short: "Bundle", title: "The bundle has two photographs. Only the label enters this call", body: "The tenant uploaded the garment and the wash-care label together. The visual agent already used the garment. This call sends the label image only." },
  { id: "normalize", short: "Pixels", title: "Sample the label into 64 squares", body: "The 8×8 grid is the label file. Click a square. Red, green, and blue stay with that square of print or paper." },
  { id: "patch", short: "Normalize", title: "Rescale the label channels", body: "Each channel is divided by 255, then shifted by a fixed mean and spread. The letters on the tag are still numbers." },
  { id: "matrix", short: "Patch", title: "A 2×2 of the printed mark", body: "Four neighbouring pixels on the label stay together. Small print sits inside one of these patches." },
  { id: "token", short: "Token", title: "Four sums, still not words", body: "Mean red, mean green, mean blue, and brightness stay numbers. The word Size or Cotton has not been chosen yet." },
  { id: "score", short: "Print", title: "Dark luma is where ink can sit", body: "Luma under 140 can be print. The agent does not return paper or ink. It returns the transcribed text from the whole label." },
  { id: "letters", short: "Reply", title: "The evidence reply is ocr_text plus the printed fields", body: "Material, care, origin, and size come from this label only. Reconcile then compares them with the supplier sheet in code, without a second model call." },
];

const TEXT: Stage[] = [
  { id: "facts", short: "Sources", title: "Image text and label text, both confirmed", body: "No photograph is attached. The writer receives confirmed facts only: visual fields from the garment, and evidence fields from the wash-care label." },
  { id: "ids", short: "Ids", title: "Add the character codes", body: "A word id on this page is the sum of its character codes. Image words and label words use the same step." },
  { id: "vectors", short: "Vectors", title: "Three numbers from that word", body: "Length ÷ 10, vowels ÷ letters, and the id ÷ 1000. Those three numbers are the vector." },
  { id: "multiply", short: "Multiply", title: "Multiply by the title vector", body: "The title vector is 0.4, 0.3, 0.8. Each fact vector is multiplied by it, one pair at a time, then added." },
  { id: "choose", short: "Choose", title: "The highest score wins", body: "The largest sum is the confirmed word this page would place first. Words that were not confirmed stay out." },
  { id: "letters", short: "Listing", title: "The listing is the writer reply", body: "Title, bullets, description and tags are built from both image facts and label facts. Finalize repeats this text call after a person approves." },
];

export type ModelAgent = "visual" | "evidence" | "writer" | "finalize";

export default function ModelPath({
  agent, model, demo, fromAgent, toAgent, imageSrc, imageAlt, calls, tokens, how, facts, fieldLabel, sampleFacts, printed, ocrText, draft,
}: {
  agent: ModelAgent;
  model: string;
  demo: boolean;
  fromAgent: string;
  toAgent: string;
  imageSrc?: string;
  imageAlt: string;
  calls: number;
  tokens: number;
  how: string;
  facts: { label: string; value: string; source?: "image" | "label" }[];
  fieldLabel: string;
  sampleFacts?: boolean;
  printed?: { label: string; value: string }[];
  ocrText?: string;
  draft?: { title?: string; bullets?: string[]; description?: string; tags?: string[] } | null;
}) {
  const reduced = useReducedMotion();
  const stages = agent === "visual" ? VISUAL : agent === "evidence" ? EVIDENCE : TEXT;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const place = index >= 0 && index < stages.length ? index : 0;
  if (place !== index) {
    setIndex(place);
    setPlaying(false);
  }
  const stage = stages[place];

  useEffect(() => {
    setIndex(0);
    setPlaying(false);
  }, [agent, toAgent, imageSrc]);

  useEffect(() => {
    if (!playing || reduced || place >= stages.length - 1) return;
    const timer = setTimeout(() => setIndex((current) => Math.min(current + 1, stages.length - 1)), 5200);
    return () => clearTimeout(timer);
  }, [playing, place, stages.length, reduced]);

  useEffect(() => {
    if (!playing || place < stages.length - 1) return;
    const timer = setTimeout(() => setPlaying(false), 5200);
    return () => clearTimeout(timer);
  }, [playing, place, stages.length]);

  const jump = (next: number) => {
    setPlaying(false);
    setIndex(next);
  };
  const step = (delta: number) => {
    setPlaying(false);
    setIndex((current) => Math.min(stages.length - 1, Math.max(0, current + delta)));
  };

  const ran = calls > 0
    ? `${calls} call${calls === 1 ? "" : "s"} on this run, ${tokens.toLocaleString("en-US")} tokens.`
    : "This agent has not called the model on this run yet.";

  return (
    <section className="card" aria-label={`How ${model} acts between ${fromAgent} and ${toAgent}`}>
      <div className="eyebrow">Between {fromAgent} and {toAgent}</div>
      <h3 className="mt-1 text-lg font-bold">How {model} acts on this call</h3>
      <p className="mt-1 text-sm text-ink2">
        {toAgent} calls {model}. {how}.{" "}
        {agent === "evidence"
          ? (imageSrc
            ? "The garment photograph stays out of this request. Play walks the label into the printed reply."
            : "No label is attached, so this call is skipped. The grid is a sample label you can click.")
          : agent === "writer" || agent === "finalize"
            ? "No photograph is sent. Play walks the confirmed image facts and the confirmed label facts into the listing."
            : demo
              ? "The provider is demo, so the gateway does not send the request. The numbers below are measured from this call’s own input."
              : "The numbers below are measured from this call’s own input."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => step(-1)} disabled={place === 0}><SkipBack size={16} /> Previous</button>
        <button type="button" className="btn" aria-pressed={playing} onClick={() => {
          if (!playing && place >= stages.length - 1) {
            setIndex(0);
            setPlaying(true);
            return;
          }
          setPlaying((on) => !on);
        }}>{playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause" : place >= stages.length - 1 ? "Play again" : "Play"}</button>
        <button type="button" className="btn" onClick={() => step(1)} disabled={place >= stages.length - 1}>Next <SkipForward size={16} /></button>
        <button type="button" className="btn" onClick={() => { setIndex(0); setPlaying(false); }}><RotateCcw size={16} /> Replay</button>
      </div>
      <ol className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
        {stages.map((item, i) => {
          const on = i === place;
          return (
            <li key={item.id}>
              <button type="button" aria-current={on ? "step" : undefined} onClick={() => jump(i)} className={`flex w-full flex-col items-start gap-1 rounded-lg border px-1.5 py-1.5 text-left ${on ? "border-accent bg-accentSoft" : "border-line bg-surface"}`}>
                <span className={`grid h-5 w-5 place-items-center rounded-full font-mono text-[10px] ${i <= place ? "bg-accent text-accentInk" : "bg-surface2 text-ink3"}`}>{i + 1}</span>
                <span className="block w-full truncate text-[11px] font-semibold">{item.short}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface2" aria-hidden>
        <motion.div className="h-full bg-accent" animate={{ width: `${((place + 1) / stages.length) * 100}%` }} />
      </div>
      <div className="mt-3 rounded-xl border border-line bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold">{stage.title}</h4>
          <span className="chip">Step {place + 1} of {stages.length}</span>
        </div>
        <div className="mt-3">
          {agent === "visual" || agent === "evidence" ? (
                <MeasuredVision stage={stage.id} agent={agent} imageSrc={imageSrc} imageAlt={imageAlt} fieldLabel={fieldLabel} printed={printed} ocrText={ocrText} />
          ) : (
                <MeasuredWriter stage={stage.id} facts={facts} again={agent === "finalize"} sample={sampleFacts} draft={draft} />
          )}
        </div>
        {(agent !== "evidence" || imageSrc) && <p className="mt-3 text-sm text-ink2">{stage.body}</p>}
      </div>
      <p className="mt-2 text-[11px] text-ink3">{ran} {demo ? "Demo accounting, request not sent." : ""}</p>
    </section>
  );
}
