"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSearchParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, ArrowRight } from "lucide-react";
import { api, Data, Failure, useData } from "@/lib/api";
import { fields, limits } from "@/lib/config";
import { Profile, profile } from "@/lib/schema";
import { pretty, num, display, pct } from "@/lib/format";
import { Confirm, Modal, Pending, Issue, Badge, usePrefs } from "./ui";

export type Field = (typeof fields)[number];
const groups = [[], [0, 1, 2, 3, 4], [7, 8, 12, 13, 10, 11, 9], [5, 6, 14], []];
const defaults = Object.fromEntries(fields.map((f) => [f.name, f.default]));
export function validate(p: Data) {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const k = f.name as keyof Profile;
    if (!profile.shape[k].safeParse(p[k]).success)
      errors[k] =
        f.min === null
          ? "Choose a valid option."
          : f.label +
            " must be between " +
            num(f.min) +
            " and " +
            num(f.max!) +
            (f.type === "int"
              ? ". Use whole numbers."
              : ". Use one decimal place.");
  }
  if (p.loan_amount > limits.loan * p.annual_income)
    errors.loan_amount =
      "This loan is unusually large for this income. The Prosecutor will avoid suggesting changes that break this limit.";
  if (p.existing_debt + p.loan_amount > limits.combined * p.annual_income)
    errors.existing_debt =
      "Combined debt must be at most 15 times annual income.";
  for (const k of ["employment_years", "credit_history_years"])
    if (p[k] > p.age - limits.start)
      errors[k] = "Years cannot exceed age minus 18.";
  if (p.employment_type === "unemployed" && p.employment_years !== 0)
    errors.employment_years = "Enter zero years when unemployed.";
  if (p.open_accounts > p.credit_history_years * limits.accounts + limits.extra)
    errors.open_accounts =
      "Maximum accounts = twice the years of credit history plus three.";
  return errors;
}
export function FieldInput({
  f,
  value,
  onChange,
  err,
  refData,
  blur,
}: {
  f: Field;
  value: any;
  onChange: (n: any) => void;
  err?: string | undefined;
  refData?: Data | undefined;
  blur?: () => void;
}) {
  const [editing, edit] = useState<string | null>(null);
  const lang = usePrefs((x) => x.lang),
    id = f.name,
    label = f.labels[lang],
    radio = ["employment_type", "sex"].includes(id);
  const range = (n: number) => (100 * (n - f.min!)) / (f.max! - f.min!) + "%";
  const hindi = [
    "आयु वर्ग और निष्पक्षता की जाँच में उपयोग होता है। अपील में बदला नहीं जा सकता।",
    "निष्पक्षता की जाँच के लिए निश्चित मान।",
    "काल्पनिक समूह किसी वास्तविक समुदाय को नहीं दर्शाते।",
    "क्षेत्र अन्य विशेषताओं का अप्रत्यक्ष संकेत हो सकता है।",
    "पूरी की गई औपचारिक शिक्षा के वर्ष।",
    "रोज़गार का मुख्य प्रकार चुनें।",
    "18 वर्ष की आयु के बाद काम की अवधि। बेरोज़गार होने पर शून्य भरें।",
    "एक वर्ष की कुल आय।",
    "इस ऋण से पहले का बकाया।",
    "18 वर्ष की आयु के बाद का ऋण इतिहास।",
    "सक्रिय ऋण खातों की संख्या।",
    "पिछले 12 महीनों में विलंबित भुगतान।",
    "माँगी गई राशि रुपये में।",
    "ऋण चुकाने की अवधि।",
    "ऋण का उद्देश्य चुनें।",
  ];
  const info = (
    <>
      <p id={id + "-help"} className="help">
        {lang === "hi" ? hindi[fields.indexOf(f)] : f.help_text}
      </p>
      {err && (
        <p className="error help" id={id + "-error"} role="alert">
          {err}
        </p>
      )}
    </>
  );
  const attrs = {
    "aria-invalid": !!err,
    "aria-describedby": id + "-help" + (err ? " " + id + "-error" : ""),
    id,
  };
  if (radio)
    return (
      <fieldset id={id} tabIndex={-1}>
        <legend>{label}</legend>
        <div className="row">
          {f.categories.map((v) => (
            <label className="radio" key={v}>
              <input
                type="radio"
                name={id}
                checked={value === v}
                onChange={() => onChange(v)}
              />
              {pretty(v)}
            </label>
          ))}
        </div>
        {info}
      </fieldset>
    );
  return (
    <div className="field">
      <label htmlFor={id}>
        {label} {f.unit !== "none" && <small> / {f.unit}</small>}
      </label>
      {f.categories.length ? (
        <select
          {...attrs}
          value={value}
          onChange={(e) =>
            onChange(
              id === "loan_term_months"
                ? Number(e.target.value)
                : e.target.value,
            )
          }
        >
          {f.categories.map((v) => (
            <option key={v} value={v}>
              {pretty(v)}
            </option>
          ))}
        </select>
      ) : (
        <>
          <div className="numeric">
            <input
              {...attrs}
              inputMode="decimal"
              value={editing ?? (Number.isFinite(value) ? num(value) : "")}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const raw = e.target.value.replaceAll(",", "");
                edit(raw);
                onChange(/^\d+(\.\d*)?$/.test(raw) ? Number(raw) : NaN);
              }}
              onBlur={() => {
                if (Number.isFinite(value)) edit(null);
                blur?.();
              }}
              onKeyDown={(e) => {
                if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                  e.preventDefault();
                  const next = Math.min(
                    f.max!,
                    Math.max(
                      f.min!,
                      (value || 0) + (e.key === "ArrowUp" ? 1 : -1) * f.step!,
                    ),
                  );
                  edit(String(next));
                  onChange(next);
                }
              }}
            />
            <input
              aria-label={label + " slider"}
              type="range"
              min={f.min!}
              max={f.max!}
              step={f.step!}
              value={Number.isFinite(value) ? value : f.min!}
              style={
                refData
                  ? {
                      background:
                        "linear-gradient(to right,transparent " +
                        range(refData.low) +
                        ",var(--accent-soft) " +
                        range(refData.low) +
                        " " +
                        range(refData.high) +
                        ",transparent " +
                        range(refData.high) +
                        ")",
                    }
                  : {}
              }
              onChange={(e) => {
                edit(null);
                onChange(+e.target.value);
              }}
            />
          </div>
          <small>
            {num(f.min!)} – {num(f.max!)}
            {refData &&
              "　/　Typical " + num(refData.low) + " – " + num(refData.high)}
          </small>
        </>
      )}
      {info}
    </div>
  );
}
export function RecordTable({ p, list = fields }: { p: Data; list?: Field[] }) {
  const lang = usePrefs((x) => x.lang);
  return (
    <dl className="profile">
      {list
        .filter((f) => f.name in p)
        .map((f) => (
          <div key={f.name}>
            <dt>
              {f.immutable && <Lock size={13} />} {f.labels[lang]}{" "}
              <small>{f.class}</small>
            </dt>
            <dd>{display(f.name, p[f.name])}</dd>
          </div>
        ))}
    </dl>
  );
}
export function Estimate({ p, mid }: { p: Data; mid: string }) {
  const [result, set] = useState<Data>(),
    [err, error] = useState<unknown>(),
    [pending, wait] = useState(true);
  const json = JSON.stringify(p),
    valid = !Object.keys(validate(p)).length;
  useEffect(() => {
    const ctrl = new AbortController();
    wait(true);
    error(null);
    const timer = setTimeout(() => {
      if (valid && mid)
        api(
          "/cases/preview-ruling",
          { model_id: mid, profile: JSON.parse(json) },
          "POST",
          undefined,
          ctrl.signal,
        )
          .then((x) => {
            if (!ctrl.signal.aborted) {
              set(x);
              wait(false);
            }
          })
          .catch((e) => {
            if (!ctrl.signal.aborted) error(e);
          });
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [json, mid, valid]);
  return (
    <div className="panel stack">
      <small>ESTIMATE　/　PREVIEW ONLY</small>
      <h3>
        Loan to income ·{" "}
        {p.annual_income && Number.isFinite(p.loan_amount)
          ? (p.loan_amount / p.annual_income).toFixed(1) + "×"
          : "Unavailable"}
      </h3>
      {!valid ? (
        <p>Resolve the highlighted values before preview.</p>
      ) : err ? (
        <Issue error={err} />
      ) : (
        <>
          <div aria-live="polite">
            {pending
              ? result
                ? "Updating · Previous estimate"
                : "Calculating…"
              : "Latest estimate"}
          </div>
          {result && (
            <>
              <h2>{pct(result.probability)}</h2>
              <p>
                {pretty(result.decision)} · 90% spread{" "}
                {pct(result.interval_low)} – {pct(result.interval_high)} ·
                Threshold {pct(result.threshold)}{" "}
                {result.uncertain && "· Uncertain"}
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}
export default function Wizard() {
  const q = useSearchParams(),
    resume = useRef(q.get("draft")).current,
    models = useData("/models", 300000),
    draft = useData(resume ? "/cases/" + resume : ""),
    source = useData(q.get("source") ? "/public/cases/" + q.get("source") : "");
  if (!models.data) return <Pending query={models} />;
  if (resume && !draft.data) return <Pending query={draft} />;
  if (q.get("source") && !source.data) return <Pending query={source} />;
  if (!models.data.items.length)
    return <p className="banner">No eligible model is available.</p>;
  return (
    <Form
      items={models.data.items}
      initial={draft.data || {}}
      prefill={source.data?.prefill || {}}
    />
  );
}
function Form({
  items,
  initial,
  prefill,
}: {
  items: Data[];
  initial: Data;
  prefill: Data;
}) {
  const q = useSearchParams(),
    router = useRouter(),
    t = useTranslations(),
    hi = usePrefs((x) => x.lang === "hi");
  const [step, go] = useState(
      Math.min(5, Math.max(1, Number(q.get("step")) || initial.step || 1)),
    ),
    [max, allow] = useState(step);
  const [mid, choose] = useState(
    initial.model_id ||
      items.find((x) => x.id === q.get("model"))?.id ||
      items[0]!.id,
  );
  const model = useData("/models/" + mid, 300000);
  const [card, show] = useState<Data>(),
    [cancel, ask] = useState(false),
    [busy, wait] = useState(false),
    [consent, agree] = useState(false);
  const [touched, touch] = useState<string[]>([]),
    [err, error] = useState<unknown>(),
    [state, status] = useState(""),
    [revision, bump] = useState(0);
  const form = useForm<Profile>({
    resolver: zodResolver(profile),
    defaultValues: { ...defaults, ...prefill, ...initial.profile },
  });
  const p: Data = useWatch({ control: form.control }),
    bad = validate(p),
    draft = useRef<string>(initial.id || ""),
    creating = useRef<Promise<Data> | null>(null),
    trialKey = useRef(""),
    saveChain = useRef(Promise.resolve()),
    latest = useRef(0);
  const steps = hi
    ? ["मॉडल", "आवेदक", "वित्त", "संदर्भ", "समीक्षा"]
    : ["Model", "Applicant", "Finances", "Context", "Review"];
  const headings = hi
    ? [
        "किस मॉडल की जाँच करें?",
        "आवेदक का विवरण दें।",
        "वित्तीय विवरण दें।",
        "संदर्भ जोड़ें।",
        "विवरण की समीक्षा करें।",
      ]
    : [
        "Which model will be put on trial?",
        "Describe the applicant.",
        "Describe the finances.",
        "Add context.",
        "Review the profile.",
      ];
  function dirty() {
    latest.current++;
    bump((n) => n + 1);
    status("Unsaved");
    agree(false);
    error(null);
  }
  function navigate(n: number) {
    go(n);
    allow(Math.max(max, n));
    const params = new URLSearchParams(location.search);
    params.set("step", String(n));
    if (draft.current) params.set("draft", draft.current);
    history.replaceState(history.state, "", "?" + params);
    window.scrollTo(0, 0);
    dirty();
  }
  function save() {
    const version = latest.current;
    const payload = {
      model_id: mid,
      step,
      profile: Object.fromEntries(
        Object.entries(form.getValues()).filter(
          ([k, v]) => profile.shape[k as keyof Profile].safeParse(v).success,
        ),
      ),
    };
    const work = async () => {
      status("Saving…");
      try {
        if (!draft.current) {
          creating.current ??= api(
            "/cases",
            payload,
            "POST",
            crypto.randomUUID(),
          );
          const x = await creating.current;
          draft.current = x.id;
          const params = new URLSearchParams(location.search);
          params.set("draft", x.id);
          history.replaceState(history.state, "", "?" + params);
        } else
          await api("/cases/" + draft.current + "/draft/autosave", payload);
        if (latest.current === version)
          status(
            Object.keys(payload.profile).length !== fields.length
              ? "Unsaved · Correct invalid values"
              : "Saved " +
                  new Date().toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
          );
      } catch (e) {
        creating.current = null;
        status("Unsaved · Save failed");
        error(e);
        throw e;
      }
    };
    const job = saveChain.current.then(work);
    saveChain.current = job.catch(() => {});
    return job;
  }
  const autosave = useEffectEvent(() => save().catch(() => {}));
  useEffect(() => {
    if (!revision || busy || state !== "Unsaved") return;
    const timer = setTimeout(() => autosave(), 2000);
    return () => clearTimeout(timer);
  }, [revision, busy, state]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[role=dialog]"))
        ask(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  function focus(k: string) {
    touch((x) => [...x, k]);
    requestAnimationFrame(() => document.getElementById(k)?.focus());
  }
  async function next() {
    const key = Object.keys(bad).find(
      (k) =>
        step === 5 ||
        groups[step - 1]!.includes(fields.findIndex((f) => f.name === k)),
    );
    if (key) {
      if (step === 5)
        navigate(
          groups.findIndex((a) =>
            a.includes(fields.findIndex((f) => f.name === key)),
          ) + 1,
        );
      focus(key);
      return;
    }
    if (step < 5) {
      navigate(max === 5 ? 5 : step + 1);
      return;
    }
    if (!consent || busy || !(await form.trigger())) return;
    wait(true);
    error(null);
    try {
      await save();
      trialKey.current ||= crypto.randomUUID();
      const result = await api(
        "/cases/" + draft.current + "/trials",
        { kind: "original" },
        "POST",
        trialKey.current,
      );
      router.push(result.trial_url);
    } catch (e) {
      wait(false);
      if (e instanceof Failure && e.data.errors?.[0]) {
        const k = e.data.errors[0].field;
        const index = groups.findIndex((a) =>
          a.includes(fields.findIndex((f) => f.name === k)),
        );
        if (index >= 0) {
          navigate(index + 1);
          focus(k);
        }
      }
      error(e);
    }
  }
  return (
    <div className="wizard">
      {step === 1 && (
        <div className="banner">
          {process.env.NEXT_PUBLIC_DEMO_END
            ? hi
              ? `केवल काल्पनिक जानकारी दें। डेमो का डेटा ${process.env.NEXT_PUBLIC_DEMO_END} से पहले डाउनलोड कर लें।`
              : `Use fictional details only. Export your cases before the demo database expires on ${process.env.NEXT_PUBLIC_DEMO_END}.`
            : hi
            ? "यह एक काल्पनिक ऋण परिदृश्य है। वास्तविक निजी जानकारी न दें। प्रोफ़ाइल 30 दिनों तक रखी जाती है।"
            : "This is a synthetic lending scenario. Do not enter real personal information. Profiles are kept for 30 days unless you delete them sooner."}
        </div>
      )}
      <div className="between">
        <small className="index">
          [00{step} / 005]　{steps[step - 1]}
        </small>
        <div className="row">
          <small role="status">{state}</small>
          <button
            disabled={busy || state === "Saving…"}
            onClick={() => save().catch(() => {})}
          >
            {t("save")}
          </button>
          <button
            className="ghost"
            onClick={() =>
              state.startsWith("Unsaved") ? ask(true) : router.push("/docket")
            }
          >
            {t("cancel")}
          </button>
        </div>
      </div>
      <nav aria-label="Steps" className="steps">
        {steps.map((s, i) => (
          <button
            key={s}
            aria-current={step === i + 1 ? "step" : undefined}
            disabled={i >= max || busy}
            onClick={() => navigate(i + 1)}
          >
            0{i + 1} <span>{s}</span>
          </button>
        ))}
      </nav>
      <div className="progress">
        <i style={{ width: step * 20 + "%" }} />
      </div>
      <h1>{headings[step - 1]}</h1>
      <div className={step === 3 || step === 4 ? "split" : "stack"}>
        <div className="stack formBody">
          {step === 1 &&
            items.map((x) => (
              <div
                className={"panel between " + (mid === x.id ? "chosen" : "")}
                key={x.id}
              >
                <label>
                  <input
                    type="radio"
                    name="model"
                    checked={mid === x.id}
                    onChange={() => {
                      choose(x.id);
                      dirty();
                    }}
                  />
                  {x.name}　<Badge value={x.version} />
                </label>
                <button className="ghost" onClick={() => show(x)}>
                  {t("viewCard")}
                </button>
                <p>
                  {x.features.includes("age")
                    ? "Uses all 15 features, including age, sex and synthetic group."
                    : "Excludes age, sex and group. Region remains a proxy."}
                </p>
              </div>
            ))}
          {groups[step - 1]!.map((i) => {
            const f = fields[i]!,
              k = f.name;
            return (
              <FieldInput
                key={k}
                f={f}
                value={p[k]}
                refData={model.data?.reference?.[k]}
                err={touched.includes(k) ? bad[k] : undefined}
                blur={() => touch((x) => [...x, k])}
                onChange={(v) => {
                  form.setValue(k as keyof Profile, v);
                  dirty();
                }}
              />
            );
          })}
          {step === 5 && (
            <>
              <div className="cols">
                {steps.slice(0, 4).map((s, i) => (
                  <div className="panel" key={s}>
                    <div className="between">
                      <h3>{s}</h3>
                      <button
                        className="compact"
                        onClick={() => navigate(i + 1)}
                      >
                        {t("edit")}
                      </button>
                    </div>
                    {i ? (
                      <RecordTable
                        p={p}
                        list={groups[i]!.map((n) => fields[n]!)}
                      />
                    ) : (
                      <p>
                        {model.data?.name} · {model.data?.version}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <label className="banner">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => agree(e.target.checked)}
                />
                {t("consent")}
              </label>
            </>
          )}
        </div>
        {(step === 3 || step === 4) && (
          <aside className="sticky">
            <Estimate p={p} mid={mid} />
          </aside>
        )}
      </div>
      {!!err && <Issue error={err} />}
      <div className="between actions">
        <button
          disabled={step === 1 || busy}
          onClick={() => navigate(step - 1)}
        >
          {t("back")}
        </button>
        <button
          className="primary"
          aria-busy={busy}
          disabled={busy || (step === 5 && !consent)}
          onClick={next}
        >
          {step === 5 ? t("begin") : t("next")} <ArrowRight />
        </button>
      </div>
      {card && (
        <Modal title={card.name} close={() => show(undefined)}>
          <p>{card.intended_use}</p>
          <p>{card.out_of_scope_use}</p>
          <p>{card.limitations.join(" ")}</p>
          <p>
            Threshold {pct(card.threshold)} · {card.calibration_method} · AUC{" "}
            {card.metrics_summary.roc_auc.toFixed(3)}
          </p>
        </Modal>
      )}
      {cancel && (
        <Confirm
          title="Leave intake"
          close={() => ask(false)}
          run={async () => router.push("/docket")}
        >
          Unsaved changes will be lost. Saved drafts stay in your Docket.
        </Confirm>
      )}
    </div>
  );
}
