"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Action, Badge, Page, Pending, Table, Tabs } from "./ui";
import { useData, Data } from "@/lib/api";
import { date, pct, pretty } from "@/lib/format";
import { fields } from "@/lib/config";
import { Chart } from "./charts";
import { Groups } from "./trial";

export default function Models() {
  const t = useTranslations(),
    q = useData("/models", 300000);
  return (
    <>
      <Page
        index="[004]　MODELS"
        title={t("modelRegistry")}
        lead="Every ruling is issued by a registered model. Each model has a card, metrics, and a fairness summary."
      >
        <Action href="/models/compare">{t("compare")}</Action>
      </Page>
      {q.data ? (
        <Table
          caption="Registered classifiers · test split"
          data={q.data.items.map((m: Data) => ({
            name: <Link href={"/models/" + m.id}>{m.name}</Link>,
            version: m.version,
            stage: <Badge value={pretty(m.stage)} />,
            AUC: m.metrics_summary.roc_auc.toFixed(4),
            Brier: m.metrics_summary.brier.toFixed(4),
            ECE: pct(m.metrics_summary.ece),
            fairness: m.fairness_status,
            created: date(m.created_at),
          }))}
        />
      ) : (
        <Pending query={q} />
      )}
    </>
  );
}
export function Detail({ id }: { id: string }) {
  const q = useData("/models/" + id, 300000),
    m = q.data;
  if (!m) return <Pending query={q} />;
  if (!m.available)
    return (
      <p className="banner">
        Model unavailable. Historical results remain in your Docket.
      </p>
    );
  const rows = Object.entries<number>(m["global-importance"])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([k, v]) => ({ label: pretty(k), value: v }));
  return (
    <>
      <Page
        index={"[004]　/　" + m.stage}
        title={m.name}
        lead={m.version + " · " + date(m.created_at)}
      >
        <Action primary href={"/new?model=" + id}>
          Put a case on trial with this model
        </Action>
      </Page>
      <Tabs
        items={{
          Card: (
            <div className="stack">
              <h3>Intended use</h3>
              <p>{m.intended_use}</p>
              <strong>{m.out_of_scope_use}</strong>
              <p>
                Threshold {pct(m.threshold)} · {m.calibration_method} ·
                Synthetic generator v1 · Seed {m.training_data.seed}
              </p>
              <p>
                {m.features.includes("age")
                  ? "Uses sensitive attributes directly."
                  : "Excludes age, sex and group. Region remains a possible proxy."}
              </p>
              <h3>Known failure modes</h3>
              <ul>
                {m.known_failure_modes.map((x: string) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p>{m.limitations.join(" ")}</p>
              <Table
                caption="Inputs in schema order"
                data={fields.map((f) => ({
                  feature: f.label,
                  classification: f.class,
                  locked: f.immutable,
                  included: m.features.includes(f.name),
                }))}
              />
              <details>
                <summary>Generator manifest and explainer versions</summary>
                <pre>
                  {JSON.stringify(
                    {
                      manifest: m.training_data,
                      explainers: m.explainers,
                      schema_hash: m.schema_hash,
                    },
                    null,
                    2,
                  )}
                </pre>
              </details>
              {m.mlflow_run_id && <small>MLflow run {m.mlflow_run_id}</small>}
            </div>
          ),
          Metrics: (
            <Table
              caption="Held-out test set · 95% bootstrap intervals"
              data={Object.entries<Data>(m.metrics).map(([k, x]) => ({
                metric: pretty(k),
                value: x.value.toFixed(5),
                interval: x.interval
                  .map((n: number) => n.toFixed(5))
                  .join(" – "),
              }))}
            />
          ),
          Calibration: (
            <Chart
              kind="reliability"
              data={{ bins: m.calibration }}
              title="Observed frequency against predicted probability"
              note="Each circle represents a probability bin. Area encodes bin size. The diagonal is perfect calibration."
            />
          ),
          Fairness: <Groups data={m.fairness} />,
          Explanations: (
            <Chart
              kind="importance"
              title="Mean absolute SHAP · log-odds"
              data={{ rows }}
              note="Global importance over 2,000 test rows does not describe an individual ruling."
            />
          ),
          History: (
            <>
              <Table
                caption="Release history"
                data={[
                  {
                    version: m.version,
                    date: date(m.created_at),
                    change: "Initial synthetic lending classifier",
                    AUC: m.metrics_summary.roc_auc.toFixed(4),
                  },
                ]}
              />
              <p>A trend requires at least two versions.</p>
            </>
          ),
        }}
      />
    </>
  );
}
export function Compare() {
  const q = useData("/models", 300000),
    [a, A] = useState(""),
    [b, B] = useState("");
  const options: Data[] = q.data?.comparison || [],
    left = a || options[0]?.id,
    right = b || options[1]?.id;
  const result = useData(
    left && right && left !== right
      ? "/models/compare?a=" + left + "&b=" + right
      : "",
    300000,
  );
  const d = result.data;
  if (!q.data) return <Pending query={q} />;
  function picker(label: string, value: string, change: (x: string) => void) {
    return (
      <label>
        {label}
        <select value={value} onChange={(e) => change(e.target.value)}>
          {options.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} · {m.version}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <div className="stack">
      <Page
        index="[004]　/　MODELS"
        title="Compare models"
        lead="A fixed panel of 500 held-out applicants. Comparison access does not grant trial access."
      />
      <div className="cols">
        {picker("Model A", left, A)}
        {picker("Model B", right, B)}
      </div>
      {!right || left === right ? (
        <p>Choose two distinct eligible models.</p>
      ) : d ? (
        <>
          <h2>The models agree on {pct(d.agreement)} of cases.</h2>
          <p>Mean absolute probability difference · {pct(d.mean_difference)}</p>
          <Table
            caption="Decisions · case counts"
            data={d.matrix.map((row: number[], i: number) => ({
              model_A: i ? "Approved" : "Declined",
              B_declined: row[0],
              B_approved: row[1],
            }))}
          />
          <Table
            caption="Five largest probability differences"
            data={d.examples.map((x: Data) => ({
              case: <Link href="/method#model">{x.id}</Link>,
              A: pct(x.a),
              B: pct(x.b),
              difference: pct(Math.abs(x.a - x.b)),
            }))}
          />
        </>
      ) : (
        <Pending query={result} />
      )}
    </div>
  );
}
