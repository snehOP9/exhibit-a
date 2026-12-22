"use client";
import dynamic from "next/dynamic";
import type { ChartProps } from "./chart";
export const Chart = dynamic<ChartProps>(() => import("./chart"), {
  ssr: false,
  loading: () => <div className="skeleton">Loading evidence…</div>,
});
