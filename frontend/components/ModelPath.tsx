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
  { id: "pixels", short: "Pixels", title: "Read the label photograph", body: "Evidence sends the label image only. The grid is an 8×8 sample of that file. Click a square to keep its red, green, and blue." },
  { id: "normalize", short: "Normalize", title: "Rescale each channel", body: "The same rescale as the visual call. The printed marks are still pixels at this step." },
  { id: "patch", short: "Patch", title: "Four neighbouring pixels", body: "Small print sits inside a 2×2 sample of the label. The four pixels stay separate until the multiply." },
  { id: "matrix", short: "Matrix", title: "Multiply the 12 numbers", body: "Mean red, mean green, mean blue, and brightness are the four sums. Division by 4 and by 12 is the whole matrix on this page." },
  { id: "token", short: "Token", title: "The four sums stay numbers", body: "The label patch is four numbers. Letters on the label are not read by this sum." },
  { id: "score", short: "Print", title: "Dark pixels are where print can sit", body: "Luma is 0.299 red + 0.587 green + 0.114 blue. Ink is darker than the label ground. The agent does not return paper or ink. It returns the transcribed text." },
  { id: "letters", short: "Fields", title: "The reply is the printed text", body: "The prompt asks for ocr_text and the evidence fields. A missing field stays null. The garment photograph is not this call. With no label image, the model is not called." },
];

const TEXT: Stage[] = [
  { id: "facts", short: "Facts", title: "Confirmed facts, already text", body: "No photograph is attached, so there is no pixel grid. Each confirmed value is a word the writer is allowed to use." },
  { id: "ids", short: "Ids", title: "Add the character codes", body: "A word id on this page is the sum of its character codes. You can add the same codes and reach the same id." },
  { id: "vectors", short: "Vectors", title: "Three numbers from that word", body: "Length ÷ 10, vowels ÷ letters, and the id ÷ 1000. Those three numbers are the vector." },
  { id: "multiply", short: "Multiply", title: "Multiply by the title vector", body: "The title vector is 0.4, 0.3, 0.8. Each fact vector is multiplied by it, one pair at a time, then added." },
  { id: "choose", short: "Choose", title: "The highest score wins", body: "The largest sum is the confirmed word this page would place first. Words that were not confirmed are not in the list." },
  { id: "letters", short: "Letters", title: "The id is spelled into the title", body: "The character-code sum is the id. The channel template supplies the rest of the JSON. Finalize repeats this call after a person approves." },
];

export type ModelAgent = "visual" | "evidence" | "writer" | "finalize";

export default function ModelPath({
  agent, model, demo, fromAgent, toAgent, imageSrc, imageAlt, calls, tokens, how,   facts, fieldLabel, sampleFacts, printed, ocrText,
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
  facts: { label: string; value: string }[];
  fieldLabel: string;
  sampleFacts?: boolean;
  printed?: { label: string; value: string }[];
  ocrText?: string;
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
      <p className="mt-1 text-sm text-ink2">{toAgent} calls {model}. {how}. {agent === "evidence" && !imageSrc ? "No label is attached, so this call is skipped. The grid is a sample label you can click." : demo ? "The provider is demo, so the gateway does not send the request. The numbers below are measured from this call’s own input." : "The numbers below are measured from this call’s own input."}</p>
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
                <MeasuredWriter stage={stage.id} facts={facts} again={agent === "finalize"} sample={sampleFacts} />
          )}
        </div>
        {(agent !== "evidence" || imageSrc) && <p className="mt-3 text-sm text-ink2">{stage.body}</p>}
      </div>
      <p className="mt-2 text-[11px] text-ink3">{ran} {demo ? "Demo accounting, request not sent." : ""}</p>
    </section>
  );
}
