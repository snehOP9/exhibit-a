"""Run one synthetic, private trial through the public web origin and clean it up."""

import argparse
import secrets
import time

import httpx
from exhibit_ml.schema import spec


def smoke(origin):
    with httpx.Client(
        base_url=origin + "/api/v1/", headers={"Origin": origin}, timeout=120
    ) as client:
        health = client.get("health").raise_for_status().json()
        assert all(health[k] == "ok" for k in ("status", "db", "redis", "models")), health
        print("Healthy", health["version"], flush=True)
        assert client.get("admin/models").status_code == 403
        profile = {field: config["default"] for field, config in spec.items()}
        case = client.post(
            "cases",
            json={"profile": profile},
            headers={"Idempotency-Key": secrets.token_hex(16)},
        ).raise_for_status()
        path = "cases/" + case.json()["id"]
        try:
            assert httpx.get(origin + "/api/v1/" + path, timeout=30).status_code == 404
            trial = client.post(
                path + "/trials", json={}, headers={"Idempotency-Key": secrets.token_hex(16)}
            ).raise_for_status()
            route = "trials/" + trial.json()["trial_id"]
            for _ in range(60):
                snapshot = client.get(route).raise_for_status().json()
                if snapshot["status"] in {"failed", "complete"}:
                    break
                time.sleep(1)
            assert snapshot["status"] == "complete", snapshot["status"]
            print("Trial complete", snapshot["verdict"]["verdict"], flush=True)
            replay = client.get(route + "/events", headers={"Last-Event-ID": "3"})
            assert replay.raise_for_status().text.startswith("id: 4")
            pdf = client.get(route + "/file.pdf").raise_for_status()
            assert pdf.content.startswith(b"%PDF-")
            print("Replay OK, PDF bytes", len(pdf.content), flush=True)
        finally:
            client.delete(path).raise_for_status()
            assert client.get(path).status_code == 404
            print("Removed test case", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin")
    smoke(parser.parse_args().origin.rstrip("/"))
