import type { Metadata } from "next";
import { NotBuiltYet } from "@/components/ui/not-built-yet";

export const metadata: Metadata = { title: "Marketplace" };

export default function Page() {
  return (
    <NotBuiltYet
      title="Marketplace"
      description="Order physical prints of published models, with creator permissions respected."
      phase="Phase 7"
    />
  );
}
