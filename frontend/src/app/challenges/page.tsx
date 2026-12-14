import type { Metadata } from "next";
import { NotBuiltYet } from "@/components/ui/not-built-yet";

export const metadata: Metadata = { title: "Challenges" };

export default function Page() {
  return (
    <NotBuiltYet
      title="Challenges"
      description="Community design competitions with voting."
      phase="Phase 8"
    />
  );
}
