"use client";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, useData, base } from "@/lib/api";
import {
  Page,
  Tabs,
  Task,
  Confirm,
  Pending,
  Action,
  usePrefs,
  Issue,
} from "./ui";
import { pretty } from "@/lib/format";
export default function Settings() {
  const me = useData("/auth/me", 0),
    [del, ask] = useState(false),
    [message, notify] = useState(""),
    prefs = usePrefs(),
    client = useQueryClient();
  if (!me.data) return <Pending query={me} />;
  const user = me.data.user;
  function choice(
    k: "theme" | "density" | "motion" | "lang",
    label: string,
    options: string[],
  ) {
    return (
      <label>
        {label}
        <select
          value={prefs[k]}
          onChange={(e) => {
            prefs.set({ [k]: e.target.value });
            if (k === "lang") location.reload();
          }}
        >
          {options.map((x) => (
            <option value={x} key={x}>
              {x === "hi" ? "हिन्दी" : x === "en" ? "English" : pretty(x)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <div className="reading">
      <Page
        index="[009]　/　PREFERENCES"
        title={prefs.lang === "hi" ? "सेटिंग" : "Settings"}
      />
      {message && (
        <p role="status" className="banner">
          {message}
        </p>
      )}
      <Tabs
        items={{
          Account: (
            <div className="stack">
              {user ? (
                <>
                  <p>{user.email}</p>
                  {me.data.anonymous_cases > 0 && (
                    <Task
                      run={async () => {
                        const x = await api("/account/merge-session", {});
                        notify("Moved " + x.moved + " cases.");
                        client.invalidateQueries();
                      }}
                    >
                      Merge session cases into account
                    </Task>
                  )}
                  <Task
                    run={async () => {
                      await api("/auth/sign-out", {});
                      client.clear();
                      location.replace("/settings");
                    }}
                  >
                    Sign out
                  </Task>
                </>
              ) : (
                <>
                  <p>Anonymous session · {me.data.anonymous_cases} cases</p>
                  {me.data.transport !== "disabled" && (
                    <Action href="/signin">Sign in</Action>
                  )}
                </>
              )}
            </div>
          ),
          Data: (
            <div className="stack">
              <p>
                {process.env.NEXT_PUBLIC_DEMO_END
                  ? `Export your cases before the demo database expires on ${process.env.NEXT_PUBLIC_DEMO_END}. You can delete them sooner.`
                  : "Anonymous cases are deleted after 30 days. Account data remains until you delete it."}
              </p>
              <a href={base + "/account/export"}>Export my data</a>
              <button className="danger" onClick={() => ask(true)}>
                Delete all my data
              </button>
            </div>
          ),
          Appearance: (
            <div className="stack">
              {choice("theme", "Theme", ["system", "dark", "light"])}
              {choice("density", "Density", ["comfortable", "compact"])}
              {choice("motion", "Reduce motion", ["system", "on", "off"])}
            </div>
          ),
          Language: choice("lang", "Language", ["en", "hi"]),
        }}
      />
      {del && (
        <Confirm
          word
          title="Delete all my data"
          close={() => ask(false)}
          run={async () => {
            const result = await api("/account/delete", { confirm: "DELETE" });
            if (result.status === "complete") {
              client.clear();
              notify("Deletion complete.");
            } else notify("Deletion accepted.");
          }}
        >
          This removes your account, sessions, cases, trials, evidence and
          shared records. This cannot be undone.
        </Confirm>
      )}
    </div>
  );
}
export function Signin() {
  const [email, set] = useState(""),
    [sent, send] = useState(""),
    [seconds, time] = useState(0),
    [busy, wait] = useState(false),
    [err, error] = useState<unknown>();
  const me = useData("/auth/me");
  useEffect(() => {
    if (!seconds) return;
    const id = setTimeout(() => time(seconds - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);
  if (!me.data) return <Pending query={me} />;
  if (me.data.transport === "disabled")
    return (
      <Page
        index="[009] / ACCOUNT"
        title="Anonymous session"
        lead="Email sign-in is unavailable on this demo. You can still run trials and return to your Docket in this browser."
      >
        <Action href="/docket">Docket</Action>
        <Action primary href="/new">
          New trial
        </Action>
      </Page>
    );
  return (
    <div className="reading">
      <Page
        index="[009]　/　ACCOUNT"
        title={
          sent
            ? sent === "local"
              ? "Check the local mailbox"
              : "Check your inbox"
            : "Sign in"
        }
        lead="We send a single-use link valid for 15 minutes. We do not send marketing email."
      />
      {me.data?.transport === "local" && (
        <div className="banner">
          Local test transport. Sign-in links are written to .local/mail on the
          server. No external email is sent.
        </div>
      )}
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (seconds || busy) return;
          wait(true);
          error(null);
          try {
            const data = await api("/auth/magic-link", { email });
            send(data.transport);
            time(60);
          } catch (e) {
            error(e);
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          Email
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button
          disabled={busy || !!seconds}
          className="primary"
          aria-busy={busy}
        >
          {sent
            ? "Resend" + (seconds ? " · " + seconds + "s" : "")
            : "Send sign-in link"}
        </button>
        {!!err && <Issue error={err} />}
        <Link href="/privacy">Privacy notice</Link>
      </form>
    </div>
  );
}
export function Verify() {
  const [err, error] = useState<unknown>(),
    once = useRef(false),
    router = useRouter(),
    client = useQueryClient();
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const token =
      new URLSearchParams(location.hash.slice(1)).get("token") ||
      new URLSearchParams(location.search).get("token");
    history.replaceState({}, "", "/signin/verify");
    if (!token) {
      error(new Error("The link is incomplete."));
      return;
    }
    api("/auth/verify", { token })
      .then(() => api("/account/merge-session", {}))
      .then(() => {
        client.clear();
        router.replace("/docket");
      })
      .catch(error);
  }, [router, client]);
  return (
    <div className="reading">
      <h1>{err ? "Sign-in unavailable" : "Verifying link…"}</h1>
      {!!err && (
        <>
          <Issue error={err} />
          <Action href="/signin">Request a new link</Action>
        </>
      )}
    </div>
  );
}
