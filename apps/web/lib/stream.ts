import { useEffect, useReducer, useState } from "react";
import { api, base, Data } from "./api";
export function apply(t: Data, e: Data) {
  if (e.seq <= t.last_seq) return t;
  if (
    e.seq !== t.last_seq + 1 ||
    e.trial_id !== t.id ||
    e.schema_version !== 1 ||
    !e.payload ||
    typeof e.type !== "string"
  )
    throw new Error("snapshot_required");
  const x: Data = { ...t, events: [...t.events, e], last_seq: e.seq };
  if (e.type === "trial.started") x.status = "running";
  if (e.type.startsWith("stage.")) {
    const status = (
      {
        "stage.started": "working",
        "stage.completed": "done",
        "stage.failed": "failed",
        "stage.skipped": "skipped",
      } as Record<string, string>
    )[e.type];
    x.stages = [
      ...t.stages.filter((s: Data) => s.stage !== e.stage),
      {
        stage: e.stage,
        status,
        output: e.payload.output_summary,
        duration_ms: e.payload.duration_ms,
        error: e.payload.code,
        finished_at: e.ts,
      },
    ];
  }
  if (e.type === "narration.completed")
    x.narrations = { ...t.narrations, [e.agent]: e.payload };
  if (e.type === "verdict.issued") x.verdict = e.payload;
  if (e.type === "trial.finished") x.status = e.payload.status;
  return x;
}
export function useStream(initial: Data) {
  const [t, set] = useReducer((_: Data, next: Data) => next, initial);
  const [feed, status] = useState("Connecting"),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let last = initial,
      closed = false,
      s: EventSource | undefined,
      timer: ReturnType<typeof setTimeout>,
      tries = 0;
    const path = "/trials/" + initial.id;
    const reconnect = () => {
      s?.close();
      clearTimeout(timer);
      if (closed) return;
      if (tries >= 10 || !navigator.onLine) {
        status("Offline");
        return;
      }
      status("Reconnecting…");
      timer = setTimeout(
        refresh,
        Math.min(16, 2 ** tries++) * (800 + 400 * Math.random()),
      );
    };
    async function refresh() {
      s?.close();
      try {
        const snap = await api(path);
        if (closed) return;
        last = snap;
        set(snap);
        connect();
      } catch {
        reconnect();
      }
    }
    function connect() {
      if (closed) return;
      if (["complete", "failed"].includes(last.status)) {
        status("");
        return;
      }
      s = new EventSource(base + path + "/events?last_seq=" + last.last_seq);
      s.onopen = () => status("Live");
      s.onerror = reconnect;
      s.addEventListener("trial.snapshot_required", refresh);
      s.onmessage = (event) => {
        if (closed) return;
        try {
          const e = JSON.parse(event.data);
          last = apply(last, e);
          set(last);
          tries = 0;
          if (e.type === "trial.finished") refresh();
        } catch {
          reconnect();
        }
      };
    }
    if (attempt) refresh();
    else connect();
    window.addEventListener("online", refresh);
    return () => {
      closed = true;
      s?.close();
      clearTimeout(timer);
      window.removeEventListener("online", refresh);
    };
  }, [initial, attempt]);
  return { t, feed, retry: () => retry((x) => x + 1) };
}
