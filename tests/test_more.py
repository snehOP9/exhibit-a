from concurrent.futures import ThreadPoolExecutor

from app.db import cfg
from exhibit_ml.schema import spec
from test_api import client, login, wait


def test_admin_controls():
    c = client()
    assert cfg.admin_emails == "admin@example.com"
    login(c, cfg.admin_emails)
    for resource in ("overview", "models", "trials", "cases", "abuse", "audit", "config"):
        assert c.get("admin/" + resource).status_code == 200, resource
    models = c.get("admin/models").json()["items"]
    staging = next(m for m in models if m["stage"] == "staging")
    prefix = "admin/models/" + staging["id"]
    assert c.get(prefix + "/promotion-preview").raise_for_status().json()["eligible"]
    assert c.post(prefix + "/promote", json={"confirm_token": "wrong"}).status_code == 409
    assert c.post(prefix + "/fairness-audit", json={}).status_code == 202
    d = client()
    draft = d.post("cases", json={}).raise_for_status().json()
    sid = d.get("auth/me").json()["session_id_hash"]
    block = (
        c.post("admin/abuse/blocks", json={"session_id_hash": sid, "reason": "Integration check"})
        .raise_for_status()
        .json()
    )
    try:
        assert d.get("cases").status_code == 403
    finally:
        c.delete("admin/abuse/blocks/" + block["id"]).raise_for_status()
    d.delete("cases/" + draft["id"]).raise_for_status()
    existing = c.get("admin/config").json()
    assert (
        c.patch("admin/config", json={"trials_per_hour": existing["trials_per_hour"]}).status_code
        == 200
    )
    c.post("auth/sign-out", json={}).raise_for_status()
    assert c.get("admin/trials").status_code == 403


def test_parallel_and_cancellation():
    c = client()
    p = {k: f["default"] for k, f in spec.items()}
    id = c.post("cases", json={"profile": p}).raise_for_status().json()["id"]
    url = "cases/" + id + "/trials"
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda _: c.post(url, json={}), range(2)))
    assert sorted(r.status_code for r in results) == [202, 409]
    t = next(r.json()["trial_id"] for r in results if r.status_code == 202)
    assert c.post("trials/" + t + "/cancel", json={}).status_code == 202
    snap = wait(c, t)
    assert snap["error"] == "cancelled_by_owner" and not snap["verdict"]
    assert c.delete("cases/" + id).status_code == 204


def test_preview_and_comparison():
    c = client()
    models = c.get("models").json()
    assert all(m["stage"] == "production" and "mlflow_run_id" not in m for m in models["items"])
    a, b = models["comparison"]
    assert c.post("cases", json={"model_id": b["id"]}).status_code == 409
    result = c.get("models/compare", params={"a": a["id"], "b": b["id"]}).raise_for_status().json()
    assert sum(map(sum, result["matrix"])) == 500
    assert len(result["examples"]) == 5
    assert c.post("cases", json={"profile": {"free_text": "invalid"}}).status_code == 422
