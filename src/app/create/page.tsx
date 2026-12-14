import type { Metadata } from "next";
import { NotBuiltYet } from "@/components/ui/not-built-yet";

export const metadata: Metadata = { title: "Create" };

export default function Page() {
  return (
    <NotBuiltYet
      title="Create"
      description="The browser-based 3D studio and the model upload flow."
      phase="Phase 3 and 4"
    />
  );
}
