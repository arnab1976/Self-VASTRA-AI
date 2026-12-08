import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AgentStudio from "@/components/agents/AgentStudio";
import { NODES } from "@/lib/agents";
import { AGENT_DETAIL } from "@/lib/agentDetail";

export function generateStaticParams() {
  return NODES.map((n) => ({ id: n.id }));
}

export function generateMetadata({ params }: { params: { id: string } }): Metadata {
  const node = NODES.find((n) => n.id === params.id);
  return {
    title: node ? `${node.name} · Agent Run · VASTRA AI` : "Agent Run",
    description: node ? AGENT_DETAIL[node.id]?.role : undefined,
  };
}

export default function AgentPage({ params }: { params: { id: string } }) {
  const node = NODES.find((n) => n.id === params.id);
  const detail = AGENT_DETAIL[params.id];
  if (!node || !detail) notFound();
  return <AgentStudio node={node} detail={detail} />;
}
