"use client";
import { ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { rules, generator, limits } from "@/lib/config";
import { pretty, pct } from "@/lib/format";
import { Page, CopyButton, Table } from "./ui";
const sections: [string, string, ReactNode][] = [
  [
    "trial",
    "What a trial is",
    <p key="trial">
      An applicant is a synthetic profile. A versioned classifier issues a
      ruling. Four agents examine it, then a published rule determines whether
      the ruling survives. Appeals create new trials with a link to the prior
      evidence.
    </p>,
  ],
  [
    "data",
    "The data",
    <div key="data">
      <p>
        Generator v1 draws {generator.n_rows.toLocaleString("en-IN")} synthetic
        rows with seed {generator.seed}. We fit an intercept offset before
        drawing labels to target {pct(generator.target)} approvals. The
        training, validation and test splits contain 70%, 15% and 15% of rows.
      </p>
      <p>
        We subtract {generator.delta} from the latent score when synthetic group
        G3 intersects South. North is correlated with group. This creates a
        proxy path through region. These labels have no real community
        counterpart. The model card reports the realised gap, which can be
        smaller than the target. Generator draws outside intake limits remain in
        training and evaluation.
      </p>
      <p>
        Age, sex and group are sensitive and immutable. Region is also fixed.
        Only actionable fields may change in an appeal.
      </p>
    </div>,
  ],
  [
    "model",
    "The model",
    <div key="model">
      <p>
        LightGBM combines decision trees. We select isotonic or Platt
        calibration by validation Brier score. Approval probability is the
        estimated chance of a positive synthetic label. The threshold belongs to
        the artifact. The aware classifier can use sensitive attributes. Its
        unaware counterpart excludes them and keeps region.
      </p>
      <p>
        Each bootstrap model uses the calibrator fitted on the original
        validation split. The 5th and 95th percentiles of 50 calibrated
        bootstrap refits define the 90% spread. Touching or crossing the
        threshold sets uncertainty. Model comparison uses the same first 500
        held-out records in their stored order. A TEST identifier describes a
        position in that panel.
      </p>
    </div>,
  ],
  [
    "prosecution",
    "The Prosecutor",
    <div key="p">
      <p>
        DiCE random sampling with seed 42 searches up to 2,000 candidates,
        changing actionable inputs within training percentiles 5–95. We keep up
        to three of the twenty lowest-effort flips. A finite search may miss
        valid paths.
      </p>
      <p>
        Effort sums absolute numeric changes divided by training median absolute
        deviation. One schema step substitutes for zero deviation. Changing a
        category costs one.
      </p>
      <p>
        Loan ≤ {limits.loan} × income. Combined debt ≤ {limits.combined} ×
        income. Employment and credit history cannot exceed age minus{" "}
        {limits.start}. Unemployment means zero employment years, with a ₹
        {limits.unemployed.toLocaleString("en-IN")} counterfactual income cap.
        Account count cannot exceed twice the credit history plus three.
      </p>
    </div>,
  ],
  [
    "defense",
    "The Defense",
    <div key="d">
      <p>
        TreeSHAP breaks the raw log-odds into a base and signed changes. The
        sigmoid converts the total to an uncalibrated probability. Native
        categorical tree paths use LightGBM’s exact TreeSHAP contributions. LIME
        fits a local approximation to calibrated probability using 2,000
        samples. The units differ.
      </p>
      <p>
        Agreement v{rules.agreement_version} ranks five distinct features per
        method by absolute magnitude with schema order breaking ties. Divide the
        count shared with matching nonzero signs by the larger set size. High ≥{" "}
        {rules.high}, moderate ≥ {rules.moderate}, otherwise low. Empty inputs
        give no score and low credibility. This heuristic cannot establish
        causation.
      </p>
    </div>,
  ],
  [
    "expert",
    "The Expert Witness",
    <div key="e">
      <p>
        Flip tests substitute each other sex or synthetic group and each other
        age-band midpoint (24, 34, 44, 57, 72), holding other fields fixed. An
        impossible substitution is marked. A probability movement over{" "}
        {pct(rules.sensitivity)} is flagged even without a flip.
      </p>
      <p>
        We select {rules.k} nearest test profiles using Euclidean distance on
        training-standardized actionable values, with fixed category indices. A
        median distance above the 90th percentile of training nearest-neighbor
        distances flags an unusual profile.
      </p>
      <p>
        Selection rate is approvals divided by group size. The true positive
        rate uses only positive labels and needs at least two. Demographic
        parity difference is the largest minus smallest eligible selection rate.
        Equal opportunity uses true positive rates. The impact ratio divides the
        lowest selection rate by the highest, and is undefined for a zero
        maximum.
      </p>
      <p>
        Groups need {rules.minimum} members and each attribute needs two
        qualifying groups. We use {rules.resamples} stratified bootstrap draws.
        A material gap requires a parity difference ≥ {pct(rules.material)} with
        the lower 95% interval endpoint above zero. The four-fifths flag below{" "}
        {rules.ratio} alone cannot overturn a ruling.
      </p>
    </div>,
  ],
  [
    "judge",
    "The Judge",
    <div key="j">
      <p>
        Rule version {rules.version}. The first matching row wins. S means
        missing ruling, F a sensitive flip, U uncertainty, M a material gap, D
        unreliable or missing attribution, and E a missing, skipped or wholly
        insufficient audit. Recourse adds a note only.
      </p>
      {rules.rules.map((r) => (
        <div id={r.id} key={r.id} className="path">
          <small>
            {r.id}　/　{r.when.split("").join(" and ") || "Otherwise"} →{" "}
            {r.verdict}
          </small>
          <p>{pretty(r.reason)}</p>
        </div>
      ))}
    </div>,
  ],
  [
    "limits",
    "Limitations",
    <p key="l">
      This educational demo accepts synthetic profiles only. No real decision is
      made. A prediction spread does not guarantee an individual outcome. A
      model can rely on proxies even when direct sensitive fields are removed. A
      verdict describes a ruling under these tests. No legal, financial or
      medical advice is provided.
    </p>,
  ],
  [
    "glossary",
    "Glossary",
    <Table
      key="g"
      caption="Trial vocabulary"
      data={Object.entries({
        Ruling: "Decision, probability, spread and threshold.",
        Verdict: "Rule-based assessment of the ruling.",
        Recourse: "A realistic path to a different decision.",
        Attribution: "A feature contribution or local weight.",
        Appeal: "A linked trial changing actionable fields.",
        Narration: "Testimony based on structured evidence.",
      }).map(([term, meaning]) => ({ term, meaning }))}
    />,
  ],
  [
    "sources",
    "Licences and sources",
    <Link key="s" href="/legal/licences">
      Software, data and font sources
    </Link>,
  ],
  [
    "changes",
    "Changelog",
    <p key="c">
      21 Dec 2026 · Method v1.0. Initial synthetic lending model, signed overlap
      and conservative missing-evidence rules.
    </p>,
  ],
];
export default function Method() {
  const [active, set] = useState("trial");
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) set(e.target.id);
        }),
      { rootMargin: "-10% 0px -65%" },
    );
    document.querySelectorAll("article section").forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return (
    <>
      <Page
        index="[002]　/　REFERENCE"
        title="Method"
        lead="Ruling → Evidence → Verdict"
      >
        <ActionLink />
      </Page>
      <div className="reference">
        <nav className="sticky" aria-label="Contents">
          {sections.map(([id, title]) => (
            <a
              className={id === active ? "active" : ""}
              key={id}
              href={"#" + id}
            >
              {title}
            </a>
          ))}
        </nav>
        <article className="reading">
          {sections.map(([id, title, body]) => (
            <section key={id} id={id}>
              <div className="between">
                <h2>{title}</h2>
                <CopyButton
                  text={
                    typeof location === "undefined"
                      ? ""
                      : location.origin + "/method#" + id
                  }
                />
              </div>
              {body}
            </section>
          ))}
        </article>
      </div>
    </>
  );
}
function ActionLink() {
  return <Link href="/models">Model registry ↗</Link>;
}
const pages: Record<string, [string, ReactNode]> = {
  about: [
    "About EXHIBIT A",
    <div key="a">
      <p>
        A courtroom for black-box models. Built by{" "}
        <a href="https://snehraunak.in">Sneh Raunak</a> to make individual
        decisions, competing explanations and their limits inspectable.
      </p>
      <p>
        The lending population is generated locally, including a documented
        interaction between synthetic group and region. No real lending records
        are used.
      </p>
      <h2 id="stack">Stack</h2>
      <p>
        Next.js and FastAPI serve the interface and trial API. PostgreSQL
        preserves evidence. Redis and arq coordinate workers. LightGBM,
        TreeSHAP, LIME and DiCE supply the measurements.
      </p>
      <Link href="/method">Read the method</Link>
    </div>,
  ],
  privacy: [
    "Privacy notice",
    <div key="p">
      <p>
        Use only synthetic profiles. Session cookies identify this browser.
        Signing in stores an email address and account sessions. Rate controls
        use hashed network identifiers. We use no advertising trackers.
      </p>
      <p>
        {process.env.NEXT_PUBLIC_DEMO_END
          ? `This anonymous demo database expires on ${process.env.NEXT_PUBLIC_DEMO_END}. Export your research before then. Email sign-in and hosted narration are disabled.`
          : "Anonymous cases expire after 30 days. Account cases remain until deletion."}{" "}
        Delete individual cases in Docket or export and delete your
        data in Settings. Deletion removes the active record and public link.
        Copies already downloaded by others remain outside our control. Backup
        expiry depends on the deployment.
      </p>
      <p>
        Publication is optional. Age and income are banded. Group and sex need
        separate permission. Remaining details can still allow inference.
        Optional provider narration sends limited structured evidence to
        Anthropic when enabled. Magic links use the configured mail transport.
      </p>
      <Link href="/grievance">Raise a concern</Link>
    </div>,
  ],
  terms: [
    "Terms of use",
    <p key="t">
      Educational use only. Use synthetic information. Do not use this
      application for lending, hiring, admissions, insurance or any decision
      about a real person. Do not upload personal records or use public records
      to identify anyone. Model explanations are limited approximations.
    </p>,
  ],
  grievance: [
    "Grievance contact",
    <p key="g">
      For a privacy, correction or deletion concern, use the author’s{" "}
      <a href="https://snehraunak.in">published contact page</a>. Quote only the
      request ID or case number. Never send a sign-in token or a real applicant
      profile. A dedicated grievance address has not been verified.
    </p>,
  ],
  licences: [
    "Third-party licences",
    <div key="l">
      <p>Local fonts are distributed under the SIL Open Font License.</p>
      <ul>
        {["archivo", "ibm-plex-mono", "noto-sans-devanagari"].map((k) => (
          <li key={k}>
            <a href={"/fonts/" + k + "-LICENSE"}>{k} · licence</a>
          </li>
        ))}
      </ul>
      <p>
        The synthetic generator is documented in{" "}
        <Link href="/method#data">Method</Link>. See the distribution notices
        for software authors and licence terms.
      </p>
      <a href="/notices.txt">Software notices</a>
    </div>,
  ],
  "500": [
    "Service unavailable",
    <Link key="r" href="/">
      Return home
    </Link>,
  ],
};
export function Reading({ name }: { name: string }) {
  const page = pages[name]!;
  return (
    <article className="reading">
      <Page index="[008]　/　21 DEC 2026" title={page[0]} />
      {page[1]}
    </article>
  );
}
