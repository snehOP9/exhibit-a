import React from "react";
import { Button } from "../components/ui/button";
import {
  Badge,
  Page,
  Table,
  CopyButton,
  Tabs,
  Json,
  Action,
} from "../components/ui";
import "../styles/globals.css";
import "../styles/workspace.css";
const metadata = { title: "Archive/Components", component: Badge };
export default metadata;
export const Verdicts = {
  render: () => (
    <div className="row">
      {["UPHELD", "OVERTURNED", "INCONCLUSIVE", "Waiting", "Failed"].map(
        (value) => (
          <Badge value={value} key={value} />
        ),
      )}
    </div>
  ),
};
export const Controls = {
  render: () => (
    <div className="stack">
      <Page index="[001]" title="Action states" />
      <div className="row">
        <Action primary href="/new">
          New trial
        </Action>
        <Button>Save draft</Button>
        <Button disabled>Unavailable</Button>
        <Button aria-busy="true" disabled>
          Saving
        </Button>
        <Button variant="danger">Delete case</Button>
        <CopyButton text="EXHIBIT A" />
      </div>
      <label>
        Email
        <input type="email" />
      </label>
      <input type="range" aria-label="Age" />
      <div className="banner error">Record unavailable</div>
    </div>
  ),
};
export const Documents = {
  render: () => (
    <Tabs
      items={{
        Table: (
          <Table
            caption="Status vocabulary"
            data={[{ status: "Queued", meaning: "Awaiting worker" }]}
          />
        ),
        Record: <Json data={{ schema_version: 1 }} />,
      }}
    />
  ),
};
