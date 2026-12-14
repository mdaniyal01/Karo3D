import type { Metadata } from "next";
import { NotBuiltYet } from "@/components/ui/not-built-yet";

export const metadata: Metadata = { title: "Explore" };

export default function Page() {
  return (
    <NotBuiltYet
      title="Explore"
      description="The community feed with interactive 3D previews, likes, comments and follows."
      phase="Phase 5"
    />
  );
}
