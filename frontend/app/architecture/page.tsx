import type { Metadata } from "next";
import SolutionArchitecture from "@/components/SolutionArchitecture";

export const metadata: Metadata = {
  title: "Solution Architecture · VASTRA AI",
  description: "Comprehensive solution architecture of the VASTRA AI fashion catalogue intelligence system.",
};

export default function ArchitecturePage() {
  return (
    <main>
      <SolutionArchitecture />
    </main>
  );
}
