"use client";
import { useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { motion } from "framer-motion";
import { Ellipsis, Lock } from "lucide-react";
import { api, base, Data, useData } from "@/lib/api";
import { useStream } from "@/lib/stream";
import {
  date,
  display,
  pct,
  pretty,
  roles,
  signed,
  stages,
} from "@/lib/format";
import {
  Action,
  Badge,
  Boundary,
  Confirm,
  CopyButton,
  Json,
  Modal,
  Page,
  Pending,
  Table,
  Task,
  useReduced,
} from "./ui";
import { RecordTable } from "./wizard";
import { Sharing } from "./share";
import { Chart } from "./charts";

const stage = (t: Data, k: string) => t.stages.find((x: Data) => x.stage === k);
const ruling = (t: Data) => stage(t, "ruling")?.output;
function Stamp({ t, live = false }: { t: Data; live?: boolean }) {
  const reduced = useReduced();
  if (!t.verdict)
    return (
      <p>{t.status === "failed" ? "No verdict issued." : "Verdict pending."}</p>
    );
  return (
    <div>
      <motion.b
        className={"stamp " + t.verdict.verdict.toLowerCase()}
        initial={
          live && !reduced ? { scale: 1.6, rotate: 2, opacity: 0 } : false
        }
        animate={{ scale: 1, rotate: -2, opacity: 1 }}
        transition={{
          duration: reduced ? 0.15 : 0.6,
          ease: [0.2, 0.8, 0.2, 1],
        }}
      >
        {t.verdict.verdict}
      </motion.b>
      <div>
        <small>
          {date(t.finished_at || t.created_at)} ·{" "}
          {t.verdict.reasons.join(" / ")}
        </small>
      </div>
    </div>
  );
}
function Testimony({ n, live }: { n: Data; live: boolean }) {
  const reduced = useReduced(),
    [count, set] = useState(live ? 0 : n.text.length),
    done = count >= n.text.length;
  useEffect(() => {
    if (done || reduced) return;
    const start = performance.now(),
      timer = setInterval(
        () =>
          set(
            Math.ceil(
              (performance.now() - start) *
                Math.max(0.04, n.text.length / 5700),
            ),
          ),
        25,
      );
    return () => clearInterval(timer);
  }, [done, reduced, n.text]);
  return (
    <div className="testimony">
      <small>
        TESTIMONY　/　
        {n.source === "template" ? "TEMPLATE" : "VALIDATED NARRATION"}
      </small>
      {reduced || done ? (
        <p>{n.text}</p>
      ) : (
        <button
          aria-label="Show full testimony"
          onClick={() => set(n.text.length)}
        >
          {n.text.slice(0, count)} ▍
        </button>
      )}
    </div>
  );
}
export function Groups({ data }: { data: Data }) {
  return (
    <div className="stack">
      <h3>{data.fairness_status}</h3>
      {data.groups.map((a: Data) => (
        <div key={a.attribute} className="stack">
          <Chart
            kind="group"
            title={pretty(a.attribute) + " · selection rate"}
            data={a}
            note="95% bootstrap intervals. Dashed line at four-fifths of the highest rate. See group sizes and denominators below."
          />
          <Table
            caption={pretty(a.attribute) + " · denominators"}
            data={a.groups.map((g: Data) => ({
              group: g.name,
              n: g.n,
              positives: g.positives,
              selection: pct(g.selection_rate),
              TPR: pct(g.tpr),
            }))}
          />
          {a.groups
            .filter((g: Data) => g.selection_rate == null)
            .map((g: Data) => (
              <p key={g.name}>
                Insufficient data for {g.name}: {g.n} comparable applicants
              </p>
            ))}
          <p>
            {a.status} · Parity gap {pct(a.dpd)} (
            {a.dpd_interval?.map(pct).join(" – ") || "Unavailable"}) ·
            Opportunity gap {pct(a.eod)} (
            {a.eod_interval?.map(pct).join(" – ") || "Unavailable"}) · Impact
            ratio {a.di_ratio?.toFixed(3) ?? "Unavailable"}{" "}
            {a.four_fifths && " · Below four-fifths"}
          </p>
        </div>
      ))}
    </div>
  );
}
function Evidence({ t, k, initial }: { t: Data; k: string; initial: Data }) {
  const tr = useTranslations(),
    s = stage(t, k),
    x = s?.output,
    i = stages.indexOf(k) - 2,
    r = ruling(t),
    n = t.narrations[k === "prosecution" ? "prosecutor" : k],
    router = useRouter(),
    reduced = useReduced();
  const live =
    !initial.verdict && !["complete", "failed"].includes(initial.status);
  const [animate] = useState(live && !reduced && !stage(initial, k)?.output);
  return (
    <article className="evidence stack" id={k}>
      <div className="between">
        <h2>{tr("agent" + (i + 1))}</h2>
        <Status status={s?.status} />
      </div>
      <p>{roles[i]}</p>
      {s?.error ? (
        <div className="banner error">
          Examination unavailable · {pretty(s.error)}. Missing evidence is
          recorded by the Judge.{" "}
          {s.error === "stage_timeout" &&
            ["expert", "prosecution"].includes(k) && (
              <Task
                run={async () =>
                  router.push(
                    (
                      await api("/trials/" + t.id + "/retry-stage", {
                        stage: k,
                      })
                    ).trial_url,
                  )
                }
              >
                Retry
              </Task>
            )}
        </div>
      ) : s?.status === "skipped" ? (
        <p>Skipped. Evidence unavailable for this trial.</p>
      ) : !x ? (
        <p>
          {t.status === "failed"
            ? "Trial stopped."
            : "Awaiting structured evidence."}
        </p>
      ) : (
        <>
          {k === "prosecution" &&
            (x.realistic_count === 0 ? (
              <p>
                No realistic path to a different ruling was found. The
                Prosecutor reports this as a finding, not a failure.
              </p>
            ) : (
              x.counterfactuals.map((path: Data, j: number) => (
                <motion.div
                  key={j}
                  initial={animate ? { opacity: 0, y: 4 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: j * 0.06 }}
                  className="path stack"
                >
                  <div className="between">
                    <small>
                      PATH 0{j + 1}　/　Effort {path.effort.toFixed(1)}
                    </small>
                    <Badge value={path.realism} />
                  </div>
                  {path.changes.map((c: Data) => (
                    <div key={c.feature}>
                      <b>{pretty(c.feature)}</b>　{display(c.feature, c.old)} →{" "}
                      {display(c.feature, c.new)}
                    </div>
                  ))}
                  <Chart
                    kind="path"
                    title={pct(r.probability) + " → " + pct(path.probability)}
                    note={x.note}
                    data={{
                      ...path,
                      original: r.probability,
                      threshold: r.threshold,
                    }}
                  />
                </motion.div>
              ))
            ))}
          {k === "defense" && (
            <>
              <Chart
                kind="waterfall"
                title="SHAP · raw log-odds"
                data={x.shap}
                note={
                  "Uncalibrated sigmoid " +
                  pct(x.shap.base_uncalibrated) +
                  " → " +
                  pct(x.shap.final_uncalibrated) +
                  ". Additive on the raw scale only."
                }
              />
              <Chart
                kind="lime"
                title="LIME · local probability weights"
                data={x.lime}
                note="Local approximation to calibrated probability. Its scale differs from SHAP."
              />
              <Chart
                kind="gauge"
                title="Signed agreement"
                data={x}
                note="Top-five overlap with matching signs. A heuristic, not causal evidence."
              />
              {x.credibility === "low" && (
                <div className="banner">
                  The two explanations disagree. Treat this attribution as low
                  credibility.
                </div>
              )}
            </>
          )}
          {k === "expert" && (
            <>
              <Table
                caption="Flip test · other values held fixed"
                data={x.flip.map((v: Data) => ({
                  attribute: pretty(v.attribute),
                  original: v.original,
                  tested: v.tested
                    .map(
                      (z: Data) =>
                        z.value + (z.out_of_plausibility ? " *" : ""),
                    )
                    .join(", "),
                  changed: v.changed,
                  max_delta: pct(v.max_probability_delta),
                  sensitive: v.sensitivity,
                }))}
              />
              <p>
                * Outside plausibility. These hypothetical substitutions are
                audit checks only.
              </p>
              <p>
                {x.comparison.size} nearest applicants · Median distance{" "}
                {x.comparison.median_distance.toFixed(2)} · Maximum{" "}
                {x.comparison.max_distance.toFixed(2)}{" "}
                {x.comparison.unusual && " · Unusual applicant"}
              </p>
              <Groups data={x} />
            </>
          )}
          {k === "judge" && (
            <>
              {t.verdict ? (
                <>
                  <Stamp t={t} live={animate} />
                  <p>{x.meaning}</p>
                  {x.rules_fired.map((v: Data) => (
                    <Link key={v.id} href={"/method#" + v.id}>
                      {v.id}　{pretty(v.label_key)}
                    </Link>
                  ))}
                  {x.notes
                    .filter((v: string) => v !== "no_recourse_needed")
                    .map((v: string) => (
                      <small key={v}>{pretty(v)}</small>
                    ))}
                  <p>{tr("judgement")}</p>
                </>
              ) : (
                <p>Awaiting the final record.</p>
              )}
            </>
          )}
          {n && (k !== "judge" || t.verdict) && (
            <Testimony n={n} live={animate && k !== "judge"} />
          )}
        </>
      )}
    </article>
  );
}
function Status({ status = "waiting" }: { status?: string }) {
  return (
    <span className={"status " + status}>
      <i />
      {pretty(status)}
    </span>
  );
}
function Transcript({ t, close }: { t: Data; close: () => void }) {
  const [a, agent] = useState(""),
    [type, filter] = useState(""),
    [seen, count] = useState(t.events.length),
    end = useRef<HTMLDivElement>(null);
  const events: Data[] = t.events;
  return (
    <Modal title={"Transcript · " + events.length} drawer close={close}>
      <div className="stack">
        <div className="cols">
          {[
            [a, agent, "agent"],
            [type, filter, "type"],
          ].map(([v, set, k]: any) => (
            <label key={k}>
              {pretty(k)}
              <select value={v} onChange={(e) => set(e.target.value)}>
                <option value="">All</option>
                {Array.from(new Set(events.map((x) => x[k]))).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button
          onClick={() => {
            end.current?.scrollIntoView();
            count(events.length);
          }}
        >
          Jump to latest · {events.length - seen} new
        </button>
        {events
          .filter((e) => (!a || e.agent === a) && (!type || e.type === type))
          .map((e) => (
            <details key={e.seq}>
              <summary>
                <small>
                  #{e.seq}　{date(e.ts)}　/　{e.agent}
                </small>
                <br />
                {e.type}　{e.stage}
              </summary>
              <Json data={e.payload} />
            </details>
          ))}
        <div ref={end} />
      </div>
    </Modal>
  );
}
function Diff({ t }: { t: Data }) {
  const q = useData("/trials/" + t.parent_trial_id);
  if (!q.data) return <Pending query={q} />;
  const p = q.data,
    a = ruling(p),
    b = ruling(t);
  return (
    <div className="panel stack">
      <h3>
        {t.kind === "appeal" ? "Appeal" : "Retry"} of {p.kind} trial
      </h3>
      <p>
        {Object.entries(t.changes)
          .map(
            ([k, v]) =>
              pretty(k) +
              " " +
              display(k, p.profile[k]) +
              " → " +
              display(k, v),
          )
          .join(" · ")}
      </p>
      <div className="cols">
        {[p, t].map((item, i) => (
          <div key={item.id}>
            <Link href={"/cases/" + item.case_id + "/trials/" + item.id}>
              {i ? pretty(t.kind) : "Parent"} · {item.model.name}{" "}
              {item.model.version}
            </Link>
            <p>
              {pretty(ruling(item)?.decision)} ·{" "}
              {pct(ruling(item)?.probability)}
            </p>
            <Stamp t={item} />
          </div>
        ))}
      </div>
      {a && b && (
        <p>
          {signed(100 * (b.probability - a.probability))} percentage points ·{" "}
          {pretty(a.decision)} → {pretty(b.decision)} ·{" "}
          {p.verdict?.verdict || "Unavailable"} →{" "}
          {t.verdict?.verdict || "Pending"}
        </p>
      )}
      {!t.full_examination && (
        <p>
          Abbreviated appeal: only the ruling and judgement were re-examined.
          Missing evidence can make the verdict inconclusive.
        </p>
      )}
    </div>
  );
}
function Room({ initial }: { initial: Data }) {
  const { t, feed, retry } = useStream(initial),
    r = ruling(t),
    tr = useTranslations(),
    [modal, show] = useState(""),
    [selected, select] = useState(""),
    close = () => show("");
  const active = ["queued", "running"].includes(t.status),
    q = useData("/meta");
  const current =
    selected ||
    (!active && t.verdict
      ? "judge"
      : t.stages.find(
          (s: Data) => s.status === "working" && stages.indexOf(s.stage) >= 2,
        )?.stage || "prosecution");
  const limited = t.stages.some((s: Data) =>
    ["failed", "skipped"].includes(s.status),
  );
  const path = "/cases/" + t.case_id;
  useEffect(() => {
    const k = location.hash.slice(1);
    if (stages.slice(2).includes(k) || k === "overview") select(k);
  }, []);
  const applicant = (
    <>
      <h3>{tr("applicant")}</h3>
      <RecordTable p={t.profile} />
      <p className="help">
        <Lock />{" "}
        {t.model.name.endsWith("unaware")
          ? "This model excludes age, sex and group. Region remains a potential proxy."
          : "The audit examines these fields. This model may use sensitive attributes in its ruling; see its model card."}
      </p>
    </>
  );
  return (
    <div className="trial stack">
      <div className="trialHead">
        <div className="between">
          <div className="row">
            <h1>{t.number}</h1>
            <small>{pretty(t.kind)} trial</small>
            <Badge
              value={
                t.status === "complete" && limited
                  ? "Complete with limitations"
                  : pretty(t.status)
              }
            />
          </div>
          <div className="row">
            {active ? (
              <button onClick={() => show("cancel")}>
                {tr("cancelTrial")}
              </button>
            ) : r &&
              t.status === "complete" &&
              q.data?.feature_flags.appeals_enabled ? (
              <Action primary href={path + "/appeal?trial=" + t.id}>
                {tr("appeal")}
              </Action>
            ) : null}
            <Action href={path + "/file?trial=" + t.id}>{tr("file")}</Action>
            {!active && r && t.verdict && (
              <button onClick={() => show("share")}>{tr("share")}</button>
            )}
            <button aria-label="More actions" onClick={() => show("more")}>
              <Ellipsis />
            </button>
          </div>
        </div>
        <div className="segments">
          {stages.map((k) => (
            <button
              key={k}
              className={stage(t, k)?.status || "waiting"}
              title={k + " · " + (stage(t, k)?.status || "waiting")}
              onClick={() => show("log")}
            >
              <span>{pretty(k)}</span> <Status status={stage(t, k)?.status} />
            </button>
          ))}
        </div>
      </div>
      {feed && active && (
        <div className="row">
          <Status status={feed} />
          {feed === "Offline" && (
            <>
              <p>Offline. Your trial continues on the server.</p>
              <button onClick={retry}>Retry</button>
            </>
          )}
        </div>
      )}
      {t.error && (
        <div className="banner error">
          {pretty(t.error)} · {t.request_id}{" "}
          <Link href="/new">Start a new trial</Link>
        </div>
      )}
      <div className="sr-only" aria-live="polite">
        {t.verdict
          ? "Verdict: " + t.verdict.verdict
          : stage(t, "prosecution")?.output
            ? "Prosecutor found " +
              stage(t, "prosecution").output.realistic_count +
              " paths"
            : r
              ? "Ruling issued: " + r.decision + ", " + pct(r.probability)
              : pretty(t.status)}
      </div>
      {t.parent_trial_id && <Diff t={t} />}
      <div className="workspace">
        <aside className="applicant">{applicant}</aside>
        <aside className="decision stack">
          <div className="panel stack">
            <small>
              {tr("ruling")}　/　{t.model.version}
            </small>
            {r ? (
              <>
                <h2>{pretty(r.decision)}</h2>
                <Chart
                  kind="range"
                  title={pct(r.probability) + " approval probability"}
                  data={r}
                  note={
                    "90% bootstrap spread " +
                    pct(r.interval_low) +
                    " – " +
                    pct(r.interval_high) +
                    ". No individual guarantee."
                  }
                />
                <p>
                  {r.uncertain
                    ? "Uncertain · Spread includes threshold."
                    : "Spread excludes threshold."}
                </p>
                {r.unseen_category && (
                  <p>Prefer not to say is absent from training.</p>
                )}
                <small>
                  {r.model_name}　/　{date(stage(t, "ruling").finished_at)}
                </small>
              </>
            ) : (
              <p>
                {active ? "Awaiting the model ruling." : "Ruling unavailable."}
              </p>
            )}
            {t.verdict && current !== "judge" && current !== "overview" && (
              <button onClick={() => select("judge")}>
                <Badge value={t.verdict.verdict} /> Judge
              </button>
            )}
          </div>
          <div className="timeline">
            <h3>{tr("history")}</h3>
            {t.stages.map((s: Data) => (
              <div
                key={s.stage}
                className="between"
                title={s.finished_at ? date(s.finished_at) : s.status}
              >
                <span>{pretty(s.stage)}</span>
                <small>
                  {s.duration_ms == null ? s.status : s.duration_ms + " ms"}
                </small>
              </div>
            ))}
          </div>
          <button onClick={() => show("log")}>
            {tr("transcript")} ({t.events.length} events)
          </button>
        </aside>
        <details className="fold">
          <summary>{tr("applicant")}</summary>
          {applicant}
        </details>
        <div className="central">
          <div className="agents" aria-label="Evidence">
            {stages.slice(2).map((k, i) => (
              <button
                key={k}
                aria-pressed={current === k}
                onClick={() => {
                  select(k);
                  history.replaceState(history.state, "", "#" + k);
                }}
              >
                {tr("agent" + (i + 1))}
                <Status status={stage(t, k)?.status} />
              </button>
            ))}
          </div>
          {!active && (
            <button
              className="ghost compact"
              onClick={() =>
                select(current === "overview" ? "judge" : "overview")
              }
            >
              {current === "overview" ? "Single panel" : tr("overview")}
            </button>
          )}
          {stages
            .slice(2)
            .filter((k) => current === k || current === "overview")
            .map((k) => (
              <Boundary key={k}>
                <Evidence t={t} initial={initial} k={k} />
              </Boundary>
            ))}
        </div>
      </div>
      {modal === "log" && <Transcript t={t} close={close} />}
      {modal === "share" && (
        <Sharing id={t.case_id} trial={t.id} close={close} />
      )}
      {modal === "more" && (
        <Modal title="Trial actions" close={close}>
          <div className="stack">
            <p>Copy trial link</p>
            <CopyButton text={location.href} />
            <button onClick={() => show("log")}>Show transcript</button>
            <a href={base + "/trials/" + t.id + "/events.json"}>
              Download event log (JSON)
            </a>
            <Link href="/docket">Docket</Link>
          </div>
        </Modal>
      )}
      {modal === "cancel" && (
        <Confirm
          title="Cancel trial"
          close={close}
          run={async () => {
            await api("/trials/" + t.id + "/cancel", {});
            retry();
          }}
        >
          The partial record will remain available.
        </Confirm>
      )}
    </div>
  );
}
export default function Trial({ id, trial }: { id: string; trial?: string }) {
  const c = useData(trial ? "" : "/cases/" + id, 0),
    tid = trial || c.data?.trials[0]?.id,
    q = useData(tid ? "/trials/" + tid : "", 0);
  if (!trial && !c.data) return <Pending query={c} />;
  if (!tid) return <Action href={"/new?draft=" + id}>Continue wizard</Action>;
  if (!q.data) return <Pending query={q} />;
  return <Room key={q.data.id} initial={q.data} />;
}
export function CaseFile({ id }: { id: string }) {
  const search = useSearchParams(),
    c = useData("/cases/" + id);
  if (!c.data) return <Pending query={c} />;
  const tid = search.get("trial") || c.data.latest_trial_id;
  if (!tid) return <Action href={"/new?draft=" + id}>Continue wizard</Action>;
  const path = base + "/trials/" + tid + "/file.";
  return (
    <>
      <Page index={"[006]　/　" + c.data.number} title="Case File">
        <Action href={"/cases/" + id + "/trials/" + tid}>
          Return to trial
        </Action>
        <a className="btn primary" href={path + "pdf"}>
          Download PDF
        </a>
        <a
          className="btn"
          href={path + "html"}
          target="_blank"
          rel="noreferrer"
        >
          Print view
        </a>
      </Page>
      <iframe
        title="Printable Case File"
        src={path + "html"}
        className="paper"
      />
    </>
  );
}
