import type { Metadata } from "next";
import { NotBuiltYet } from "@/components/ui/not-built-yet";

export const metadata: Metadata = { title: "Create account" };

export default function Page() {
  return (
    <NotBuiltYet
      title="Create account"
      description="Authentication is part of the backend foundation."
      phase="Phase 2"
    />
  );
}
