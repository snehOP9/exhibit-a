"use client";
import { useState } from "react";
import Link from "next/link";
import { api, Data, useData } from "@/lib/api";
import { pretty, date, pct } from "@/lib/format";
import { Page, Task, Confirm, Pending, Table } from "./ui";
import { Chart } from "./charts";
const areas = [
  "overview",
  "models",
  "trials",
  "cases",
  "abuse",
  "config",
  "audit",
];
export default function Admin({ area = "overview" }: { area?: string }) {
  const [search, set] = useState(""),
    [status, filter] = useState(""),
    [cursor, move] = useState(""),
    [reason, why] = useState("privacy"),
    [action, confirm] = useState<Data>(),
    [msg, setMsg] = useState(""),
    [hash, block] = useState(""),
    [hours, expire] = useState(1),
    [quota, override] = useState("");
  const url = "/admin/" + area,
    q = useData(
      url +
        "?" +
        new URLSearchParams({
          [area === "trials" ? "stage_failed" : "q"]: search,
          status,
          cursor,
        }),
      0,
    );
  const d = q.data;
  const refresh = async () => {
    await q.refetch();
    setMsg("Change recorded.");
  };
  const change = async (path: string, body: Data = {}, method = "POST") => {
    await api(path, body, method);
    await refresh();
  };
  function ask(title: string, path: string, body: Data = {}, extra?: Data) {
    confirm({ title, path, body, extra });
  }
  return (
    <>
      <Page index="[010]　/　ADMIN" title={pretty(area)} />
      <div className="tabs">
        {areas.map((k) => (
          <Link
            key={k}
            className={"btn " + (area === k ? "primary" : "")}
            href={"/admin" + (k === "overview" ? "" : "/" + k)}
          >
            {pretty(k)}
          </Link>
        ))}
      </div>
      <div className="stack pane">
        {msg && <p role="status">{msg}</p>}
        {["trials", "cases", "abuse"].includes(area) && (
          <div className="cols">
            <label>
              {area === "trials"
                ? "Failed stage"
                : area === "cases"
                  ? "Case number or trial ID"
                  : "IP hash"}
              <input
                value={search}
                onChange={(e) => {
                  set(e.target.value);
                  move("");
                }}
              />
            </label>
            {area === "trials" && (
              <label>
                Status
                <select
                  value={status}
                  onChange={(e) => {
                    filter(e.target.value);
                    move("");
                  }}
                >
                  <option value="">All</option>
                  {["queued", "running", "complete", "failed"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
        {!d ? (
          <Pending query={q} />
        ) : (
          <>
            {area === "overview" && (
              <>
                {[1, 7].map((n) => (
                  <div key={n}>
                    <h3>Last {n * 24} hours</h3>
                    <div className="stats">
                      {Object.entries<number>(d[n]).map(([k, x]) => (
                        <div key={k}>
                          <small>{pretty(k)}</small>
                          <b>
                            {x == null
                              ? "Unavailable"
                              : k.includes("rate")
                                ? pct(x)
                                : x}
                          </b>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                <Chart
                  kind="spark"
                  data={{
                    rows: d.hourly.map((x: Data) => ({
                      label: date(x.h),
                      value: x.n,
                    })),
                  }}
                  title="Trials per hour"
                  note="Last 48 hours · trial starts."
                />
                <Table caption="Recent failures" data={d.failures} />
                <h3>Population stability · seven days</h3>
                {d.psi ? (
                  <Table
                    caption="Warning at 0.20"
                    data={Object.entries<number>(d.psi).map(([feature, v]) => ({
                      feature,
                      PSI: v.toFixed(3),
                      warning: v >= 0.2,
                    }))}
                  />
                ) : (
                  <p>Awaiting the first nightly report.</p>
                )}
              </>
            )}
            {area === "models" &&
              d.items.map((m: Data) => (
                <div className="panel stack" key={m.id}>
                  <h3>
                    {m.name} · {m.stage}
                  </h3>
                  <small>MLflow {m.mlflow_run_id}</small>
                  <div className="row">
                    {m.stage === "staging" && (
                      <>
                        <Task
                          run={async () => {
                            const p = await api(
                              url + "/" + m.id + "/promotion-preview",
                            );
                            ask(
                              "Promote to Production",
                              url + "/" + m.id + "/promote",
                              { confirm_token: p.confirm_token },
                              p,
                            );
                          }}
                        >
                          Promote to Production
                        </Task>
                        <button
                          onClick={() =>
                            ask("Archive model", url + "/" + m.id + "/archive")
                          }
                        >
                          Archive
                        </button>
                      </>
                    )}
                    <Task
                      run={() => change(url + "/" + m.id + "/fairness-audit")}
                    >
                      Re-run fairness audit
                    </Task>
                  </div>
                </div>
              ))}
            {area === "trials" && (
              <Table
                caption="Trial queue"
                data={d.items.map((x: Data) => ({
                  id: x.id,
                  status: x.status,
                  stage: x.failures.join(", "),
                  error: x.error,
                  ms: x.duration_ms,
                  retry:
                    x.status === "failed" ? (
                      <Task run={() => change(url + "/" + x.id + "/retry")}>
                        Retry
                      </Task>
                    ) : (
                      "—"
                    ),
                }))}
              />
            )}
            {area === "cases" && (
              <>
                <label>
                  Moderation reason
                  <select value={reason} onChange={(e) => why(e.target.value)}>
                    {["privacy", "abuse", "other"].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <Table
                  caption="Case records"
                  data={d.items.map((x: Data) => ({
                    number: x.number,
                    status: x.status,
                    public: x.visibility,
                    action: (
                      <button
                        onClick={() =>
                          ask(
                            x.is_hidden
                              ? "Unhide " + x.number
                              : "Hide " + x.number,
                            url +
                              "/" +
                              x.id +
                              (x.is_hidden ? "/unhide" : "/hide"),
                            { reason },
                          )
                        }
                      >
                        {x.is_hidden ? "Unhide" : "Hide"}
                      </button>
                    ),
                  }))}
                />
              </>
            )}
            {area === "abuse" && (
              <>
                <Table caption="Matching sessions" data={d.sessions} />
                <label>
                  Session hash
                  <input value={hash} onChange={(e) => block(e.target.value)} />
                </label>
                <div className="cols">
                  <label>
                    Expiry in hours
                    <input
                      type="number"
                      min="1"
                      value={hours}
                      onChange={(e) => expire(+e.target.value)}
                    />
                  </label>
                  <label>
                    Hourly override · leave blank to block
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={quota}
                      onChange={(e) => override(e.target.value)}
                    />
                  </label>
                </div>
                <label>
                  Reason
                  <input value={reason} onChange={(e) => why(e.target.value)} />
                </label>
                <button
                  disabled={hash.length !== 64 || hours < 1 || !reason}
                  onClick={() =>
                    ask(
                      quota ? "Override quota" : "Block session",
                      url + "/blocks",
                      {
                        session_id_hash: hash,
                        reason,
                        expires_at: new Date(
                          Date.now() + hours * 3600000,
                        ).toISOString(),
                        quota: quota ? +quota : null,
                      },
                    )
                  }
                >
                  Apply restriction
                </button>
                <Table
                  caption="Restrictions"
                  data={d.items.map((x: Data) => ({
                    ...x,
                    remove: (
                      <Task
                        run={() =>
                          change(url + "/blocks/" + x.id, {}, "DELETE")
                        }
                      >
                        Remove
                      </Task>
                    ),
                  }))}
                />
              </>
            )}
            {area === "config" && (
              <Config key={JSON.stringify(d)} data={d} change={change} />
            )}
            {area === "audit" && (
              <Table caption="Administrative actions" data={d.items} />
            )}
            <div className="row">
              {cursor && <button onClick={() => move("")}>First page</button>}
              {d.next_cursor && (
                <button onClick={() => move(d.next_cursor)}>Next page</button>
              )}
            </div>
          </>
        )}
      </div>
      {action && (
        <Confirm
          title={action.title}
          close={() => confirm(undefined)}
          run={async () => change(action.path, action.body)}
        >
          {action.extra ? (
            <span>
              Replaces the current Production model. Eligibility{" "}
              {String(action.extra.eligible)}. Current AUC{" "}
              {action.extra.current.roc_auc.value} · ECE{" "}
              {action.extra.current.ece.value}. Candidate AUC{" "}
              {action.extra.candidate.roc_auc.value} · ECE{" "}
              {action.extra.candidate.ece.value}.
            </span>
          ) : (
            "Confirm this change to the selected record. " +
            (action.body.reason || "")
          )}
        </Confirm>
      )}
    </>
  );
}
function Config({
  data,
  change,
}: {
  data: Data;
  change: (path: string, body: Data, method?: string) => Promise<void>;
}) {
  const [d, set] = useState(data);
  const keys = [
    "hall_enabled",
    "appeals_enabled",
    "narration_enabled",
    "trials_per_hour",
    "appeals_per_hour",
  ];
  return (
    <div className="reading stack">
      {keys.map((k) => (
        <label key={k}>
          {typeof d[k] === "boolean" ? (
            <>
              <input
                type="checkbox"
                checked={d[k]}
                onChange={(e) => set({ ...d, [k]: e.target.checked })}
              />
              {pretty(k)}
            </>
          ) : (
            <>
              {pretty(k)}
              <input
                type="number"
                min={1}
                value={d[k]}
                onChange={(e) => set({ ...d, [k]: +e.target.value })}
              />
            </>
          )}
        </label>
      ))}
      <Task
        run={() =>
          change(
            "/admin/config",
            Object.fromEntries(keys.map((k) => [k, d[k]])),
            "PATCH",
          )
        }
      >
        Save settings
      </Task>
      <label>
        <input
          type="checkbox"
          checked={d.maintenance}
          onChange={(e) => set({ ...d, maintenance: e.target.checked })}
        />
        Maintenance
      </label>
      <label>
        Message
        <input
          value={d.message_key}
          onChange={(e) => set({ ...d, message_key: e.target.value })}
        />
      </label>
      <Task
        run={() =>
          change("/admin/maintenance", {
            enabled: d.maintenance,
            message_key: d.message_key,
          })
        }
      >
        Update maintenance
      </Task>
    </div>
  );
}
