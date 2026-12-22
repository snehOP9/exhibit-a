import secrets
import time

import httpx
import pymupdf
from app.db import ROOT, cfg, prod
from app.security import hashed
from exhibit_ml.schema import spec


def client():
    assert not prod
    return httpx.Client(
        base_url="http://127.0.0.1:8000/api/v1/",
        headers={"Origin": cfg.frontend_origin},
        timeout=60,
    )


def wait(c, id):
    for _ in range(100):
        x = c.get("trials/" + id).raise_for_status().json()
        if x["status"] in ["failed", "complete"]:
            return x
        time.sleep(0.25)
    raise AssertionError("did not finish")


def test_flow():
    c = client()
    stranger = client()
    p = {k: v["default"] for k, v in spec.items()}
    p.update(annual_income=612347, age=37)
    assert (
        c.post("cases", headers={"Origin": "https://invalid.invalid"}, json={}).status_code == 403
    )
    assert c.get("admin/models").status_code == 403
    h = {"Idempotency-Key": secrets.token_hex(16)}
    case = c.post("cases", json={"profile": p}, headers=h).raise_for_status().json()
    path = "cases/" + case["id"]
    assert c.post("cases", json={"profile": p}, headers=h).json()["id"] == case["id"]
    assert c.post("cases", json={}, headers=h).status_code == 409
    assert stranger.get(path).status_code == 404
    assert c.post("cases/preview-ruling", json={"profile": p | {"age": 18}}).status_code == 422
    assert (
        c.post("cases/preview-ruling", json={"profile": p}).raise_for_status().json()["threshold"]
        == 0.5
    )
    h = {"Idempotency-Key": secrets.token_hex(16)}
    t = c.post(path + "/trials", json={}, headers=h).raise_for_status().json()["trial_id"]
    assert c.post(path + "/trials", json={}, headers=h).json()["trial_id"] == t
    snap = wait(c, t)
    assert len(snap["narrations"]) == 4 and snap["status"] == "complete"
    tr = "trials/" + t
    assert [e["seq"] for e in snap["events"]] == list(range(1, snap["last_seq"] + 1))
    assert c.get(tr + "/events", headers={"Last-Event-ID": "3"}).text.startswith("id: 4")
    assert c.get(tr + "/events.json").json() == snap["events"]
    appeal = {"kind": "appeal", "parent_trial_id": t, "changes": {"age": 42}}
    assert c.post(path + "/trials", json=appeal).status_code == 422
    for full in [True, False]:
        appeal.update(changes={"loan_amount": 750000}, full_examination=full)
        aid = c.post(path + "/trials", json=appeal).raise_for_status().json()["trial_id"]
        a = wait(c, aid)
        assert a["parent_trial_id"] == t
        if not full:
            assert a["verdict"]["verdict"] == "INCONCLUSIVE"
    share = {"public": True, "anonymise": True, "include_file_download": True, "trial_id": t}
    slug = c.post(path + "/share", json=share).raise_for_status().json()["slug"]
    pub = "public/cases/" + slug
    x = stranger.get(pub).raise_for_status()
    assert "612347" not in x.text and "group" not in x.json()["profile"]
    assert stranger.get(tr).status_code == 404
    assert stranger.get(pub + "/card.png").raise_for_status().content.startswith(b"\x89PNG")
    assert c.get("account/export").json()["trials"]
    for name in [tr, pub]:
        f = c.get(name + "/file.pdf").raise_for_status()
        pdf = pymupdf.open(stream=f.content, filetype="pdf")
        text = "".join(page.get_text() for page in pdf)
        assert "Limitations" in text and "Case File" in text
        if name == pub:
            assert "612347" not in text
    c.post(path + "/share", json=share | {"public": False}).raise_for_status()
    assert stranger.get(pub).status_code == 404
    c.delete(path).raise_for_status()
    assert c.get(tr).status_code == 404


def login(c, email):
    assert cfg.mail_provider == "local"
    c.post("auth/magic-link", json={"email": email}).raise_for_status()
    token = (ROOT / ".local/mail" / (hashed(email) + ".txt")).read_text().split("#token=")[1]
    c.post("auth/verify", json={"token": token}).raise_for_status()
    assert c.post("auth/verify", json={"token": token}).status_code == 401


def test_account():
    c = client()
    id = c.post("cases", json={}).raise_for_status().json()["id"]
    email = secrets.token_hex(10) + "@example.org"
    login(c, email)
    assert c.post("account/merge-session", json={}).json()["moved"] == 1
    c.post("auth/sign-out", json={}).raise_for_status()
    assert c.get("cases/" + id).status_code == 404
    login(c, email)
    assert c.get("cases/" + id).status_code == 200
    assert c.post("account/delete", json={"confirm": "DELETE"}).json()["status"] == "complete"
    assert c.get("cases/" + id).status_code == 404
