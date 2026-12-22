"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, Data, useData } from "@/lib/api";
import { pretty, date } from "@/lib/format";
import {
  Action,
  Badge,
  CopyButton,
  Modal,
  Task,
  Pending,
  Issue,
  Page,
} from "./ui";
import { RecordTable } from "./wizard";

function Projection({ data }: { data: Data }) {
  return (
    <div className="stack">
      <div className="banner">
        Shared by an anonymous user. Anonymised: age in decades, income in
        bands.
      </div>
      <small>
        {data.number}　/　{date(data.created_at)}　/　{data.model.name} ·{" "}
        {data.model.version}
      </small>
      <div className="between">
        <h3>Ruling · {pretty(data.decision)}</h3>
        <Badge value={data.verdict} />
      </div>
      <p>{data.redaction} Other visible fields may allow inferences.</p>
      <RecordTable p={data.profile} />
      <p>
        {data.paths == null
          ? "Search unavailable."
          : data.paths + " realistic paths found."}{" "}
        · {data.appeals} appeals
      </p>
    </div>
  );
}
export function Sharing({
  id,
  trial,
  close,
}: {
  id: string;
  trial: string;
  close: () => void;
}) {
  const query = useData("/cases/" + id, 0);
  if (!query.data)
    return (
      <Modal title="Share case" close={close}>
        <Pending query={query} />
      </Modal>
    );
  return <ShareForm record={query.data} trial={trial} close={close} />;
}
function ShareForm({
  record,
  trial,
  close,
}: {
  record: Data;
  trial: string;
  close: () => void;
}) {
  const [options, set] = useState<Data>({
    include_group: false,
    include_sex: false,
    include_prefill: false,
    include_file_download: false,
    ...record.settings,
    anonymise: true,
    trial_id: trial,
    public: true,
  });
  const [publicUrl, url] = useState(
    record.is_public ? location.origin + "/share/" + record.slug : "",
  );
  const [preview, show] = useState<Data>(),
    client = useQueryClient();
  const path = "/cases/" + record.id + "/share";
  return (
    <Modal title={"Share " + record.number} close={close}>
      <div className="stack">
        <p>
          Anyone with the link or access to the Hall can see the published
          record. Review it before publishing.
        </p>
        {[
          "include_group",
          "include_sex",
          "include_prefill",
          "include_file_download",
        ].map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={options[k]}
              onChange={(e) => {
                set({ ...options, [k]: e.target.checked });
                show(undefined);
              }}
            />
            {pretty(k)}
          </label>
        ))}
        {!preview ? (
          <Task run={async () => show(await api(path + "-preview", options))}>
            Preview public record
          </Task>
        ) : (
          <>
            <Projection data={preview} />
            <Task
              className="primary"
              run={async () => {
                const result = await api(path, options);
                url(result.url);
                show(undefined);
                client.invalidateQueries();
              }}
            >
              Publish to Hall
            </Task>
          </>
        )}
        {publicUrl && (
          <>
            <a href={publicUrl}>{publicUrl}</a>
            <CopyButton text={publicUrl} />
            <Task
              run={async () => {
                await api(path, { ...options, public: false });
                url("");
                client.invalidateQueries();
              }}
            >
              Stop sharing
            </Task>
          </>
        )}
      </div>
    </Modal>
  );
}
export function Shared({ slug }: { slug: string }) {
  const query = useData("/public/cases/" + slug, 0);
  if (!query.data || query.error)
    return query.error ? (
      <Issue error={query.error} retry={query.refetch} />
    ) : (
      <Pending query={query} />
    );
  const data = query.data;
  return (
    <article className="reading">
      <Page index="[003] / READ-ONLY" title={"Case " + data.number} />
      <Projection data={data} />
      <div className="row">
        <Action
          primary
          href={"/new" + (data.include_prefill ? "?source=" + slug : "")}
        >
          Make your own
        </Action>
        {data.include_file_download && (
          <a
            className="btn"
            href={"/api/v1/public/cases/" + slug + "/file.pdf"}
          >
            Download Case File (PDF)
          </a>
        )}
      </div>
    </article>
  );
}
