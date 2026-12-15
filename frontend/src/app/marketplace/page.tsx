import type { Metadata } from "next";
import { ModelGrid } from "@/components/models/model-grid";
import { PageShell } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Marketplace" };

export default function MarketplacePage() {
  return (
    <PageShell title="Marketplace" description="Models whose creators allow physical printing. Pick one, choose material and colour, and we send a quotation.">
      <ModelGrid query="printable=1&sort=popular" empty={<>No creator has opened a public model for printing yet. When they do, it appears here.</>} />
    </PageShell>
  );
}
