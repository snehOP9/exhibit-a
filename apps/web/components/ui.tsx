"use client";
import { Component, ReactNode, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { X, Copy, Check, AlertCircle, ArrowRight } from "lucide-react";
import Link from "next/link";
import { create } from "zustand";
import { Data, Failure } from "@/lib/api";
import { pretty } from "@/lib/format";
import { Button } from "./ui/button";

type Preferences = {
  theme: string;
  motion: string;
  density: string;
  lang: "en" | "hi";
};
const defaults: Preferences = {
  theme: "dark",
  motion: "system",
  density: "comfortable",
  lang: "en",
};
export const usePrefs = create<
  Preferences & { set: (x: Partial<Preferences>) => void }
>((set, get) => ({
  ...defaults,
  set(x) {
    set(x);
    localStorage.exhibit = JSON.stringify(get());
  },
}));
export function useReduced() {
  const [os, set] = useState(false),
    motion = usePrefs((x) => x.motion);
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion:reduce)"),
      update = () => set(q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  return motion === "on" || (motion === "system" && os);
}
export function Page({
  index,
  title,
  lead,
  children,
}: {
  index: string;
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="pageHead">
      <div>
        <small className="index">{index}</small>
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </div>
      <div className="row">{children}</div>
    </div>
  );
}
export function Action({
  href,
  children,
  primary = false,
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <Button asChild variant={primary ? "primary" : "secondary"}>
      <Link href={href}>
        {children}
        {primary && <ArrowRight />}
      </Link>
    </Button>
  );
}
export function Modal({
  title,
  close,
  children,
  danger = false,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  danger?: boolean;
  drawer?: boolean;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          aria-describedby={undefined}
          className={"modal " + (drawer ? "drawer" : "")}
          onEscapeKeyDown={(e) => {
            if (danger) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (danger) e.preventDefault();
          }}
        >
          <div className="between">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon" aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Confirm({
  title,
  children,
  close,
  run,
  word = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  run: () => Promise<unknown>;
  word?: boolean;
}) {
  const [input, set] = useState("");
  return (
    <Modal title={title} danger close={close}>
      <p>{children}</p>
      {word && (
        <label>
          Type DELETE
          <input value={input} onChange={(e) => set(e.target.value)} />
        </label>
      )}
      <div className="row">
        <button onClick={close}>Cancel</button>
        <Task
          disabled={word && input !== "DELETE"}
          className="danger"
          run={async () => {
            await run();
            close();
          }}
        >
          {title}
        </Task>
      </div>
    </Modal>
  );
}
export function Task({
  run,
  children,
  disabled = false,
  className = "",
}: {
  run: () => Promise<unknown>;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const [busy, set] = useState(false),
    [err, error] = useState<unknown>();
  return (
    <>
      <Button
        className={className}
        disabled={disabled || busy}
        aria-busy={busy}
        onClick={async () => {
          set(true);
          error(null);
          try {
            await run();
          } catch (e) {
            error(e);
          } finally {
            set(false);
          }
        }}
      >
        {children}
      </Button>
      {!!err && <Issue error={err} />}
    </>
  );
}
export function Issue({
  error,
  retry,
}: {
  error: unknown;
  retry?: (() => unknown) | undefined;
}) {
  const f = error instanceof Failure ? error : null;
  return (
    <div role="alert" className="banner error">
      <AlertCircle />{" "}
      {error instanceof Error ? error.message : "This record could not load."}{" "}
      {f?.wait ? "Retry in " + f.wait + " seconds." : ""}{" "}
      {f?.data.errors?.map((x: Data) => x.message).join(" ")}{" "}
      <small>{f?.data.request_id}</small>{" "}
      {retry && <button onClick={() => retry()}>Retry</button>}{" "}
      <Link href="/docket">Docket</Link>
    </div>
  );
}
export function Pending({
  query,
}: {
  query: { error: unknown; refetch: () => unknown };
}) {
  const [slow, setSlow] = useState(false);
  const hi = usePrefs((prefs) => prefs.lang === "hi");
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(timer);
  }, []);
  return query.error ? (
    <Issue error={query.error} retry={query.refetch} />
  ) : (
    <div className="skeleton" role="status">
        {slow && process.env.NEXT_PUBLIC_DEMO_END
          ? hi
            ? "डेमो सर्वर शुरू हो रहा है। इसमें एक या दो मिनट लग सकते हैं।"
            : "Waiting for the demo server. After a period of inactivity it can take a minute or two to start."
          : hi ? "रिकॉर्ड लोड हो रहा है…" : "Loading record…"}
    </div>
  );
}
export function Badge({ value }: { value?: string | null }) {
  return (
    <span
      className={"badge " + (value || "").toLowerCase().replaceAll(" ", "-")}
    >
      {value || "Pending"}
    </span>
  );
}
export function CopyButton({ text }: { text: string }) {
  const [done, set] = useState(false);
  return (
    <button
      className="compact"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        set(true);
        setTimeout(() => set(false), 1500);
      }}
      aria-live="polite"
    >
      {done ? (
        <>
          <Check /> Copied
        </>
      ) : (
        <>
          <Copy /> Copy
        </>
      )}
    </button>
  );
}
export function Json({ data }: { data: unknown }) {
  const value = JSON.stringify(data, null, 2);
  return (
    <div>
      <CopyButton text={value} />
      <pre>{value}</pre>
    </div>
  );
}
export function Tabs({ items }: { items: Record<string, ReactNode> }) {
  const keys = Object.keys(items),
    signature = keys.join("|"),
    [active, set] = useState(keys[0]!);
  useEffect(() => {
    const list = signature.split("|");
    const change = () =>
      set(
        list.find((k) => k.toLowerCase() === location.hash.slice(1)) ||
          list[0]!,
      );
    change();
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [signature]);
  return (
    <TabsPrimitive.Root
      value={active}
      onValueChange={(k) => {
        set(k);
        history.replaceState(history.state, "", "#" + k.toLowerCase());
      }}
    >
      <TabsPrimitive.List className="tabs">
        {keys.map((k) => (
          <TabsPrimitive.Trigger value={k} key={k}>
            {k}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
      {keys.map((k) => (
        <TabsPrimitive.Content className="pane" value={k} key={k}>
          {items[k]}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}
export function Table({ data, caption }: { data: Data[]; caption: string }) {
  const [sort, set] = useState(""),
    [dir, flip] = useState(1);
  const keys = Object.keys(data[0] || {});
  const list = sort
    ? [...data].sort(
        (a, b) =>
          dir *
          String(a[sort]).localeCompare(String(b[sort]), "en", {
            numeric: true,
          }),
      )
    : data;
  if (!data.length) return <p>{caption} · No records.</p>;
  return (
    <div className="tableWrap" tabIndex={0} role="region" aria-label={caption}>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {keys.map((k) => (
              <th
                key={k}
                aria-sort={
                  k === sort ? (dir === 1 ? "ascending" : "descending") : "none"
                }
              >
                <button
                  className="ghost"
                  onClick={() => {
                    set(k);
                    flip(sort === k ? -dir : 1);
                  }}
                >
                  {pretty(k)} {sort === k ? (dir === 1 ? "↑" : "↓") : "↕"}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((x, i) => (
            <tr key={i}>
              {keys.map((k) => (
                <td key={k} data-label={pretty(k)}>
                  {x[k] == null
                    ? "Unavailable"
                    : typeof x[k] === "boolean"
                      ? x[k]
                        ? "Yes"
                        : "No"
                      : x[k]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export class Boundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed
      ? this.props.fallback || (
          <p role="alert">
            Evidence display unavailable. <a href="/docket">Return to Docket</a>
          </p>
        )
      : this.props.children;
  }
}
