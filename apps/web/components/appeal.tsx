"use client";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";
import { api, Data, useData } from "@/lib/api";
import { display, pretty } from "@/lib/format";
import { fields } from "@/lib/config";
import { Badge, Confirm, Page, Pending, Task } from "./ui";
import { FieldInput, Estimate, validate } from "./wizard";
import { Chart } from "./charts";

export default function Appeal({ id }: { id: string }) {
  const q = useSearchParams(),
    c = useData("/cases/" + id),
    tid = q.get("trial") || c.data?.latest_trial_id,
    t = useData(tid ? "/trials/" + tid : "");
  if (!c.data) return <Pending query={c} />;
  if (!tid) return <p>No completed ruling to appeal.</p>;
  if (!t.data) return <Pending query={t} />;
  return <Composer parent={t.data} />;
}
function Composer({ parent }: { parent: Data }) {
  const [p, update] = useState<Data>(parent.profile),
    [full, set] = useState(true),
    [dist, show] = useState(false),
    [reset, ask] = useState(false);
  const t = useTranslations(),
    key = useRef(""),
    m = useData("/models/" + parent.model.id),
    router = useRouter();
  const changes = Object.fromEntries(
      Object.entries(p).filter(([k, v]) => parent.profile[k] !== v),
    ),
    n = Object.keys(changes).length,
    bad = validate(p);
  function change(k: string, v: unknown) {
    update({ ...p, [k]: v });
    key.current = "";
  }
  return (
    <>
      <Page
        index="[007]　/　APPEAL"
        title={"Appeal " + parent.number}
        lead="Change any field marked actionable. The model will rule again. Immutable and sensitive fields are locked."
      >
        <button onClick={() => router.back()}>Back</button>
        <button onClick={() => show(!dist)}>
          {dist ? "Hide distribution" : "Show distribution"}
        </button>
        <button
          disabled={!n}
          onClick={() => (n > 1 ? ask(true) : update(parent.profile))}
        >
          Reset changes
        </button>
      </Page>
      <div className="split">
        <div className="stack">
          {fields.map((f) => {
            const k = f.name,
              ref = m.data?.reference?.[k],
              changed = k in changes;
            return (
              <section
                key={k}
                className={"appealRow stack " + (changed ? "changed" : "")}
              >
                <div className="between">
                  <span>
                    {f.immutable && <Lock aria-label="Locked" />}{" "}
                    {f.immutable && f.label} <Badge value={f.class} />
                  </span>
                  <small>Original　{display(k, parent.profile[k])}</small>
                </div>
                {f.immutable ? (
                  <p>{f.tooltip_text}</p>
                ) : (
                  <>
                    <FieldInput
                      f={f}
                      value={p[k]}
                      refData={ref}
                      err={bad[k]}
                      onChange={(v) => change(k, v)}
                    />
                    {changed && (
                      <div className="between">
                        <small>
                          {!bad[k] &&
                            display(k, parent.profile[k]) +
                              " → " +
                              display(k, p[k])}
                        </small>
                        <button onClick={() => change(k, parent.profile[k])}>
                          Reset {f.label}
                        </button>
                      </div>
                    )}
                  </>
                )}
                {dist && ref && (
                  <Chart
                    kind="histogram"
                    title={f.label + " · training cases"}
                    note="Counts by training range or category. The marker indicates the current bin."
                    data={{
                      rows: ref.counts.map((v: number, i: number) => ({
                        value: v,
                        label: pretty(ref.bins[i]),
                      })),
                      marker: pretty(
                        f.categories.length
                          ? p[k]
                          : ref.bins[
                              ref.bins
                                .slice(0, -1)
                                .findLastIndex((v: number) => v <= p[k])
                            ],
                      ),
                    }}
                  />
                )}
              </section>
            );
          })}
        </div>
        <aside className="stack sticky appealSummary">
          <Estimate p={p} mid={parent.model.id} />
          <p>Preview only. The official appeal runs on submit.</p>
          <label>
            <input
              type="checkbox"
              checked={full}
              onChange={(e) => {
                set(e.target.checked);
                key.current = "";
              }}
            />
            Re-run the full examination (Prosecutor, Defense, Expert, Judge).
          </label>
          {!full && (
            <div className="banner">
              Missing Defense and Expert evidence can make the verdict
              inconclusive.
            </div>
          )}
          <small>
            {n} changed · {Object.keys(bad).length} errors
          </small>
          <Task
            className="primary"
            disabled={!n || !!Object.keys(bad).length}
            run={async () => {
              key.current ||= crypto.randomUUID();
              const result = await api(
                "/cases/" + parent.case_id + "/trials",
                {
                  kind: "appeal",
                  changes,
                  full_examination: full,
                  parent_trial_id: parent.id,
                },
                "POST",
                key.current,
              );
              router.push(result.trial_url);
            }}
          >
            {t("fileAppeal")}
          </Task>
        </aside>
      </div>
      {reset && (
        <Confirm
          title="Reset changes"
          close={() => ask(false)}
          run={async () => update(parent.profile)}
        >
          Restore all original values.
        </Confirm>
      )}
    </>
  );
}
