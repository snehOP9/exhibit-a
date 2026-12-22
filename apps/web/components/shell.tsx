"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { ReactNode, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Sun,
  Moon,
  Command,
  Languages,
  House,
  Files,
  Plus,
  Library,
  Menu,
  UserRound,
  X,
} from "lucide-react";
import { useData } from "@/lib/api";
import { Modal, usePrefs } from "./ui";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
const routes = ["docket", "new", "hall", "models", "method"];
const foot = {
  Product: ["docket", "new", "hall"],
  Learn: ["models", "method", "about"],
  Legal: ["privacy", "terms", "grievance", "legal/licences"],
  Author: ["snehraunak.in", "settings"],
};
export default function Shell({
  version,
  children,
}: {
  version: string;
  children: ReactNode;
}) {
  const [client] = useState(
      () =>
        new QueryClient({
          defaultOptions: { queries: { staleTime: 30000, retry: false } },
        }),
    ),
    prefs = usePrefs();
  useEffect(() => {
    try {
      usePrefs.getState().set(JSON.parse(localStorage.exhibit || "{}"));
    } catch {}
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme:light)"),
      update = () => {
        const d = document.documentElement;
        d.lang = prefs.lang;
        d.dataset.theme =
          prefs.theme === "system"
            ? media.matches
              ? "light"
              : "dark"
            : prefs.theme;
        d.dataset.density = prefs.density;
        d.dataset.motion = prefs.motion;
      };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [prefs]);
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider
        locale={prefs.lang}
        messages={prefs.lang === "hi" ? hi : en}
        timeZone="Asia/Kolkata"
      >
        <Chrome version={version}>{children}</Chrome>
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}
function Chrome({
  children,
  version,
}: {
  children: ReactNode;
  version: string;
}) {
  const path = usePathname(),
    router = useRouter(),
    t = useTranslations(),
    prefs = usePrefs(),
    me = useData("/auth/me"),
    meta = useData("/meta");
  const [sheet, show] = useState(""),
    [query, find] = useState(""),
    [selected, select] = useState(0),
    [dismiss, hide] = useState(false);
  const workflow = path === "/new" || path.endsWith("/appeal"),
    privateCase = path.startsWith("/cases/"),
    root = privateCase ? "docket" : path.split("/")[1] || "home";
  const prior = useRef(path),
    header = useRef<HTMLElement>(null),
    marker = useRef<HTMLSpanElement>(null);
  const user = me.data?.user;
  const canSignIn = me.data && me.data.transport !== "disabled";
  const accountLabel = user || !canSignIn ? t("account") : t("signin");
  function theme() {
    prefs.set({
      theme:
        document.documentElement.dataset.theme === "dark" ? "light" : "dark",
    });
  }
  function locale() {
    prefs.set({ lang: prefs.lang === "hi" ? "en" : "hi" });
    location.reload();
  }
  useEffect(() => {
    show("");
    hide(Number(localStorage.dismiss) > Date.now());
    const h = document.querySelector<HTMLElement>("main h1");
    if (prior.current !== path && h && !location.hash) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
    prior.current = path;
  }, [path]);
  useEffect(() => {
    function move() {
      const nav = header.current?.querySelector("nav"),
        el = nav?.querySelector<HTMLElement>("[aria-current]");
      if (marker.current) {
        marker.current.style.width = (el?.offsetWidth || 0) + "px";
        marker.current.style.transform =
          "translateX(" + (el?.offsetLeft || 0) + "px)";
      }
    }
    const resize = new ResizeObserver(move);
    if (header.current) resize.observe(header.current);
    document.fonts.ready.then(move);
    move();
    function scroll() {
      if (scrollY > 84 || scrollY < 36)
        header.current?.classList.toggle("scrolled", scrollY > 84);
    }
    window.addEventListener("scroll", scroll, { passive: true });
    scroll();
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", scroll);
    };
  }, [path, prefs.lang]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.isComposing ||
        document.querySelector("[role=dialog]") ||
        (e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable]",
        )
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show("search");
      } else if (e.key === "?") show("help");
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    find("");
    select(0);
  }, [sheet]);
  const links = [
    ...routes,
    "settings",
    "about",
    "theme",
    ...(privateCase ? ["file", "trialRoom"] : []),
  ].filter((k) =>
    (
      k +
      " " +
      t(k) +
      " " +
      (
        {
          docket: "cases history",
          new: "start create",
          hall: "gallery browse",
          method: "rules explain",
          models: "compare registry",
        } as Record<string, string>
      )[k]
    )
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  function go(k: string) {
    show("");
    if (k === "theme") theme();
    else
      router.push(
        k === "file"
          ? "/cases/" + path.split("/")[2] + "/file"
          : k === "trialRoom"
            ? "/cases/" + path.split("/")[2]
            : "/" + k,
      );
  }
  const nav = (k: string, child?: ReactNode) => (
    <Link
      key={k}
      href={k === "home" ? "/" : "/" + k}
      aria-current={root === k ? "page" : undefined}
      onClick={() => show("")}
    >
      {child || t(k)}
    </Link>
  );
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="headspace">
        <header ref={header} className="top">
          <div className="frame between">
            <Link href="/" className="brand" aria-label="Exhibit A home">
              <svg viewBox="0 0 24 24" width="24" height="24">
                <path
                  stroke="currentColor"
                  strokeWidth="2"
                  fill="none"
                  d="M2 2h20v20H2zM12 6v12"
                />
              </svg>
              EXHIBIT A
            </Link>
            <nav aria-label="Primary">
              {routes.map((k) => nav(k))}
              <span ref={marker} />
            </nav>
            <div className="utilities">
              <button
                className="icon desktop"
                aria-label={t("search")}
                title="Ctrl / ⌘ K"
                onClick={() => show("search")}
              >
                <Command />
              </button>
              <button
                className="ghost locale"
                aria-label={
                  prefs.lang === "en"
                    ? "EN · English / हिन्दी"
                    : "हि · हिन्दी / English"
                }
                onClick={locale}
              >
                <Languages />
                {prefs.lang === "en" ? "EN" : "हि"}
              </button>
              <button className="icon" aria-label={t("theme")} onClick={theme}>
                <Moon className="moon" />
                <Sun className="sun" />
              </button>
              <button
                className="ghost account"
                onClick={() => show("account")}
                aria-label={accountLabel}
              >
                <UserRound />
                {accountLabel}
              </button>
            </div>
          </div>
        </header>
      </div>
      {meta.data?.feature_flags.maintenance && (
        <div role="alert" className="banner">
          Maintenance · {meta.data.feature_flags.message_key}
        </div>
      )}
      <main
        id="main"
        className={"frame " + (privateCase || root === "admin" ? "wide" : "")}
        key={path}
      >
        {children}
      </main>
      <div className="end">
        <div className="frame">
          {(!dismiss || workflow || privateCase) && (
            <div className="disclaimer">
              <Link href="/method#limits">{t("disclosure")}</Link>
              {!workflow && !privateCase && (
                <button
                  className="icon"
                  aria-label="Dismiss for 24 hours"
                  onClick={() => {
                    localStorage.dismiss = Date.now() + 86400000;
                    hide(true);
                  }}
                >
                  <X />
                </button>
              )}
            </div>
          )}
          <footer>
            {Object.entries(foot).map(([title, keys]) => (
              <div key={title}>
                <small>{title}</small>
                {keys.map((k) => (
                  <Link
                    key={k}
                    href={k.includes(".") ? "https://" + k : "/" + k}
                  >
                    {k in en ? t(k) : k.split("/").pop()}
                  </Link>
                ))}
              </div>
            ))}
          </footer>
          <div className="between credit">
            <a href="https://snehraunak.in">Built by Sneh Raunak</a>
            <small>DATA → MODELS → SYSTEMS　/　{version}</small>
          </div>
        </div>
      </div>
      {!workflow && (
        <nav className="mobileNav" aria-label="Mobile">
          {nav(
            "home",
            <>
              <House />
              {t("home")}
            </>,
          )}
          {nav(
            "docket",
            <>
              <Files />
              {t("docket")}
            </>,
          )}
          {nav(
            "new",
            <>
              <Plus />
              {t("newShort")}
            </>,
          )}
          {nav(
            "hall",
            <>
              <Library />
              {t("shortHall")}
            </>,
          )}
          <button onClick={() => show("more")}>
            <Menu />
            {t("more")}
          </button>
        </nav>
      )}
      {sheet && (
        <Modal
          title={sheet === "help" ? "Keyboard shortcuts" : t(sheet)}
          close={() => show("")}
        >
          {sheet === "search" ? (
            <>
              <input
                aria-label={t("search")}
                value={query}
                autoFocus
                role="combobox"
                aria-controls="results"
                aria-expanded
                aria-activedescendant={
                  links.length ? "item" + selected : undefined
                }
                onChange={(e) => {
                  find(e.target.value);
                  select(0);
                }}
                onKeyDown={(e) => {
                  if (!links.length) return;
                  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                    e.preventDefault();
                    select(
                      (selected +
                        (e.key === "ArrowUp" ? -1 : 1) +
                        links.length) %
                        links.length,
                    );
                  }
                  if (e.key === "Enter") go(links[selected]!);
                }}
              />
              <small>{links.length} results</small>
              <div role="listbox" id="results">
                {links.map((k, i) => (
                  <button
                    id={"item" + i}
                    role="option"
                    aria-selected={selected === i}
                    key={k}
                    onClick={() => go(k)}
                  >
                    {t(k)}
                  </button>
                ))}
              </div>
            </>
          ) : sheet === "help" ? (
            <p>
              <kbd>Ctrl / ⌘ K</kbd> {t("search")}
              <br />
              <kbd>?</kbd> Shortcuts
              <br />
              <kbd>Esc</kbd> Close dialog
            </p>
          ) : (
            <div className="stack">
              {user ? <p>{user.email}</p> : canSignIn && nav("signin")}
              {user?.role === "admin" && (
                <Link href="/admin">Administration</Link>
              )}
              {["models", "method", "about", "settings"].map((k) => nav(k))}
              <button onClick={theme}>
                {t("theme")} · {prefs.theme}
              </button>
              <button onClick={locale}>English / हिन्दी · {prefs.lang}</button>
              <small>{prefs.density}</small>
              <button onClick={() => show("search")}>
                {t("search")}　<kbd>⌘ K</kbd>
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
