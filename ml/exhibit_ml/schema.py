import hashlib
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data/synthetic"
ART = Path(os.getenv("ARTIFACT_PATH", ROOT / "artifacts"))


def read(name):
    return json.loads((ROOT / f"config/{name}.yaml").read_text(encoding="utf8"))


def digest(x):
    return hashlib.sha256(
        json.dumps(x, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
    ).hexdigest()


def dump(file, x):
    file.write_text(
        json.dumps(x, ensure_ascii=False, allow_nan=False, default=lambda v: v.item(), indent=2),
        encoding="utf8",
    )


fields = read("feature_schema")
spec = {f["name"]: f for f in fields}
names = list(spec)
cats = {k: f["categories"] for k, f in spec.items() if f["categories"]}
actions = names[4:]
limits = read("plausibility")
rules = read("rules")
schema_hash = digest([fields, limits])


def errors(p, partial=False):
    e = {k: "Unknown field" for k in p.keys() - spec.keys()}
    for k, f in spec.items():
        if partial and k not in p:
            continue
        x = p.get(k)
        if k in cats:
            if type(x) != type(cats[k][0]) or x not in cats[k]:
                e[k] = "Select a valid " + f["label"].lower() + "."
        elif (
            type(x) not in (int, float)
            or not f["min"] <= x <= f["max"]
            or (type(x) != int if f["type"] == "int" else round(x, 1) != x)
        ):
            e[k] = f"{f['label']} must be between {f['min']} and {f['max']}."
    return e


def implausible(p, cf=False):
    l = limits
    inc = p["annual_income"]
    loan = p["loan_amount"]
    e = {}
    if loan > l["loan"] * inc:
        e["loan_amount"] = "P1 · Loan exceeds ten times income."
    if loan + p["existing_debt"] > l["combined"] * inc:
        e["existing_debt"] = "P2 · Total debt exceeds fifteen times income."
    for i, k in enumerate(("employment_years", "credit_history_years"), 3):
        if p[k] > p["age"] - l["start"]:
            e[k] = f"P{i} · Years cannot exceed age minus 18."
    if p["employment_type"] == "unemployed":
        if p["employment_years"]:
            e["employment_years"] = "P5 · Enter zero when unemployed."
        if cf and inc > l["unemployed"]:
            e["annual_income"] = "P5 · Above counterfactual cap."
    if p["open_accounts"] > p["credit_history_years"] * l["accounts"] + l["extra"]:
        e["open_accounts"] = "P6 · Limit is twice the credit history in years plus three."
    return e
