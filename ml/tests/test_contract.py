import numpy as np
from app.narration import validate
from exhibit_ml.generate import generate
from exhibit_ml.loader import get, load
from exhibit_ml.schema import DATA, errors, fields, implausible, read
from exhibit_ml.verdict import judge


def test_synthetic_contract():
    cfg = read("generator")
    a, manifest = generate(cfg)
    b, again = generate(cfg)
    assert a.equals(b) and manifest == again
    assert abs(manifest["class_ratio"] - cfg["target"]) <= 0.03
    assert not a.isna().any().any()
    assert a.annual_income.min() >= 50000
    for f in fields:
        if f["categories"]:
            assert set(a[f["name"]]) <= set(f["categories"])
    assert manifest["implausible"] > 0
    assert manifest["config_hash"] == get(DATA / "generator_manifest.json")["config_hash"]


def test_gap():
    m = get(DATA / "generator_manifest.json")
    assert m["injected_gap"] >= 0.08


def test_validation():
    p = {f["name"]: f["default"] for f in fields}
    assert not errors(p)
    for k, v in [
        ("age", 17),
        ("loan_term_months", "12"),
        ("employment_years", 1.11),
        ("annual_income", True),
    ]:
        assert k in errors(p | {k: v})
    assert implausible(p | {"employment_type": "unemployed"})
    assert all(not f.get("free_text") for f in fields)
    assert validate("I found two paths.", '{"count":2}', 110, "en") == "passed"
    assert validate("I found 41%.", '{"probability":0.41}', 110, "en") == "passed"
    assert validate("I found 42%.", '{"probability":0.41}', 110, "en") == "number"
    assert validate("Innocent", "{}", 110, "en") == "terms"
    assert validate("English", "{}", 110, "hi") == "language"


def test_failure_semantics():
    r = {"decision": "declined", "uncertain": False}
    x = judge({"ruling": r})
    assert x["reasons"] == ["V6"]
    assert "no_recourse_found" not in x["notes"]
    assert judge(
        {
            "ruling": r,
            "defense": {"credibility": "high"},
            "expert": {"fairness_status": "Insufficient data"},
        }
    )["reasons"] == ["V7"]


def test_equality(monkeypatch):
    m = load("exhibit-a-aware")
    p = {f["name"]: f["default"] for f in fields}
    monkeypatch.setattr(m, "infer", lambda *args: np.array([m.threshold]))
    r = m.ruling(p)
    assert r["uncertain"] and r["decision"] == "approved"
