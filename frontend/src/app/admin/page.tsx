"use client";

import Link from "next/link";
import { Stat } from "@/components/admin/bits";
import { ErrorNote, Loading } from "@/components/ui/misc";
import { pkr } from "@/lib/format";
import { useApi } from "@/lib/use-api";

type S = Record<"users" | "models" | "publicModels" | "openReports" | "newRequests" | "activeRequests" | "ordersAwaitingQuote" | "activeOrders" | "deliveredRevenuePkr", number>;

export default function AdminHome() {
  const { data, error, loading } = useApi<{ stats: S }>("/admin/stats");
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error?.message} />;
  const s = data.stats;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
      <h2 className="mb-3 mt-8 text-sm font-medium text-fg-muted">Needs your attention</h2>
      <div className="grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-3">
        <Link href="/admin/requests?status=new" className="block hover:opacity-90"><Stat label="New requests" value={s.newRequests} /></Link>
        <Link href="/admin/orders?status=requested" className="block hover:opacity-90"><Stat label="Orders waiting for quotation" value={s.ordersAwaitingQuote} /></Link>
        <Link href="/admin/reports" className="block hover:opacity-90"><Stat label="Open reports" value={s.openReports} /></Link>
      </div>
      <h2 className="mb-3 mt-8 text-sm font-medium text-fg-muted">Business</h2>
      <div className="grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Active requests" value={s.activeRequests} />
        <Stat label="Active print orders" value={s.activeOrders} />
        <Stat label="Delivered revenue" value={pkr(s.deliveredRevenuePkr)} hint="Sum of quotations on delivered work" />
        <Stat label="Registered users" value={s.users} />
        <Stat label="Models" value={s.models} />
        <Stat label="Public models" value={s.publicModels} />
      </div>
    </>
  );
}
