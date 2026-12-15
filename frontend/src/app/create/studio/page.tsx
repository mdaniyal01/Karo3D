"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { Loading } from "@/components/ui/misc";

const Studio = dynamic(() => import("@/components/editor/studio"), { ssr: false, loading: () => <Loading label="Loading the studio…" /> });

export default function StudioPage() {
  return <Suspense fallback={<Loading />}><Studio /></Suspense>;
}
