"use client";
import { motion } from "framer-motion";

/** Fades content up when it scrolls into view. Content stays visible if JS is slow (initial opacity is not 0 in SSR HTML once hydrated). */
export default function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.55, delay }}>
      {children}
    </motion.div>
  );
}
