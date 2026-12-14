import type { Metadata } from "next";
import { NotBuiltYet } from "@/components/ui/not-built-yet";

export const metadata: Metadata = { title: "My Studio" };

export default function Page() {
  return (
    <NotBuiltYet
      title="My Studio"
      description="Your designs, uploads, drafts, orders and requests in one place."
      phase="Phase 2"
    />
  );
}
