"""Produce the labelled recording only from a local, synthetic trial."""

import time

import httpx
from app.db import cfg, prod
from exhibit_ml.schema import ROOT, dump, spec

if prod:
    raise RuntimeError("Use a local database")
c = httpx.Client(
    base_url="http://127.0.0.1:8000/api/v1/", headers={"Origin": cfg.frontend_origin}, timeout=60
)


def post(path, data):
    r = c.post(path, json=data)
    if r.is_error:
        raise RuntimeError(r.text)
    return r.json()


p = {k: f["default"] for k, f in spec.items()}
case = post("cases", {"profile": p})
while int(case["number"][3:]) < 3:
    c.delete("cases/" + case["id"]).raise_for_status()
    case = post("cases", {"profile": p})
print(case["number"], flush=True)
trial = post("cases/" + case["id"] + "/trials", {"kind": "original"})
for i in range(130):
    snap = c.get("trials/" + trial["trial_id"]).raise_for_status().json()
    if snap["status"] in ["failed", "complete"]:
        break
    time.sleep(1)
print(snap["status"], [(x["stage"], x["status"], x["error"]) for x in snap["stages"]])
assert snap["status"] == "complete" and len(snap["narrations"]) == 4
dump(
    ROOT / "apps/web/public/recording.json",
    {k: snap[k] for k in ["number", "events", "verdict", "created_at", "model"]},
)
c.delete("cases/" + case["id"]).raise_for_status()
