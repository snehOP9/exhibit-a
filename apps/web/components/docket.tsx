"use client";
import { useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Data, api } from "@/lib/api";
import { date, pretty } from "@/lib/format";
import { Badge, Action, Confirm, Page, Pending, Task } from "./ui";
import { Sharing } from "./share";

export default function Docket({ hall = false }: { hall?: boolean }) {
  const q = useSearchParams(),
    pathname = usePathname(),
    router = useRouter(),
    t = useTranslations();
  const [del, remove] = useState<Data>(),
    [share, set] = useState<Data>();
  const path = (hall ? "/public/cases" : "/cases") + "?" + q.toString();
  const result = useInfiniteQuery({
    queryKey: [path],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      api(path + "&cursor=" + pageParam, undefined, "GET", undefined, signal),
    getNextPageParam: (x) => x.next_cursor,
    staleTime: hall ? 60000 : 30000,
    // Do not restore a previously published record after moderation.
    gcTime: hall ? 0 : 300000,
    refetchOnMount: hall ? "always" : true,
    refetchOnWindowFocus: hall ? "always" : true,
    refetchInterval: hall ? 15000 : 5000,
  });
  function filter(k: string, list: string[]) {
    return (
      <label>
        {pretty(k)}
        <select
          value={q.get(k) || ""}
          onChange={(e) => {
            const params = new URLSearchParams(q);
            if (e.target.value) params.set(k, e.target.value);
            else params.delete(k);
            router.push(pathname + "?" + params, { scroll: false });
          }}
        >
          {k !== "sort" && <option value="">All</option>}
          {list.map((v) => (
            <option value={v} key={v}>
              {pretty(v)}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const items: Data[] = result.data?.pages.flatMap((x) => x.items) || [];
  return (
    <>
      <Page
        index={hall ? "[003]　HALL" : "[005]　DOCKET"}
        title={t(hall ? "hall" : "cases")}
        lead={
          hall
            ? "Shared trials, anonymised. Each case is a record of one ruling and its examination."
            : "Cases from this browser. Export a Case File to keep a copy."
        }
      >
        <Action primary href="/new">
          {t("new")}
        </Action>
      </Page>
      <div className="row filters">
        {filter("verdict", ["UPHELD", "OVERTURNED", "INCONCLUSIVE"])}
        {hall ? (
          <>
            {filter("decision", ["approved", "declined"])}
            {filter("sort", ["newest", "most_appealed", "most_paths"])}
          </>
        ) : (
          filter("status", ["draft", "running", "complete", "failed", "hidden"])
        )}
        <Link href={pathname}>{t("filters")}</Link>
      </div>
      {result.error || !result.data ? (
        <Pending query={result} />
      ) : !items.length ? (
        <div className="panel stack">
          <h3>
            {hall
              ? t("emptyHall")
              : q.size
                ? "No cases match these filters."
                : t("emptyCases")}
          </h3>
          {q.size ? (
            <Action href={pathname}>Reset filters</Action>
          ) : (
            <Action href="/new" primary>
              Start a trial
            </Action>
          )}
        </div>
      ) : (
        <>
          <div className={hall ? "grid" : "directory"}>
            {items.map((x) =>
              hall ? (
                <article key={x.slug} className="panel stack">
                  <div className="between">
                    <code>{x.number}</code>
                    <Badge value={x.verdict} />
                  </div>
                  <small>{date(x.created_at)}</small>
                  <h3>
                    {x.headline
                      ? "A change in " +
                        pretty(x.headline).toLowerCase() +
                        " is part of a path to a different ruling."
                      : x.paths === 0
                        ? "No realistic path found within this search."
                        : "Counterfactual evidence unavailable."}
                  </h3>
                  <p>
                    {pretty(x.decision)} · {x.appeals} appeals
                  </p>
                  <Action href={"/share/" + x.slug}>Open case</Action>
                </article>
              ) : (
                <article key={x.id} className="directoryRow">
                  <div>
                    <h3>{x.number}</h3>
                    <small>{date(x.created_at)}</small>
                  </div>
                  <div>
                    <p>{x.title || "Applicant: " + x.number + " profile"}</p>
                    <small>
                      {x.trials_count || 0} trials ·{" "}
                      {x.is_hidden ? "Hidden by moderator" : pretty(x.status)}{" "}
                      {x.error && pretty(x.error)}
                    </small>
                  </div>
                  <div>
                    {x.latest_verdict && <Badge value={x.latest_verdict} />}
                  </div>
                  <div className="row">
                    <Action
                      href={
                        x.status === "draft"
                          ? "/new?draft=" + x.id
                          : "/cases/" + x.id + "/trials/" + x.latest_trial_id
                      }
                    >
                      {x.status === "draft" ? "Continue wizard" : "Open"}
                    </Action>
                    <details>
                      <summary>Actions</summary>
                      <div className="stack">
                        <Task
                          run={async () => {
                            const record = await api("/cases/" + x.id);
                            const copy = await api("/cases", {
                              profile: record.profile,
                            });
                            router.push("/new?draft=" + copy.id);
                          }}
                        >
                          Duplicate
                        </Task>
                        {x.latest_verdict && (
                          <button onClick={() => set(x)}>Share</button>
                        )}
                        <button className="danger" onClick={() => remove(x)}>
                          Delete
                        </button>
                      </div>
                    </details>
                  </div>
                </article>
              ),
            )}
          </div>
          <div className="between pager">
            <small>
              Showing {items.length} of {result.data.pages[0]?.total}
            </small>
            {result.hasNextPage && (
              <button
                disabled={result.isFetchingNextPage}
                onClick={() => result.fetchNextPage()}
              >
                Load more
              </button>
            )}
          </div>
        </>
      )}
      {del && (
        <Confirm
          title={"Delete " + del.number}
          close={() => remove(undefined)}
          run={async () => {
            await api("/cases/" + del.id, undefined, "DELETE");
            await result.refetch();
          }}
        >
          All trials, evidence and public links for this case will be removed.
        </Confirm>
      )}
      {share && (
        <Sharing
          id={share.id}
          trial={share.latest_trial_id}
          close={() => set(undefined)}
        />
      )}
    </>
  );
}
