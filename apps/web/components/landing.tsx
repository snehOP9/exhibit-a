"use client";
import { useState, useEffect, useRef, useId } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowUpRight,
  Play,
  Pause,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Check,
  LockKeyhole,
} from "lucide-react";
import { Action, useReduced, usePrefs } from "./ui";
import { Data } from "@/lib/api";
import { names, roles, stages, pct, pretty } from "@/lib/format";

function Scale({ r }: { r: Data }) {
  const id = useId(),
    p = r.probability * 400,
    l = r.interval_low * 400,
    h = r.interval_high * 400,
    t = r.threshold * 400;
  return (
    <figure className="scale" aria-describedby={id}>
      <svg
        viewBox="0 0 400 66"
        width="100%"
        role="img"
        aria-label="Probability scale from zero to one hundred percent"
      >
        <path d="M0 28H400" stroke="var(--border-2)" />
        {Array.from({ length: 101 }, (_, i) => (
          <path
            key={i}
            d={
              "M" + 4 * i + " 27v-" + (i % 10 === 0 ? 17 : i % 5 === 0 ? 11 : 5)
            }
            stroke={i % 5 ? "var(--decorative-muted)" : "var(--text-2)"}
          />
        ))}
        <rect x={l} width={h - l} y={4} height={31} fill="var(--accent-soft)" />
        <path d={"M" + l + " 29H" + h} strokeWidth={3} stroke="var(--accent)" />
        <path
          d={"M" + p + " 3V36m-4 -35h8l-4 5z"}
          fill="var(--accent)"
          stroke="var(--accent)"
          strokeWidth={2}
        />
        <path
          d={"M" + t + " 0V38"}
          stroke="currentColor"
          strokeDasharray="3 2"
        />
        <g fill="var(--text-2)" fontSize="13" fontFamily="Plex,monospace">
          <text y="54">0%</text>
          <text x={t} y="54" textAnchor="middle">
            {pct(r.threshold)} threshold
          </text>
          <text y="54" x="400" textAnchor="end">
            100%
          </text>
        </g>
      </svg>
      <figcaption id={id}>
        90% spread　{pct(r.interval_low)} – {pct(r.interval_high)}
      </figcaption>
    </figure>
  );
}
function Playback({ data, hero = false }: { data: Data; hero?: boolean }) {
  const events: Data[] = data.events,
    end = events.length - 1;
  const entries = events.filter((e) => e.type === "narration.completed");
  const r = events.find((e) => e.ruling)?.ruling;
  const reduced = useReduced(),
    motion = usePrefs((x) => x.motion);
  const [step, set] = useState(hero ? end : 0),
    [playing, play] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [visible, see] = useState(true);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => see(!!e?.isIntersecting));
    io.observe(box.current!);
    const change = () => see(!document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", change);
    };
  }, []);
  useEffect(() => {
    if (
      !hero ||
      reduced ||
      motion === "on" ||
      matchMedia("(prefers-reduced-motion:reduce)").matches
    )
      return;
    set(events.findIndex((e) => e.ruling));
    play(true);
  }, [events, hero, motion, reduced]);
  useEffect(() => {
    if (reduced) {
      play(false);
      if (hero) set(end);
    }
  }, [reduced, hero, end]);
  useEffect(() => {
    if (!playing || !visible) return;
    if (step >= end) {
      play(false);
      return;
    }
    const next = hero
      ? events.findIndex((e, i) => i > step && (e.text || e.verdict))
      : step + 1;
    const timer = setTimeout(
      () => set(next < 0 ? end : next),
      hero ? 1250 : 780,
    );
    return () => clearTimeout(timer);
  }, [playing, step, visible, end, events, hero]);
  const current = events[step]!,
    shown = events.slice(0, step + 1),
    verdict = shown.find((e) => e.verdict)?.verdict;
  function jump(n: number) {
    play(false);
    set(Math.max(0, Math.min(end, n)));
  }
  const controls = (
    <div className="playControls">
      <button
        className="icon"
        aria-label={playing ? "Pause" : "Play"}
        onClick={() => {
          if (step === end) set(hero ? events.findIndex((e) => e.ruling) : 0);
          play(!playing);
        }}
      >
        {playing ? <Pause /> : <Play />}
      </button>
      <button
        className="icon"
        aria-label="Restart"
        onClick={() => {
          set(hero ? events.findIndex((e) => e.ruling) : 0);
          play(true);
        }}
      >
        <RotateCcw />
      </button>
    </div>
  );
  return (
    <div className={hero ? "folio" : "record"} ref={box}>
      <div className="between folioTop">
        <small>
          <i className="square" /> {data.number}　/　RECORDED TRIAL
        </small>
        {controls}
      </div>
      {hero ? (
        <>
          <div className="rulingRead">
            <div>
              <small>Model ruling</small>
              <h3>{pretty(r.decision)}</h3>
            </div>
            <div>
              <small>Approval probability</small>
              <b>{pct(r.probability)}</b>
            </div>
          </div>
          <Scale r={r} />
          <div>
            {names.map((name, i) => {
              const done = shown.some((e) => e.seq === entries[i]?.seq),
                active =
                  playing &&
                  i === entries.filter((x) => x.seq <= step + 1).length;
              return (
                <div className={"entry " + (active ? "active" : "")} key={name}>
                  <small>0{i + 1}</small>
                  {name}
                  <span />
                  {done ? (
                    <Check aria-label="Done" />
                  ) : (
                    <small>{active ? "Examining" : "Waiting"}</small>
                  )}
                </div>
              );
            })}
          </div>
          <div className="between result">
            <small>Verdict</small>
            {verdict ? (
              <b className={"miniStamp " + verdict.toLowerCase()}>{verdict}</b>
            ) : (
              <small>Awaiting evidence</small>
            )}
          </div>
          {reduced && <small>Recorded trial, {data.number}.</small>}
        </>
      ) : (
        <>
          <div className="cols">
            <div>
              <small>
                EVENT {current.seq} / {events.length}
              </small>
              <h3>
                {pretty(current.stage || "System")} ·{" "}
                {pretty(current.type.replace(".", " "))}
              </h3>
              <p>
                {current.text ||
                  (current.ruling
                    ? pretty(current.ruling.decision) +
                      " · " +
                      pct(current.ruling.probability)
                    : current.verdict)}
              </p>
            </div>
            <div>
              {verdict ? (
                <b className={"stamp " + verdict.toLowerCase()}>{verdict}</b>
              ) : (
                <p>Verdict pending in this frame.</p>
              )}
            </div>
          </div>
          <div className="scrub">
            <button
              aria-label="Previous"
              disabled={!step}
              onClick={() => jump(step - 1)}
            >
              <ChevronLeft />
            </button>
            <input
              type="range"
              value={step}
              min="0"
              max={end}
              aria-label="Recorded event"
              onChange={(e) => jump(+e.target.value)}
            />
            <button
              aria-label="Next"
              disabled={step === end}
              onClick={() => jump(step + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
export default function Landing({ recording }: { recording: Data | null }) {
  const t = useTranslations(),
    hi = usePrefs((x) => x.lang === "hi");
  const unavailable = <p>Recorded trial unavailable.</p>;
  return (
    <>
      <div className="hero">
        <div className="intro">
          <small className="index">
            <span>[000]</span> SIGNAL SYSTEM / EXHIBIT A
          </small>
          <h1>
            {t("hero")}
            <br />
            {t("second")}
            <em>.</em>
          </h1>
          <p>{t("lead")}</p>
          <div className="row calls">
            <Action primary href="/new">
              {t("start")}
            </Action>
            <Action href="/hall">{t("browse")}</Action>
          </div>
          <small className="disclose">
            <LockKeyhole />
            {hi
              ? t("disclosure")
              : "Synthetic data · Educational · Not a real decision system."}
          </small>
        </div>
        {recording ? <Playback data={recording} hero /> : unavailable}
      </div>
      <section className="chapter">
        <div className="chapterTitle">
          <small>[001]</small>
          <h2>{t("how")}</h2>
          <Link href="/method">
            {t("method")} <ArrowUpRight />
          </Link>
        </div>
        <div className="roles">
          {names.map((name, i) => (
            <Link key={name} href={"/method#" + stages[i + 2]}>
              <div className="between">
                <small>
                  0{i + 1} /{" "}
                  {["RECOURSE", "ATTRIBUTION", "FAIRNESS", "VERDICT"][i]}
                </small>
                <ArrowUpRight />
              </div>
              <h3>
                {hi
                  ? ["अभियोजक", "बचाव पक्ष", "विशेषज्ञ गवाह", "न्यायाधीश"][i]
                  : name}
              </h3>
              <p>
                {hi
                  ? [
                      "निर्णय बदलने वाले छोटे और यथार्थवादी बदलाव खोजता है।",
                      "SHAP और LIME की व्याख्याओं की तुलना करता है।",
                      "संवेदनशील मान बदलकर निष्पक्षता की जाँच करता है।",
                      "प्रकाशित नियमों के अनुसार निष्कर्ष देता है।",
                    ][i]
                  : roles[i]}
              </p>
            </Link>
          ))}
        </div>
      </section>
      <section className="chapter">
        <div className="chapterTitle">
          <small>[002]</small>
          <h2>Recorded trial</h2>
        </div>
        {recording ? <Playback data={recording} /> : unavailable}
        <p>
          This is a recorded trial.{" "}
          <Link href="/new">Run your own from the intake form.</Link>
        </p>
      </section>
      <section className="chapter cols">
        <div>
          <small className="index">[003]　WHY THIS MATTERS</small>
          <blockquote>
            A ruling you cannot question is not a ruling you can trust.
          </blockquote>
        </div>
        <div>
          <p>
            Accuracy describes many predictions together. It cannot tell you
            what moved this one across a threshold.
          </p>
          <p>
            A tree explanation follows the model’s structure. A local
            approximation measures nearby behaviour. Their accounts can differ.
          </p>
          <p>
            The Judge applies a published sequence of rules. Anyone can check
            the result against the same evidence.
          </p>
        </div>
      </section>
      <section className="chapter between">
        <small className="index">[004]　STACK</small>
        <div className="row">
          {["LightGBM", "SHAP", "LIME", "DiCE", "FastAPI", "Next.js"].map(
            (x) => (
              <Link className="mono" href="/about#stack" key={x}>
                {x}
              </Link>
            ),
          )}
        </div>
      </section>
      <section className="chapter between">
        <div>
          <small className="index">[005]　START</small>
          <h2>About three minutes, no account needed.</h2>
        </div>
        <Link className="btn primary" href="/new">
          Start a trial <ArrowRight />
        </Link>
      </section>
    </>
  );
}
