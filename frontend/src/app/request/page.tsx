import type { Metadata } from "next";
import { NotBuiltYet } from "@/components/ui/not-built-yet";

export const metadata: Metadata = { title: "Request a Creation" };

export default function Page() {
  return (
    <NotBuiltYet
      title="Request a Creation"
      description="Describe what you want made. Our team designs it, sends a preview and a quotation, then prints it."
      phase="Phase 6"
    />
  );
}
