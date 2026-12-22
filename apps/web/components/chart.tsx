"use client";
import { scaleLinear, arc } from "d3";
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ErrorBar,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import { useId, useState } from "react";
import Link from "next/link";
import { Table, Boundary } from "./ui";
import { Data } from "@/lib/api";
import { pct, signed, pretty, display } from "@/lib/format";
type Row = {
  label: string;
  value: number | null;
  interval?: number[] | null;
  n?: number;
  detail?: string;
  x?: number;
};
export type ChartProps = {
  kind:
    | "range"
    | "waterfall"
    | "lime"
    | "gauge"
    | "path"
    | "group"
    | "importance"
    | "reliability"
    | "histogram"
    | "spark";
  data: Data;
  title: string;
  note: string;
};
function rows(kind: string, d: Data): Row[] {
  if (kind === "waterfall")
    return [
      ...d.contributions.map((v: Data) => ({
        label: pretty(v.feature),
        detail: display(v.feature, v.value),
        value: v.contribution,
      })),
      { label: "Other features", value: d.other },
    ];
  if (kind === "lime")
    return d.weights.map((v: Data) => ({
      label: pretty(v.feature),
      value: v.weight,
    }));
  if (kind === "range" || kind === "path")
    return [
      { label: "Probability", value: d.probability },
      ...(kind === "range"
        ? [
            { label: "90% spread · low", value: d.interval_low },
            { label: "90% spread · high", value: d.interval_high },
          ]
        : [{ label: "Original", value: d.original }]),
      { label: "Threshold", value: d.threshold },
    ];
  if (kind === "gauge")
    return [
      { label: "Agreement", value: d.agreement },
      { label: "Threshold", value: 0.5 },
    ];
  if (kind === "group")
    return d.groups.map((g: Data) => ({
      label: pretty(g.name),
      value: g.selection_rate,
      interval: g.interval,
      n: g.n,
    }));
  if (kind === "reliability")
    return d.bins.map((b: Data, i: number) => ({
      label: "Bin " + (i + 1),
      value: b.observed,
      x: b.predicted,
      n: b.n,
    }));
  return d.rows;
}
function Plot({
  kind,
  data: d,
  values,
}: {
  kind: string;
  data: Data;
  values: Row[];
}) {
  const linear = scaleLinear().domain([0, 1]).range([10, 390]);
  if (kind === "range" || kind === "path")
    return (
      <>
        <svg viewBox="0 0 400 54" width="100%" aria-hidden>
          <path stroke="var(--edge)" strokeWidth={2} d="M10 28H390" />
          <path
            stroke="var(--accent)"
            strokeWidth={8}
            d={
              "M" +
              linear(d.interval_low ?? d.original) +
              " 28H" +
              linear(d.interval_high ?? d.probability)
            }
          />
          <path
            stroke="currentColor"
            strokeWidth={2}
            strokeDasharray="4 3"
            d={"M" + linear(d.threshold) + " 4V48"}
          />
          <circle
            fill="var(--text-1)"
            stroke="var(--bg)"
            strokeWidth={2}
            cx={linear(d.probability)}
            cy={28}
            r={8}
          />
        </svg>
        <div className="between">
          <small>0%</small>
          <small>{pct(d.threshold)} threshold</small>
          <small>100%</small>
        </div>
      </>
    );
  if (kind === "gauge") {
    const ring = arc()
      .innerRadius(57)
      .outerRadius(63)
      .startAngle(-Math.PI / 2);
    return (
      <div className="row">
        <svg width="148" viewBox="-70 -70 140 76">
          <path fill="var(--edge)" d={ring.endAngle(Math.PI / 2)({} as any)!} />
          {d.agreement != null && (
            <path
              fill="var(--accent)"
              d={ring.endAngle(Math.PI * (d.agreement - 0.5))({} as any)!}
            />
          )}
          <path stroke="currentColor" d="M0 -67V-52" />
          <text y="-4" textAnchor="middle" fill="currentColor">
            {d.agreement ?? "N/A"}
          </text>
        </svg>
        <span>{pretty(d.credibility)} credibility · threshold 0.5</span>
      </div>
    );
  }
  if (kind === "waterfall" || kind === "lime") {
    const start = d.base || 0;
    const waterfall = kind === "waterfall";
    const spans = values.map((x, i) => {
      const a = waterfall
        ? start +
          values.slice(0, i).reduce((sum, row) => sum + (row.value ?? 0), 0)
        : 0;
      return [a, a + (x.value ?? 0)] as const;
    });
    const domain = spans.flat(),
      scale = scaleLinear()
        .domain([Math.min(0, ...domain), Math.max(0, ...domain) || 1])
        .range([0, 100]);
    return (
      <>
        {waterfall && (
          <p>
            Base {signed(d.base)} → final {signed(d.final)}
          </p>
        )}
        {values.map((x, i) => {
          const [a, b] = spans[i]!;
          return (
            <div className="water" key={x.label}>
              <div className="between">
                <span>
                  {x.label} {x.detail && <small>{x.detail}</small>}
                </span>
                <code>{signed(x.value!)}</code>
              </div>
              <div>
                <i style={{ left: scale(0) + "%" }} />
                <b
                  style={{
                    left: scale(Math.min(a, b)) + "%",
                    width: Math.abs(scale(a) - scale(b)) + "%",
                    background: b >= a ? "var(--upheld)" : "var(--overturned)",
                  }}
                />
              </div>
            </div>
          );
        })}
      </>
    );
  }
  if (kind === "reliability")
    return (
      <svg width="100%" viewBox="0 0 360 280" style={{ maxWidth: 520 }}>
        <path
          fill="none"
          stroke="var(--edge)"
          d="M38 10V240H340M38 240L340 10"
          strokeDasharray="4 3"
        />
        {[0, 0.5, 1].map((v) => (
          <g key={v} fontSize={12} fill="currentColor">
            <text x={38 + 300 * v} y="257" textAnchor="middle">
              {100 * v}%
            </text>
            <text x={0} y={244 - 230 * v}>
              {100 * v}%
            </text>
          </g>
        ))}
        {values.map(
          (v) =>
            v.value != null && (
              <circle
                key={v.label}
                r={Math.sqrt(v.n!) / 4}
                fill="var(--accent)"
                cx={38 + 300 * v.x!}
                cy={240 - v.value * 230}
              >
                <title>
                  {v.n} cases · {pct(v.value)}
                </title>
              </circle>
            ),
        )}
        <text
          x="180"
          y="277"
          textAnchor="middle"
          fill="currentColor"
          fontSize="12"
        >
          Predicted probability
        </text>
      </svg>
    );
  const group = kind === "group",
    horizontal = kind === "importance";
  const list = values
    .filter((x) => x.value != null)
    .map((x) => ({
      ...x,
      error: x.interval
        ? [x.value! - x.interval[0]!, x.interval[1]! - x.value!]
        : [0, 0],
    }));
  if (!list.length) return <p>Insufficient data.</p>;
  return (
    <div style={{ height: horizontal ? 410 : 245 }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        {kind === "spark" ? (
          <LineChart data={list}>
            <XAxis dataKey="label" />
            <YAxis domain={[0, "auto"]} />
            <Line
              dataKey="value"
              stroke="var(--accent)"
              isAnimationActive={false}
            />
          </LineChart>
        ) : (
          <BarChart
            data={list}
            layout={horizontal ? "vertical" : "horizontal"}
            margin={{ top: 18, right: 16, left: 0, bottom: 12 }}
          >
            <CartesianGrid stroke="var(--border-2)" vertical={false} />
            <XAxis
              stroke="var(--text-2)"
              fontSize={12}
              {...(horizontal
                ? { type: "number" as const }
                : { dataKey: "label" })}
            />
            <YAxis
              stroke="var(--text-2)"
              fontSize={12}
              {...(horizontal
                ? { type: "category" as const, dataKey: "label", width: 126 }
                : group
                  ? {
                      domain: [0, 1],
                      tickFormatter: (v: number) => Math.round(v * 100) + "%",
                      width: 48,
                    }
                  : { width: 42 })}
            />
            <Tooltip
              contentStyle={{
                background: "var(--surface-2)",
                border: "1px solid var(--edge)",
                color: "var(--text-1)",
              }}
              cursor={false}
            />
            {group && (
              <ReferenceLine
                y={0.8 * Math.max(...list.map((x) => x.value!))}
                stroke="var(--text-1)"
                strokeDasharray="4 3"
              />
            )}
            {kind === "histogram" && d.marker && (
              <ReferenceLine
                x={d.marker}
                stroke="var(--text-1)"
                strokeWidth={3}
              />
            )}
            <Bar
              dataKey="value"
              fill="var(--accent)"
              maxBarSize={42}
              isAnimationActive={false}
            >
              {group && (
                <ErrorBar dataKey="error" stroke="var(--text-1)" width={6} />
              )}
            </Bar>
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
export default function Chart({ kind, data, title, note }: ChartProps) {
  const values = rows(kind, data),
    [table, set] = useState(false),
    id = useId();
  const fallback = (
    <Table
      caption={title}
      data={values.map((x) => ({
        label: x.label,
        value: x.value == null ? "Unavailable" : x.value.toFixed(5),
        ...(x.detail ? { input: x.detail } : {}),
        ...(x.n != null ? { n: x.n } : {}),
        ...(kind === "group"
          ? { interval: x.interval?.map(pct).join(" – ") }
          : {}),
        ...(kind === "reliability" ? { predicted: pct(x.x) } : {}),
      }))}
    />
  );
  return (
    <figure className="plot stack" aria-describedby={id}>
      <div className="between">
        <h4>{title}</h4>
        <button className="compact ghost" onClick={() => set(!table)}>
          {table ? "Show chart" : "Show as table"}
        </button>
      </div>
      <Boundary fallback={fallback}>
        {table ? fallback : <Plot kind={kind} data={data} values={values} />}
      </Boundary>
      <figcaption id={id}>
        {note} <Link href="/method">Method ↗</Link>
      </figcaption>
    </figure>
  );
}
